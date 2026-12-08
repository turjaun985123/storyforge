// storyforge / character-builder — TS face dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_face.mjs
//
// Implements the TS half of the SPEC-FACES.md surface-4 face dump
// gate: for each of the 6 character presets at REST, builds the
// preset spec (character/presets' buildPresetSpec), assembles it
// (character/assemble's assembleCharacter at REST_POSE), flattens it
// with character/renderList's buildRenderList, and writes the FACE
// entries of the render list to stdout as JSON:
//
//   [{ preset, face: [{ name, fill, outline: [{x, y}, ...] }, ...] }, ...]
//
// Face entries are the render-list entries SPEC-FACES adds
// immediately after the head outline, named 'face.browLeft',
// 'face.browRight', 'face.eyeLeft', 'face.eyeRight', 'face.mouth'
// (brows absent when the head spec's brow style is 'none'). They are
// selected by that 'face.' name prefix — the entry's `name` when it
// carries one, else its `partId` — and emitted in render-list order.
// Outline points are body-space, pinned to 6 decimals by the
// canonical fixture law (round(v * 1e6) / 1e6), the same pin the SVG
// renderer's fmt() applies, so a dumped point and its SVG twin spell
// identically.
//
// The presets and their part combinations are read from the presets
// registry itself (listPresetIds / getPresetDescriptor) — never
// re-derived here. A preset that yields NO face entries fails loud:
// every head carries at least eyes and a mouth, so an empty face
// list means the render list's face surface has not landed or has
// regressed, and a silent empty dump would mask exactly that.

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const presetsMod = require(join(root, '.build', 'character', 'presets.js'));
const assembleMod = require(join(root, '.build', 'character', 'assemble.js'));
const renderListMod = require(join(root, '.build', 'character', 'renderList.js'));
for (const [mod, names, label] of [
  [presetsMod, ['listPresetIds', 'getPresetDescriptor', 'buildPresetSpec'], 'character/presets.js'],
  [assembleMod, ['assembleCharacter'], 'character/assemble.js'],
  [renderListMod, ['buildRenderList'], 'character/renderList.js'],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_face: '${name}' not exported by ${label}`);
    }
  }
}

/** Pin one coordinate to 6 decimals (canonical fixture law). */
function pin(value) {
  return Math.round(value * 1e6) / 1e6;
}

/** The identifying name of a render-list entry: `name` when carried, else `partId`. */
function entryName(entry) {
  return entry.name ?? entry.partId;
}

const out = [];
for (const presetId of presetsMod.listPresetIds()) {
  const descriptor = presetsMod.getPresetDescriptor(presetId);
  const spec = presetsMod.buildPresetSpec(presetId, descriptor.parts);
  const rig = assembleMod.assembleCharacter(spec, assembleMod.REST_POSE);
  const renderList = renderListMod.buildRenderList(rig, spec);

  const face = [];
  for (const entry of renderList) {
    const name = entryName(entry);
    if (typeof name !== 'string' || !name.startsWith('face.')) continue;
    face.push({
      name,
      fill: entry.fill,
      outline: entry.outline.map((p) => ({ x: pin(p.x), y: pin(p.y) })),
    });
  }
  if (face.length === 0) {
    throw new Error(
      `dump_face: preset '${presetId}' produced no face entries — ` +
        'the render list face surface (SPEC-FACES) is missing or regressed',
    );
  }
  out.push({ preset: presetId, face });
}
process.stdout.write(JSON.stringify(out));
