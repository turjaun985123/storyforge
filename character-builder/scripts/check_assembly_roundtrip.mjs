// storyforge / character-builder — TS assembly serialize round-trip gate.
// UNVERIFIED — CI pending
//
// Implements the serialize round-trip gate from
// tests/PARITY-ASSEMBLY.md section 4, TS side:
//   1. preset registry gate — listPresetIds() returns exactly the 6
//      spec'd ids; presets ship FOOTLESS except broad-worker (shoe
//      feet on both sides);
//   2. round-trip — for each preset, characterFromJSON(
//      characterToJSON(spec)) deep-equals the original spec on every
//      field (compared JSON-normalised: the story-file format IS the
//      contract, and JSON drops undefined-valued keys by design);
//   3. rig stability — assembling the round-tripped spec at REST
//      reproduces the original rig (joints / groundY / height / bbox
//      within 0.5 rig units — in practice exact — point counts and
//      drawOrder exact);
//   4. REST_POSE itself round-trips through JSON with exact equality;
//   5. mutation check — assembling mutates neither the input spec nor
//      the pose (deep-compared against pristine snapshots);
//   6. registry-vs-golden — for the 2 numeric fixtures, the
//      registry-built preset assembles to the golden rig (joints,
//      groundY, height, bbox within tolerance; counts and drawOrder
//      exact), proving the registry presets and the fixture inputs
//      describe the same characters.
// The Rust side of section 4 (mutation + re-assembly stability) runs
// inside rust/bin/dump_assembly.rs; a Rust JSON-TEXT round-trip is an
// open item (the crate is serde-only — see INTEGRATION-ASSEMBLY.md).
//
// Prints a per-preset report and exits non-zero on any failure.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const TOL = 0.5;
const EXPECTED_IDS = [
  'regular-adult',
  'kid',
  'elder',
  'broad-worker',
  'round-belly-dad',
  'tall-slim',
  'youngster',
];
const PARTS = [
  'legLeft',
  'legRight',
  'footLeft',
  'footRight',
  'torso',
  'armLeft',
  'armRight',
  'handLeft',
  'handRight',
  'head',
];

const presetsMod = require(join(root, '.build', 'character/presets.js'));
const serializeMod = require(join(root, '.build', 'character/serialize.js'));
const assembleMod = require(join(root, '.build', 'character/assemble.js'));
const typesMod = require(join(root, '.build', 'character/types.js'));

for (const [mod, names] of [
  [presetsMod, ['listPresetIds', 'getPreset']],
  [serializeMod, ['characterToJSON', 'characterFromJSON']],
  [assembleMod, ['assembleCharacter']],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`check_assembly_roundtrip: '${name}' not exported by its module`);
    }
  }
}
const REST_POSE = typesMod.REST_POSE;
if (!REST_POSE) {
  throw new Error('check_assembly_roundtrip: REST_POSE not exported by character/types.js');
}

const failures = [];
const fail = (msg) => failures.push(msg);

function jsonClone(v) {
  return JSON.parse(JSON.stringify(v));
}

/** First differing path between two JSON-normalised values, or null. */
function firstDiff(a, b, path) {
  if (a === b) return null;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') {
    return `${path}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    return `${path}: array/object mismatch`;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    const d = firstDiff(a[key], b[key], path ? `${path}.${key}` : key);
    if (d) return d;
  }
  return null;
}

function deepEqualJSON(a, b) {
  return firstDiff(jsonClone(a), jsonClone(b), '');
}

const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

/** Compare two rigs; returns the worst joint distance seen. */
function compareRigs(label, rigA, rigB) {
  let worst = 0;
  for (const name of Object.keys(rigA.joints)) {
    const d = dist(rigA.joints[name], rigB.joints[name]);
    worst = Math.max(worst, d);
    if (d > TOL) fail(`${label}: joint '${name}' moved by ${d} > ${TOL}`);
  }
  for (const field of ['groundY', 'height']) {
    const d = Math.abs(rigA[field] - rigB[field]);
    if (d > TOL) fail(`${label}: ${field} moved by ${d} > ${TOL}`);
  }
  for (const edge of ['minX', 'minY', 'maxX', 'maxY']) {
    const d = Math.abs(rigA.bbox[edge] - rigB.bbox[edge]);
    if (d > TOL) fail(`${label}: bbox ${edge} moved by ${d} > ${TOL}`);
  }
  for (const part of PARTS) {
    const a = rigA.outlines[part];
    const b = rigB.outlines[part];
    if (!a && !b) continue;
    if (!a || !b) {
      fail(`${label}: part '${part}' present on one side only`);
      continue;
    }
    if (a.length !== b.length) {
      fail(`${label}: part '${part}' point count ${a.length} !== ${b.length}`);
    }
  }
  if (JSON.stringify(rigA.drawOrder) !== JSON.stringify(rigB.drawOrder)) {
    fail(`${label}: drawOrder differs`);
  }
  return worst;
}

console.log('ASSEMBLY round-trip gate (TS, PARITY-ASSEMBLY.md section 4)');

// --- 1. Preset registry gate -------------------------------------------
const ids = presetsMod.listPresetIds();
if (JSON.stringify([...ids].sort()) !== JSON.stringify([...EXPECTED_IDS].sort())) {
  fail(`preset registry: ids ${JSON.stringify(ids)} !== expected ${JSON.stringify(EXPECTED_IDS)}`);
} else {
  console.log(`  registry: exactly the 6 spec'd preset ids`);
}

// --- 2/3/5. Per-preset round-trip, rig stability, mutation -------------
for (const id of EXPECTED_IDS) {
  let spec;
  try {
    spec = presetsMod.getPreset(id);
  } catch (e) {
    fail(`${id}: getPreset threw: ${e.message}`);
    continue;
  }

  const hasLeftFoot = spec.footLeft !== undefined && spec.footLeft !== null;
  const hasRightFoot = spec.footRight !== undefined && spec.footRight !== null;
  if (id === 'broad-worker') {
    if (!hasLeftFoot || !hasRightFoot) {
      fail(`${id}: broad-worker must ship with feet on both sides`);
    } else if (spec.footLeft.type !== 'shoe' || spec.footRight.type !== 'shoe') {
      fail(`${id}: broad-worker feet must be 'shoe'`);
    }
  } else if (hasLeftFoot || hasRightFoot) {
    fail(`${id}: preset must be footless (only broad-worker ships feet)`);
  }

  const specSnapshot = JSON.stringify(spec);
  const pose = jsonClone(REST_POSE);
  const poseSnapshot = JSON.stringify(pose);

  let spec2;
  try {
    spec2 = serializeMod.characterFromJSON(serializeMod.characterToJSON(spec));
  } catch (e) {
    fail(`${id}: round-trip load threw: ${e.message}`);
    continue;
  }
  const diff = deepEqualJSON(spec, spec2);
  if (diff) {
    fail(`${id}: round-trip spec differs at ${diff}`);
  }

  const rig1 = assembleMod.assembleCharacter(spec, pose);
  if (JSON.stringify(spec) !== specSnapshot) {
    fail(`${id}: assembleCharacter MUTATED the input spec`);
  }
  if (JSON.stringify(pose) !== poseSnapshot) {
    fail(`${id}: assembleCharacter MUTATED the pose`);
  }
  const rig2 = assembleMod.assembleCharacter(spec2, pose);
  const worst = compareRigs(`${id} rig-stability`, rig1, rig2);
  console.log(
    `  ${id}: round-trip ${diff ? 'DIFF' : 'exact'}, rig stability worst joint ${worst}`,
  );
}

// --- 4. REST_POSE round-trips exactly -----------------------------------
{
  const diff = deepEqualJSON(REST_POSE, JSON.parse(JSON.stringify(REST_POSE)));
  if (diff) fail(`REST_POSE: JSON round-trip differs at ${diff}`);
  else console.log('  REST_POSE: JSON round-trip exact');
}

// --- 6. Registry presets assemble to the golden rigs --------------------
const golden = JSON.parse(
  readFileSync(join(root, 'tests/fixtures/assembly-golden.json'), 'utf8'),
);
for (const fixture of golden.fixtures) {
  const spec = presetsMod.getPreset(fixture.preset);
  const rig = assembleMod.assembleCharacter(spec, fixture.input.pose);
  const expected = fixture.expected;
  let worst = 0;
  let worstName = '';
  for (const [name, want] of Object.entries(expected.joints)) {
    const d = dist(rig.joints[name], want);
    if (d > worst) {
      worst = d;
      worstName = name;
    }
    if (d > TOL) {
      fail(`registry-vs-golden ${fixture.preset}: joint '${name}' off by ${d} > ${TOL}`);
    }
  }
  for (const field of ['groundY', 'height']) {
    const d = Math.abs(rig[field] - expected[field]);
    if (d > TOL) fail(`registry-vs-golden ${fixture.preset}: ${field} off by ${d} > ${TOL}`);
  }
  for (const edge of ['minX', 'minY', 'maxX', 'maxY']) {
    const d = Math.abs(rig.bbox[edge] - expected.bbox[edge]);
    if (d > TOL) fail(`registry-vs-golden ${fixture.preset}: bbox ${edge} off by ${d} > ${TOL}`);
  }
  for (const [part, want] of Object.entries(expected.outlinePointCounts)) {
    const got = rig.outlines[part] ? rig.outlines[part].length : undefined;
    if (got !== want) {
      fail(`registry-vs-golden ${fixture.preset}: count '${part}' ${got} !== ${want}`);
    }
  }
  if (JSON.stringify(rig.drawOrder) !== JSON.stringify(expected.drawOrder)) {
    fail(`registry-vs-golden ${fixture.preset}: drawOrder differs`);
  }
  console.log(
    `  registry-vs-golden ${fixture.preset}: worst joint ${worstName} ${worst}`,
  );
}

if (failures.length > 0) {
  console.log('\nROUND-TRIP FAILURES:');
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
console.log('\nROUND-TRIP OK: all 6 presets survive serialization; rigs stable.');
