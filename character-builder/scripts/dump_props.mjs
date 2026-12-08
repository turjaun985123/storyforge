// storyforge / character-builder — TS props dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_props.mjs tests/fixtures/props-golden.json
//
// Emits one JSON object to stdout for scripts/compare_props.py
// (tests/PARITY-PROPS.md sections 3-5):
//
//   { "registry":   { "kindOrder": [...], "kinds": {id: descriptor} },
//     "placedProps": [ <dumpPlacedProp entry>, ... ],
//     "drawOrder":   [...],
//     "backProps":   [ <PlacedProp>, ... ],
//     "frontProps":  [ <PlacedProp>, ... ],
//     "compiledStory": <StorySpec|null>,
//     "roundTripEqual": <bool> }
//
// The registry and the placements come from the TS model itself
// (.build/props/*). The placements and the scene that gets
// assembled are read from the fixture's expectedStory — the
// fixture is the INPUT here; the comparator decides whether the
// model's outputs match the fixture's pinned outputs. The script
// text is also compiled with the TS DSL compiler and round-tripped
// through story serialize/deserialize (PARITY-PROPS section 4).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const fixturePath = process.argv[2];
if (!fixturePath) {
  process.stderr.write('usage: node scripts/dump_props.mjs <props-golden.json>\n');
  process.exit(1);
}
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'));
const scene = fixture.expectedStory.scene;

const registryMod = require(join(root, '.build', 'props', 'registry.js'));
const placeMod = require(join(root, '.build', 'props', 'place.js'));
const assembleMod = require(join(root, '.build', 'scene', 'assembleScene.js'));
const compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
const serializeMod = require(join(root, '.build', 'story', 'serialize.js'));

const rig = assembleMod.assembleScene(scene);
const compiled = compilerMod.compile(fixture.script.text);

// Canonical stringify (sorted keys, numbers pinned to 6 decimals —
// the comparator's law) so the round-trip check compares values,
// not key order.
function canonStr(v) {
  if (v === null || typeof v !== 'object') {
    if (typeof v === 'number') {
      const r = Math.round(v * 1e6) / 1e6;
      return Number.isInteger(r) ? String(r) : String(r);
    }
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) return `[${v.map(canonStr).join(',')}]`;
  const keys = Object.keys(v).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonStr(v[k])}`).join(',')}}`;
}

let roundTripEqual = false;
if (compiled.story) {
  const again = serializeMod.storyFromJSON(serializeMod.storyToJSON(compiled.story));
  roundTripEqual = canonStr(again) === canonStr(compiled.story);
}

// Batch 23 (PARITY-PROPS-PLUS section 3): the extension placements
// (kite1) are placed through the same transform and dumped under
// placedPropsPlus for the comparator.
const plusPlacements = (fixture.propsPlusExtension?.placedPropsPlus ?? []).map((e) => {
  const p = { id: e.id, kind: e.kind, x: e.x, y: e.y };
  if (e.scale !== undefined && e.scale !== null) p.scale = e.scale;
  if (e.layer !== undefined && e.layer !== null) p.layer = e.layer;
  return p;
});

const out = {
  registry: {
    kindOrder: registryMod.PROP_KIND_IDS,
    kinds: registryMod.PROP_REGISTRY,
  },
  placedProps: placeMod.dumpPlacedProps(scene.props ?? []),
  placedPropsPlus: placeMod.dumpPlacedProps(plusPlacements),
  drawOrder: rig.drawOrder,
  backProps: rig.backProps,
  frontProps: rig.frontProps,
  compiledStory: compiled.story ?? null,
  roundTripEqual,
};

process.stdout.write(`${JSON.stringify(out)}\n`);
