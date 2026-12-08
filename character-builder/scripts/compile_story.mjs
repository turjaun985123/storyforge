// storyforge / character-builder — .story DSL compiler CLI.
// UNVERIFIED — CI pending
//
// Usage:
//   node scripts/compile_story.mjs <file.story>
//
// Reads a DSL script (SPEC-DSL.md), compiles it with the TS DSL
// compiler (built output, same createRequire pattern as
// scripts/dump_story.mjs), and prints the compiled StorySpec as
// canonical JSON (object keys sorted at every depth, 2-space
// indent) to stdout.
//
// Compilation is all-errors-collected, never fail-fast, and yields
// no partial StorySpec (SPEC-DSL.md): on any error diagnostic the
// CLI prints every diagnostic to stderr as
//   <file>:<line>:<col>: <severity>: <message>
// (line/col/severity omitted when a diagnostic does not carry
// them) and exits 1 without writing anything to stdout. Usage and
// file-read failures are reported the same way, also exit 1.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

const args = process.argv.slice(2);
if (args.length !== 1) {
  fail('usage: node scripts/compile_story.mjs <file.story>');
}
const scriptPath = args[0];

let source;
try {
  source = readFileSync(scriptPath, 'utf8');
} catch (err) {
  fail(`${scriptPath}: error: cannot read file: ${err.message}`);
}

// The compiler module is a sibling deliverable (src/dsl/compiler.ts,
// built to .build/dsl/compiler.js). Probe the candidate export
// names so a naming drift fails loudly here, not silently.
let compilerMod;
try {
  compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
} catch (err) {
  fail(`compile_story: cannot load .build/dsl/compiler.js: ${err.message}`);
}
const compileFn = ['compileStory', 'compile', 'compileDsl', 'compileScript']
  .map((name) => compilerMod[name])
  .find((fn) => typeof fn === 'function');
if (typeof compileFn !== 'function') {
  fail(
    'compile_story: .build/dsl/compiler.js exports none of ' +
      'compileStory / compile / compileDsl / compileScript',
  );
}

// The spec'd compiler collects ALL diagnostics and returns them
// (no throw, no partial story). Accept that result shape, a bare
// StorySpec return, or a thrown error carrying .diagnostics.
let story = null;
let diagnostics = [];
try {
  const result = compileFn(source, scriptPath);
  if (result && typeof result === 'object' && 'diagnostics' in result) {
    diagnostics = result.diagnostics ?? [];
    story = result.story ?? result.spec ?? null;
  } else if (result && typeof result === 'object' && 'scene' in result) {
    story = result;
  } else {
    fail('compile_story: compiler returned an unrecognised result shape');
  }
} catch (err) {
  if (err && Array.isArray(err.diagnostics)) {
    diagnostics = err.diagnostics;
    story = null;
  } else {
    fail(`${scriptPath}: error: compiler threw: ${err.message}`);
  }
}

function formatDiagnostic(d) {
  if (typeof d === 'string') return `${scriptPath}: error: ${d}`;
  const where =
    typeof d.line === 'number'
      ? `${scriptPath}:${d.line}${typeof d.column === 'number' ? `:${d.column}` : ''}`
      : scriptPath;
  const severity = d.severity ?? 'error';
  const code = d.code ? ` [${d.code}]` : '';
  const message = d.message ?? String(d);
  return `${where}: ${severity}${code}: ${message}`;
}

const errors = diagnostics.filter((d) => typeof d !== 'object' || d.severity !== 'warning');
for (const d of diagnostics) {
  process.stderr.write(`${formatDiagnostic(d)}\n`);
}
if (errors.length > 0 || !story) {
  if (errors.length === 0) {
    process.stderr.write(
      `${scriptPath}: error: compilation produced no story and no diagnostics\n`,
    );
  }
  process.exit(1);
}

// Canonical JSON: object keys sorted recursively, arrays kept in
// order, 2-space indent — the byte shape the TS and Rust compilers
// are compared on (SPEC-DSL.md).
function canonicalise(value) {
  if (Array.isArray(value)) return value.map(canonicalise);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) {
      if (value[key] !== undefined) out[key] = canonicalise(value[key]);
    }
    return out;
  }
  return value;
}

process.stdout.write(`${JSON.stringify(canonicalise(story), null, 2)}\n`);
