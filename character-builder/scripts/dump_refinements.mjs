// storyforge / character-builder — TS refinements sampling dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_refinements.mjs <story-file> <times-csv>
//
// Implements the TS half of the PARITY-REFINEMENTS gates
// (sections 3-5): compiles the .story script (the-garden-shift)
// with the TS DSL compiler (.build/dsl/compiler.js) and writes
// JSON to stdout:
//
//   { elements: { rainLight: [...], rainHeavy: [...] },
//     samples: [{ t, scene, weather: { kind, intensity? } | null,
//        fadeAlpha,
//        members: { <id>: { present, x?, pose?, facing?,
//           holdPresent, hold?, holdFlipPresent, holdFlip? } },
//        dialogue: [{ memberId, text }] }],
//     heldEntry: { name, kind, primitives } | null }
//
// `elements` are the fixture's two pinned weather probes, read
// straight from scene/weather's weatherElements — a pure
// function of (kind, intensity, t): rain light at t=2 (45
// streaks, speed 600) and rain heavy at t=10 (140 streaks,
// speed 1200), per SPEC-REFINEMENTS section 1. `samples` are
// full story samples at the requested times (the union of the
// fixture's sampling, samplingHold and fadeSamples times):
// member state comes through story/interpolate's
// resolveTrack/sampleTrack seeded from the ACTIVE scene's cast
// member (the Batch-20 state-carry law), so facing, hold and
// holdFlip are the model's own step values with their presence
// flags; the active scene's weather {kind, intensity} is read
// off the compiled story's active scene. `heldEntry` is gran's
// held watering-can entry at t=2, built by
// character/renderList's buildHeldPropEntry — the renderer's
// own builder — over the placed rig story/sample's sampleStory
// builds, with the flip resolved from the track state (the
// PARITY-REFINEMENTS section 4 geometry row).
//
// Compilation must succeed with no error diagnostics; anything
// else exits non-zero (the compile gate proper lives in
// scripts/compare_refinements.py over the dump_dsl outputs;
// this dumper only feeds sections 3-5).
//
// The Rust half is rust/bin/dump_refinements.rs (same shape).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const [, , storyFile, timesCsv] = process.argv;
if (!storyFile || !timesCsv) {
  process.stderr.write('usage: node scripts/dump_refinements.mjs <story-file> <times-csv>\n');
  process.exit(1);
}
const times = timesCsv.split(',').map((s) => Number(s.trim()));
if (times.length === 0 || times.some((t) => !Number.isFinite(t))) {
  process.stderr.write(`dump_refinements: malformed times list '${timesCsv}'\n`);
  process.exit(1);
}

const compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
const weatherMod = require(join(root, '.build', 'scene', 'weather.js'));
const sampleMod = require(join(root, '.build', 'story', 'sample.js'));
const interpolateMod = require(join(root, '.build', 'story', 'interpolate.js'));
const assembleMod = require(join(root, '.build', 'scene', 'assembleScene.js'));
const posesMod = require(join(root, '.build', 'character', 'poses.js'));
const renderListMod = require(join(root, '.build', 'character', 'renderList.js'));
for (const [mod, names, label] of [
  [compilerMod, ['compile'], 'dsl/compiler.js'],
  [weatherMod, ['weatherElements'], 'scene/weather.js'],
  [sampleMod, ['sampleStory', 'activeSceneCutAt', 'fadeAlphaAt'], 'story/sample.js'],
  [interpolateMod, ['resolveTrack', 'sampleTrack'], 'story/interpolate.js'],
  [assembleMod, ['resolvePose'], 'scene/assembleScene.js'],
  [posesMod, ['listPoseIds', 'getPose'], 'character/poses.js'],
  [renderListMod, ['buildHeldPropEntry'], 'character/renderList.js'],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_refinements: '${name}' not exported by ${label}`);
    }
  }
}

const source = readFileSync(storyFile, 'utf8');
const result = compilerMod.compile(source);
const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
if (errors.length > 0 || !result.story) {
  process.stderr.write(
    `dump_refinements: ${storyFile} failed to compile: ${JSON.stringify(result.diagnostics)}\n`,
  );
  process.exit(1);
}
const story = result.story;

// Canonical 6dp pin, the same law the comparators apply: a pose
// is a library pose when its pinned canonical form equals the
// library value's pinned canonical form.
function pin(value) {
  if (typeof value === 'number') {
    const r = Math.round(value * 1e6) / 1e6;
    return Object.is(r, -0) ? 0 : r;
  }
  if (Array.isArray(value)) return value.map(pin);
  if (value !== null && typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value).sort()) out[k] = pin(value[k]);
    return out;
  }
  return value;
}
const libraryByCanon = new Map();
for (const id of posesMod.listPoseIds()) {
  libraryByCanon.set(JSON.stringify(pin(posesMod.getPose(id))), id);
}
function poseOut(pose) {
  const id = libraryByCanon.get(JSON.stringify(pin(pose)));
  return id !== undefined ? id : pose;
}

// The member universe: every scene's cast, first-appearance order
// (opening scene, then the cut scenes in authored order).
const memberIds = [];
for (const scene of [story.scene, ...(story.scenes ?? []).map((c) => c.scene)]) {
  for (const member of scene.cast) {
    if (!memberIds.includes(member.id)) memberIds.push(member.id);
  }
}

// One member's sampled state through the model's track law,
// seeded from the ACTIVE scene's cast entry (null when the
// member has no track — the cast values then govern).
function memberState(id, activeMember, t) {
  const track = story.tracks.find((tr) => tr.memberId === id);
  if (!track) {
    return {
      pose: assembleMod.resolvePose(activeMember),
      x: activeMember.x,
      facing: activeMember.facing,
      holdPresent: false,
      holdFlipPresent: false,
    };
  }
  const state = interpolateMod.sampleTrack(
    interpolateMod.resolveTrack(track, activeMember),
    t,
    id,
  );
  const out = {
    pose: state.pose,
    x: state.x,
    facing: state.facing,
    holdPresent: state.hold !== undefined,
    holdFlipPresent: state.holdFlip !== undefined,
  };
  if (out.holdPresent) out.hold = state.hold ?? null;
  if (out.holdFlipPresent) out.holdFlip = state.holdFlip;
  return out;
}

const samples = times.map((t) => {
  const frame = sampleMod.sampleStory(story, t);
  const activeScene = sampleMod.activeSceneCutAt(story, t).scene;
  const members = {};
  for (const id of memberIds) {
    const activeMember = activeScene.cast.find((m) => m.id === id);
    const placed = frame.cast.find((m) => m.id === id);
    if (!activeMember || !placed) {
      members[id] = { present: false, holdPresent: false, holdFlipPresent: false };
      continue;
    }
    const state = memberState(id, activeMember, t);
    members[id] = {
      present: true,
      x: state.x,
      pose: poseOut(state.pose),
      ...(state.facing !== undefined ? { facing: state.facing } : {}),
      holdPresent: state.holdPresent,
      ...(state.holdPresent ? { hold: state.hold } : {}),
      holdFlipPresent: state.holdFlipPresent,
      ...(state.holdFlipPresent ? { holdFlip: state.holdFlip } : {}),
    };
  }
  return {
    t,
    scene: frame.sceneName,
    weather:
      activeScene.weather !== undefined
        ? {
            kind: activeScene.weather,
            ...(activeScene.weatherIntensity !== undefined
              ? { intensity: activeScene.weatherIntensity }
              : {}),
          }
        : null,
    fadeAlpha: sampleMod.fadeAlphaAt(story, t),
    members,
    dialogue: frame.dialogue.map((l) => ({ memberId: l.memberId, text: l.text })),
  };
});

// Gran's flipped held entry at t=2 (the section 4 geometry row):
// the placed rig from sampleStory + the renderer's own builder,
// exactly as scripts/dump_held.mjs assembles it, with the flip
// taken from the track state at the same instant.
function placedDrawOrder(member) {
  const order = ['legLeft', 'legRight'];
  if (member.outlines.footLeft) order.push('footLeft');
  if (member.outlines.footRight) order.push('footRight');
  order.push('torso', 'armLeft', 'armRight', 'handLeft', 'handRight', 'head');
  return order;
}
let heldEntry = null;
{
  const t = 2;
  const frame = sampleMod.sampleStory(story, t);
  const placed = frame.cast.find((m) => m.id === 'gran');
  const activeScene = sampleMod.activeSceneCutAt(story, t).scene;
  const activeMember = activeScene.cast.find((m) => m.id === 'gran');
  if (!placed || !activeMember) {
    process.stderr.write('dump_refinements: gran is not placed at t=2\n');
    process.exit(1);
  }
  const state = memberState('gran', activeMember, t);
  if (typeof state.hold === 'string' && state.holdPresent) {
    const rig = {
      name: placed.character.name,
      outlines: placed.outlines,
      joints: placed.joints,
      groundY: placed.groundY,
      height: placed.bbox.maxY - placed.bbox.minY,
      bbox: placed.bbox,
      drawOrder: placedDrawOrder(placed),
    };
    heldEntry = renderListMod.buildHeldPropEntry(
      rig,
      placed.character,
      state.hold,
      state.holdFlip ?? false,
    );
  }
}

const out = {
  elements: {
    rainLight: weatherMod.weatherElements('rain', 2, 'light'),
    rainHeavy: weatherMod.weatherElements('rain', 10, 'heavy'),
  },
  samples,
  heldEntry,
};
process.stdout.write(`${JSON.stringify(out)}\n`);
