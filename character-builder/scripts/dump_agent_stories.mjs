// storyforge / character-builder — AGENT-TEST bundle producer (CI harness).
// UNVERIFIED — CI pending
//
// Usage:
//   node scripts/dump_agent_stories.mjs [--rust <dump_dsl-output.json>]
//                                       [--dir <agent-test-dir>]
//                                       > bundle.json
//
// Builds the bundle that scripts/compare_agent_stories.py verifies
// (the full contract is documented in that file's header; the
// producer's side of it is):
//
//   * For every *.story in <dir> (default examples/agent-test,
//     sorted by file name) the matching <stem>.assert.json is
//     REQUIRED — a missing assert file is a hard error here, not a
//     silent skip, because the gate counts declared checks.
//   * TS compilation uses .build/dsl/compiler.js compile(), run
//     TWICE per story with byte-identical results required (the
//     determinism law, same as scripts/dump_dsl.mjs).
//   * Rust compilation results are NOT produced here (this script
//     is TS-side). Pass --rust with the JSON output of
//     rust/bin/dump_dsl.rs run over the same directory; the entry
//     for each stem contributes rustCanonical + rustDiagnostics.
//     Without --rust, rustCanonical is null and the comparator
//     fails the story — by design: the gate requires both backends.
//   * Canonical strings are computed with the JS port of the
//     fixture canonicalJsonLaw below (sorted keys, no whitespace,
//     numbers pinned to 6 decimals, integers without a decimal
//     point). The comparator re-canonicalizes with its own Python
//     canon as a second check.
//   * Samples come from the model layer itself, exactly as
//     scripts/dump_story.mjs samples: per assertion check, the
//     member's state (x / pose) from story/interpolate's
//     resolveTrack + sampleTrack over the compiled story's track
//     (an untracked member resolves through an empty track, which
//     resolveTrack seeds from the member's scene state), and the
//     ground data from story/sample's sampleStory SceneRig —
//     placed groundY, the rig's groundLineY, the support ankle
//     (max of ankleL/ankleR y), and the drawn sole line (max y
//     over the foot outlines) when the member wears feet.
//   * libraryPoses embeds character/poses' getPose() for every
//     poseId named by a pose check in the story (hasPose is
//     verified first; an unknown poseId is a hard error here —
//     the assert file is broken, and CI should say so).

import { createRequire } from 'node:module';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const argv = process.argv.slice(2);
let rustPath = null;
let dir = join(root, 'examples', 'agent-test');
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--rust') rustPath = argv[(i += 1)];
  else if (argv[i] === '--dir') dir = argv[(i += 1)];
  else {
    process.stderr.write(`dump_agent_stories: unknown argument ${argv[i]}\n`);
    process.exit(1);
  }
}

function loadBuild(rel, names) {
  const mod = require(join(root, '.build', rel));
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`dump_agent_stories: '${name}' not exported by .build/${rel}`);
    }
  }
  return mod;
}

const compilerMod = loadBuild('dsl/compiler.js', ['compile']);
const sampleMod = loadBuild('story/sample.js', ['sampleStory']);
const interpolateMod = loadBuild('story/interpolate.js', ['resolveTrack', 'sampleTrack']);
const posesMod = loadBuild('character/poses.js', ['getPose', 'hasPose']);

const rustDump = rustPath ? JSON.parse(readFileSync(rustPath, 'utf8')) : null;

// JS port of the fixture canonicalJsonLaw (see compare_dsl.py):
// keys sorted, no whitespace, numbers pinned to 6 decimals first,
// integral values without a decimal point, shortest round-trip
// decimal otherwise. Non-finite numbers are a hard error.
function canon(value) {
  if (value === null) return 'null';
  if (value === true) return 'true';
  if (value === false) return 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('dump_agent_stories: non-finite number in compiler output');
    }
    const pinned = Math.round(value * 1e6) / 1e6;
    if (Number.isInteger(pinned)) return String(pinned);
    return String(pinned);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canon).join(',')}]`;
  if (typeof value === 'object') {
    const items = Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canon(value[k])}`);
    return `{${items.join(',')}}`;
  }
  throw new Error(`dump_agent_stories: uncanonicalizable value ${String(value)}`);
}

function mapDiagnostics(diags) {
  return (diags ?? []).map((d) => {
    const out = { line: d.line, message: d.message };
    if (d.severity !== undefined) out.severity = d.severity;
    if (d.code !== undefined) out.code = d.code;
    return out;
  });
}

function sampleCheck(story, check) {
  const member = story.scene.cast.find((m) => m.id === check.member);
  if (!member) {
    throw new Error(
      `dump_agent_stories: check names unknown member '${check.member}' in story '${story.name}'`,
    );
  }
  const track = story.tracks.find((tr) => tr.memberId === check.member)
    ?? { memberId: check.member, keys: [] };
  const resolved = interpolateMod.resolveTrack(track, member);
  const state = interpolateMod.sampleTrack(resolved, check.t, check.member);

  const rig = sampleMod.sampleStory(story, check.t);
  const placed = rig.cast.find((m) => m.id === check.member);
  if (!placed) {
    throw new Error(
      `dump_agent_stories: member '${check.member}' missing from sampled rig of '${story.name}'`,
    );
  }
  let soleY = null;
  for (const footKey of ['footLeft', 'footRight']) {
    const outline = placed.outlines?.[footKey];
    if (Array.isArray(outline)) {
      for (const p of outline) soleY = soleY === null ? p.y : Math.max(soleY, p.y);
    }
  }
  return {
    t: check.t,
    member: check.member,
    x: state.x,
    pose: state.pose,
    groundY: placed.groundY,
    sceneGroundY: rig.groundLineY,
    supportAnkleY: Math.max(placed.joints.ankleL.y, placed.joints.ankleR.y),
    soleY,
  };
}

const files = readdirSync(dir)
  .filter((f) => f.endsWith('.story'))
  .sort();

const stories = [];
for (const file of files) {
  const stem = file.replace(/\.story$/, '');
  const assertPath = join(dir, `${stem}.assert.json`);
  if (!existsSync(assertPath)) {
    throw new Error(`dump_agent_stories: ${stem}.story has no matching ${stem}.assert.json`);
  }
  const assertFile = JSON.parse(readFileSync(assertPath, 'utf8'));
  const checks = assertFile.checks ?? [];
  const script = readFileSync(join(dir, file), 'utf8');

  const first = compilerMod.compile(script);
  const second = compilerMod.compile(script);
  if (JSON.stringify(first) !== JSON.stringify(second)) {
    throw new Error(`dump_agent_stories: nondeterministic TS compile for ${file}`);
  }
  const tsStory = first.story ?? null;
  const tsDiagnostics = mapDiagnostics(first.diagnostics);

  let rustCanonical = null;
  let rustDiagnostics = [];
  if (rustDump) {
    const rustEntry = rustDump[stem];
    if (!rustEntry) {
      throw new Error(`dump_agent_stories: rust dump has no entry for '${stem}'`);
    }
    rustCanonical = rustEntry.story ? canon(rustEntry.story) : null;
    rustDiagnostics = mapDiagnostics(rustEntry.diagnostics);
  }

  const libraryPoses = {};
  for (const check of checks) {
    if (check.field === 'pose') {
      if (!posesMod.hasPose(check.poseId)) {
        throw new Error(
          `dump_agent_stories: ${stem} assert names unknown pose '${check.poseId}'`,
        );
      }
      libraryPoses[check.poseId] = posesMod.getPose(check.poseId);
    }
  }

  const samples = {};
  if (tsStory) {
    checks.forEach((check, i) => {
      samples[String(i)] = sampleCheck(tsStory, check);
    });
  }

  stories.push({
    name: stem,
    script,
    assertStory: assertFile.story ?? null,
    checks,
    tsCanonical: tsStory ? canon(tsStory) : null,
    rustCanonical,
    tsDiagnostics,
    rustDiagnostics,
    samples,
    libraryPoses,
  });
}

process.stdout.write(`${JSON.stringify({ bundleVersion: 1, stories })}\n`);
