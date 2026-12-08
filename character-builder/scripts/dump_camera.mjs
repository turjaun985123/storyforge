// storyforge / character-builder — TS camera sampling dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_camera.mjs
//
// Implements the TS half of the PARITY-CAMERA sections 4-5 gates:
// compiles tests/fixtures/camera-golden.json's canonical script
// with the TS DSL compiler (.build/dsl/compiler.js) and samples
// the compiled story's camera with story/camera's sampleCamera at
// the fixture's pinned times, writing JSON to stdout:
//
//   { samples: [{ t, camera: {x, y, zoom}, screen: {x, y} }, ...] }
//
// `screen` is the fixture's pinned stage joint (screenTransform
// .jointSource — the adult's handAnchorR from scene-golden) mapped
// through story/camera's stageToScreen with the SAMPLED camera —
// the model-layer transform itself, never re-derived here.
// Compilation must succeed with no error diagnostics; anything
// else exits non-zero (the section 3 compile gate proper lives in
// scripts/compare_camera.py over the dump_dsl outputs; this
// dumper only feeds sections 4-5).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const fixture = JSON.parse(
  readFileSync(join(root, 'tests', 'fixtures', 'camera-golden.json'), 'utf8'),
);

const compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
const cameraMod = require(join(root, '.build', 'story', 'camera.js'));
for (const [mod, names] of [
  [compilerMod, ['compile']],
  [cameraMod, ['sampleCamera', 'stageToScreen']],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_camera: '${name}' not exported by its module`);
    }
  }
}

const result = compilerMod.compile(fixture.script.text);
const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
if (errors.length > 0 || !result.story) {
  process.stderr.write(
    `dump_camera: canonical camera script failed to compile: ${JSON.stringify(result.diagnostics)}\n`,
  );
  process.exit(1);
}

// The pinned stage joint is the same for every check row (the
// camera story authors no member statements, so the adult holds
// the scene pose for the whole story).
const stage = fixture.screenTransform.checks[0].stage;

const samples = fixture.sampling.map((row) => {
  const camera = cameraMod.sampleCamera(result.story, row.t);
  const screen = cameraMod.stageToScreen(stage, camera);
  return { t: row.t, camera, screen };
});

process.stdout.write(`${JSON.stringify({ samples })}\n`);
