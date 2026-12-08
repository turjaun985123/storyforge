// storyforge / character-builder — TS leg outline + joint dumper (CI harness).
// UNVERIFIED — CI pending
//
// Runs the compiled TS leg geometry modules (see tsconfig.build.json,
// output in .build/) for the 12 golden fixture inputs (6 types x poses
// A/B) and writes {type, pose, joints, points:[{x,y} x66]} JSON to
// stdout, in the shape the leg parity comparator (scripts/compare_legs.py)
// expects. Fixture inputs are read from tests/fixtures/leg-golden.json —
// never re-derived here. Samplers consume the fixture input fields
// directly (EFFECTIVE values, SPEC-LEGS.md); joints come from
// parts/leg/joints.js computeLegJoints (the canonical FK core).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const SAMPLERS = {
  slim: ['parts/leg/slim.js', 'sampleSlimLegOutline'],
  regular: ['parts/leg/regular.js', 'sampleRegularLegOutline'],
  long: ['parts/leg/long.js', 'sampleLongLegOutline'],
  muscular: ['parts/leg/muscular.js', 'sampleMuscularLegOutline'],
  kid: ['parts/leg/kid.js', 'sampleKidOutline'],
  'elder-thin': ['parts/leg/elderThin.js', 'sampleElderThinOutline'],
};

const golden = JSON.parse(
  readFileSync(join(root, 'tests/fixtures/leg-golden.json'), 'utf8'),
);

const jointsMod = require(join(root, '.build', 'parts/leg/joints.js'));
if (typeof jointsMod.computeLegJoints !== 'function') {
  throw new Error('dump_leg_outlines: computeLegJoints not exported by parts/leg/joints.js');
}

const out = [];
for (const fixture of golden.fixtures) {
  const entry = SAMPLERS[fixture.type];
  if (!entry) {
    throw new Error(`dump_leg_outlines: no TS sampler registered for '${fixture.type}'`);
  }
  const mod = require(join(root, '.build', entry[0]));
  const sample = mod[entry[1]];
  if (typeof sample !== 'function') {
    throw new Error(`dump_leg_outlines: '${entry[1]}' not exported by ${entry[0]}`);
  }
  const points = sample(fixture.input, 64);
  const joints = jointsMod.computeLegJoints(fixture.input);
  out.push({ type: fixture.type, pose: fixture.pose, joints, points });
}
process.stdout.write(JSON.stringify(out));
