// storyforge / character-builder — TS assembly dumper (CI harness).
// UNVERIFIED — CI pending
//
// Runs the compiled TS assembly module (see tsconfig.build.json, output
// in .build/) for the 2 golden fixture inputs (the regular-adult and
// kid presets at REST) and writes {preset, joints, headCentre, groundY,
// height, bbox, outlinePointCounts, firstPoints, drawOrder} JSON to
// stdout, in the shape the assembly parity comparator
// (scripts/compare_assembly.py) expects, per tests/PARITY-ASSEMBLY.md
// section 3. Fixture inputs are read from
// tests/fixtures/assembly-golden.json — never re-derived here. The
// fixture's `_`-prefixed keys are documentation notes (computed fields
// are NOT authored), so they are stripped before the spec is handed to
// assembleCharacter.
//
// headCentre is not part of AssembledCharacter; it is derived here as
// the midpoint of the assembled head outline's bounding box (the head
// outline is a rigid translation of the part-local outline, so the
// bbox midpoint is the placed head centre). The Rust dumper derives
// it the same way.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const PARTS = [
  'legLeft',
  'legRight',
  'footLeft',
  'footRight',
  'torso',
  'armLeft',
  'armRight',
  'handLeft',
  'handRight',
  'head',
];

const golden = JSON.parse(
  readFileSync(join(root, 'tests/fixtures/assembly-golden.json'), 'utf8'),
);

const assembleMod = require(join(root, '.build', 'character/assemble.js'));
if (typeof assembleMod.assembleCharacter !== 'function') {
  throw new Error('dump_assembly: assembleCharacter not exported by character/assemble.js');
}

/** Recursively drop `_`-prefixed documentation-note keys. */
function stripNotes(value) {
  if (Array.isArray(value)) {
    return value.map(stripNotes);
  }
  if (value !== null && typeof value === 'object') {
    const out = {};
    for (const [key, v] of Object.entries(value)) {
      if (key.startsWith('_')) continue;
      out[key] = stripNotes(v);
    }
    return out;
  }
  return value;
}

const out = [];
for (const fixture of golden.fixtures) {
  const spec = stripNotes(fixture.input.character);
  const rig = assembleMod.assembleCharacter(spec, fixture.input.pose);

  const outlinePointCounts = {};
  const firstPoints = {};
  for (const part of PARTS) {
    const outline = rig.outlines[part];
    if (!outline) continue;
    outlinePointCounts[part] = outline.length;
    firstPoints[part] = outline[0];
  }

  const head = rig.outlines.head;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of head) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const headCentre = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };

  out.push({
    preset: fixture.preset,
    joints: rig.joints,
    headCentre,
    groundY: rig.groundY,
    height: rig.height,
    bbox: rig.bbox,
    outlinePointCounts,
    firstPoints,
    drawOrder: rig.drawOrder,
  });
}
process.stdout.write(JSON.stringify(out));
