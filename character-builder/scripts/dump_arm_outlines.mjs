// storyforge / character-builder — TS arm outline + joint dumper (CI harness).
// UNVERIFIED — CI pending
//
// Runs the compiled TS arm geometry modules (see tsconfig.build.json,
// output in .build/) for the 12 golden fixture inputs (6 types x poses
// A/B) and writes {type, pose, joints, points:[{x,y} x66]} JSON to
// stdout, in the shape the arm parity comparator (scripts/compare_arms.py)
// expects. Fixture inputs are read from tests/fixtures/arm-golden.json —
// never re-derived here. Samplers consume the fixture input fields
// directly (EFFECTIVE values, INTEGRATION-ARMS ruling 1); joints come
// from parts/arm/joints.js computeArmJoints (the canonical FK core).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const SAMPLERS = {
  slim: ['parts/arm/slim.js', 'sampleSlimArmOutline'],
  regular: ['parts/arm/regular.js', 'sampleRegularArmOutline'],
  long: ['parts/arm/long.js', 'sampleLongArmOutline'],
  muscular: ['parts/arm/muscular.js', 'sampleMuscularArmOutline'],
  kid: ['parts/arm/kid.js', 'sampleKidOutline'],
  'elder-thin': ['parts/arm/elderThin.js', 'sampleElderThinOutline'],
};

const golden = JSON.parse(
  readFileSync(join(root, 'tests/fixtures/arm-golden.json'), 'utf8'),
);

const jointsMod = require(join(root, '.build', 'parts/arm/joints.js'));
if (typeof jointsMod.computeArmJoints !== 'function') {
  throw new Error('dump_arm_outlines: computeArmJoints not exported by parts/arm/joints.js');
}

const out = [];
for (const fixture of golden.fixtures) {
  const entry = SAMPLERS[fixture.type];
  if (!entry) {
    throw new Error(`dump_arm_outlines: no TS sampler registered for '${fixture.type}'`);
  }
  const mod = require(join(root, '.build', entry[0]));
  const sample = mod[entry[1]];
  if (typeof sample !== 'function') {
    throw new Error(`dump_arm_outlines: '${entry[1]}' not exported by ${entry[0]}`);
  }
  const points = sample(fixture.input, 64);
  const joints = jointsMod.computeArmJoints(fixture.input);
  out.push({ type: fixture.type, pose: fixture.pose, joints, points });
}
process.stdout.write(JSON.stringify(out));
