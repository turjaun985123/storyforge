// storyforge / character-builder — SVG frame export CLI (Batch 16, SPEC-RENDER).
// UNVERIFIED — CI pending
//
// Usage:
//   node scripts/export_frames.mjs <story.story> <outDir> [fps]
//
// Compiles a .story script with the TS DSL compiler (built
// output, same createRequire pattern as scripts/compile_story.mjs)
// and renders it to a directory of deterministic SVG frames with
// the TS SVG renderer (.build/render/svg.js, SPEC-RENDER):
//
//   frame-0000.svg, frame-0001.svg, ...   one per grid time
//   manifest.json                         { story, duration, fps,
//                                           frames: [{ file, t }] }
//
// The frame grid is t = i / fps for i = 0, 1, 2, ... while
// t < duration, PLUS a final frame at exactly t = duration when
// the grid does not already land on it (SPEC-RENDER). fps
// defaults to 8 and must be an integer in 1..30.
//
// Compilation is all-errors-collected, never fail-fast, and
// yields no partial StorySpec: on any error diagnostic the CLI
// prints every diagnostic to stderr (same format as
// compile_story.mjs) and exits 1 before creating outDir or
// writing anything. Usage errors, an out-of-range fps, file-read
// failures, and a missing/mis-shaped renderer export are likewise
// reported on stderr with exit 1.

import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

// --- Arguments + fps validation ---

const args = process.argv.slice(2);
if (args.length !== 2 && args.length !== 3) {
  fail('usage: node scripts/export_frames.mjs <story.story> <outDir> [fps]');
}
const [scriptPath, outDir] = args;

let fps = 8;
if (args.length === 3) {
  const raw = args[2];
  fps = Number(raw);
  if (raw.trim() === '' || !Number.isInteger(fps) || fps < 1 || fps > 30) {
    fail(
      `export_frames: fps must be an integer between 1 and 30 (got '${raw}')`,
    );
  }
}

// --- Read the script ---

let source;
try {
  source = readFileSync(scriptPath, 'utf8');
} catch (err) {
  fail(`${scriptPath}: error: cannot read file: ${err.message}`);
}

// --- Compile (same probing + result-shape handling as compile_story.mjs) ---

let compilerMod;
try {
  compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
} catch (err) {
  fail(`export_frames: cannot load .build/dsl/compiler.js: ${err.message}`);
}
const compileFn = ['compileStory', 'compile', 'compileDsl', 'compileScript']
  .map((name) => compilerMod[name])
  .find((fn) => typeof fn === 'function');
if (typeof compileFn !== 'function') {
  fail(
    'export_frames: .build/dsl/compiler.js exports none of ' +
      'compileStory / compile / compileDsl / compileScript',
  );
}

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
    fail('export_frames: compiler returned an unrecognised result shape');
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

if (typeof story.duration !== 'number' || !Number.isFinite(story.duration) || story.duration <= 0) {
  fail(
    `${scriptPath}: error: compiled story has no positive finite duration ` +
      `(got ${story.duration})`,
  );
}

// --- Load the TS SVG renderer (fail loud on naming drift) ---

let renderMod;
try {
  renderMod = require(join(root, '.build', 'render', 'svg.js'));
} catch (err) {
  fail(`export_frames: cannot load .build/render/svg.js: ${err.message}`);
}
const renderFn = [
  'renderFrameSvg',
  'renderFrame',
  'renderSvg',
  'renderFrameSVG',
]
  .flatMap((name) => [renderMod[name], renderMod.default?.[name], renderMod.default])
  .find((fn) => typeof fn === 'function');
if (typeof renderFn !== 'function') {
  fail(
    'export_frames: .build/render/svg.js exports none of ' +
      'renderFrameSvg / renderFrame / renderSvg / renderFrameSVG',
  );
}

// --- Frame grid: t = i/fps while t < duration, plus t = duration ---

const times = [];
for (let i = 0; ; i += 1) {
  const t = i / fps;
  if (!(t < story.duration)) break;
  times.push(t);
}
if (times.length === 0 || times[times.length - 1] !== story.duration) {
  times.push(story.duration);
}

// --- Write the frames + manifest ---

try {
  mkdirSync(outDir, { recursive: true });
} catch (err) {
  fail(`export_frames: cannot create output directory ${outDir}: ${err.message}`);
}

const frames = times.map((t, index) => {
  const file = `frame-${String(index).padStart(4, '0')}.svg`;
  let svg;
  try {
    svg = renderFn(story, t);
  } catch (err) {
    fail(`export_frames: renderer threw at t=${t}: ${err.message}`);
  }
  if (typeof svg !== 'string') {
    fail(`export_frames: renderer returned a non-string frame at t=${t}`);
  }
  try {
    writeFileSync(join(outDir, file), svg, 'utf8');
  } catch (err) {
    fail(`export_frames: cannot write ${join(outDir, file)}: ${err.message}`);
  }
  return { file, t };
});

const manifest = {
  story: story.name,
  duration: story.duration,
  fps,
  frames,
};
try {
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
} catch (err) {
  fail(`export_frames: cannot write ${join(outDir, 'manifest.json')}: ${err.message}`);
}

process.stdout.write(
  `export_frames: wrote ${frames.length} frame(s) for story '${story.name}' ` +
    `(duration ${story.duration}, fps ${fps}) to ${outDir}\n`,
);
