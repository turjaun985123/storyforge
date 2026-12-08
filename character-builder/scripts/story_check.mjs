// storyforge / character-builder — AGENT-TEST story checker (CI harness).
// UNVERIFIED — CI pending
//
// Usage:
//   node scripts/story_check.mjs <story.story> <assert.json>
//
// The acceptance harness for Batch 11 (SPEC-AGENT-TEST.md). It
// compiles a .story script with the TS DSL compiler (built output,
// same createRequire pattern as scripts/compile_story.mjs) and
// FAILS the whole run on any error diagnostic — a story that does
// not compile clean has no checks to run. It then evaluates every
// check declared in the assert file against the sampled story:
//
//   { "t": <s>, "member": "<id>", "field": "x", "value": <n>, "tol": <n> }
//       the member's sampled x at t is within tol of value
//       (tol defaults to 1 when the check omits it);
//   { "t": <s>, "member": "<id>", "field": "pose", "poseId": "<id>" }
//       the member's sampled pose at t deep-equals the named pose
//       from the character pose library (only meaningful at exact
//       key times or during holds, per SPEC-AGENT-TEST);
//   { "t": <s>, "member": "<id>", "field": "ground" }
//       the member's support point equals the ACTIVE scene's
//       groundLineY at t within 1e-6 (exact ground contact, read
//       from geometry, never from a reported groundY). Active
//       scene per SPEC-SCENES: the scene of the last cut at or
//       before t (a single-scene story is in its opening scene
//       throughout). The support point follows
//       PARITY-AGENT-TEST §5.1: for a SHOD member it is the drawn
//       sole line (max y over the placed foot outlines); for a
//       footless member it is the support ankle — max(ankleL.y,
//       ankleR.y) of the placed joints in the sampled SceneRig.
//       (The footless-only reading this checker first shipped
//       failed morning-shift's shod worker; §5.1's own definition
//       is implemented here, as in the bundle comparator.)
//   { "t": <s>, "member": "<id>", "field": "say", "text": "<line>" }
//       (Batch 13, SPEC-DIALOGUE) an ACTIVE dialogue line at t
//       has memberId === member and text === the given string,
//       exactly. A line is active on [start, start + duration).
//   { "t": <s>, "member": "<id>", "field": "nosay" }
//       NO dialogue line is active at t for ANY member (the member
//       field must still name a real cast member — the harness
//       validates it — but the verdict ignores who it names).
//   { "t": <s>, "field": "camera", "x": <n>, "y": <n>, "zoom": <n>, "tol": <n> }
//       (Batch 14, SPEC-CAMERA) the sampled camera at t — centre
//       (x, y) in stage coords and zoom, AFTER the sample-time
//       centre clamp — equals the given state within tol on every
//       component (tol defaults to 0.001 when omitted). Camera
//       checks name NO member: the camera is a view over the
//       whole stage, not a cast member's state, so the "member"
//       field is neither required nor validated for this kind.
//   { "t": <s>, "member": "<id>", "field": "face",
//     "eyes": "<style-id>", "mouth": "<style-id>", "brows": "<style-id>" }
//       (Batch 18, SPEC-EXPRESSIONS) the member's SAMPLED face
//       at t carries the given style id on every aspect the
//       check names. Any non-empty subset of eyes / mouth /
//       brows may be asserted; unnamed aspects are not checked.
//       Face is a STEP track (SPEC-EXPRESSIONS sampling law):
//       the active face at t is the one written by the latest
//       keyframe (t_key <= t) carrying a face, and before any
//       such key it is the character's own head face — style
//       ids are compared exactly (dot, happy-arc, surprised-o,
//       closed, ... / smile, grin, open-o, sad, flat, smirk /
//       none, neutral, raised, worried, angry).
//   { "t": <s>, "member": "<id>", "field": "yoff", "value": <n>, "tol": <n> }
//       (Batch 19, SPEC-POSES-PLUS) the member's sampled
//       vertical offset at t is within tol of value (tol
//       defaults to 1 when the check omits it). yOff is stage
//       pixels, negative = up, absent = 0; it interpolates
//       exactly like x (lerp between the surrounding keys with
//       the STARTING key's ease, a key without yOff
//       contributing 0), so a member mid-jump reads its
//       airborne offset and a grounded member reads 0.
//   { "t": <s>, "field": "scene", "value": "<scene-name>" }
//       (Batch 20, SPEC-SCENES) the ACTIVE scene at t — the
//       scene of the last cut with cut.t <= t, or the opening
//       scene before any cut — has the given name, exactly.
//       Scene checks name NO member: the active scene is a
//       property of the whole story at t, not of one cast
//       member, so the "member" field is neither required
//       nor validated for this kind (same treatment as the
//       camera kind).
//   { "t": <s>, "member": "<id>", "field": "hold", "kind": "<kind>" }
//       (Batch 26, SPEC-HELD) the member's SAMPLED held prop
//       at t is exactly the given prop kind id — or, with
//       "kind": "none", the member holds NOTHING at t (no hold
//       key at or before t, or the latest hold key is an
//       explicit `hold none`). Hold is a STEP track
//       (SPEC-HELD): the latest hold key (t_key <= t) wins and
//       never blends, so a "give" reads the giver empty and
//       the receiver holding the kind from the exchange's t on.
//
// Active dialogue is read from sampleStory's output when it
// carries a dialogue array (the SPEC-DIALOGUE sampling law);
// otherwise it is derived from the compiled story's own dialogue
// array with the same [start, start + duration) rule, so the
// check means the same thing against either shape. The sampled
// camera is read the same way: sampleStory's camera state when
// it provides one, otherwise derived from the compiled story's
// camera keys under SPEC-CAMERA's sampling law (keys sorted by
// t, hold before the first / after the last, lerp between keys
// with the STARTING key's ease, centre clamp applied at sample
// time; no keys = the static { x: 540, y: 960, zoom: 1 }).
//
// Sampled member states (x / pose) come from the model layer
// itself: story/interpolate's resolveTrack + sampleTrack over the
// member's own track — the same code story/sample's sampleStory
// delegates to (the pattern scripts/dump_story.mjs established).
// Untracked members hold their scene state: x is the authored
// scene x, pose is the authored scene pose.
//
// The sampled face (Batch 18) is read with the same prefer-the-
// sampler, derive-if-absent pattern as dialogue and camera: the
// sampler's own state when it carries a face (sampleTrack's
// sampled state, or the placed character's head face in the
// sampled rig — sampleStory replaces the head face with the
// active one), otherwise derived from the compiled story's own
// track keys under SPEC-EXPRESSIONS' step law (latest key at or
// before t carrying a face wins; no such key means the
// character's own head face, read from the sampled rig), so the
// check means the same thing against either shape.
//
// The sampled yOff (Batch 19) is read with the same prefer-
// the-sampler, derive-if-absent pattern: sampleTrack's sampled
// state when it carries a numeric yOff, otherwise derived from
// the compiled story's own track keys under SPEC-POSES-PLUS'
// interpolation law (keys sorted by t, hold before the first /
// after the last, lerp between the surrounding keys with the
// starting key's ease, a key without yOff contributing 0).
// Untracked members and members whose keys never carry yOff
// read 0.
//
// The active scene (Batch 20) is read with the same prefer-
// the-sampler, derive-if-absent pattern: the sampled frame's
// scene name when sampleStory exposes one (a sceneName field,
// the rig's own name, or the rig scene's name), otherwise
// derived from the compiled story under SPEC-SCENES' cut law
// (the last entry of story.scenes with cut.t <= t wins; a
// story with no scenes list is in its opening scene,
// story.scene, for its whole duration).
//
// The sampled hold (Batch 26) is read with the same prefer-
// the-sampler, derive-if-absent pattern: sampleTrack's sampled
// state when it carries a hold field (a kind id string, or
// null once a hold key is in effect — the SPEC-HELD presence
// law), otherwise derived from the compiled story's own track
// keys under SPEC-HELD's step law (the latest key at or
// before t that CARRIES a hold field wins — its value may be
// null, an explicit `hold none`; no hold-carrying key at or
// before t means the member holds nothing). Both shapes
// collapse to one reading: a kind id, or null for nothing
// held — which is what a "kind": "none" check asserts.
//
// One PASS/FAIL line is printed per check, then a summary. The
// exit code is 0 only when compilation is clean and every check
// passes; usage errors, unreadable files, and compile errors exit
// 1 before any check runs.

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
if (args.length !== 2) {
  fail('usage: node scripts/story_check.mjs <story.story> <assert.json>');
}
const [scriptPath, assertPath] = args;

let source;
try {
  source = readFileSync(scriptPath, 'utf8');
} catch (err) {
  fail(`${scriptPath}: error: cannot read file: ${err.message}`);
}

let assertDoc;
try {
  assertDoc = JSON.parse(readFileSync(assertPath, 'utf8'));
} catch (err) {
  fail(`${assertPath}: error: cannot read/parse assert file: ${err.message}`);
}
if (!assertDoc || typeof assertDoc !== 'object' || !Array.isArray(assertDoc.checks)) {
  fail(`${assertPath}: error: assert file must be an object with a "checks" array`);
}
const checks = assertDoc.checks;

// --- Compile (same probing + result-shape handling as compile_story.mjs) ---

let compilerMod;
try {
  compilerMod = require(join(root, '.build', 'dsl', 'compiler.js'));
} catch (err) {
  fail(`story_check: cannot load .build/dsl/compiler.js: ${err.message}`);
}
const compileFn = ['compileStory', 'compile', 'compileDsl', 'compileScript']
  .map((name) => compilerMod[name])
  .find((fn) => typeof fn === 'function');
if (typeof compileFn !== 'function') {
  fail(
    'story_check: .build/dsl/compiler.js exports none of ' +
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
    fail('story_check: compiler returned an unrecognised result shape');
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

for (const d of diagnostics) {
  process.stderr.write(`${formatDiagnostic(d)}\n`);
}
const compileErrors = diagnostics.filter(
  (d) => typeof d !== 'object' || d.severity !== 'warning',
);
if (compileErrors.length > 0 || !story) {
  process.stdout.write(
    `FAIL compile: ${compileErrors.length} error diagnostic(s), no story produced\n`,
  );
  process.exit(1);
}

// --- Load the sampling + pose modules (fail loud on naming drift) ---

function loadModule(relPath, names) {
  let mod;
  try {
    mod = require(join(root, relPath));
  } catch (err) {
    fail(`story_check: cannot load ${relPath}: ${err.message}`);
  }
  for (const name of names) {
    if (typeof mod[name] !== 'function') {
      fail(`story_check: '${name}' not exported by ${relPath}`);
    }
  }
  return mod;
}

const sampleMod = loadModule('.build/story/sample.js', ['sampleStory']);
const interpolateMod = loadModule('.build/story/interpolate.js', [
  'resolveTrack',
  'sampleTrack',
]);
const posesMod = loadModule('.build/character/poses.js', ['getPose', 'hasPose']);

// Resolve each tracked member's keys ONCE (resolution is pure),
// exactly as scripts/dump_story.mjs does. The member registry
// spans EVERY scene of the story, first appearance winning
// (SPEC-SCENES seeding law): a member introduced by a later
// scene's cast is seeded from THAT cast entry, so a track for
// them is legitimate. (Batch 22: this registry previously read
// the opening scene only and rejected author B's 'pal' — a
// member first cast in scene 2 — as unknown.)
const membersById = new Map();
const scenesInOrder = [
  story.scene,
  ...(Array.isArray(story.scenes)
    ? [...story.scenes]
        .sort((a, b) => a.t - b.t)
        .map((cut) => cut.scene)
    : []),
];
for (const scene of scenesInOrder) {
  for (const m of scene?.cast ?? []) {
    if (!membersById.has(m.id)) membersById.set(m.id, m);
  }
}
const resolvedByMember = new Map();
for (const track of story.tracks) {
  const member = membersById.get(track.memberId);
  if (!member) {
    fail(`story_check: track for unknown member '${track.memberId}' in compiled story`);
  }
  resolvedByMember.set(track.memberId, interpolateMod.resolveTrack(track, member));
}

function clampTime(t) {
  return Math.min(Math.max(t, 0), story.duration);
}

// A member's sampled state at t. Tracked members go through the
// interpolation law; untracked members hold their scene state.
function memberStateAt(member, t) {
  const keys = resolvedByMember.get(member.id);
  if (keys) {
    return interpolateMod.sampleTrack(keys, clampTime(t), member.id);
  }
  return {
    pose: typeof member.pose === 'string' ? posesMod.getPose(member.pose) : member.pose,
    x: member.x,
    scale: member.scale ?? 1,
    facing: member.facing ?? 'right',
  };
}

// The drawn sole line of a placed member: the max y over its
// placed foot outlines, or null when the member is footless
// (the same geometry reading dump_agent_stories.mjs makes).
function soleLineOf(placed) {
  let sole = null;
  for (const key of ['footLeft', 'footRight']) {
    const outline = placed.outlines?.[key];
    if (Array.isArray(outline)) {
      for (const p of outline) {
        if (sole === null || p.y > sole) sole = p.y;
      }
    }
  }
  return sole;
}

// Sampled rigs are cached per time — several checks may share a t.
const rigCache = new Map();
function rigAt(t) {
  const time = clampTime(t);
  if (!rigCache.has(time)) {
    rigCache.set(time, sampleMod.sampleStory(story, time));
  }
  return rigCache.get(time);
}

// The dialogue lines ACTIVE at t (SPEC-DIALOGUE): a line is
// active on [start, start + duration). Prefer the sampled rig's
// dialogue array when sampleStory provides one; otherwise derive
// the same set from the compiled story's dialogue array.
function activeDialogueAt(t) {
  const rig = rigAt(t);
  if (Array.isArray(rig.dialogue)) {
    return rig.dialogue;
  }
  const time = clampTime(t);
  const all = Array.isArray(story.dialogue) ? story.dialogue : [];
  return all.filter(
    (line) =>
      line &&
      typeof line.start === 'number' &&
      typeof line.duration === 'number' &&
      time >= line.start &&
      time < line.start + line.duration,
  );
}

// The camera state at t (SPEC-CAMERA): the sampled, centre-
// clamped { x, y, zoom }. Prefer the sampled rig's camera field
// when sampleStory provides one; otherwise derive the same state
// from the compiled story's camera keys and clamp it here, so
// the check means the same thing against either shape.
const STATIC_CAMERA = { x: 540, y: 960, zoom: 1 };

function clampCameraCentre(state) {
  const fw = 1080 / state.zoom;
  const fh = 1920 / state.zoom;
  return {
    x: fw <= 1080 ? Math.min(Math.max(state.x, fw / 2), 1080 - fw / 2) : 540,
    y: fh <= 1920 ? Math.min(Math.max(state.y, fh / 2), 1920 - fh / 2) : 960,
    zoom: state.zoom,
  };
}

function deriveCameraAt(time) {
  const keys = (Array.isArray(story.camera) ? [...story.camera] : []).sort(
    (a, b) => a.t - b.t,
  );
  if (keys.length === 0) return { ...STATIC_CAMERA };
  if (time <= keys[0].t) return clampCameraCentre(keys[0]);
  const last = keys[keys.length - 1];
  if (time >= last.t) return clampCameraCentre(last);
  for (let i = 0; i + 1 < keys.length; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (time >= a.t && time < b.t) {
      let u = (time - a.t) / (b.t - a.t);
      if (a.ease === 'smooth') u = u * u * (3 - 2 * u);
      return clampCameraCentre({
        x: a.x + (b.x - a.x) * u,
        y: a.y + (b.y - a.y) * u,
        zoom: a.zoom + (b.zoom - a.zoom) * u,
      });
    }
  }
  return clampCameraCentre(last);
}

function sampledCameraAt(t) {
  const c = rigAt(t).camera;
  if (
    c &&
    typeof c.x === 'number' &&
    typeof c.y === 'number' &&
    typeof c.zoom === 'number'
  ) {
    return { x: c.x, y: c.y, zoom: c.zoom };
  }
  return deriveCameraAt(clampTime(t));
}

// The style ids of a FaceSpec-shaped value, or null when the
// value does not carry all three aspect styles as strings.
function faceStyleIds(face) {
  const eyes = face?.eyes?.style;
  const mouth = face?.mouth?.style;
  const brows = face?.brows?.style;
  if (
    typeof eyes === 'string' &&
    typeof mouth === 'string' &&
    typeof brows === 'string'
  ) {
    return { eyes, mouth, brows };
  }
  return null;
}

// The member's sampled face style ids at t (SPEC-EXPRESSIONS):
// the active face is a STEP — the latest keyframe (t_key <= t)
// carrying a full face, or the character's own head face before
// any such key. Sources, in preference order (see the header):
// the sampler's member state, the compiled track keys, and the
// sampled rig's placed character (whose head face sampleStory
// sets to the active face, and which carries the character's
// own face when no face key has landed yet). Returns null when
// no source yields a face — a face check then fails loud.
function sampledFaceAt(member, t) {
  const fromState = faceStyleIds(memberStateAt(member, t).face);
  if (fromState) return fromState;

  const time = clampTime(t);
  const track = story.tracks.find((tr) => tr.memberId === member.id);
  if (track) {
    let active = null;
    for (const key of track.keys) {
      if (key.t <= time && key.face) active = key.face;
    }
    const fromTrack = faceStyleIds(active);
    if (fromTrack) return fromTrack;
  }

  const placed = rigAt(t).cast.find((m) => m.id === member.id);
  return faceStyleIds(placed?.character?.head?.face);
}

// The member's sampled yOff at t (SPEC-POSES-PLUS): stage
// pixels, negative = up, absent = 0. Prefer the sampler's
// member state when it carries a numeric yOff; otherwise
// derive from the compiled story's track keys under the
// interpolation law (see the header note).
function sampledYOffAt(member, t) {
  const fromState = memberStateAt(member, t).yOff;
  if (typeof fromState === 'number') return fromState;

  const track = story.tracks.find((tr) => tr.memberId === member.id);
  if (!track || !Array.isArray(track.keys) || track.keys.length === 0) return 0;
  const keys = [...track.keys].sort((a, b) => a.t - b.t);
  const time = clampTime(t);
  const yOffOf = (key) => (typeof key.yOff === 'number' ? key.yOff : 0);
  if (time <= keys[0].t) return yOffOf(keys[0]);
  const last = keys[keys.length - 1];
  if (time >= last.t) return yOffOf(last);
  for (let i = 0; i + 1 < keys.length; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (time >= a.t && time < b.t) {
      let u = (time - a.t) / (b.t - a.t);
      if (a.ease === 'smooth') u = u * u * (3 - 2 * u);
      return yOffOf(a) + (yOffOf(b) - yOffOf(a)) * u;
    }
  }
  return yOffOf(last);
}

// The active scene's name at t (SPEC-SCENES): the scene of
// the last cut at or before t. Prefer the sampled frame's own
// scene name when sampleStory exposes one; otherwise derive
// the same name from the compiled story's scenes list (or its
// lone opening scene). Returns null when no source names a
// scene — a scene check then fails loud.
function sampledSceneNameAt(t) {
  const rig = rigAt(t);
  if (typeof rig.sceneName === 'string') return rig.sceneName;
  if (typeof rig.name === 'string') return rig.name;
  if (typeof rig.scene?.name === 'string') return rig.scene.name;

  const time = clampTime(t);
  let name = typeof story.scene?.name === 'string' ? story.scene.name : null;
  const cuts = (Array.isArray(story.scenes) ? [...story.scenes] : []).sort(
    (a, b) => a.t - b.t,
  );
  for (const cut of cuts) {
    if (cut && typeof cut.t === 'number' && cut.t <= time) {
      if (typeof cut.scene?.name === 'string') name = cut.scene.name;
    }
  }
  return name;
}

// The ACTIVE scene's groundLineY at t (SPEC-SCENES): the
// ground line of the scene in force at t — the scene of the
// last cut at or before t, or the opening scene before any
// cut. Prefer the sampled rig's own groundLineY when
// sampleStory exposes one (the rig IS the assembled active
// scene, so its groundLineY is the active scene's); otherwise
// derive the same value from the compiled story's scenes list
// (or its lone opening scene). Returns null when no source
// names a ground line — a ground check then fails loud.
// (Batch 22: this check previously read story.scene — the
// OPENING scene — unconditionally, which misjudged every
// ground check after a cut to a scene with a different
// ground line: the showcase's t=20 home-yard check read the
// park's 1450 against a correct 1500 support ankle.)
function groundLineYAt(t) {
  const rig = rigAt(t);
  if (typeof rig.groundLineY === 'number') return rig.groundLineY;

  const time = clampTime(t);
  let groundY =
    typeof story.scene?.groundLineY === 'number'
      ? story.scene.groundLineY
      : null;
  const cuts = (Array.isArray(story.scenes) ? [...story.scenes] : []).sort(
    (a, b) => a.t - b.t,
  );
  for (const cut of cuts) {
    if (cut && typeof cut.t === 'number' && cut.t <= time) {
      if (typeof cut.scene?.groundLineY === 'number') {
        groundY = cut.scene.groundLineY;
      }
    }
  }
  return groundY;
}

// The member's sampled held prop at t (SPEC-HELD): a kind id
// string, or null when the member holds nothing at t. Prefer
// the sampler's member state when it carries a hold field;
// otherwise derive from the compiled story's track keys under
// the step law (see the header note).
function sampledHoldAt(member, t) {
  const fromState = memberStateAt(member, t).hold;
  if (typeof fromState === 'string' || fromState === null) {
    // A null from the sampler is meaningful only when a hold
    // key is actually in effect (SPEC-HELD presence law); when
    // the state carries null but no hold key exists at or
    // before t, the derived reading below agrees anyway (it
    // also yields null), so returning it directly is safe.
    return fromState;
  }

  const track = story.tracks.find((tr) => tr.memberId === member.id);
  if (!track || !Array.isArray(track.keys)) return null;
  const time = clampTime(t);
  const keys = [...track.keys].sort((a, b) => a.t - b.t);
  let active = null;
  for (const key of keys) {
    if (key.t <= time && 'hold' in key) {
      active = key.hold ?? null;
    }
  }
  return active;
}

function describeActiveLines(active) {
  if (active.length === 0) return 'no active line';
  return (
    'active: ' +
    active.map((l) => `${l.memberId} "${l.text}"`).join('; ')
  );
}

// First structural mismatch between two pose-shaped values, or
// null when deep-equal (numbers compared within 1e-9 — sampled
// poses at key times/holds are exact copies of library poses, so
// anything larger is a real difference, not float noise).
function poseMismatch(a, b, path) {
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) <= 1e-9 ? null : { path, a, b };
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      const mismatch = poseMismatch(a[key], b[key], path ? `${path}.${key}` : key);
      if (mismatch) return mismatch;
    }
    return null;
  }
  return a === b ? null : { path, a, b };
}

// --- Evaluate the checks ---

let failures = 0;
checks.forEach((check, index) => {
  const label = `check ${index + 1}`;
  const describe =
    check.field === 'camera' || check.field === 'scene'
      ? `t=${check.t} field '${check.field}'`
      : `t=${check.t} member '${check.member}' field '${check.field}'`;
  const report = (ok, detail) => {
    if (!ok) failures += 1;
    process.stdout.write(`${ok ? 'PASS' : 'FAIL'} ${label}: ${describe} — ${detail}\n`);
  };

  if (!check || typeof check !== 'object' || typeof check.t !== 'number') {
    report(false, 'malformed check (needs a numeric t)');
    return;
  }
  // Camera checks are member-less (SPEC-CAMERA): the camera is a
  // view over the whole stage, not a cast member's state, so the
  // member lookup/validation is skipped for that kind entirely.
  // Scene checks are member-less the same way (SPEC-SCENES): the
  // active scene belongs to the whole story at t.
  const memberless = check.field === 'camera' || check.field === 'scene';
  const member = memberless ? null : membersById.get(check.member);
  if (!memberless && !member) {
    report(false, `unknown cast member '${check.member}'`);
    return;
  }

  try {
    if (check.field === 'x') {
      const tol = typeof check.tol === 'number' ? check.tol : 1;
      const actual = memberStateAt(member, check.t).x;
      const diff = Math.abs(actual - check.value);
      report(
        diff <= tol,
        `sampled x = ${actual}, expected ${check.value} ± ${tol} (diff ${diff})`,
      );
    } else if (check.field === 'pose') {
      if (!posesMod.hasPose(check.poseId)) {
        report(false, `unknown pose id '${check.poseId}'`);
        return;
      }
      const expected = posesMod.getPose(check.poseId);
      const actual = memberStateAt(member, check.t).pose;
      const mismatch = poseMismatch(actual, expected, '');
      report(
        mismatch === null,
        mismatch === null
          ? `sampled pose deep-equals '${check.poseId}'`
          : `sampled pose differs from '${check.poseId}' at ${mismatch.path}: ` +
              `${mismatch.a} !== ${mismatch.b}`,
      );
    } else if (check.field === 'ground') {
      const rig = rigAt(check.t);
      const placed = rig.cast.find((m) => m.id === check.member);
      if (!placed) {
        report(false, `member '${check.member}' missing from sampled rig`);
        return;
      }
      // §5.1 support point: the drawn sole line when the member
      // wears feet, else the support ankle.
      let supportY = Math.max(placed.joints.ankleL.y, placed.joints.ankleR.y);
      let supportKind = 'support ankle';
      const soleY = soleLineOf(placed);
      if (soleY !== null) {
        supportY = soleY;
        supportKind = 'drawn sole';
      }
      const groundY = groundLineYAt(check.t);
      if (groundY === null) {
        report(false, 'no ground line resolvable for the active scene');
        return;
      }
      const diff = Math.abs(supportY - groundY);
      report(
        diff <= 1e-6,
        `${supportKind} y = ${supportY}, groundLineY = ${groundY} (diff ${diff})`,
      );
    } else if (check.field === 'say') {
      if (typeof check.text !== 'string') {
        report(false, 'malformed say check (needs a string "text")');
        return;
      }
      const active = activeDialogueAt(check.t);
      const match = active.find(
        (line) => line.memberId === check.member && line.text === check.text,
      );
      report(
        match !== undefined,
        match
          ? `member '${check.member}' is saying "${check.text}" at t=${check.t}`
          : `no active line by '${check.member}' with text "${check.text}" ` +
              `(${describeActiveLines(active)})`,
      );
    } else if (check.field === 'nosay') {
      const active = activeDialogueAt(check.t);
      report(
        active.length === 0,
        active.length === 0
          ? `no dialogue active at t=${check.t}`
          : `expected silence at t=${check.t} but ${describeActiveLines(active)}`,
      );
    } else if (check.field === 'camera') {
      if (
        typeof check.x !== 'number' ||
        typeof check.y !== 'number' ||
        typeof check.zoom !== 'number'
      ) {
        report(false, 'malformed camera check (needs numeric "x", "y" and "zoom")');
        return;
      }
      const tol = typeof check.tol === 'number' ? check.tol : 0.001;
      const actual = sampledCameraAt(check.t);
      const dx = Math.abs(actual.x - check.x);
      const dy = Math.abs(actual.y - check.y);
      const dz = Math.abs(actual.zoom - check.zoom);
      report(
        dx <= tol && dy <= tol && dz <= tol,
        `sampled camera = (x ${actual.x}, y ${actual.y}, zoom ${actual.zoom}), ` +
          `expected (x ${check.x}, y ${check.y}, zoom ${check.zoom}) ± ${tol} ` +
          `(diffs ${dx}, ${dy}, ${dz})`,
      );
    } else if (check.field === 'face') {
      const aspects = ['eyes', 'mouth', 'brows'].filter(
        (aspect) => check[aspect] !== undefined,
      );
      if (aspects.length === 0) {
        report(
          false,
          'malformed face check (needs at least one of "eyes", "mouth", "brows")',
        );
        return;
      }
      const badAspect = aspects.find((aspect) => typeof check[aspect] !== 'string');
      if (badAspect) {
        report(false, `malformed face check ("${badAspect}" must be a style id string)`);
        return;
      }
      const actual = sampledFaceAt(member, check.t);
      if (!actual) {
        report(false, `no sampled face available for '${check.member}' at t=${check.t}`);
        return;
      }
      const mismatches = aspects.filter((aspect) => actual[aspect] !== check[aspect]);
      const sampledDesc =
        `sampled face = eyes '${actual.eyes}', mouth '${actual.mouth}', ` +
        `brows '${actual.brows}'`;
      report(
        mismatches.length === 0,
        mismatches.length === 0
          ? `${sampledDesc} — matches on ${aspects.join(', ')}`
          : `${sampledDesc} — differs on ${mismatches
              .map((aspect) => `${aspect}: expected '${check[aspect]}'`)
              .join(', ')}`,
      );
    } else if (check.field === 'yoff') {
      if (typeof check.value !== 'number') {
        report(false, 'malformed yoff check (needs a numeric "value")');
        return;
      }
      const tol = typeof check.tol === 'number' ? check.tol : 1;
      const actual = sampledYOffAt(member, check.t);
      const diff = Math.abs(actual - check.value);
      report(
        diff <= tol,
        `sampled yOff = ${actual}, expected ${check.value} ± ${tol} (diff ${diff})`,
      );
    } else if (check.field === 'scene') {
      if (typeof check.value !== 'string') {
        report(false, 'malformed scene check (needs a string "value")');
        return;
      }
      const actual = sampledSceneNameAt(check.t);
      if (actual === null) {
        report(false, `no sampled scene name available at t=${check.t}`);
        return;
      }
      report(
        actual === check.value,
        actual === check.value
          ? `active scene at t=${check.t} is '${actual}'`
          : `active scene at t=${check.t} is '${actual}', expected '${check.value}'`,
      );
    } else if (check.field === 'hold') {
      if (typeof check.kind !== 'string') {
        report(
          false,
          'malformed hold check (needs a string "kind": a prop kind id, or "none")',
        );
        return;
      }
      const expected = check.kind === 'none' ? null : check.kind;
      const actual = sampledHoldAt(member, check.t);
      const heldDesc = (v) => (v === null ? 'nothing' : `'${v}'`);
      report(
        actual === expected,
        actual === expected
          ? `member '${check.member}' holds ${heldDesc(actual)} at t=${check.t}`
          : `member '${check.member}' holds ${heldDesc(actual)} at t=${check.t}, ` +
              `expected ${heldDesc(expected)}`,
      );
    } else {
      report(
        false,
        `unknown field '${check.field}' (known: x, pose, ground, say, nosay, camera, face, yoff, scene, hold)`,
      );
    }
  } catch (err) {
    report(false, `sampling threw: ${err.message}`);
  }
});

process.stdout.write(
  failures === 0
    ? `PASS all ${checks.length} check(s) for story '${assertDoc.story ?? story.name}'\n`
    : `FAIL ${failures} of ${checks.length} check(s) failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
