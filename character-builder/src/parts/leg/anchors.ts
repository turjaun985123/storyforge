// UNVERIFIED — CI pending
// storyforge / character-builder — leg anchors in torso (body) space.
//
// The leg's joints (hip, knee, ankle, footAnchor) are computed in leg
// LOCAL space by the canonical FK of SPEC-LEGS.md, then re-exported
// here in BODY space: every local joint is pushed through the attach
// transform from ./attachLeg (mirror in x for the left leg, then
// translate onto the torso's hip anchor). Renderers and later parts
// (the feet batch attaches at footAnchor) should consume THESE
// body-space anchors, never local joints, once a leg is placed on a
// character. Mirrors ../arm/anchors.ts.
//
// Canonical FK (SPEC-LEGS.md, fixtures pin this — do not reinvent):
//   leg local space: origin = hip, +x = outward, +y DOWN,
//   angles in degrees, rad = deg * PI / 180.
//   dirThigh = (sin(hipAngle), cos(hipAngle))
//     (direction from the +y axis rotated toward +x by hipAngle;
//      0 deg = standing straight down)
//   knee = hip + dirThigh * thighLength
//   dirShin = (sin(hipAngle - kneeBend), cos(hipAngle - kneeBend))
//     (SIGN LAW: the shin angle is hipAngle MINUS kneeBend — a
//      positive kneeBend swings the shin backward / inward)
//   ankle = knee + dirShin * shinLength
//   footAnchor = ankle + dirShin * FOOT_STUB_LENGTH   (stub = 6 rig units)
// Lengths are the authored spec values verbatim: type multipliers
// and registry defaults are already baked into thighLength /
// shinLength before this module ever sees the spec (EFFECTIVE-VALUES
// LAW, SPEC-LEGS.md).
//
// Body-space consequence of the mirror law: for the LEFT leg every
// local +x (outward) offset becomes a body -x offset, so a stepping
// left leg reaches toward screen-left; the right leg is unmirrored.
// The hip joint itself is invariant: it lands exactly on the torso
// hipL / hipR anchor for both sides.

import type { LegJoints, LegSide, LegSpec } from './types';
import type { TorsoAnchors } from '../torso/types';
import { computeLegJoints, FOOT_STUB_LENGTH } from './joints';
import {
  placeLegOnTorso,
  transformPoint,
  type LegAttachTransform,
} from './attachLeg';

/** Stub length past the ankle where the feet batch will attach (rig units). */
export const FOOT_ANCHOR_STUB = FOOT_STUB_LENGTH;

/**
 * The leg's joints in leg LOCAL space, by the canonical FK in the
 * file header — this is ./joints' computeLegJoints, the single FK
 * implementation for the whole leg part (no second copy lives here).
 * Hip is always the local origin (0, 0). Exported under this name so
 * callers holding an attach transform (e.g. for a detached / posed
 * leg) can pair it with transformLegJoints.
 */
export function computeLegJointsLocal(spec: LegSpec): LegJoints {
  return computeLegJoints(spec);
}

/**
 * Re-export leg-local joints in torso (body) space given an attach
 * transform from placeLegOnTorso: each joint goes through
 * transformPoint (mirror in x for the left leg, then translate).
 */
export function transformLegJoints(
  joints: LegJoints,
  transform: LegAttachTransform,
): LegJoints {
  return {
    hip: transformPoint(joints.hip, transform),
    knee: transformPoint(joints.knee, transform),
    ankle: transformPoint(joints.ankle, transform),
    footAnchor: transformPoint(joints.footAnchor, transform),
  };
}

/**
 * Compute all leg anchors in torso (body) space: canonical FK in leg
 * local space, attached via placeLegOnTorso(legSpec, torsoAnchors,
 * side). `side` defaults to legSpec.side; the explicit argument wins.
 *
 * Guarantees:
 * - `hip` equals torsoAnchors.hipL (left) / hipR (right) exactly.
 * - Left-leg joints are x-mirrored relative to local space; right-leg
 *   joints are only translated.
 * - `footAnchor` is a stub 6 rig units past the ankle along dirShin
 *   (characters are footless by default; the feet batch attaches here).
 */
export function computeLegAnchors(
  legSpec: LegSpec,
  torsoAnchors: TorsoAnchors,
  side: LegSide = legSpec.side,
): LegJoints {
  const transform = placeLegOnTorso(legSpec, torsoAnchors, side);
  return transformLegJoints(computeLegJointsLocal(legSpec), transform);
}

/** Descriptive alias for computeLegAnchors. */
export const computeLegAnchorsInTorsoSpace = computeLegAnchors;
