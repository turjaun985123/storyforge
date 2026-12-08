// storyforge / character-builder — TS poses-2 dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_poses2.mjs
//
// Implements the TS half of the PARITY-POSES2 sections 2-3 gates:
// reads the pose library (character/poses: listPoseIds + getPose)
// and, for each of the twelve entries in
// tests/fixtures/poses2-golden.json `poseFixtures` (the six
// Batch-28 poses x regular-adult + kid), assembles the preset's
// input character — tests/fixtures/assembly-golden.json
// fixtures[0] (regular-adult) / fixtures[1] (kid) `.input
// .character`, by reference, the fixture's `_`-prefixed note keys
// stripped, exactly as dump_pose.mjs / dump_assembly.mjs do — with
// the LIBRARY pose (resolved by the fixture's poseId) and writes
// JSON to stdout:
//
//   { poseIds: [...],
//     library: { <pose-id>: <CharacterPose>, ... },
//     poses: [{ preset, poseId, pose, joints, headCentre,
//               groundY, height }, ...] }
//
// `library` carries every pose's value (all seventeen) so the
// comparator can gate the registry (section 2) without re-deriving
// anything. headCentre is derived exactly as in dump_pose.mjs: the
// midpoint of the assembled head outline's bounding box. Numbers
// are pinned to 6 decimals by the canonical fixture law.
//
// The Rust half is rust/bin/dump_poses2.rs (same shape).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const poses2 = JSON.parse(
  readFileSync(join(root, 'tests/fixtures/poses2-golden.json'), 'utf8'),
);
const assemblyGolden = JSON.parse(
  readFileSync(join(root, 'tests/fixtures/assembly-golden.json'), 'utf8'),
);

const posesMod = require(join(root, '.build', 'character/poses.js'));
const assembleMod = require(join(root, '.build', 'character/assemble.js'));
for (const [mod, names, label] of [
  [posesMod, ['listPoseIds', 'getPose'], 'character/poses.js'],
  [assembleMod, ['assembleCharacter'], 'character/assemble.js'],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_poses2: '${name}' not exported by ${label}`);
    }
  }
}

/** Recursively drop `_`-prefixed documentation-note keys. */
function stripNotes(value) {
  if (Array.isArray(value)) {
    return value.map(stripNotes);
  }
  if (value !== null && typeof value === 'object') {
    const out = {};
    for (const [key, v] of Object.entries(value)) {
      if (key.startsWith('_')) continue;
      out[key] = stripNotes(v);
    }
    return out;
  }
  return value;
}

/** Pin one coordinate to 6 decimals (canonical fixture law). */
function pin(value) {
  return Math.round(value * 1e6) / 1e6;
}

function pinPoint(p) {
  return { x: pin(p.x), y: pin(p.y) };
}

const poseIds = posesMod.listPoseIds();
const library = {};
for (const id of poseIds) {
  library[id] = posesMod.getPose(id);
}

const specs = {
  'regular-adult': stripNotes(assemblyGolden.fixtures[0].input.character),
  kid: stripNotes(assemblyGolden.fixtures[1].input.character),
};

const poses = [];
for (const fixture of poses2.poseFixtures) {
  const spec = specs[fixture.preset];
  if (!spec) {
    throw new Error(`dump_poses2: no assembly input for preset '${fixture.preset}'`);
  }
  const pose = posesMod.getPose(fixture.poseId);
  const rig = assembleMod.assembleCharacter(spec, pose);

  const joints = {};
  for (const [name, p] of Object.entries(rig.joints)) {
    joints[name] = pinPoint(p);
  }

  const head = rig.outlines.head;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of head) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const headCentre = { x: pin((minX + maxX) / 2), y: pin((minY + maxY) / 2) };

  poses.push({
    preset: fixture.preset,
    poseId: fixture.poseId,
    pose,
    joints,
    headCentre,
    groundY: pin(rig.groundY),
    height: pin(rig.height),
  });
}

process.stdout.write(JSON.stringify({ poseIds, library, poses }));
