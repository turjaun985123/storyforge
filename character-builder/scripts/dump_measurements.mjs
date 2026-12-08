// storyforge / character-builder — TS preset measurements dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_measurements.mjs
//
// Batch 22 item (g) (tests/PARITY-EPISODE.md section 8): the
// guide's preset width/height table must be MEASURED, not
// invented. This dumper assembles every built-in preset at REST
// through the canonical path (character/presets' buildPresetSpec
// over the live CHARACTER_PRESETS registry, then
// character/assemble's assembleCharacter) and writes JSON to
// stdout:
//
//   [{ preset, height, bbox: { minX, minY, maxX, maxY } }]
//
// `height` is the assembled rig's own height; the guide's width
// is bbox.maxX - bbox.minX (derived by the comparator, not here).
// The dumper derives nothing else.
//
// The Rust half is rust/bin/dump_measurements.rs (same shape);
// scripts/compare_measurements.py compares both and prints the
// guide table.

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const presetsMod = require(join(root, '.build', 'character/presets.js'));
const assembleMod = require(join(root, '.build', 'character/assemble.js'));
for (const [mod, names, label] of [
  [presetsMod, ['CHARACTER_PRESETS', 'buildPresetSpec'], 'character/presets.js'],
  [assembleMod, ['assembleCharacter', 'REST_POSE'], 'character/assemble.js'],
]) {
  for (const name of names) {
    if (mod[name] === undefined) {
      throw new Error(`dump_measurements: '${name}' not exported by ${label}`);
    }
  }
}

const out = [];
for (const [id, descriptor] of presetsMod.CHARACTER_PRESETS) {
  const spec = presetsMod.buildPresetSpec(id, descriptor.parts);
  const rig = assembleMod.assembleCharacter(spec, assembleMod.REST_POSE);
  out.push({ preset: id, height: rig.height, bbox: rig.bbox });
}
process.stdout.write(`${JSON.stringify(out)}\n`);
