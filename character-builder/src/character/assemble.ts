// UNVERIFIED — CI pending
// storyforge / character-builder — ASSEMBLY batch, the core:
// assembleCharacter(spec, pose) -> a complete BODY-SPACE rig.
//
// One CharacterSpec in, one assembled character out: per-part outlines
// already placed in body space, all named joints in body space, the
// derived ground line, total height, bounding box and the canonical
// draw order. This is the single entry point both backends (Three.js
// preview, wgpu/Rust final) mirror — the Rust character.rs reproduces
// THIS module's composition, part for part.
//
// Composition law: assembly derives NO part geometry of its own. Every
// outline comes from the owning part's own type sampler, every joint
// from the owning part's own anchor function, and every placement from
// the owning part's own attach module:
//
//   torso  outline: per-type sampleOutline (parts/torso/<type>)
//          anchors: computeTorsoAnchors (parts/torso/anchors)
//          — torso local space IS body space (SPEC-ASSEMBLY), so the
//            torso outline and anchors are used verbatim.
//   head   outline: per-type sampleOutline (parts/head/<type>)
//          neck:    computeHeadAnchors(outline).neck (parts/head/anchors)
//          place:   placeHeadOnTorso + applyTranslation
//                   (parts/torso/attachHead — neck-on-neck with the
//                    0.12 * radius overlap law; assembly invents none)
//   arm    outline: per-type sampleOutline (parts/arm/<type>), sampled
//                   in arm LOCAL space
//          place:   placeArmOnTorso + transformPoint (parts/arm/attachArm)
//          joints:  computeArmAnchors (parts/arm/anchors, body space)
//   hand   outline: per-type sampleHandOutline (parts/hand/<type>),
//                   sampled in hand LOCAL space
//          place:   placeHandOnArm + transformPoint (parts/hand/attachHand)
//                   maps hand local -> ARM local (basis = forearm frame,
//                   origin = the arm's handAnchor), then the arm's own
//                   attach transform maps arm local -> body. Two part
//                   transforms composed; no hand math lives here.
//          default: an absent hand spec means the registry default
//                   round hand (createDefaultHandSpec('round'),
//                   parts/hand/registry — SPEC-ASSEMBLY: round, size 13
//                   is that registry default).
//   leg    outline: per-type sampleLegOutline (parts/leg/<type>), leg LOCAL
//          place:   placeLegOnTorso + transformPoint (parts/leg/attachLeg)
//          joints:  computeLegAnchors (parts/leg/anchors, body space)
//   foot   outline: per-type sampleFootOutline (parts/foot/<type>),
//                   foot LOCAL space; OPTIONAL — absent = footless,
//                   the standing default law.
//          place:   placeFootOnLeg + transformPoint (parts/foot/attachFoot)
//                   with the BODY-space leg joints (ground-aligned frame:
//                   no rotation, toes mirrored by side).
//
// Pose law (SPEC-ASSEMBLY): the pose is applied to COPIES of the part
// specs ({ ...spec, shoulderAngle, elbowBend } etc.); the caller's
// specs are never mutated. Each limb copy also has its `side` field
// forced to the side it is assembled on, so a spec authored with the
// wrong side still lands on the correct shoulder/hip.
//
// Ground law (SPEC-ASSEMBLY + FEET ruling 2): if any foot is present,
// groundY is the max over the PRESENT feet of the DRAWN sole line,
//   footAnchorBody.y + soleY(foot)      (soleY = height - 4,
//   via parts/foot/attachFoot's soleYForFoot)
// — the line the sole is actually drawn on. (attachFoot also exports
// an ankle-derived groundYBody; SPEC-ASSEMBLY ruling 2 explicitly
// chooses the drawn sole, so that is what is gated here.) With no
// feet, groundY = max(ankleL.y, ankleR.y) — the footless character
// stands on its ankles (PARITY-LEGS ground-line law).
//
// height = groundY - min y over ALL outlines (the top of the head,
// normally). bbox = min/max over all outlines, body space.
//
// NOTE for the integrator: the part registries hold data only (no
// sampler references), so outlines are dispatched per type id to each
// part's per-type module — the generic sampler alias each type file
// exports (sampleOutline / sampleLegOutline / sampleHandOutline /
// sampleFootOutline). The shared data-model types and REST_POSE are
// canonical in ./types (SPEC-ASSEMBLY's data model) and are imported
// — and re-exported — from there; this module defines none of its own.

import type { RigPoint, TorsoAnchors } from '../parts/torso/types';
import type { HeadSpec, HeadTypeId } from '../parts/head/types';
import type { TorsoSpec, TorsoTypeId } from '../parts/torso/types';
import type { ArmSpec, ArmTypeId } from '../parts/arm/types';
import type { HandSpec, HandTypeId } from '../parts/hand/types';
import type { LegSpec, LegTypeId } from '../parts/leg/types';
import type { FootSpec, FootTypeId } from '../parts/foot/types';
import { REST_POSE } from './types';
import type {
  AssembledCharacter,
  CharacterBBox,
  CharacterJoints,
  CharacterOutlines,
  CharacterPartId,
  CharacterPose,
  CharacterSpec,
} from './types';

// The assembly output types and REST_POSE are canonical in ./types;
// re-exported here so existing imports from this module keep working.
export { REST_POSE } from './types';
export type {
  AssembledCharacter,
  CharacterBBox,
  CharacterJoints,
  CharacterOutlines,
  CharacterPartId,
  CharacterRig,
} from './types';

import { computeTorsoAnchors } from '../parts/torso/anchors';
import {
  applyTranslation,
  placeHeadOnTorso,
} from '../parts/torso/attachHead';
import { computeHeadAnchors } from '../parts/head/anchors';
import {
  placeArmOnTorso,
  transformPoint as transformArmPoint,
} from '../parts/arm/attachArm';
import { computeArmAnchors } from '../parts/arm/anchors';
import { computeArmJoints } from '../parts/arm/joints';
import {
  placeHandOnArm,
  transformPoint as transformHandPoint,
} from '../parts/hand/attachHand';
import { createDefaultHandSpec } from '../parts/hand/registry';
import {
  placeLegOnTorso,
  transformPoint as transformLegPoint,
} from '../parts/leg/attachLeg';
import { computeLegAnchors } from '../parts/leg/anchors';
import {
  placeFootOnLeg,
  soleYForFoot,
  transformPoint as transformFootPoint,
} from '../parts/foot/attachFoot';

// Per-type outline samplers (each part's type files; see header note).
import { sampleOutline as sampleRoundHead } from '../parts/head/round';
import { sampleOutline as sampleOvalTallHead } from '../parts/head/ovalTall';
import { sampleOutline as sampleWideFlatHead } from '../parts/head/wideFlat';
import { sampleOutline as sampleRoundSquareHead } from '../parts/head/roundSquare';
import { sampleOutline as samplePearHead } from '../parts/head/pear';
import { sampleOutline as sampleLongHead } from '../parts/head/long';

import { sampleOutline as sampleSlimTorso } from '../parts/torso/slim';
import { sampleOutline as sampleRegularTorso } from '../parts/torso/regular';
import { sampleOutline as sampleBroadTorso } from '../parts/torso/broad';
import { sampleOutline as sampleRoundBellyTorso } from '../parts/torso/roundBelly';
import { sampleOutline as sampleAthleticTorso } from '../parts/torso/athletic';
import { sampleOutline as sampleKidTorso } from '../parts/torso/kid';

import { sampleOutline as sampleSlimArm } from '../parts/arm/slim';
import { sampleOutline as sampleRegularArm } from '../parts/arm/regular';
import { sampleOutline as sampleLongArm } from '../parts/arm/long';
import { sampleOutline as sampleMuscularArm } from '../parts/arm/muscular';
import { sampleOutline as sampleKidArm } from '../parts/arm/kid';
import { sampleOutline as sampleElderThinArm } from '../parts/arm/elderThin';

import { sampleHandOutline as sampleRoundHand } from '../parts/hand/round';
import { sampleHandOutline as sampleOvalHand } from '../parts/hand/oval';
import { sampleHandOutline as sampleMittenHand } from '../parts/hand/mitten';
import { sampleHandOutline as sampleSoftSquareHand } from '../parts/hand/softSquare';
import { sampleHandOutline as sampleKidRoundHand } from '../parts/hand/kidRound';
import { sampleHandOutline as sampleLongHand } from '../parts/hand/long';

import { sampleLegOutline as sampleSlimLeg } from '../parts/leg/slim';
import { sampleLegOutline as sampleRegularLeg } from '../parts/leg/regular';
import { sampleLegOutline as sampleLongLeg } from '../parts/leg/long';
import { sampleLegOutline as sampleMuscularLeg } from '../parts/leg/muscular';
import { sampleLegOutline as sampleKidLeg } from '../parts/leg/kid';
import { sampleLegOutline as sampleElderThinLeg } from '../parts/leg/elderThin';

import { sampleFootOutline as sampleRoundToeFoot } from '../parts/foot/roundToe';
import { sampleFootOutline as sampleShoeFoot } from '../parts/foot/shoe';
import { sampleFootOutline as sampleSneakerFoot } from '../parts/foot/sneaker';
import { sampleFootOutline as sampleBootFoot } from '../parts/foot/boot';
import { sampleFootOutline as sampleKidShoeFoot } from '../parts/foot/kidShoe';
import { sampleFootOutline as sampleSandalFoot } from '../parts/foot/sandal';

type OutlineSampler<S> = (spec: S) => RigPoint[];

const HEAD_SAMPLERS: Record<HeadTypeId, OutlineSampler<HeadSpec>> = {
  round: sampleRoundHead,
  'oval-tall': sampleOvalTallHead,
  'wide-flat': sampleWideFlatHead,
  'round-square': sampleRoundSquareHead,
  pear: samplePearHead,
  long: sampleLongHead,
};

const TORSO_SAMPLERS: Record<TorsoTypeId, OutlineSampler<TorsoSpec>> = {
  slim: sampleSlimTorso,
  regular: sampleRegularTorso,
  broad: sampleBroadTorso,
  'round-belly': sampleRoundBellyTorso,
  athletic: sampleAthleticTorso,
  kid: sampleKidTorso,
};

const ARM_SAMPLERS: Record<ArmTypeId, OutlineSampler<ArmSpec>> = {
  slim: sampleSlimArm,
  regular: sampleRegularArm,
  long: sampleLongArm,
  muscular: sampleMuscularArm,
  kid: sampleKidArm,
  'elder-thin': sampleElderThinArm,
};

const HAND_SAMPLERS: Record<HandTypeId, OutlineSampler<HandSpec>> = {
  round: sampleRoundHand,
  oval: sampleOvalHand,
  mitten: sampleMittenHand,
  'soft-square': sampleSoftSquareHand,
  'kid-round': sampleKidRoundHand,
  long: sampleLongHand,
};

const LEG_SAMPLERS: Record<LegTypeId, OutlineSampler<LegSpec>> = {
  slim: sampleSlimLeg,
  regular: sampleRegularLeg,
  long: sampleLongLeg,
  muscular: sampleMuscularLeg,
  kid: sampleKidLeg,
  'elder-thin': sampleElderThinLeg,
};

const FOOT_SAMPLERS: Record<FootTypeId, OutlineSampler<FootSpec>> = {
  'round-toe': sampleRoundToeFoot,
  shoe: sampleShoeFoot,
  sneaker: sampleSneakerFoot,
  boot: sampleBootFoot,
  'kid-shoe': sampleKidShoeFoot,
  sandal: sampleSandalFoot,
};

function samplerFor<S extends { type: string }>(
  table: Record<string, OutlineSampler<S>>,
  spec: S,
  part: string,
): OutlineSampler<S> {
  const sampler = table[spec.type];
  if (!sampler) {
    throw new RangeError(
      `assemble: no outline sampler for ${part} type '${spec.type}'`,
    );
  }
  return sampler;
}

/**
 * Assemble one character into body space.
 *
 * Applies `pose` (default REST_POSE) to copies of the part specs —
 * the input `spec` and its part specs are never mutated — then builds
 * every part through its own sampler / attach / anchor APIs (see the
 * file header for the per-part composition table).
 *
 * Throws RangeError when a part type id has no sampler, or when a
 * part's own attach/anchor guard rejects its input (non-finite
 * anchors, degenerate forearm, ...): a detached part must fail loud,
 * never assemble silently.
 */
export function assembleCharacter(
  spec: CharacterSpec,
  pose: CharacterPose = REST_POSE,
): AssembledCharacter {
  // --- Posed copies (never mutate the caller's specs) ----------------
  const torsoSpec: TorsoSpec = {
    ...spec.torso,
    bend: pose.torsoBend,
    lean: pose.torsoLean,
  };
  const armLeftSpec: ArmSpec = {
    ...spec.armLeft,
    side: 'left',
    shoulderAngle: pose.armLeft.shoulderAngle,
    elbowBend: pose.armLeft.elbowBend,
  };
  const armRightSpec: ArmSpec = {
    ...spec.armRight,
    side: 'right',
    shoulderAngle: pose.armRight.shoulderAngle,
    elbowBend: pose.armRight.elbowBend,
  };
  const legLeftSpec: LegSpec = {
    ...spec.legLeft,
    side: 'left',
    hipAngle: pose.legLeft.hipAngle,
    kneeBend: pose.legLeft.kneeBend,
  };
  const legRightSpec: LegSpec = {
    ...spec.legRight,
    side: 'right',
    hipAngle: pose.legRight.hipAngle,
    kneeBend: pose.legRight.kneeBend,
  };
  // Absent hand = registry-default round hand (SPEC-ASSEMBLY).
  const handLeftSpec: HandSpec = spec.handLeft ?? createDefaultHandSpec('round');
  const handRightSpec: HandSpec = spec.handRight ?? createDefaultHandSpec('round');

  // --- Torso (its local space IS body space) --------------------------
  const torsoOutline = samplerFor(TORSO_SAMPLERS, torsoSpec, 'torso')(torsoSpec);
  // Anchors are FORMULA-ONLY here (no outline argument): the gated
  // canonical anchors at every layer are the spine+profile formula
  // values (the TORSO dumper calls computeTorsoAnchors(spec) with no
  // outline; the ASSEMBLY fixtures pin the formula anchors; the Rust
  // mirror is formula-only). Passing the sampled outline makes this
  // function refine the half-widths from the outline instead, which
  // deviates from the formula anchors — small for regular/kid
  // (<= 0.111, the old ASSEMBLY worst joint) but 9.0 rig units on
  // the broad torso, which the SCENE worker cross-backend gate
  // (PARITY-SCENE section 5.3) caught. Ruling recorded in
  // INTEGRATION-SCENE.md; the outline-refinement path of
  // computeTorsoAnchors remains available to non-assembly callers.
  const torsoAnchors: TorsoAnchors = computeTorsoAnchors(torsoSpec);

  // --- Head (neck-on-neck via the head part's own anchors) ------------
  const headLocal = samplerFor(HEAD_SAMPLERS, spec.head, 'head')(spec.head);
  const headAnchors = computeHeadAnchors(headLocal);
  const headTranslation = placeHeadOnTorso(
    {
      radius: spec.head.radius,
      squashY: spec.head.squashY,
      anchors: { neck: headAnchors.neck },
    },
    torsoAnchors,
  );
  const headOutline = headLocal.map((p) => applyTranslation(p, headTranslation));

  // --- Arms + hands ----------------------------------------------------
  const buildArm = (armSpec: ArmSpec) => {
    const local = samplerFor(ARM_SAMPLERS, armSpec, 'arm')(armSpec);
    const transform = placeArmOnTorso(armSpec, torsoAnchors, armSpec.side);
    return {
      outline: local.map((p) => transformArmPoint(p, transform)),
      joints: computeArmAnchors(armSpec, torsoAnchors, armSpec.side),
      transform,
    };
  };
  const armLeft = buildArm(armLeftSpec);
  const armRight = buildArm(armRightSpec);

  const buildHand = (
    handSpec: HandSpec,
    armSpec: ArmSpec,
    armTransform: ReturnType<typeof placeArmOnTorso>,
  ) => {
    const local = samplerFor(HAND_SAMPLERS, handSpec, 'hand')(handSpec);
    // Hand local -> arm local via the hand part's own placement (the
    // basis comes from the arm's LOCAL joints), then arm local -> body
    // via the arm's attach transform.
    const handTransform = placeHandOnArm(handSpec, computeArmJoints(armSpec));
    return local.map((p) =>
      transformArmPoint(transformHandPoint(p, handTransform), armTransform),
    );
  };
  const handLeftOutline = buildHand(handLeftSpec, armLeftSpec, armLeft.transform);
  const handRightOutline = buildHand(handRightSpec, armRightSpec, armRight.transform);

  // --- Legs + feet ------------------------------------------------------
  const buildLeg = (legSpec: LegSpec) => {
    const local = samplerFor(LEG_SAMPLERS, legSpec, 'leg')(legSpec);
    const transform = placeLegOnTorso(legSpec, torsoAnchors, legSpec.side);
    return {
      outline: local.map((p) => transformLegPoint(p, transform)),
      joints: computeLegAnchors(legSpec, torsoAnchors, legSpec.side),
    };
  };
  const legLeft = buildLeg(legLeftSpec);
  const legRight = buildLeg(legRightSpec);

  const outlines: CharacterOutlines = {
    torso: torsoOutline,
    head: headOutline,
    armLeft: armLeft.outline,
    armRight: armRight.outline,
    handLeft: handLeftOutline,
    handRight: handRightOutline,
    legLeft: legLeft.outline,
    legRight: legRight.outline,
  };

  const drawnSoles: number[] = [];
  const buildFoot = (
    footSpec: FootSpec,
    legJoints: typeof legLeft.joints,
    side: 'left' | 'right',
  ) => {
    const local = samplerFor(FOOT_SAMPLERS, footSpec, 'foot')(footSpec);
    const transform = placeFootOnLeg(footSpec, legJoints, side);
    // FEET ruling 2: the ground candidate is the DRAWN sole line.
    drawnSoles.push(legJoints.footAnchor.y + soleYForFoot(footSpec));
    return local.map((p) => transformFootPoint(p, transform));
  };
  if (spec.footLeft) {
    outlines.footLeft = buildFoot(spec.footLeft, legLeft.joints, 'left');
  }
  if (spec.footRight) {
    outlines.footRight = buildFoot(spec.footRight, legRight.joints, 'right');
  }

  // --- Joints (all body space, from the parts' own anchor functions) ---
  const joints: CharacterJoints = {
    neck: torsoAnchors.neck,
    shoulderL: armLeft.joints.shoulder,
    shoulderR: armRight.joints.shoulder,
    elbowL: armLeft.joints.elbow,
    elbowR: armRight.joints.elbow,
    wristL: armLeft.joints.wrist,
    wristR: armRight.joints.wrist,
    handAnchorL: armLeft.joints.handAnchor,
    handAnchorR: armRight.joints.handAnchor,
    hipL: torsoAnchors.hipL,
    hipR: torsoAnchors.hipR,
    kneeL: legLeft.joints.knee,
    kneeR: legRight.joints.knee,
    ankleL: legLeft.joints.ankle,
    ankleR: legRight.joints.ankle,
    footAnchorL: legLeft.joints.footAnchor,
    footAnchorR: legRight.joints.footAnchor,
  };

  // --- Ground, bbox, height ---------------------------------------------
  const groundY =
    drawnSoles.length > 0
      ? Math.max(...drawnSoles)
      : Math.max(joints.ankleL.y, joints.ankleR.y);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const outline of Object.values(outlines)) {
    if (!outline) continue;
    for (const p of outline) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  const bbox: CharacterBBox = { minX, minY, maxX, maxY };

  // --- Draw order (SPEC-ASSEMBLY canonical) ------------------------------
  const drawOrder: CharacterPartId[] = ['legLeft', 'legRight'];
  if (outlines.footLeft) drawOrder.push('footLeft');
  if (outlines.footRight) drawOrder.push('footRight');
  drawOrder.push(
    'torso',
    'armLeft',
    'armRight',
    'handLeft',
    'handRight',
    'head',
  );

  return {
    name: spec.name,
    outlines,
    joints,
    groundY,
    height: groundY - minY,
    bbox,
    drawOrder,
  };
}

/** Descriptive alias for assembleCharacter. */
export const assemble = assembleCharacter;
