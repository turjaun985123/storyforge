// storyforge / character-builder — WEATHER round-trip + validation gate (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/check_weather_roundtrip.mjs
//
// Implements the PARITY-WEATHER section 3 duties the byte
// comparator cannot express:
//
//   * the compiled the-storm and snow-day stories pass
//     validateStory with zero ERROR issues;
//   * their serialize -> deserialize round-trips (storyToJSON ->
//     storyFromJSON) reproduce them EXACTLY under the canonical
//     comparison, `weather` and `fade` included — the-storm's
//     park scene carries weather "rain", its home scene carries
//     none, the t=6 cut carries fade 1.2 and the t=0 entry none;
//     snow-day's yard carries weather "snow" and the story has
//     no scenes list;
//   * a PRE-WEATHER story's round-trip stays weather-free and
//     fade-free: the Batch-20 scenes-golden expectedStory (the
//     outing — two scenes, one hard cut) round-trips exactly and
//     its serialized text mentions neither field (no synthesized
//     `weather: null` / `fade: null`).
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
  readFileSync(join(root, 'tests', 'fixtures', 'weather-golden.json'), 'utf8'),
);
const scenesFixture = JSON.parse(
  readFileSync(join(root, 'tests', 'fixtures', 'scenes-golden.json'), 'utf8'),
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
      throw new Error(`check_weather_roundtrip: '${name}' not exported by its module`);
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

function compileOrFail(text, label) {
  const result = compilerMod.compile(text);
  const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
  if (errors.length > 0 || !result.story) {
    fail(`${label} failed to compile: ${JSON.stringify(result.diagnostics)}`);
    return null;
  }
  return result.story;
}

function validateAndRoundTrip(story, label) {
  const issues = validateMod.validateStory(story).filter((i) => i.severity === 'error');
  if (issues.length > 0) {
    fail(`${label} fails validateStory: ${JSON.stringify(issues)}`);
  }
  const text = serializeMod.storyToJSON(story);
  const back = serializeMod.storyFromJSON(text);
  if (canon(back) !== canon(story)) {
    fail(`${label} serialize -> deserialize round-trip does not reproduce the story exactly`);
  }
  return { text, back };
}

// --- the-storm: weather + fade survive the round-trip ------------
const storm = compileOrFail(fixture.script.text, 'the-storm');
if (storm) {
  const { text, back } = validateAndRoundTrip(storm, 'the-storm');
  if (!text.includes('"weather": "rain"')) {
    fail('serializing the-storm does not mention "weather": "rain" — the park scene lost its weather');
  }
  if (back.scene.weather !== 'rain') {
    fail(`round-tripped park scene weather is ${JSON.stringify(back.scene.weather)}, expected "rain"`);
  }
  const cuts = back.scenes ?? [];
  const home = cuts.find((c) => c.t === 6);
  const opening = cuts.find((c) => c.t === 0);
  if (!home || home.fade !== 1.2) {
    fail(`round-tripped t=6 cut fade is ${home && JSON.stringify(home.fade)}, expected 1.2`);
  }
  if (!opening || 'fade' in opening) {
    fail('round-tripped t=0 cut entry carries a fade — the opening entry never does');
  }
  if (home && 'weather' in home.scene) {
    fail('round-tripped home scene carries a weather field — absence must stay absent');
  }
}

// --- snow-day: snow survives; single scene stays single ---------
const snow = compileOrFail(fixture.snowDay.script.text, 'snow-day');
if (snow) {
  const { back } = validateAndRoundTrip(snow, 'snow-day');
  if (back.scene.weather !== 'snow') {
    fail(`round-tripped yard scene weather is ${JSON.stringify(back.scene.weather)}, expected "snow"`);
  }
  if ('scenes' in back) {
    fail('round-tripped snow-day gained a scenes list — a single-scene story keeps the field absent');
  }
}

// --- pre-weather story: round-trip stays weather/fade-free ------
const preWeather = scenesFixture.expectedStory;
const preText = serializeMod.storyToJSON(preWeather);
if (preText.includes('"weather"')) {
  fail('serializing the pre-weather outing story mentions "weather" — a field was synthesized');
}
if (preText.includes('"fade"')) {
  fail('serializing the pre-weather outing story mentions "fade" — a field was synthesized');
}
const preBack = serializeMod.storyFromJSON(preText);
if (canon(preBack) !== canon(preWeather)) {
  fail('the-outing (pre-weather) round-trip does not reproduce the story exactly');
}

if (failures.length > 0) {
  process.stderr.write(`WEATHER ROUND-TRIP FAILURES:\n${failures.map((f) => `  - ${f}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write('weather round-trip OK — the-storm + snow-day validate + round-trip with weather/fade intact; the-outing round-trips weather-free and fade-free\n');
