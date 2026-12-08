// storyforge / character-builder — TS scene serialize round-trip gate.
// UNVERIFIED — CI pending
//
// Implements the serialize round-trip gate from
// tests/PARITY-SCENE.md section 5, TS side, for BOTH example scenes:
//   1. example-scene registry gate — listExampleSceneIds() returns
//      exactly ['first-meeting', 'worker-at-dawn'];
//   2. round-trip — for each scene, sceneFromJSON(sceneToJSON(scene))
//      deep-equals the authored scene on every field (compared
//      JSON-normalised: the story-file format IS the contract, and
//      JSON drops undefined-valued keys by design). Optionals are
//      data: first-meeting's sun must survive, worker-at-dawn's
//      ABSENT sun must stay absent, the kid's facing 'left' must
//      survive, and the adult's omitted facing/scale must stay
//      omitted (never materialised, never flipped);
//   3. rig stability — assembling the round-tripped scene reproduces
//      the original scene rig (joints / bbox within 0.5 rig units —
//      in practice exact — groundY EXACTLY equal, point counts and
//      scene drawOrder exact);
//   4. cast shape — first-meeting ships footless x2; worker-at-dawn's
//      worker is shod (shoe feet on both legs, from the broad-worker
//      preset). Resolution of every referenced preset/pose id is
//      proven by assembleScene not throwing;
//   5. mutation check — assembling mutates neither the input scene
//      (deep-compared against a pristine snapshot) nor, via the
//      registry, the shared preset specs: a second assembly of a
//      fresh copy of the scene reproduces the first rig exactly.
// The Rust side of section 5 (mutation + re-assembly stability for
// both scenes, worker drawn-sole contact) runs inside
// rust/bin/dump_scene.rs and scripts/compare_scene.py; a Rust
// JSON-TEXT round-trip is an open item (the crate is serde-only —
// see INTEGRATION-ASSEMBLY.md for the same note at character level).
//
// Prints a per-scene report and exits non-zero on any failure.

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const TOL = 0.5;
const EXPECTED_IDS = ['first-meeting', 'worker-at-dawn'];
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

const examplesMod = require(join(root, '.build', 'scene/exampleScenes.js'));
const serializeMod = require(join(root, '.build', 'scene/serialize.js'));
const assembleSceneMod = require(join(root, '.build', 'scene/assembleScene.js'));

for (const [mod, names] of [
  [examplesMod, ['listExampleSceneIds', 'getExampleScene']],
  [serializeMod, ['sceneToJSON', 'sceneFromJSON']],
  [assembleSceneMod, ['assembleScene']],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`check_scene_roundtrip: '${name}' not exported by its module`);
    }
  }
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

/** Compare two scene rigs; returns the worst joint distance seen. */
function compareSceneRigs(label, rigA, rigB) {
  let worst = 0;
  if (rigA.cast.length !== rigB.cast.length) {
    fail(`${label}: cast length ${rigA.cast.length} !== ${rigB.cast.length}`);
    return worst;
  }
  for (let i = 0; i < rigA.cast.length; i++) {
    const a = rigA.cast[i];
    const b = rigB.cast[i];
    if (a.id !== b.id) fail(`${label}: member ${i} id '${a.id}' !== '${b.id}'`);
    for (const name of Object.keys(a.joints)) {
      const d = dist(a.joints[name], b.joints[name]);
      worst = Math.max(worst, d);
      if (d > TOL) fail(`${label}: member '${a.id}' joint '${name}' moved by ${d} > ${TOL}`);
    }
    if (a.groundY !== b.groundY) {
      fail(`${label}: member '${a.id}' groundY ${a.groundY} !== ${b.groundY} (must be exact)`);
    }
    for (const edge of ['minX', 'minY', 'maxX', 'maxY']) {
      const d = Math.abs(a.bbox[edge] - b.bbox[edge]);
      if (d > TOL) fail(`${label}: member '${a.id}' bbox ${edge} moved by ${d} > ${TOL}`);
    }
    for (const part of PARTS) {
      const pa = a.outlines[part];
      const pb = b.outlines[part];
      if (!pa && !pb) continue;
      if (!pa || !pb) {
        fail(`${label}: member '${a.id}' part '${part}' present on one side only`);
        continue;
      }
      if (pa.length !== pb.length) {
        fail(`${label}: member '${a.id}' part '${part}' count ${pa.length} !== ${pb.length}`);
      }
    }
  }
  if (JSON.stringify(rigA.drawOrder) !== JSON.stringify(rigB.drawOrder)) {
    fail(`${label}: scene drawOrder differs`);
  }
  if (JSON.stringify(rigA.background) !== JSON.stringify(rigB.background)) {
    fail(`${label}: background shapes differ`);
  }
  return worst;
}

console.log('SCENE round-trip gate (TS, PARITY-SCENE.md section 5)');

// --- 1. Example-scene registry gate ------------------------------------
const ids = examplesMod.listExampleSceneIds();
if (JSON.stringify([...ids].sort()) !== JSON.stringify([...EXPECTED_IDS].sort())) {
  fail(`example-scene registry: ids ${JSON.stringify(ids)} !== expected ${JSON.stringify(EXPECTED_IDS)}`);
} else {
  console.log('  registry: exactly the 2 spec\'d example scene ids');
}

// --- 2-5. Per-scene round-trip, rig stability, cast shape, mutation ----
for (const id of EXPECTED_IDS) {
  const scene = examplesMod.getExampleScene(id);
  const snapshot = JSON.stringify(scene);

  let scene2;
  try {
    scene2 = serializeMod.sceneFromJSON(serializeMod.sceneToJSON(scene));
  } catch (e) {
    fail(`${id}: round-trip load threw: ${e.message}`);
    continue;
  }
  const diff = deepEqualJSON(scene, scene2);
  if (diff) fail(`${id}: round-trip scene differs at ${diff}`);

  // Optionals are data (section 5.2).
  if (id === 'first-meeting') {
    if (!scene2.background.sun) fail(`${id}: sun lost in round-trip`);
    const kid = scene2.cast.find((m) => m.id === 'kid');
    if (!kid || kid.facing !== 'left') fail(`${id}: kid facing 'left' lost in round-trip`);
    const adult = scene2.cast.find((m) => m.id === 'adult');
    if (adult && ('facing' in adult || 'scale' in adult)) {
      fail(`${id}: adult's omitted facing/scale materialised in round-trip`);
    }
  }
  if (id === 'worker-at-dawn' && 'sun' in scene2.background) {
    fail(`${id}: absent sun materialised in round-trip`);
  }

  const rig1 = assembleSceneMod.assembleScene(scene);
  if (JSON.stringify(scene) !== snapshot) {
    fail(`${id}: assembleScene MUTATED the input scene`);
  }
  const rig2 = assembleSceneMod.assembleScene(scene2);
  const worst = compareSceneRigs(`${id} rig-stability`, rig1, rig2);

  // Cast shape (section 5.1): feet presence per scene.
  for (const member of rig1.cast) {
    const hasFeet = Boolean(member.outlines.footLeft || member.outlines.footRight);
    if (id === 'first-meeting' && hasFeet) {
      fail(`${id}: member '${member.id}' must be footless`);
    }
    if (id === 'worker-at-dawn' && !(member.outlines.footLeft && member.outlines.footRight)) {
      fail(`${id}: worker must be shod on both feet`);
    }
  }

  // Second assembly of a fresh copy reproduces the first rig
  // (registry/preset mutation would poison this — section 5.5).
  const rig3 = assembleSceneMod.assembleScene(examplesMod.getExampleScene(id));
  const worstFresh = compareSceneRigs(`${id} fresh-copy stability`, rig1, rig3);

  console.log(
    `  ${id}: round-trip ${diff ? 'DIFF' : 'exact'}, rig stability worst joint ${worst}, fresh-copy worst joint ${worstFresh}`,
  );
}

if (failures.length > 0) {
  console.log('\nROUND-TRIP FAILURES:');
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
console.log('\nROUND-TRIP OK: both example scenes survive serialization; rigs stable.');
