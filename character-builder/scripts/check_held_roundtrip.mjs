// storyforge / character-builder — HELD round-trip + validation gate (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/check_held_roundtrip.mjs
//
// Implements the PARITY-HELD section 3 duties the byte
// comparator cannot express:
//
//   * the compiled the-gift story passes validateStory with
//     zero ERROR issues (in particular the hold validation:
//     every hold string is a registry kind id);
//   * its serialize -> deserialize round-trip (storyToJSON ->
//     storyFromJSON) reproduces it EXACTLY under the canonical
//     comparison, the three hold states included — the adult's
//     t=0 key keeps `hold: "book"`, its t=5 key keeps a PRESENT
//     `hold: null` (the empty hand is a value, not an absence),
//     and the kid's bare t=0 seed key stays hold-free;
//   * a PRE-Batch-26 story's round-trip stays hold-free: the
//     DSL batch's expectedStory (the-wave) round-trips exactly
//     and its serialized text never mentions `hold` (no
//     synthesized `hold: null` on any key).
//
// Canonical comparison mirrors the comparators: sorted keys,
// numbers pinned to 6 decimals, then exact equality.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const fixture = JSON.parse(
  readFileSync(join(root, 'tests', 'fixtures', 'held-golden.json'), 'utf8'),
);
const dslFixture = JSON.parse(
  readFileSync(join(root, 'tests', 'fixtures', 'dsl-golden.json'), 'utf8'),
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
      throw new Error(`check_held_roundtrip: '${name}' not exported by its module`);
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

// --- the-gift: hold states survive the round-trip ---------------
const result = compilerMod.compile(fixture.script.text);
const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
if (errors.length > 0 || !result.story) {
  fail(`the-gift failed to compile: ${JSON.stringify(result.diagnostics)}`);
} else {
  const story = result.story;
  const issues = validateMod.validateStory(story).filter((i) => i.severity === 'error');
  if (issues.length > 0) {
    fail(`the-gift fails validateStory: ${JSON.stringify(issues)}`);
  }
  const text = serializeMod.storyToJSON(story);
  if (!text.includes('"hold": "book"')) {
    fail('serializing the-gift does not mention "hold": "book" — a hold key lost its kind');
  }
  if (!text.includes('"hold": null')) {
    fail('serializing the-gift does not mention "hold": null — the explicit empty hand was dropped as if absent');
  }
  const back = serializeMod.storyFromJSON(text);
  if (canon(back) !== canon(story)) {
    fail('the-gift serialize -> deserialize round-trip does not reproduce the story exactly');
  }
  const adult = back.tracks.find((tr) => tr.memberId === 'adult');
  const kid = back.tracks.find((tr) => tr.memberId === 'kid');
  const adultT5 = adult?.keys.find((k) => k.t === 5);
  if (!adultT5 || !('hold' in adultT5) || adultT5.hold !== null) {
    fail('round-tripped adult t=5 key does not carry a present `hold: null`');
  }
  const kidSeed = kid?.keys.find((k) => k.t === 0);
  if (!kidSeed || 'hold' in kidSeed) {
    fail('round-tripped kid t=0 seed key carries a hold field — the seed is bare');
  }
}

// --- pre-Batch-26 story: round-trip stays hold-free -------------
// The Batch 10 fixture predates dialogue: its expectedStory has
// no `dialogue` field, and the serializer's document law writes
// `dialogue: []` for an absent array (the Batch 13 ruling:
// missing-dialogue normalization lives in the comparators, not
// the compilers/fixtures). The expectation is therefore the
// fixture story WITH that one normalization applied — the same
// reading every comparator gives it — and nothing else may move.
const preHeld = dslFixture.expectedStory;
const preExpected = { ...preHeld };
if (preExpected.dialogue === undefined) preExpected.dialogue = [];
const preText = serializeMod.storyToJSON(preHeld);
if (preText.includes('"hold"')) {
  fail('serializing the pre-Batch-26 the-wave story mentions "hold" — a field was synthesized');
}
const preBack = serializeMod.storyFromJSON(preText);
if (canon(preBack) !== canon(preExpected)) {
  fail('the-wave (pre-Batch-26) round-trip does not reproduce the story exactly (beyond the dialogue normalization)');
}

if (failures.length > 0) {
  process.stderr.write(`HELD ROUND-TRIP FAILURES:\n${failures.map((f) => `  - ${f}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write('held round-trip OK — the-gift validates + round-trips with all three hold states intact; the-wave round-trips hold-free\n');
