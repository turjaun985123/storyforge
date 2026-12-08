// storyforge / character-builder — TS story serialize round-trip gate.
// UNVERIFIED — CI pending
//
// Implements the serialize round-trip gate from
// tests/PARITY-STORY.md section 5, TS side, for 'the-wave' (the
// story batch's only registered story):
//   1. story registry gate — listExampleStoryIds() returns exactly
//      ['the-wave']; the story ships with the cast and tracks
//      SPEC-STORY.md authors (adult 4 keys, kid 11 keys: hold + 9
//      walk + final);
//   2. registry-vs-fixture — the shipped story deep-equals the
//      fixture's pinned story (tests/fixtures/story-golden.json),
//      modulo the fixture's `_`-prefixed annotation keys and its
//      scene's `resolvedCast` documentation block, with numbers
//      compared at the fixture's 6-decimal rounding (1e-6). This is
//      what ties the registry to the golden: a story that gains or
//      loses a key, an ease, or a sun fails here;
//      DIALOGUE batch (Batch 13) normalization: the registry story
//      now carries `dialogue: []` (SPEC-DIALOGUE made the field
//      part of the StorySpec) while story-golden predates it. Per
//      PARITY-DIALOGUE section 7 the fix lives on the comparator
//      side — a missing `dialogue` field in the fixture story is
//      read as [] (the same normalization as compare_dsl.py);
//      the fixture itself is never edited for this;
//   3. walk subsequence (section 4.2) — the kid track's keys from
//      t=0.5 to t=3.5 are exactly the generateWalkKeys output the
//      fixture pins in walkGeneration.expandedKeys (compared on the
//      Keyframe fields; `phase` is fixture annotation metadata);
//   4. round-trip — storyFromJSON(storyToJSON(story)) deep-equals
//      the authored story on every field (JSON-normalised, exact):
//      the adult's pose IDS stay ids (a serializer that inlines
//      resolved poses has changed the format), the kid's hold key
//      survives unmerged, and every optional field's presence is
//      preserved (the adult t=1.5 key's absent ease stays absent);
//   5. sample stability — sampling the round-tripped story at the
//      7 fixture times reproduces the original story's rigs (joints
//      within 0.5 — in practice exact — groundY exactly equal);
//   6. mutation check — sampling at all 7 times mutates neither
//      the story nor its tracks/keys: deep-compared against a
//      pristine snapshot afterwards, including the classic tell of
//      sampling t=6 first and then re-checking t=0.
// The Rust side of section 5 (mutation + sample stability) runs
// inside rust/bin/dump_story.rs; a Rust JSON-TEXT round-trip is an
// open item (the crate is serde-only — same standing note as the
// ASSEMBLY and SCENE batches).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const TOL = 0.5;
const NUM_TOL = 1e-6;

const fixture = JSON.parse(
  readFileSync(join(root, 'tests', 'fixtures', 'story-golden.json'), 'utf8'),
);
const SAMPLE_TIMES = fixture.samples.map((s) => s.t);

const examplesMod = require(join(root, '.build', 'story/exampleStories.js'));
const serializeMod = require(join(root, '.build', 'story/serialize.js'));
const sampleMod = require(join(root, '.build', 'story/sample.js'));

for (const [mod, names] of [
  [examplesMod, ['listExampleStoryIds', 'getExampleStory']],
  [serializeMod, ['storyToJSON', 'storyFromJSON']],
  [sampleMod, ['sampleStory']],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`check_story_roundtrip: '${name}' not exported by its module`);
    }
  }
}

const failures = [];
const fail = (msg) => failures.push(msg);

function jsonClone(v) {
  return JSON.parse(JSON.stringify(v));
}

/** First differing path between two JSON-normalised values, or null (exact). */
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

/**
 * First differing path with numbers compared within tol, or null.
 * Keys starting with '_' in the FIXTURE value are annotations and
 * are ignored, as is the fixture scene's `resolvedCast` block.
 */
function firstDiffTol(a, b, path, tol) {
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) <= tol ? null : `${path}: ${a} !== ${b} (tol ${tol})`;
  }
  if (a === b) return null;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') {
    return `${path}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    return `${path}: array/object mismatch`;
  }
  if (Array.isArray(a) && a.length !== b.length) {
    return `${path}: array length ${a.length} !== ${b.length}`;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (key.startsWith('_')) continue;
    if (path === 'scene' && key === 'resolvedCast') continue;
    const d = firstDiffTol(a[key], b[key], path ? `${path}.${key}` : key, tol);
    if (d) return d;
  }
  return null;
}

const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

function compareRigs(label, rigA, rigB) {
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
  }
  if (JSON.stringify(rigA.drawOrder) !== JSON.stringify(rigB.drawOrder)) {
    fail(`${label}: scene drawOrder differs`);
  }
  if (JSON.stringify(rigA.background) !== JSON.stringify(rigB.background)) {
    fail(`${label}: background shapes differ`);
  }
  return worst;
}

console.log('STORY round-trip gate (TS, PARITY-STORY.md section 5)');

// --- 1. Story registry gate ---------------------------------------------
const ids = examplesMod.listExampleStoryIds();
if (JSON.stringify(ids) !== JSON.stringify(['the-wave'])) {
  fail(`story registry: ids ${JSON.stringify(ids)} !== expected ['the-wave']`);
} else {
  console.log("  registry: exactly ['the-wave']");
}

const story = examplesMod.getExampleStory('the-wave');
const adultTrack = story.tracks.find((tr) => tr.memberId === 'adult');
const kidTrack = story.tracks.find((tr) => tr.memberId === 'kid');
if (!adultTrack || adultTrack.keys.length !== 4) {
  fail(`adult track must have exactly 4 keys, got ${adultTrack && adultTrack.keys.length}`);
}
if (!kidTrack || kidTrack.keys.length !== 11) {
  fail(`kid track must have exactly 11 keys (hold + 9 walk + final), got ${kidTrack && kidTrack.keys.length}`);
}

// --- 2. Registry story vs the pinned fixture story -----------------------
// Batch 13 normalization (see header): the pre-dialogue fixture
// story has no `dialogue` field; read a missing one as [].
const fixtureStory = jsonClone(fixture.story);
if (!('dialogue' in fixtureStory)) fixtureStory.dialogue = [];
const fxDiff = firstDiffTol(jsonClone(story), fixtureStory, '', NUM_TOL);
if (fxDiff) fail(`registry story differs from fixture story at ${fxDiff}`);
else console.log('  registry story == fixture story (annotations stripped, 1e-6)');

// --- 3. Walk subsequence (section 4.2) -------------------------------------
if (kidTrack) {
  const walkSlice = kidTrack.keys.slice(1, 10);
  const expanded = fixture.walkGeneration.expandedKeys.map((k) => {
    const { phase, ...rest } = k;
    return rest;
  });
  const wDiff = firstDiffTol(jsonClone(walkSlice), jsonClone(expanded), 'kidWalk', NUM_TOL);
  if (wDiff) fail(`kid walk keys differ from walkGeneration.expandedKeys at ${wDiff}`);
  else console.log('  kid walk keys == walkGeneration.expandedKeys (9 keys, verbatim)');
}

// --- 4. Round-trip -----------------------------------------------------------
let story2;
try {
  story2 = serializeMod.storyFromJSON(serializeMod.storyToJSON(story));
} catch (e) {
  fail(`round-trip load threw: ${e.message}`);
}
if (story2) {
  const diff = firstDiff(jsonClone(story), jsonClone(story2), '');
  if (diff) fail(`round-trip story differs at ${diff}`);
  const adult2 = story2.tracks.find((tr) => tr.memberId === 'adult');
  if (adult2) {
    if (adult2.keys.some((k) => typeof k.pose !== 'string')) {
      fail('round-trip: adult pose ids were inlined into pose objects (resolution is not serialization)');
    }
    if ('ease' in adult2.keys[1]) {
      fail("round-trip: adult t=1.5 key's absent ease materialised");
    }
  }
  const kid2 = story2.tracks.find((tr) => tr.memberId === 'kid');
  if (!kid2 || kid2.keys.length !== 11 || kid2.keys[0].t !== 0) {
    fail('round-trip: kid hold key lost or merged');
  }
  console.log(`  round-trip: ${diff ? 'DIFF' : 'exact'}`);

  // --- 5. Sample stability ---------------------------------------------------
  let worstStability = 0;
  for (const t of SAMPLE_TIMES) {
    const rigA = sampleMod.sampleStory(story, t);
    const rigB = sampleMod.sampleStory(story2, t);
    worstStability = Math.max(worstStability, compareRigs(`sample stability t=${t}`, rigA, rigB));
  }
  console.log(`  sample stability: worst joint ${worstStability} over ${SAMPLE_TIMES.length} times`);
}

// --- 6. Mutation check -------------------------------------------------------
const snapshot = JSON.stringify(story);
for (const t of SAMPLE_TIMES) sampleMod.sampleStory(story, t);
if (JSON.stringify(story) !== snapshot) {
  fail('sampleStory MUTATED the input story');
}
// The classic tell: sample t=6 first, then re-check t=0 against a fresh rig.
const rigLate = sampleMod.sampleStory(story, 0);
const rigFresh = sampleMod.sampleStory(examplesMod.getExampleStory('the-wave'), 0);
const worstTell = compareRigs('t=6-then-t=0 tell', rigLate, rigFresh);
console.log(`  mutation: story untouched; t=6-then-t=0 worst joint ${worstTell}`);

if (failures.length > 0) {
  console.log('\nROUND-TRIP FAILURES:');
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
console.log('\nROUND-TRIP OK: the-wave survives serialization; samples stable; no mutation.');
