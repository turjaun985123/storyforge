// storyforge / character-builder — TS expression sampling dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_expressions.mjs
//
// Implements the TS half of the PARITY-EXPRESSIONS section 4
// sampling gate: compiles tests/fixtures/expressions-golden.json's
// canonical script with the TS DSL compiler (.build/dsl/compiler.js)
// and samples the compiled story with story/sample's sampleStory at
// the fixture's pinned times, writing JSON to stdout:
//
//   { samples: [{ t, faces: { <member-id>: <FaceSpec>, ... } }, ...] }
//
// Each member's face is the sampled frame's own value: the placed
// member's `character.head.face` — the face the story sampler
// resolved by the STEP law (SPEC-EXPRESSIONS: the latest keyframe
// at or before t carrying `face`, else the scene character's own
// head face) and placed exactly where the render list / SVG read
// it. The dumper derives nothing itself. Compilation must succeed
// with no error diagnostics; anything else exits non-zero (the
// section 3 compile gate proper lives in
// scripts/compare_expressions.py over the dump_dsl outputs; this
// dumper only feeds section 4).
//
// The Rust half is rust/bin/dump_expressions.rs (same shape).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const fixture = JSON.parse(
  readFileSync(join(root, 'tests', 'fixtures', 'expressions-golden.json'), 'utf8'),
);

const compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
const sampleMod = require(join(root, '.build', 'story', 'sample.js'));
for (const [mod, names] of [
  [compilerMod, ['compile']],
  [sampleMod, ['sampleStory']],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_expressions: '${name}' not exported by its module`);
    }
  }
}

const result = compilerMod.compile(fixture.script.text);
const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
if (errors.length > 0 || !result.story) {
  process.stderr.write(
    `dump_expressions: canonical expressions script failed to compile: ${JSON.stringify(result.diagnostics)}\n`,
  );
  process.exit(1);
}

const samples = fixture.sampling.map((row) => {
  const frame = sampleMod.sampleStory(result.story, row.t);
  const faces = {};
  for (const member of frame.cast) {
    faces[member.id] = member.character.head.face;
  }
  return { t: row.t, faces };
});

process.stdout.write(`${JSON.stringify({ samples })}\n`);
