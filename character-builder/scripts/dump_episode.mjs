// storyforge / character-builder — TS episode sampling dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_episode.mjs <story-file> <times-csv>
//
// Implements the TS half of the PARITY-EPISODE sampling gate
// (tests/PARITY-EPISODE.md section 3): compiles the .story script
// with the TS DSL compiler (.build/dsl/compiler.js) and samples
// the compiled story at each requested time, writing JSON to
// stdout:
//
//   { samples: [{ t, scene, members: { <member-id>:
//       { present, x?, pose?, facing?, face?, yOff? } },
//       dialogue: [{ memberId, text }],
//       camera: { x, y, zoom } }] }
//
// This is the dump_scenes shape EXTENDED by the two fields the
// episode gate pins that the scenes gate did not: each present
// member's sampled `yOff` (the track sampler's own value — the
// per-key law, absent = 0) and the frame's sampled `camera`
// (story/camera's sampleCamera, clamp included). `scene` is the
// sampled frame's own `sceneName`; `pose` is the pose library id
// when the sampled pose equals a library pose exactly (after the
// canonical 6dp pin), else the inline pose object; `face` is the
// placed member's `character.head.face` in the sampled frame.
// The dumper derives nothing else. Compilation must succeed with
// no error diagnostics; anything else exits non-zero.
//
// The Rust half is rust/bin/dump_episode.rs (same shape);
// scripts/compare_episode.py compares both against the fixture.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const [, , storyFile, timesCsv] = process.argv;
if (!storyFile || !timesCsv) {
  process.stderr.write('usage: node scripts/dump_episode.mjs <story-file> <times-csv>\n');
  process.exit(1);
}
const times = timesCsv.split(',').map((s) => Number(s.trim()));
if (times.length === 0 || times.some((t) => !Number.isFinite(t))) {
  process.stderr.write(`dump_episode: malformed times list '${timesCsv}'\n`);
  process.exit(1);
}

const compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
const sampleMod = require(join(root, '.build', 'story', 'sample.js'));
const interpolateMod = require(join(root, '.build', 'story', 'interpolate.js'));
const cameraMod = require(join(root, '.build', 'story', 'camera.js'));
const assembleMod = require(join(root, '.build', 'scene', 'assembleScene.js'));
const posesMod = require(join(root, '.build', 'character', 'poses.js'));
for (const [mod, names, label] of [
  [compilerMod, ['compile'], 'dsl/compiler.js'],
  [sampleMod, ['sampleStory', 'activeSceneCutAt'], 'story/sample.js'],
  [interpolateMod, ['resolveTrack', 'sampleTrack'], 'story/interpolate.js'],
  [cameraMod, ['sampleCamera'], 'story/camera.js'],
  [assembleMod, ['resolvePose'], 'scene/assembleScene.js'],
  [posesMod, ['listPoseIds', 'getPose'], 'character/poses.js'],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_episode: '${name}' not exported by ${label}`);
    }
  }
}

const source = readFileSync(storyFile, 'utf8');
const result = compilerMod.compile(source);
const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
if (errors.length > 0 || !result.story) {
  process.stderr.write(
    `dump_episode: ${storyFile} failed to compile: ${JSON.stringify(result.diagnostics)}\n`,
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
    let yOff;
    if (track) {
      const state = interpolateMod.sampleTrack(
        interpolateMod.resolveTrack(track, activeMember),
        t,
        id,
      );
      pose = state.pose;
      x = state.x;
      facing = state.facing;
      yOff = state.yOff;
    } else {
      pose = assembleMod.resolvePose(activeMember);
      x = activeMember.x;
      facing = activeMember.facing;
      yOff = 0;
    }
    members[id] = {
      present: true,
      x,
      pose: poseOut(pose),
      ...(facing !== undefined ? { facing } : {}),
      face: placed.character.head.face,
      yOff,
    };
  }
  const cam = cameraMod.sampleCamera(story, t);
  return {
    t,
    scene: frame.sceneName,
    members,
    dialogue: frame.dialogue.map((l) => ({ memberId: l.memberId, text: l.text })),
    camera: { x: cam.x, y: cam.y, zoom: cam.zoom },
  };
});

process.stdout.write(`${JSON.stringify({ samples })}\n`);
