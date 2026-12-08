// storyforge / character-builder — TS camera-follow sampling dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_camera_follow.mjs
//
// Implements the TS half of the PARITY-CAMERA-FOLLOW section 4
// gate: compiles tests/fixtures/camera-follow-golden.json's
// canonical script with the TS DSL compiler (.build/dsl/compiler.js)
// and, at each of the fixture's pinned times, samples BOTH the
// story's camera (story/camera's sampleCamera — the function-
// evaluation follow law) and the followed member's x (the kid, via
// story/interpolate's resolveTrack/sampleTrack seeded from the
// active scene's cast member, exactly as dump_episode.mjs samples
// member state), writing JSON to stdout:
//
//   { samples: [{ t, camera: {x, y, zoom}, kidX }, ...] }
//
// The camera sampler consumes sampled members internally; the kidX
// reported here is sampled independently through the same track
// law so the comparator can pin the follow function's INPUT as
// well as its output. Compilation must succeed with no error
// diagnostics; anything else exits non-zero (the section 3 compile
// gate proper lives in scripts/compare_camera_follow.py over the
// dump_dsl outputs; this dumper only feeds section 4).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const fixture = JSON.parse(
  readFileSync(join(root, 'tests', 'fixtures', 'camera-follow-golden.json'), 'utf8'),
);

const compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
const cameraMod = require(join(root, '.build', 'story', 'camera.js'));
const sampleMod = require(join(root, '.build', 'story', 'sample.js'));
const interpolateMod = require(join(root, '.build', 'story', 'interpolate.js'));
for (const [mod, names] of [
  [compilerMod, ['compile']],
  [cameraMod, ['sampleCamera']],
  [sampleMod, ['activeSceneCutAt']],
  [interpolateMod, ['resolveTrack', 'sampleTrack']],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_camera_follow: '${name}' not exported by its module`);
    }
  }
}

const result = compilerMod.compile(fixture.script.text);
const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
if (errors.length > 0 || !result.story) {
  process.stderr.write(
    `dump_camera_follow: canonical camera-follow script failed to compile: ${JSON.stringify(result.diagnostics)}\n`,
  );
  process.exit(1);
}
const story = result.story;

const FOLLOWED = 'kid';
const track = story.tracks.find((tr) => tr.memberId === FOLLOWED);
if (!track) {
  process.stderr.write(`dump_camera_follow: compiled story has no track for '${FOLLOWED}'\n`);
  process.exit(1);
}

const samples = fixture.sampling.map((row) => {
  const t = row.t;
  const camera = cameraMod.sampleCamera(story, t);
  const activeMember = sampleMod
    .activeSceneCutAt(story, t)
    .scene.cast.find((m) => m.id === FOLLOWED);
  if (!activeMember) {
    process.stderr.write(`dump_camera_follow: '${FOLLOWED}' not in the active scene at t=${t}\n`);
    process.exit(1);
  }
  const state = interpolateMod.sampleTrack(
    interpolateMod.resolveTrack(track, activeMember),
    t,
    FOLLOWED,
  );
  return { t, camera, kidX: state.x };
});

process.stdout.write(`${JSON.stringify({ samples })}\n`);
