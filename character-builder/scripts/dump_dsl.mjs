// storyforge / character-builder — TS DSL dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_dsl.mjs <inputs-dir>
//
// Compiles every *.story file in <inputs-dir> (sorted by file name)
// with the TS DSL compiler (.build/dsl/compiler.js) and prints one
// JSON object to stdout:
//
//   { "<stem>": { "story": <StorySpec|null>,
//                 "diagnostics": [{ "line", "message", "severity", "code" }] },
//     ... }
//
// Each script is compiled TWICE and the two results must be
// byte-identical (JSON.stringify) — the determinism half of
// PARITY-DSL section 6 lives here; a mismatch exits non-zero.
// The comparator (scripts/compare_dsl.py) canonicalizes the story
// values before comparing them with the Rust dumper's output and
// tests/fixtures/dsl-golden.json.

import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const dir = process.argv[2];
if (!dir) {
  process.stderr.write('usage: node scripts/dump_dsl.mjs <inputs-dir>\n');
  process.exit(1);
}

const compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
if (typeof compilerMod.compile !== 'function') {
  process.stderr.write('dump_dsl: .build/dsl/compiler.js does not export compile()\n');
  process.exit(1);
}

const files = readdirSync(dir)
  .filter((f) => f.endsWith('.story'))
  .sort();

const out = {};
for (const file of files) {
  const source = readFileSync(join(dir, file), 'utf8');
  const first = compilerMod.compile(source);
  const second = compilerMod.compile(source);
  if (JSON.stringify(first) !== JSON.stringify(second)) {
    process.stderr.write(`dump_dsl: nondeterministic compile for ${file}\n`);
    process.exit(1);
  }
  out[file.replace(/\.story$/, '')] = {
    story: first.story ?? null,
    diagnostics: (first.diagnostics ?? []).map((d) => ({
      line: d.line,
      message: d.message,
      severity: d.severity,
      code: d.code,
    })),
  };
}

process.stdout.write(`${JSON.stringify(out)}\n`);
