// storyforge / character-builder — TS transitions sampling dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_transitions.mjs <story-file> <times-csv>
//
// Implements the TS half of the PARITY-TRANSITIONS sampling gates
// (sections 3-5): compiles the .story script with the TS DSL
// compiler (.build/dsl/compiler.js) and samples the compiled
// story with story/sample's sampleStory at each requested time,
// writing JSON to stdout:
//
//   { samples: [{ t, scene, weather, fadeAlpha,
//       camera: { x, y, zoom },
//       members: { <member-id>: { present, x?, pose?, facing?,
//           face?, holdPresent?, hold? } },
//       dialogue: [{ memberId, text }] }] }
//
// Adapted verbatim from scripts/dump_transitions.mjs (Batch 29);
// the shape is identical. `face` is the placed member's
// `character.head.face` in the sampled frame — under Batch 30
// that is the BLEND-resolved face inside a blend window
// (SPEC-TRANSITIONS section 1), not the step-law face.
// `camera` is the frame's sampled, centre-clamped camera state
// (SPEC-CAMERA + the cut-hold segment law). Compilation must
// succeed with no error diagnostics; anything else exits
// non-zero (the compile gate proper lives in
// scripts/compare_transitions.py over the dump_dsl outputs; this
// dumper only feeds the sampling gates).
//
// The Rust half is rust/bin/dump_transitions.rs (same shape).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const [, , storyFile, timesCsv] = process.argv;
if (!storyFile || !timesCsv) {
  process.stderr.write('usage: node scripts/dump_transitions.mjs <story-file> <times-csv>\n');
  process.exit(1);
}
const times = timesCsv.split(',').map((s) => Number(s.trim()));
if (times.length === 0 || times.some((t) => !Number.isFinite(t))) {
  process.stderr.write(`dump_transitions: malformed times list '${timesCsv}'\n`);
  process.exit(1);
}

const compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
const sampleMod = require(join(root, '.build', 'story', 'sample.js'));
const interpolateMod = require(join(root, '.build', 'story', 'interpolate.js'));
const assembleMod = require(join(root, '.build', 'scene', 'assembleScene.js'));
const posesMod = require(join(root, '.build', 'character', 'poses.js'));
for (const [mod, names, label] of [
  [compilerMod, ['compile'], 'dsl/compiler.js'],
  [sampleMod, ['sampleStory', 'activeSceneCutAt', 'fadeAlphaAt'], 'story/sample.js'],
  [interpolateMod, ['resolveTrack', 'sampleTrack'], 'story/interpolate.js'],
  [assembleMod, ['resolvePose'], 'scene/assembleScene.js'],
  [posesMod, ['listPoseIds', 'getPose'], 'character/poses.js'],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_transitions: '${name}' not exported by ${label}`);
    }
  }
}

const source = readFileSync(storyFile, 'utf8');
const result = compilerMod.compile(source);
const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
if (errors.length > 0 || !result.story) {
  process.stderr.write(
    `dump_transitions: ${storyFile} failed to compile: ${JSON.stringify(result.diagnostics)}\n`,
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

const samples = times.map((t) => {
  const frame = sampleMod.sampleStory(story, t);
  const activeScene = sampleMod.activeSceneCutAt(story, t).scene;
  const members = {};
  for (const id of memberIds) {
    const activeMember = activeScene.cast.find((m) => m.id === id);
    const placed = frame.cast.find((m) => m.id === id);
    if (!activeMember || !placed) {
      members[id] = { present: false };
      continue;
    }
    const track = story.tracks.find((tr) => tr.memberId === id);
    let pose;
    let x;
    let facing;
    let holdPresent = false;
    let hold = null;
    if (track) {
      const state = interpolateMod.sampleTrack(
        interpolateMod.resolveTrack(track, activeMember),
        t,
        id,
      );
      pose = state.pose;
      x = state.x;
      facing = state.facing;
      if (state.hold !== undefined) {
        holdPresent = true;
        hold = state.hold ?? null;
      }
    } else {
      pose = assembleMod.resolvePose(activeMember);
      x = activeMember.x;
      facing = activeMember.facing;
    }
    members[id] = {
      present: true,
      x,
      pose: poseOut(pose),
      ...(facing !== undefined ? { facing } : {}),
      face: placed.character.head.face,
      holdPresent,
      ...(holdPresent ? { hold } : {}),
    };
  }
  return {
    t,
    scene: frame.sceneName,
    weather: frame.weather ?? activeScene.weather ?? null,
    fadeAlpha: sampleMod.fadeAlphaAt(story, t),
    camera: frame.camera,
    members,
    dialogue: frame.dialogue.map((l) => ({ memberId: l.memberId, text: l.text })),
  };
});

process.stdout.write(`${JSON.stringify({ samples })}\n`);
