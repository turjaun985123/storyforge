// storyforge / character-builder — INTERIORS round-trip + validation gate (CI harness).
//
// Usage: node scripts/check_interiors_roundtrip.mjs
//
// Implements the PARITY-INTERIORS section 3 duties the byte
// comparator cannot express:
//
//   * the compiled the-visit story passes validateStory with
//     zero ERROR issues (in particular scene validation of the
//     room background and of the three new-kind placements —
//     the raised window at y 1200 included);
//   * its serialize -> deserialize round-trip (storyToJSON ->
//     storyFromJSON) reproduces it EXACTLY under the canonical
//     comparison — the room background round-trips AS A ROOM
//     ({kind: 'room', wall, floor, horizonY}, no sun field
//     appears, no sky/ground field appears);
//   * regression (PARITY-INTERIORS section 9): a wall-less
//     custom block — the PROPS batch's homecoming — compiles,
//     validates, and round-trips exactly, and its background
//     stays a horizon: no room leaks into wall-free stories.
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
  readFileSync(join(root, 'tests', 'fixtures', 'interiors-golden.json'), 'utf8'),
);
const propsFixture = JSON.parse(
  readFileSync(join(root, 'tests', 'fixtures', 'props-golden.json'), 'utf8'),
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
      throw new Error(`check_interiors_roundtrip: '${name}' not exported by its module`);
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

function compileOrFail(text, label) {
  const result = compilerMod.compile(text);
  const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
  if (errors.length > 0 || !result.story) {
    throw new Error(
      `check_interiors_roundtrip: ${label} failed to compile: ${JSON.stringify(result.diagnostics)}`,
    );
  }
  return result.story;
}

function validateOrFail(story, label) {
  const issues = validateMod.validateStory(story) ?? [];
  const errors = issues.filter((i) => i.severity === 'error');
  if (errors.length > 0) {
    throw new Error(
      `check_interiors_roundtrip: ${label} failed validation: ${JSON.stringify(errors)}`,
    );
  }
}

function roundTripOrFail(story, label) {
  const again = serializeMod.storyFromJSON(serializeMod.storyToJSON(story));
  if (canon(again) !== canon(story)) {
    throw new Error(`check_interiors_roundtrip: ${label} round-trip is not exact`);
  }
  return again;
}

// --- the-visit: validate + round-trip, room stays a room ------
const visit = compileOrFail(fixture.script.text, 'the-visit');
validateOrFail(visit, 'the-visit');
const visitAgain = roundTripOrFail(visit, 'the-visit');
const bg = visitAgain.scene.background;
if (bg.kind !== 'room') {
  throw new Error(
    `check_interiors_roundtrip: the-visit background kind ${JSON.stringify(bg.kind)} != 'room' after round-trip`,
  );
}
if ('sun' in bg || 'sky' in bg || 'ground' in bg) {
  throw new Error(
    `check_interiors_roundtrip: room background carries a horizon field after round-trip: ${JSON.stringify(bg)}`,
  );
}
if (bg.wall !== '#F3E5CF' || bg.floor !== '#C89B6D' || bg.horizonY !== 1560) {
  throw new Error(
    `check_interiors_roundtrip: room background values drifted: ${JSON.stringify(bg)}`,
  );
}
console.log('interiors: the-visit validates + round-trips exactly; room background survives as a room');

// --- regression: homecoming (wall-less block) stays horizon ---
const homecoming = compileOrFail(propsFixture.script.text, 'homecoming (regression)');
validateOrFail(homecoming, 'homecoming (regression)');
const homeAgain = roundTripOrFail(homecoming, 'homecoming (regression)');
if (homeAgain.scene.background.kind !== 'horizon') {
  throw new Error(
    `check_interiors_roundtrip: homecoming background kind ${JSON.stringify(homeAgain.scene.background.kind)} != 'horizon' — a room leaked into a wall-free story`,
  );
}
console.log('interiors: regression OK — wall-less homecoming round-trips as a horizon scene');
