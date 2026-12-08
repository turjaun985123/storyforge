// storyforge / character-builder — TS story dumper (CI harness).
// UNVERIFIED — CI pending
//
// Samples the authored example story 'the-wave' (loaded from the
// story REGISTRY by id — never inlined here, per PARITY-STORY.md
// section 3.1, so registry or resolution drift fails the gate) at
// the 7 sample times pinned by tests/fixtures/story-golden.json,
// and writes JSON to stdout in the shape scripts/compare_story.py
// expects:
//
//   { samples: [{ t, members: { <id>: { segment, pose, x, scale,
//       facing, rigGroundY, placedGroundY, joints, supportAnkleY } } }],
//     walkKeys: [...], walkPosePins: { "0": pose, "0.25": pose,
//       "0.5": pose, "1.25": pose } }
//
// Per member and sample:
//   - pose / x / scale / facing come from the model layer itself:
//     story/interpolate's resolveTrack + sampleTrack over the
//     member's own track (the same code sampleStory delegates to);
//   - segment diagnostics are derived from the resolved keys by the
//     convention PARITY-STORY.md section 3.6 pins (see segmentOf);
//   - the placed joints + placedGroundY come from sampleStory's
//     SceneRig (the full scene pipeline, ground snap included);
//   - rigGroundY is the SAMPLED rig's own ground line: the member's
//     resolved character assembled at the sampled pose
//     (assembleCharacter), before placement — the value placement
//     snaps from (PARITY-STORY.md section 2.2);
//   - supportAnkleY = max(ankleL.y, ankleR.y) of the placed rig —
//     the geometry-read ground contact of section 3.4 (at t=1.5 the
//     kid's support is ankleR, not the swung ankleL).
//
// walkKeys is generateWalkKeys called with the fixture's pinned
// call (walkGeneration.call) plus facing 'left' — the arguments the
// shipped story is authored with (exampleStories.ts) — for the
// section 4 walk-expansion gate.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const fixture = JSON.parse(
  readFileSync(join(root, 'tests', 'fixtures', 'story-golden.json'), 'utf8'),
);
const SAMPLE_TIMES = fixture.samples.map((s) => s.t);
const MEMBER_IDS = Object.keys(fixture.samples[0].members);

const examplesMod = require(join(root, '.build', 'story/exampleStories.js'));
const sampleMod = require(join(root, '.build', 'story/sample.js'));
const interpolateMod = require(join(root, '.build', 'story/interpolate.js'));
const walkMod = require(join(root, '.build', 'story/walk.js'));
const assembleMod = require(join(root, '.build', 'character/assemble.js'));

for (const [mod, names] of [
  [examplesMod, ['getExampleStory']],
  [sampleMod, ['sampleStory']],
  [interpolateMod, ['resolveTrack', 'sampleTrack', 'applyEase']],
  [walkMod, ['generateWalkKeys', 'walkPose']],
  [assembleMod, ['assembleCharacter']],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_story: '${name}' not exported by its module`);
    }
  }
}

const story = examplesMod.getExampleStory('the-wave');

/**
 * Segment diagnostics for a resolved track at time t, following the
 * convention the fixture pins (PARITY-STORY.md section 3.6):
 *   t <= first key  -> degenerate {first, first, u 0, easedU 0};
 *   t >= last key   -> the LAST segment at u = 1;
 *   otherwise       -> the segment starting at the last key at or
 *                      before t, eased by that key's ease.
 */
function segmentOf(keys, t) {
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (t <= first.t) {
    return { fromKeyT: first.t, toKeyT: first.t, u: 0, easedU: 0, ease: first.ease };
  }
  if (t >= last.t) {
    const a = keys.length >= 2 ? keys[keys.length - 2] : first;
    return {
      fromKeyT: a.t,
      toKeyT: last.t,
      u: 1,
      easedU: interpolateMod.applyEase(a.ease, 1),
      ease: a.ease,
    };
  }
  let i = 0;
  while (keys[i + 1].t <= t) i += 1;
  const a = keys[i];
  const b = keys[i + 1];
  const u = (t - a.t) / (b.t - a.t);
  return {
    fromKeyT: a.t,
    toKeyT: b.t,
    u,
    easedU: interpolateMod.applyEase(a.ease, u),
    ease: a.ease,
  };
}

// Resolve each tracked member's keys ONCE (resolution is pure).
const resolvedByMember = new Map();
for (const track of story.tracks) {
  const member = story.scene.cast.find((m) => m.id === track.memberId);
  if (!member) throw new Error(`dump_story: track for unknown member '${track.memberId}'`);
  resolvedByMember.set(track.memberId, interpolateMod.resolveTrack(track, member));
}

const samples = SAMPLE_TIMES.map((t) => {
  const rig = sampleMod.sampleStory(story, t);
  const members = {};
  for (const id of MEMBER_IDS) {
    const keys = resolvedByMember.get(id);
    if (!keys) throw new Error(`dump_story: no resolved track for member '${id}'`);
    const state = interpolateMod.sampleTrack(keys, t, id);
    const placed = rig.cast.find((m) => m.id === id);
    if (!placed) throw new Error(`dump_story: member '${id}' missing from sampled rig`);
    const bodyRig = assembleMod.assembleCharacter(placed.character, state.pose);
    members[id] = {
      segment: segmentOf(keys, t),
      pose: state.pose,
      x: state.x,
      scale: state.scale,
      facing: state.facing,
      rigGroundY: bodyRig.groundY,
      placedGroundY: placed.groundY,
      joints: {
        handAnchorR: placed.joints.handAnchorR,
        ankleL: placed.joints.ankleL,
        ankleR: placed.joints.ankleR,
      },
      supportAnkleY: Math.max(placed.joints.ankleL.y, placed.joints.ankleR.y),
    };
  }
  return { t, members };
});

const call = fixture.walkGeneration.call;
const walkKeys = walkMod.generateWalkKeys({
  fromX: call.fromX,
  toX: call.toX,
  startT: call.startT,
  duration: call.duration,
  cycles: call.cycles,
  facing: 'left',
});

const walkPosePins = {};
for (const phase of [0, 0.25, 0.5, 1.25]) {
  walkPosePins[String(phase)] = walkMod.walkPose(phase);
}

process.stdout.write(JSON.stringify({ samples, walkKeys, walkPosePins }));
