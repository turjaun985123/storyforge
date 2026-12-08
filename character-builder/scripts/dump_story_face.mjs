// storyforge / character-builder — TS story face dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage:
//   node scripts/dump_story_face.mjs <story-file> <member-id> <times>
//
//   <story-file>  a `.story` DSL script (compiled here with the TS
//                 DSL compiler, .build/dsl/compiler.js — the same
//                 probing + diagnostics handling as
//                 scripts/compile_story.mjs) OR a `.json` file
//                 holding an already-compiled StorySpec (the
//                 canonical compile output). The source kind is
//                 chosen by file extension.
//   <member-id>   the cast member whose face is dumped, e.g. 'kid'.
//   <times>       comma-separated sample times in seconds, e.g.
//                 '0,1.9,2,3,3.9,4,7'. Each time is sampled exactly
//                 as given (sampleStory clamps it into the story's
//                 [0, duration] itself); the emitted `t` is the
//                 requested time, not the clamped one.
//
// Implements the TS half of the SPEC-EXPRESSIONS.md face-geometry
// gate: for each requested time, the story is sampled with
// story/sample's sampleStory, the named member's PLACED rig is
// flattened with character/renderList's buildRenderList — fed the
// placed (stage-space) outlines and the member's resolved
// CharacterSpec, exactly as render/svg's castElements feeds it, so
// the dumped face entries are the very entries the SVG renderer
// paints — and the member's FACE entries are written to stdout:
//
//   { story: <story name>, member: <member-id>,
//     samples: [{ t, face: [{ name, fill,
//                             outline: [{x, y}, ...] }, ...] }, ...] }
//
// Face entries are the render-list entries SPEC-FACES adds
// immediately after the head outline, named 'face.browLeft',
// 'face.browRight', 'face.eyeLeft', 'face.eyeRight', 'face.mouth'
// (brows absent when the active face's brow style is 'none'). They
// are selected by that 'face.' name prefix — the entry's `name`
// when it carries one, else its `partId` — and emitted in
// render-list order. Because the sampled face is a STEP track
// (SPEC-EXPRESSIONS), the entries at a time reflect the face active
// at that time: e.g. for examples/v04/the-news.story, member 'kid'
// at t=3 carries the surprised face (surprised-o eyes, open-o
// mouth, raised brows) written by the `face surprised` key at t=2.
//
// SPACE NOTE: unlike scripts/dump_face.mjs (preset rigs, BODY
// space), these outline points are STAGE space — they come from
// the sampled frame's placed rig, so they are directly comparable
// with the pinned SVG frames (render-golden). Points are pinned to
// 6 decimals by the canonical fixture law (round(v * 1e6) / 1e6),
// the same pin the SVG renderer's fmt() applies, so a dumped point
// and its SVG twin spell identically.
//
// Fail-loud law: usage errors, an unreadable story file, DSL error
// diagnostics, a malformed times list, an unknown member id, or a
// sample yielding NO face entries (every head carries at least
// eyes and a mouth — an empty face list means the render list's
// face surface or the sampler's face track has not landed or has
// regressed) all print to stderr and exit 1, writing nothing to
// stdout.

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
if (args.length !== 3) {
  fail('usage: node scripts/dump_story_face.mjs <story-file> <member-id> <times>');
}
const [storyPath, memberId, timesArg] = args;

// --- Times list -------------------------------------------------------------
const times = timesArg.split(',').map((part) => {
  const trimmed = part.trim();
  const value = Number(trimmed);
  if (trimmed === '' || !Number.isFinite(value)) {
    fail(`dump_story_face: invalid sample time '${part}' in times list '${timesArg}'`);
  }
  return value;
});
if (times.length === 0) {
  fail('dump_story_face: times list is empty');
}

// --- Story source -----------------------------------------------------------
let source;
try {
  source = readFileSync(storyPath, 'utf8');
} catch (err) {
  fail(`${storyPath}: error: cannot read file: ${err.message}`);
}

const sampleMod = require(join(root, '.build', 'story', 'sample.js'));
const renderListMod = require(join(root, '.build', 'character', 'renderList.js'));
for (const [mod, names, label] of [
  [sampleMod, ['sampleStory'], 'story/sample.js'],
  [renderListMod, ['buildRenderList'], 'character/renderList.js'],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      fail(`dump_story_face: '${name}' not exported by ${label}`);
    }
  }
}

let story;
if (storyPath.endsWith('.json')) {
  try {
    story = JSON.parse(source);
  } catch (err) {
    fail(`${storyPath}: error: cannot parse compiled story JSON: ${err.message}`);
  }
  if (!story || typeof story !== 'object' || !('scene' in story)) {
    fail(`${storyPath}: error: JSON does not look like a compiled StorySpec (no 'scene')`);
  }
} else {
  // Compile the .story script with the TS DSL compiler, mirroring
  // scripts/compile_story.mjs: probe the candidate export names so
  // a naming drift fails loudly, collect ALL diagnostics, and yield
  // no partial story on any error.
  let compilerMod;
  try {
    compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
  } catch (err) {
    fail(`dump_story_face: cannot load .build/dsl/compiler.js: ${err.message}`);
  }
  const compileFn = ['compileStory', 'compile', 'compileDsl', 'compileScript']
    .map((name) => compilerMod[name])
    .find((fn) => typeof fn === 'function');
  if (typeof compileFn !== 'function') {
    fail(
      'dump_story_face: .build/dsl/compiler.js exports none of ' +
        'compileStory / compile / compileDsl / compileScript',
    );
  }
  let diagnostics = [];
  try {
    const result = compileFn(source, storyPath);
    if (result && typeof result === 'object' && 'diagnostics' in result) {
      diagnostics = result.diagnostics ?? [];
      story = result.story ?? result.spec ?? null;
    } else if (result && typeof result === 'object' && 'scene' in result) {
      story = result;
    } else {
      fail('dump_story_face: compiler returned an unrecognised result shape');
    }
  } catch (err) {
    if (err && Array.isArray(err.diagnostics)) {
      diagnostics = err.diagnostics;
      story = null;
    } else {
      fail(`${storyPath}: error: compiler threw: ${err.message}`);
    }
  }
  const errors = diagnostics.filter((d) => typeof d !== 'object' || d.severity !== 'warning');
  for (const d of diagnostics) {
    const where =
      typeof d === 'object' && typeof d.line === 'number'
        ? `${storyPath}:${d.line}${typeof d.column === 'number' ? `:${d.column}` : ''}`
        : storyPath;
    const severity = typeof d === 'object' ? (d.severity ?? 'error') : 'error';
    const code = typeof d === 'object' && d.code ? ` [${d.code}]` : '';
    const message = typeof d === 'object' ? (d.message ?? String(d)) : String(d);
    process.stderr.write(`${where}: ${severity}${code}: ${message}\n`);
  }
  if (errors.length > 0 || !story) {
    if (errors.length === 0) {
      process.stderr.write(
        `${storyPath}: error: compilation produced no story and no diagnostics\n`,
      );
    }
    process.exit(1);
  }
}

// --- Sampling ---------------------------------------------------------------

/** Pin one coordinate to 6 decimals (canonical fixture law). */
function pin(value) {
  return Math.round(value * 1e6) / 1e6;
}

/** The identifying name of a render-list entry: `name` when carried, else `partId`. */
function entryName(entry) {
  return entry.name ?? entry.partId;
}

/**
 * The canonical character draw order (character/assemble), rebuilt
 * from which outlines the placed rig actually has — the same
 * reconstruction render/svg's castElements performs before handing
 * the placed rig to buildRenderList.
 */
function placedDrawOrder(member) {
  const order = ['legLeft', 'legRight'];
  if (member.outlines.footLeft) order.push('footLeft');
  if (member.outlines.footRight) order.push('footRight');
  order.push('torso', 'armLeft', 'armRight', 'handLeft', 'handRight', 'head');
  return order;
}

/** The named member's face entries in one sampled frame, or a loud failure. */
function faceEntriesAt(t) {
  const frame = sampleMod.sampleStory(story, t);
  const member = frame.cast.find((m) => m.id === memberId);
  if (!member) {
    fail(
      `dump_story_face: member '${memberId}' not in sampled cast of story ` +
        `'${story.name}' (cast: ${frame.cast.map((m) => m.id).join(', ')})`,
    );
  }
  const rig = {
    name: member.character.name,
    outlines: member.outlines,
    joints: member.joints,
    groundY: member.groundY,
    height: member.bbox.maxY - member.bbox.minY,
    bbox: member.bbox,
    drawOrder: placedDrawOrder(member),
  };
  const renderList = renderListMod.buildRenderList(rig, member.character);
  const face = [];
  for (const entry of renderList) {
    const name = entryName(entry);
    if (typeof name !== 'string' || !name.startsWith('face.')) continue;
    face.push({
      name,
      fill: entry.fill,
      outline: entry.outline.map((p) => ({ x: pin(p.x), y: pin(p.y) })),
    });
  }
  if (face.length === 0) {
    fail(
      `dump_story_face: member '${memberId}' produced no face entries at t=${t} — ` +
        'the render list face surface (SPEC-FACES) is missing or regressed',
    );
  }
  return face;
}

const samples = times.map((t) => ({ t, face: faceEntriesAt(t) }));
process.stdout.write(JSON.stringify({ story: story.name, member: memberId, samples }));
