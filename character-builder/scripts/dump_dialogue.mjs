// storyforge / character-builder — TS dialogue sampling dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_dialogue.mjs
//
// Implements the TS half of the PARITY-DIALOGUE section 4 sampling
// gate: compiles tests/fixtures/dialogue-golden.json's canonical
// script with the TS DSL compiler (.build/dsl/compiler.js) and
// samples the compiled story with story/sample's sampleStory at
// the fixture's pinned times, writing JSON to stdout:
//
//   { samples: [{ t, dialogue: [<DialogueLine>, ...] }, ...] }
//
// The `dialogue` of each sample is sampleStory's own active-lines
// field (start <= t < start + duration, story order) — the model
// layer itself, never re-derived here. Compilation must succeed
// with no error diagnostics; anything else exits non-zero (the
// section 3 compile gate proper lives in scripts/compare_dialogue.py
// over the dump_dsl outputs; this dumper only feeds section 4).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const fixture = JSON.parse(
  readFileSync(join(root, 'tests', 'fixtures', 'dialogue-golden.json'), 'utf8'),
);

const compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
const sampleMod = require(join(root, '.build', 'story', 'sample.js'));
for (const [mod, names] of [
  [compilerMod, ['compile']],
  [sampleMod, ['sampleStory']],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_dialogue: '${name}' not exported by its module`);
    }
  }
}

const result = compilerMod.compile(fixture.script.text);
const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
if (errors.length > 0 || !result.story) {
  process.stderr.write(
    `dump_dialogue: canonical dialogue script failed to compile: ${JSON.stringify(result.diagnostics)}\n`,
  );
  process.exit(1);
}

const samples = fixture.sampling.map((row) => {
  const frame = sampleMod.sampleStory(result.story, row.t);
  return { t: row.t, dialogue: frame.dialogue ?? [] };
});

process.stdout.write(`${JSON.stringify({ samples })}\n`);
