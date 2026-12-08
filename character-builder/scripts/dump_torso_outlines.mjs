// storyforge / character-builder — TS torso outline + anchor dumper (CI harness).
// UNVERIFIED — CI pending
//
// Runs the compiled TS torso geometry modules (see tsconfig.build.json,
// output in .build/) for the 6 default fixture inputs and writes
// {type, points:[{x,y} x64], anchors:{...9 key points}} JSON to stdout,
// in the shape the torso parity comparator (scripts/compare_torso.py)
// expects. Fixture inputs are read from tests/fixtures/torso-golden.json
// — never re-derived here. Anchors come from parts/torso/anchors.js
// computeTorsoAnchors(spec) with NO outline argument (pure spine+profile
// math — the single source of truth the anchor gate checks).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const SAMPLERS = {
  slim: ['parts/torso/slim.js', 'sampleSlimTorsoOutline'],
  regular: ['parts/torso/regular.js', 'sampleRegularTorsoOutline'],
  broad: ['parts/torso/broad.js', 'sampleBroadOutline'],
  'round-belly': ['parts/torso/roundBelly.js', 'sampleRoundBellyOutline'],
  athletic: ['parts/torso/athletic.js', 'sampleAthleticOutline'],
  kid: ['parts/torso/kid.js', 'sampleKidOutline'],
};

const golden = JSON.parse(
  readFileSync(join(root, 'tests/fixtures/torso-golden.json'), 'utf8'),
);

const anchorsMod = require(join(root, '.build', 'parts/torso/anchors.js'));
if (typeof anchorsMod.computeTorsoAnchors !== 'function') {
  throw new Error('dump_torso_outlines: computeTorsoAnchors not exported by parts/torso/anchors.js');
}

const out = [];
for (const fixture of golden.fixtures) {
  const entry = SAMPLERS[fixture.type];
  if (!entry) {
    throw new Error(`dump_torso_outlines: no TS sampler registered for '${fixture.type}'`);
  }
  const mod = require(join(root, '.build', entry[0]));
  const sample = mod[entry[1]];
  if (typeof sample !== 'function') {
    throw new Error(`dump_torso_outlines: '${entry[1]}' not exported by ${entry[0]}`);
  }
  const points = sample(fixture.input, 64);
  const anchors = anchorsMod.computeTorsoAnchors(fixture.input);
  out.push({ type: fixture.type, points, anchors });
}
process.stdout.write(JSON.stringify(out));
