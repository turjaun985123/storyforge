// storyforge / character-builder — TS foot outline dumper (CI harness).
// UNVERIFIED — CI pending
//
// Runs the compiled TS foot geometry modules (see tsconfig.build.json,
// output in .build/) for the 6 golden fixture inputs (one per foot type
// at its registry default spec) and writes
// {type, soleY, clampedIndices, points:[{x,y} x48]} JSON to stdout, in
// the shape the foot parity comparator (scripts/compare_feet.py)
// expects. Fixture inputs are read from tests/fixtures/foot-golden.json
// — never re-derived here. Samplers consume the fixture input fields
// directly (EFFECTIVE values, SPEC-FEET.md).
//
// soleY = height - ANKLE_DROP (4), per the foot types module. The
// clamped index set is derived from the produced points: a point is
// clamped iff its y equals soleY exactly (the sole clamp assigns the
// soleY constant itself, PARITY-FEET.md section 4).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const SAMPLERS = {
  'round-toe': ['parts/foot/roundToe.js', 'sampleRoundToeOutline'],
  shoe: ['parts/foot/shoe.js', 'sampleShoeOutline'],
  sneaker: ['parts/foot/sneaker.js', 'sampleSneakerFootOutline'],
  boot: ['parts/foot/boot.js', 'sampleBootFootOutline'],
  'kid-shoe': ['parts/foot/kidShoe.js', 'sampleKidShoeOutline'],
  sandal: ['parts/foot/sandal.js', 'sampleSandalOutline'],
};

const golden = JSON.parse(
  readFileSync(join(root, 'tests/fixtures/foot-golden.json'), 'utf8'),
);

const typesMod = require(join(root, '.build', 'parts/foot/types.js'));
if (typeof typesMod.soleY !== 'function') {
  throw new Error('dump_foot_outlines: soleY not exported by parts/foot/types.js');
}

const out = [];
for (const fixture of golden.fixtures) {
  const entry = SAMPLERS[fixture.type];
  if (!entry) {
    throw new Error(`dump_foot_outlines: no TS sampler registered for '${fixture.type}'`);
  }
  const mod = require(join(root, '.build', entry[0]));
  const sample = mod[entry[1]];
  if (typeof sample !== 'function') {
    throw new Error(`dump_foot_outlines: '${entry[1]}' not exported by ${entry[0]}`);
  }
  const points = sample(fixture.input, 48);
  const soleY = typesMod.soleY(fixture.input);
  const clampedIndices = [];
  points.forEach((p, i) => {
    if (p.y === soleY) clampedIndices.push(i);
  });
  out.push({ type: fixture.type, soleY, clampedIndices, points });
}
process.stdout.write(JSON.stringify(out));
