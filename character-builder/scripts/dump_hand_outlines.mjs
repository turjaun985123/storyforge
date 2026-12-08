// storyforge / character-builder — TS hand outline + centre/tip dumper (CI harness).
// UNVERIFIED — CI pending
//
// Runs the compiled TS hand geometry modules (see tsconfig.build.json,
// output in .build/) for the 6 golden fixture inputs and writes
// {type, centre, tip, points:[{x,y} x48]} JSON to stdout, in the shape
// the hand parity comparator (scripts/compare_hands.py) expects.
// Fixture inputs are read VERBATIM from tests/fixtures/hand-golden.json
// (INTEGRATION-HANDS open item 2: fixture fill differs from the registry
// default — never re-derive inputs here).
//
// centre comes from the module's own centre law (parts/hand/anchors.js
// handCentreLocal: (0, size * 0.72)). tip is the outline-derived tip,
// outline point 12 (PARITY-HANDS.md section 3 + INTEGRATION-HANDS open
// item 1: anchors.ts's arm-space tip has no intrinsic type factor, so
// the gate must NOT use it for type-factored types).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const SAMPLERS = {
  round: ['parts/hand/round.js', 'sampleRoundHandOutline'],
  oval: ['parts/hand/oval.js', 'sampleOvalHandOutline'],
  mitten: ['parts/hand/mitten.js', 'sampleHandOutline'],
  'soft-square': ['parts/hand/softSquare.js', 'sampleHandOutline'],
  'kid-round': ['parts/hand/kidRound.js', 'sampleKidRoundOutline'],
  long: ['parts/hand/long.js', 'sampleLongOutline'],
};

const golden = JSON.parse(
  readFileSync(join(root, 'tests/fixtures/hand-golden.json'), 'utf8'),
);

const anchorsMod = require(join(root, '.build', 'parts/hand/anchors.js'));
if (typeof anchorsMod.handCentreLocal !== 'function') {
  throw new Error('dump_hand_outlines: handCentreLocal not exported by parts/hand/anchors.js');
}

const out = [];
for (const fixture of golden.fixtures) {
  const entry = SAMPLERS[fixture.type];
  if (!entry) {
    throw new Error(`dump_hand_outlines: no TS sampler registered for '${fixture.type}'`);
  }
  const mod = require(join(root, '.build', entry[0]));
  const sample = mod[entry[1]];
  if (typeof sample !== 'function') {
    throw new Error(`dump_hand_outlines: '${entry[1]}' not exported by ${entry[0]}`);
  }
  const points = sample(fixture.input, 48);
  const centre = anchorsMod.handCentreLocal(fixture.input);
  const tip = points[12];
  out.push({ type: fixture.type, centre, tip, points });
}
process.stdout.write(JSON.stringify(out));
