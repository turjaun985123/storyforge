// storyforge / character-builder — TS interiors sampling + placed-prop dumper (CI harness).
//
// Usage: node scripts/dump_interiors.mjs <story-file> <times-file>
//
// Implements the TS half of the PARITY-INTERIORS gates (sections 4
// and 5): compiles <story-file> (the-visit) with the TS DSL
// compiler (.build/dsl/compiler.js) and writes JSON to stdout:
//
//   { samples: [{ t, members: { <id>: { holdPresent, hold, x,
//        pose } } }],
//     placedProps: [ { id, kind, layer, primitives } ],
//     drawOrder: [...] }
//
// `samples` reads each member's state through story/interpolate's
// resolveTrack/sampleTrack seeded from the (single) scene's cast
// member — the model's own sampling law (hold is the Batch-26 STEP
// law: presence iff a hold key exists at or before t). A member
// with NO track (the elder) reports its seed x, holdPresent false,
// and pose null (its pose is scene state, not a sampled track
// value; the fixture pins no pose for it).
// `placedProps` is props/place's dumpPlacedProps over the compiled
// scene's placements — the same function the PROPS gate uses — and
// `drawOrder` is scene/assembleScene's rig order for the compiled
// scene (background, back props, cast, front props).
//
// Compilation must succeed with no error diagnostics; anything
// else exits non-zero (the section 3 compile gate proper lives in
// scripts/compare_interiors.py over the dump_dsl outputs; this
// dumper only feeds sections 4 and 5).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const [, , storyFile, timesFile] = process.argv;
if (!storyFile || !timesFile) {
  process.stderr.write(
    'usage: node scripts/dump_interiors.mjs <story-file> <times-file>\n',
  );
  process.exit(1);
}

const times = readFileSync(timesFile, 'utf8')
  .split(/[,\s]+/)
  .filter((s) => s.length > 0)
  .map((s) => Number(s));

const compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
const interpolateMod = require(join(root, '.build', 'story', 'interpolate.js'));
const placeMod = require(join(root, '.build', 'props', 'place.js'));
const assembleMod = require(join(root, '.build', 'scene', 'assembleScene.js'));
for (const [mod, names, label] of [
  [compilerMod, ['compile'], 'dsl/compiler.js'],
  [interpolateMod, ['resolveTrack', 'sampleTrack'], 'story/interpolate.js'],
  [placeMod, ['dumpPlacedProps'], 'props/place.js'],
  [assembleMod, ['assembleScene'], 'scene/assembleScene.js'],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_interiors: '${name}' not exported by ${label}`);
    }
  }
}

function compileOrExit(file, label) {
  const result = compilerMod.compile(readFileSync(file, 'utf8'));
  const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
  if (errors.length > 0 || !result.story) {
    process.stderr.write(
      `dump_interiors: ${label} failed to compile: ${JSON.stringify(result.diagnostics)}\n`,
    );
    process.exit(1);
  }
  return result.story;
}

// One member's sampled state through the model's track law,
// seeded from the story's (single) scene cast entry.
function sampleMember(story, memberId, t) {
  const seed = story.scene.cast.find((m) => m.id === memberId);
  if (!seed) {
    process.stderr.write(`dump_interiors: member '${memberId}' not in the scene cast\n`);
    process.exit(1);
  }
  const track = story.tracks.find((tr) => tr.memberId === memberId);
  if (!track) return { holdPresent: false, hold: null, x: seed.x, pose: null };
  const state = interpolateMod.sampleTrack(
    interpolateMod.resolveTrack(track, seed),
    t,
    memberId,
  );
  return {
    holdPresent: state.hold !== undefined,
    hold: state.hold ?? null,
    x: state.x,
    pose: state.pose,
  };
}

const story = compileOrExit(storyFile, 'the-visit');
const memberIds = story.scene.cast.map((m) => m.id);

const samples = times.map((t) => {
  const members = {};
  for (const id of memberIds) members[id] = sampleMember(story, id, t);
  return { t, members };
});

const placedProps = placeMod
  .dumpPlacedProps(story.scene.props ?? [])
  .map((p) => ({ id: p.id, kind: p.kind, layer: p.layer, primitives: p.primitives }));
const rig = assembleMod.assembleScene(story.scene);

process.stdout.write(
  `${JSON.stringify({ samples, placedProps, drawOrder: rig.drawOrder })}\n`,
);
