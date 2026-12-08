// storyforge / character-builder — TS held-prop sampling + render-list dumper (CI harness).
// UNVERIFIED — CI pending
//
// Usage: node scripts/dump_held.mjs <story-file> <times-file> <regression-file>
//
// Implements the TS half of the PARITY-HELD gates (sections 4
// and 5): compiles <story-file> (the-gift) with the TS DSL
// compiler (.build/dsl/compiler.js) and writes JSON to stdout:
//
//   { samples: [{ t, members: { <id>: { holdPresent, hold, x } } }],
//     renderList: { "<t>": { <id>: { sequence: [...], entry:
//        { name, kind, primitives } | null } } },
//     regression: { t: 3, members: { <id>: { holdPresent } } } }
//
// `samples` reads each member's state through story/interpolate's
// resolveTrack/sampleTrack seeded from the (single) scene's cast
// member — the model's own hold STEP law (presence iff a hold key
// exists at or before t; the value is the latest such key's,
// string or null). `renderList` is built at the two pinned
// render times (t = 2 and t = 6.5) from story/sample's
// sampleStory frame: each placed member's render list comes from
// character/renderList's buildRenderList over the rig assembled
// exactly as render/svg's castElements assembles it (same
// placedDrawOrder), and the held entry — character/renderList's
// buildHeldPropEntry, the renderer's own builder — is spliced
// into the identifier sequence immediately after the handRight
// part, where castElements emits it. `entry` is null when the
// member holds nothing at that time. `regression` compiles
// <regression-file> (the-wave, a pre-Batch-26 story) and samples
// it at t = 3 through the same track law: no member may report a
// hold field (PARITY-HELD section 4's regression probe).
//
// Compilation must succeed with no error diagnostics; anything
// else exits non-zero (the section 3 compile gate proper lives
// in scripts/compare_held.py over the dump_dsl outputs; this
// dumper only feeds sections 4 and 5).

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const [, , storyFile, timesFile, regressionFile] = process.argv;
if (!storyFile || !timesFile || !regressionFile) {
  process.stderr.write(
    'usage: node scripts/dump_held.mjs <story-file> <times-file> <regression-file>\n',
  );
  process.exit(1);
}

const times = readFileSync(timesFile, 'utf8')
  .split(/[,\s]+/)
  .filter((s) => s.length > 0)
  .map((s) => Number(s));

const compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
const interpolateMod = require(join(root, '.build', 'story', 'interpolate.js'));
const sampleMod = require(join(root, '.build', 'story', 'sample.js'));
const renderListMod = require(join(root, '.build', 'character', 'renderList.js'));
for (const [mod, names, label] of [
  [compilerMod, ['compile'], 'dsl/compiler.js'],
  [interpolateMod, ['resolveTrack', 'sampleTrack'], 'story/interpolate.js'],
  [sampleMod, ['sampleStory'], 'story/sample.js'],
  [renderListMod, ['buildRenderList', 'buildHeldPropEntry'], 'character/renderList.js'],
]) {
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_held: '${name}' not exported by ${label}`);
    }
  }
}

function compileOrExit(file, label) {
  const result = compilerMod.compile(readFileSync(file, 'utf8'));
  const errors = (result.diagnostics ?? []).filter((d) => d.severity === 'error');
  if (errors.length > 0 || !result.story) {
    process.stderr.write(
      `dump_held: ${label} failed to compile: ${JSON.stringify(result.diagnostics)}\n`,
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
    process.stderr.write(`dump_held: member '${memberId}' not in the scene cast\n`);
    process.exit(1);
  }
  const track = story.tracks.find((tr) => tr.memberId === memberId);
  if (!track) return { holdPresent: false, hold: null, x: seed.x };
  const state = interpolateMod.sampleTrack(
    interpolateMod.resolveTrack(track, seed),
    t,
    memberId,
  );
  return {
    holdPresent: state.hold !== undefined,
    hold: state.hold ?? null,
    x: state.x,
  };
}

const story = compileOrExit(storyFile, 'the-gift');
const memberIds = story.scene.cast.map((m) => m.id);

const samples = times.map((t) => {
  const members = {};
  for (const id of memberIds) members[id] = sampleMember(story, id, t);
  return { t, members };
});

// The placed draw order, spelled exactly as render/svg's
// placedDrawOrder builds it for castElements.
function placedDrawOrder(member) {
  const order = ['legLeft', 'legRight'];
  if (member.outlines.footLeft) order.push('footLeft');
  if (member.outlines.footRight) order.push('footRight');
  order.push('torso', 'armLeft', 'armRight', 'handLeft', 'handRight', 'head');
  return order;
}

const RENDER_TIMES = [2, 6.5];
const renderList = {};
for (const t of RENDER_TIMES) {
  const frame = sampleMod.sampleStory(story, t);
  const perMember = {};
  for (const member of frame.cast) {
    const rig = {
      name: member.character.name,
      outlines: member.outlines,
      joints: member.joints,
      groundY: member.groundY,
      height: member.bbox.maxY - member.bbox.minY,
      bbox: member.bbox,
      drawOrder: placedDrawOrder(member),
    };
    const parts = renderListMod.buildRenderList(rig, member.character);
    const sequence = parts.map((p) => (p.name !== undefined ? p.name : p.partId));
    const { hold } = sampleMember(story, member.id, t);
    let entry = null;
    if (typeof hold === 'string') {
      entry = renderListMod.buildHeldPropEntry(rig, member.character, hold);
      const handIdx = sequence.indexOf('handRight');
      if (handIdx < 0) {
        process.stderr.write(
          `dump_held: member '${member.id}' render list has no handRight part at t=${t}\n`,
        );
        process.exit(1);
      }
      sequence.splice(handIdx + 1, 0, entry.name);
    }
    perMember[member.id] = { sequence, entry };
  }
  renderList[String(t)] = perMember;
}

const regressionStory = compileOrExit(regressionFile, 'the-wave (regression)');
const regressionMembers = {};
for (const m of regressionStory.scene.cast) {
  const state = sampleMember(regressionStory, m.id, 3);
  regressionMembers[m.id] = { holdPresent: state.holdPresent };
}

process.stdout.write(
  `${JSON.stringify({ samples, renderList, regression: { t: 3, members: regressionMembers } })}\n`,
);
