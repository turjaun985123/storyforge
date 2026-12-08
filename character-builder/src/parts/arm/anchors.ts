// UNVERIFIED — CI pending
// storyforge / character-builder — arm anchors in torso (body) space.
//
// The arm's joints (shoulder, elbow, wrist, handAnchor) are computed
// in arm LOCAL space by the canonical FK of SPEC-ARMS.md, then
// re-exported here in BODY space: every local joint is pushed through
// the attach transform from ./attachArm (mirror in x for the left
// arm, then translate onto the torso's shoulder anchor). Renderers
// and later parts (the hand batch attaches at handAnchor) should
// consume THESE body-space anchors, never local joints, once an arm
// is placed on a character.
//
// Canonical FK (SPEC-ARMS.md, fixtures pin this — do not reinvent):
//   arm local space: origin = shoulder, +x = outward, +y DOWN,
//   angles in degrees, rad = deg * PI / 180.
//   dirUpper = (sin(shoulderAngle), cos(shoulderAngle))
//     (direction from the +y axis rotated toward +x by shoulderAngle;
//      0 deg = hanging straight down)
//   elbow = shoulder + dirUpper * upperLength
//   dirFore = (sin(shoulderAngle + elbowBend), cos(shoulderAngle + elbowBend))
//   wrist = elbow + dirFore * foreLength
//   handAnchor = wrist + dirFore * HAND_ANCHOR_STUB   (stub = 6 rig units)
// Lengths are the authored spec values verbatim: type multipliers
// and registry defaults are already baked into upperLength /
// foreLength before this module ever sees the spec.
//
// Body-space consequence of the mirror law: for the LEFT arm every
// local +x (outward) offset becomes a body -x offset, so a raised
// left arm reaches toward screen-left; the right arm is unmirrored.
// The shoulder joint itself is invariant: it lands exactly on the
// torso shoulderL / shoulderR anchor for both sides.

import type { ArmJoints, ArmSide, ArmSpec } from './types';
import type { TorsoAnchors } from '../torso/types';
import { computeArmJoints, HAND_STUB_LENGTH } from './joints';
import {
  placeArmOnTorso,
  transformPoint,
  type ArmAttachTransform,
} from './attachArm';

/** Stub length past the wrist where the hand batch will attach (rig units). */
export const HAND_ANCHOR_STUB = HAND_STUB_LENGTH;

/**
 * The arm's joints in arm LOCAL space, by the canonical FK in the
 * file header — this is ./joints' computeArmJoints, the single FK
 * implementation for the whole arm part (no second copy lives here).
 * Shoulder is always the local origin (0, 0). Exported under this
 * name so callers holding an attach transform (e.g. for a detached /
 * posed arm) can pair it with transformArmJoints.
 */
export function computeArmJointsLocal(spec: ArmSpec): ArmJoints {
  return computeArmJoints(spec);
}

/**
 * Re-export arm-local joints in torso (body) space given an attach
 * transform from placeArmOnTorso: each joint goes through
 * transformPoint (mirror in x for the left arm, then translate).
 */
export function transformArmJoints(
  joints: ArmJoints,
  transform: ArmAttachTransform,
): ArmJoints {
  return {
    shoulder: transformPoint(joints.shoulder, transform),
    elbow: transformPoint(joints.elbow, transform),
    wrist: transformPoint(joints.wrist, transform),
    handAnchor: transformPoint(joints.handAnchor, transform),
  };
}

/**
 * Compute all arm anchors in torso (body) space: canonical FK in arm
 * local space, attached via placeArmOnTorso(armSpec, torsoAnchors,
 * side). `side` defaults to armSpec.side; the explicit argument wins.
 *
 * Guarantees:
 * - `shoulder` equals torsoAnchors.shoulderL (left) / shoulderR
 *   (right) exactly.
 * - Left-arm joints are x-mirrored relative to local space; right-arm
 *   joints are only translated.
 */
export function computeArmAnchors(
  armSpec: ArmSpec,
  torsoAnchors: TorsoAnchors,
  side: ArmSide = armSpec.side,
): ArmJoints {
  const transform = placeArmOnTorso(armSpec, torsoAnchors, side);
  return transformArmJoints(computeArmJointsLocal(armSpec), transform);
}

/** Descriptive alias for computeArmAnchors. */
export const computeArmAnchorsInTorsoSpace = computeArmAnchors;
