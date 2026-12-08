// storyforge / character-builder — TS outline dumper (CI harness).
// UNVERIFIED — CI pending
//
// Runs the compiled TS geometry modules (see tsconfig.build.json, output
// in .build/) for the 6 default fixture inputs and writes
// {type, points:[{x,y} x64]} JSON to stdout, in the shape the parity
// comparator (scripts/compare_outlines.py) expects. Fixture inputs are
// read from tests/fixtures/head-golden.json — never re-derived here.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const SAMPLERS = {
  round: ['parts/head/round.js', 'sampleRoundOutline'],
  'oval-tall': ['parts/head/ovalTall.js', 'sampleOvalTallOutline'],
  'wide-flat': ['parts/head/wideFlat.js', 'sampleWideFlatOutline'],
  'round-square': ['parts/head/roundSquare.js', 'sampleRoundSquareOutline'],
  pear: ['parts/head/pear.js', 'samplePearOutline'],
  long: ['parts/head/long.js', 'sampleLongOutline'],
};

const golden = JSON.parse(
  readFileSync(join(root, 'tests/fixtures/head-golden.json'), 'utf8'),
);

const out = [];
for (const fixture of golden.fixtures) {
  const entry = SAMPLERS[fixture.type];
  if (!entry) {
    throw new Error(`dump_outlines: no TS sampler registered for '${fixture.type}'`);
  }
  const mod = require(join(root, '.build', entry[0]));
  const sample = mod[entry[1]];
  if (typeof sample !== 'function') {
    throw new Error(`dump_outlines: '${entry[1]}' not exported by ${entry[0]}`);
  }
  const points = sample(fixture.input, 64);
  out.push({ type: fixture.type, points });
}
process.stdout.write(JSON.stringify(out));
