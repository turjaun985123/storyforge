// storyforge / character-builder — TS scene dumper (CI harness).
// UNVERIFIED — CI pending
//
// Runs the compiled TS scene module (see tsconfig.build.json, output
// in .build/) for BOTH authored example scenes and writes
// {sceneId: {members, backgroundShapes, drawOrder}} JSON to stdout,
// in the shape the scene parity comparator (scripts/compare_scene.py)
// expects, per tests/PARITY-SCENE.md sections 3-5:
//
//   members[]: {id, joints, headCentre, groundY, bbox,
//     outlinePointCounts, soleContactY?}
//
// Per PARITY-SCENE.md section 3.1 the scenes are loaded from the
// example-scene REGISTRY by id and resolved through the character /
// pose registries by assembleScene — never inlined here — so a
// registry drift fails the gate. headCentre is derived as the
// midpoint of the placed head outline's bounding box (the same
// derivation as the assembly dumper; the Rust dumper matches it).
// soleContactY is emitted for FOOTED members only and is read from
// the placed foot outlines themselves (their lowest points are the
// drawn sole line, per the FEET sole law) — it is the geometry-read
// ground contact of PARITY-SCENE.md section 4.2 / 5.3, not a
// reported field.

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const PARTS = [
  'legLeft',
  'legRight',
  'footLeft',
  'footRight',
  'torso',
  'armLeft',
  'armRight',
  'handLeft',
  'handRight',
  'head',
];

const SCENE_IDS = ['first-meeting', 'worker-at-dawn'];

const examplesMod = require(join(root, '.build', 'scene/exampleScenes.js'));
const assembleSceneMod = require(join(root, '.build', 'scene/assembleScene.js'));
if (typeof examplesMod.getExampleScene !== 'function') {
  throw new Error('dump_scene: getExampleScene not exported by scene/exampleScenes.js');
}
if (typeof assembleSceneMod.assembleScene !== 'function') {
  throw new Error('dump_scene: assembleScene not exported by scene/assembleScene.js');
}

function dumpRig(rig) {
  const members = rig.cast.map((member) => {
    const outlinePointCounts = {};
    for (const part of PARTS) {
      const outline = member.outlines[part];
      if (outline) outlinePointCounts[part] = outline.length;
    }

    const head = member.outlines.head;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of head) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const headCentre = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };

    const entry = {
      id: member.id,
      joints: member.joints,
      headCentre,
      groundY: member.groundY,
      bbox: member.bbox,
      outlinePointCounts,
    };

    // Drawn sole line, read from the placed foot outlines (their
    // lowest points). Footless members omit the field entirely.
    let sole = null;
    for (const part of ['footLeft', 'footRight']) {
      const outline = member.outlines[part];
      if (!outline) continue;
      for (const p of outline) {
        sole = sole === null ? p.y : Math.max(sole, p.y);
      }
    }
    if (sole !== null) entry.soleContactY = sole;

    return entry;
  });

  return { members, backgroundShapes: rig.background, drawOrder: rig.drawOrder };
}

const out = {};
for (const id of SCENE_IDS) {
  const scene = examplesMod.getExampleScene(id);
  out[id] = dumpRig(assembleSceneMod.assembleScene(scene));
}
process.stdout.write(JSON.stringify(out));
