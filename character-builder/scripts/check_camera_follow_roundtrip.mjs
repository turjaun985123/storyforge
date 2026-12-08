// storyforge / character-builder — CAMERA-FOLLOW round-trip + validation gate (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/check_camera_follow_roundtrip.mjs
//
// Implements the remaining PARITY-CAMERA-FOLLOW section 3 duties
// that the byte comparator cannot express:
//
//   * the compiled the-follow story passes validateStory with
//     zero ERROR issues (zoom in [0.5, 4] on every key including
//     the follow keys, strictly increasing key t, every t within
//     [0, duration] — the model's own validator decides);
//   * its serialize -> deserialize round-trip (storyToJSON ->
//     storyFromJSON) reproduces it EXACTLY under the canonical
//     comparison, `follow` fields included — the t=1 and t=6 keys
//     carry follow: "kid", the t=8 key carries none;
//   * a PRE-FOLLOW story's round-trip keeps its camera keys
//     follow-free: the Batch-14 camera-golden expectedStory (five
//     static keys) round-trips exactly and no key gains a
//     synthesized `follow` (not even follow: null / undefined —
//     the serialized text must not mention the field).
//
// Canonical comparison here mirrors the comparators: sorted keys,
// numbers pinned to 6 decimals, then exact equality.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const fixture = JSON.parse(
  readFileSync(join(root, 'tests', 'fixtures', 'camera-follow-golden.json'), 'utf8'),
);
const cameraFixture = JSON.parse(
  readFileSync(join(root, 'tests', 'fixtures', 'camera-golden.json'), 'utf8'),
);

const compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
const serializeMod = require(join(root, '.build', 'story', 'serialize.js'));
const validateMod = require(join(root, '.build', 'story', 'validate.js'));
for (const [mod, names] of [
  [compilerMod, ['compile']],
  [serializeMod, ['storyToJSON', 'storyFromJSON']],
  [validateMod, ['validateStory']],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`check_camera_follow_roundtrip: '${name}' not exported by its module`);
    }
  }
}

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
const canon = (v) => JSON.stringify(pin(v));

const failures = [];
const fail = (msg) => failures.push(msg);

// --- the-follow: compile, validate, round-trip -------------------
const result = compilerMod.compile(fixture.script.text);
const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
if (errors.length > 0 || !result.story) {
  fail(`the-follow failed to compile: ${JSON.stringify(result.diagnostics)}`);
} else {
  const story = result.story;
  const issues = validateMod
    .validateStory(story)
    .filter((i) => i.severity === 'error');
  if (issues.length > 0) {
    fail(`the-follow fails validateStory: ${JSON.stringify(issues)}`);
  }
  const text = serializeMod.storyToJSON(story);
  const back = serializeMod.storyFromJSON(text);
  if (canon(back) !== canon(story)) {
    fail('the-follow serialize -> deserialize round-trip does not reproduce the story exactly');
  }
  const keys = back.camera ?? [];
  const followAt = keys.filter((k) => k.follow !== undefined).map((k) => k.t);
  if (JSON.stringify(followAt) !== JSON.stringify([1, 6])) {
    fail(`round-tripped camera keys carry follow at t=${JSON.stringify(followAt)}, expected [1, 6]`);
  }
  if (!keys.every((k) => k.follow === undefined || k.follow === 'kid')) {
    fail('round-tripped camera keys carry an unexpected follow value');
  }
}

// --- pre-follow story: round-trip stays follow-free --------------
const preFollow = cameraFixture.expectedStory;
const preText = serializeMod.storyToJSON(preFollow);
if (preText.includes('"follow"')) {
  fail('serializing the pre-follow camera-pan story mentions "follow" — a field was synthesized');
}
const preBack = serializeMod.storyFromJSON(preText);
if (canon(preBack) !== canon(preFollow)) {
  fail('camera-pan (pre-follow) round-trip does not reproduce the story exactly');
}
if ((preBack.camera ?? []).some((k) => 'follow' in k)) {
  fail('camera-pan round-trip gained a follow field on a camera key');
}

if (failures.length > 0) {
  process.stderr.write(`CAMERA-FOLLOW ROUND-TRIP FAILURES:\n${failures.map((f) => `  - ${f}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write('camera-follow round-trip OK — the-follow validates + round-trips with follow intact; camera-pan round-trips follow-free\n');
