// storyforge / character-builder — TS poses-plus sampling dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_poses_plus.mjs
//
// Implements the TS half of the PARITY-POSES-PLUS section 5
// sampling gate: compiles tests/fixtures/poses-plus-golden.json's
// script (the-jump) with the TS DSL compiler (.build/dsl
// /compiler.js) and, at each of the fixture's pinned sample times,
// writes JSON to stdout:
//
//   { samples: [{ t, members: { <member-id>:
//       { pose, x, yOff, groundPointY }, ... } }, ...] }
//
// Per member, `pose` / `x` / `yOff` are the track sampler's own
// values (story/interpolate: resolveTrack + sampleTrack over the
// member's track and scene state — the FullMemberState the story
// sampler itself consumes), and `groundPointY` is the placed
// member's `groundY` in the story/sample frame — the stage y the
// member's ground point actually lands on (groundLineY + yOff by
// the placement law). The dumper derives nothing itself.
// Compilation must succeed with no error diagnostics; anything
// else exits non-zero (the section 4 compile gate proper lives in
// scripts/compare_poses_plus.py over the dump_dsl outputs; this
// dumper only feeds section 5).
//
// The Rust half is rust/bin/dump_poses_plus.rs (same shape).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const fixture = JSON.parse(
  readFileSync(join(root, 'tests', 'fixtures', 'poses-plus-golden.json'), 'utf8'),
);

const compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
const interpolateMod = require(join(root, '.build', 'story', 'interpolate.js'));
const sampleMod = require(join(root, '.build', 'story', 'sample.js'));
for (const [mod, names, label] of [
  [compilerMod, ['compile'], 'dsl/compiler.js'],
  [interpolateMod, ['resolveTrack', 'sampleTrack'], 'story/interpolate.js'],
  [sampleMod, ['sampleStory'], 'story/sample.js'],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_poses_plus: '${name}' not exported by ${label}`);
    }
  }
}

const result = compilerMod.compile(fixture.script.text);
const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
if (errors.length > 0 || !result.story) {
  process.stderr.write(
    `dump_poses_plus: the-jump script failed to compile: ${JSON.stringify(result.diagnostics)}\n`,
  );
  process.exit(1);
}
const story = result.story;

const samples = fixture.sampling.map((row) => {
  const frame = sampleMod.sampleStory(story, row.t);
  const members = {};
  for (const member of story.scene.cast) {
    const track = story.tracks.find((tr) => tr.memberId === member.id);
    let state;
    if (track) {
      state = interpolateMod.sampleTrack(
        interpolateMod.resolveTrack(track, member),
        row.t,
        member.id,
      );
    } else {
      state = { pose: undefined, x: member.x, yOff: 0 };
    }
    const placed = frame.cast.find((m) => m.id === member.id);
    if (!placed) {
      throw new Error(`dump_poses_plus: member '${member.id}' missing from sampled frame`);
    }
    members[member.id] = {
      pose: state.pose,
      x: state.x,
      yOff: state.yOff,
      groundPointY: placed.groundY,
    };
  }
  return { t: row.t, members };
});

process.stdout.write(`${JSON.stringify({ samples })}\n`);
