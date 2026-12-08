// UNVERIFIED — CI pending
// storyforge / character-builder — foot anchors.
//
// The foot's named contact/attach points, in two forms:
// - computeFootAnchorsLocal: in FOOT LOCAL space (SPEC-FEET.md:
//   origin = ankle attach point, +x forward / toe direction,
//   +y DOWN, rig units). Pure functions of the FootSpec.
// - computeFootAnchors: the same points pushed through the attach
//   transform from ./attachFoot, i.e. expressed in the LEG's parent
//   space — leg space as the caller supplied it (body space when the
//   legJoints passed in are the body-space joints from
//   ../leg/anchors.ts, which is the intended input; see attachFoot.ts
//   flagged assumption 3). Assembly, renderers and the ground-line
//   gate should consume THESE anchors, never recompute them.
//
// Local anchor definitions (all on purpose simple, derived from the
// SPEC-FEET.md canonical outline so anchors and outline agree):
//   soleY = height - ANKLE_DROP          (ANKLE_DROP = 4: the ankle
//     point is 4 units above the sole line inside the shoe)
//   The outline blob (SPEC-FEET.md) has centre
//     C = (0.16 * length, soleY - height/2 + 4),  rx = 0.60 * length
//   and its sole is the flat clamp at y = soleY, so every ground
//   contact anchor sits at y = soleY:
//   ankle     = (0, 0)                    the origin / attach point
//   toe       = (C.x + rx, soleY) = (0.76 * length, soleY)
//               — the blob's front extreme, at sole level
//   heel      = (toe.x - length, soleY) = (-0.24 * length, soleY)
//               — set so heel->toe spans EXACTLY `length`
//               (SPEC-FEET.md: length is the heel->toe distance)
//   soleMid   = midpoint(heel, toe) = (0.26 * length, soleY)
//   groundPoint = (0, soleY)
//               — the ankle projected STRAIGHT DOWN to the ground /
//               sole line (vertical projection: the foot frame is
//               ground-aligned, so this is a pure +y drop, never a
//               projection along the shin)
//
// FLAGGED: the blob's back extreme (C.x - rx = -0.44 * length) extends
// 0.20 * length BEHIND the heel anchor. That is deliberate: the heel
// anchor is the back of the heel->toe span the spec's `length` names,
// not the outline's rearmost point (the shoe's back overhangs the
// heel contact, as real shoes do). If the integrator wants the heel
// anchor ON the outline extreme, that is a spec amendment to
// SPEC-FEET.md, not a silent change here.
//
// NAMING NOTE for the parent-space form: anchors.ankle there is the
// foot's ankle ATTACH point placed in parent space — it equals the
// leg's footAnchor (the foot local origin lands there), NOT the
// leg's anatomical ankle joint. The ankle joint itself is
// legJoints.ankle (a.k.a. ankleInParentSpace in ./attachFoot), one
// stub (6 units along the shin) back from anchors.ankle. Likewise
// anchors.groundPoint.y is the foot's own sole line in parent space
// (footAnchor.y + soleY); the ASSEMBLY ground line the character
// stands on is groundYBody() in ./attachFoot, derived from the ankle
// joint — the two differ by the stub's vertical drop, exactly as
// flagged in attachFoot.ts assumption 1. Do not mix them.
//
// EFFECTIVE-VALUES LAW (SPEC-FEET.md): length / height are consumed
// verbatim; no type factor (n, ryFactor) enters any anchor — the
// sole-level extremes above are clamp-level points, which the type
// factors do not move.

import type { FootSpec, RigPoint } from './types';
import type { LegJoints, LegSide } from '../leg/types';
import {
  ANKLE_DROP,
  placeFootOnLeg,
  transformPoint,
  type FootAttachTransform,
} from './attachFoot';

/** The foot fields the anchor computation reads. */
export type FootAnchorInput = Pick<FootSpec, 'length' | 'height'>;

/** The foot's named anchors, in one consistent space (see header). */
export interface FootAnchors {
  /** Ankle attach point: the foot local origin (0, 0) locally. */
  ankle: RigPoint;
  /** Back of the heel->toe span, on the sole line. */
  heel: RigPoint;
  /** Front of the heel->toe span (the blob's front extreme), on the sole line. */
  toe: RigPoint;
  /** Midpoint of heel and toe, on the sole line. */
  soleMid: RigPoint;
  /** The ankle projected straight down to the ground / sole line. */
  groundPoint: RigPoint;
}

/** Blob centre x as a fraction of length (SPEC-FEET.md canonical outline). */
export const BLOB_CENTRE_X_FACTOR = 0.16;

/** Blob horizontal radius as a fraction of length (SPEC-FEET.md canonical outline). */
export const BLOB_RX_FACTOR = 0.6;

function requireFinite(value: number, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`foot anchors: ${name} must be a finite number, got ${value}`);
  }
  return value;
}

function requirePositive(value: number, name: string): number {
  requireFinite(value, name);
  if (value <= 0) {
    throw new RangeError(`foot anchors: ${name} must be > 0, got ${value}`);
  }
  return value;
}

/** Sole line in foot local space: soleY = height - ANKLE_DROP (SPEC-FEET.md). */
export function soleYForFoot(footSpec: FootAnchorInput): number {
  requirePositive(footSpec.height, 'footSpec.height');
  return footSpec.height - ANKLE_DROP;
}

/**
 * All foot anchors in FOOT LOCAL space, from the definitions in the
 * file header. Throws RangeError on non-finite or non-positive
 * length / height (a foot with no extent has no anchors; fail loud —
 * authored-spec validation still belongs to validate.ts).
 */
export function computeFootAnchorsLocal(footSpec: FootAnchorInput): FootAnchors {
  const length = requirePositive(footSpec.length, 'footSpec.length');
  const soleY = soleYForFoot(footSpec);
  const toeX = (BLOB_CENTRE_X_FACTOR + BLOB_RX_FACTOR) * length; // 0.76 * length
  const heelX = toeX - length; // -0.24 * length: heel->toe span == length
  return {
    ankle: { x: 0, y: 0 },
    heel: { x: heelX, y: soleY },
    toe: { x: toeX, y: soleY },
    soleMid: { x: (heelX + toeX) / 2, y: soleY },
    groundPoint: { x: 0, y: soleY },
  };
}

/** Alias matching the house naming pattern. */
export const footAnchorsLocal = computeFootAnchorsLocal;

/**
 * Re-express local foot anchors in the leg's parent space given an
 * attach transform from placeFootOnLeg: each anchor goes through
 * transformPoint (mirror in x for the left foot, then translate; no
 * rotation — the frame is ground-aligned). For the left foot the
 * toe lands at translate.x - 0.76 * length (toes point -x), for the
 * right at translate.x + 0.76 * length; heel, soleMid mirror the
 * same way, and every sole-level anchor stays at the same y
 * (translate.y + soleY) for both sides.
 */
export function transformFootAnchors(
  anchors: FootAnchors,
  transform: FootAttachTransform,
): FootAnchors {
  return {
    ankle: transformPoint(anchors.ankle, transform),
    heel: transformPoint(anchors.heel, transform),
    toe: transformPoint(anchors.toe, transform),
    soleMid: transformPoint(anchors.soleMid, transform),
    groundPoint: transformPoint(anchors.groundPoint, transform),
  };
}

/**
 * Compute all foot anchors in the leg's parent space (leg space as
 * supplied — body space for body-space joints): local anchors from
 * computeFootAnchorsLocal, attached via
 * placeFootOnLeg(footSpec, legJoints, side). See the header for the
 * ankle / groundPoint naming notes before consuming these.
 */
export function computeFootAnchors(
  footSpec: FootAnchorInput,
  legJoints: LegJoints,
  side: LegSide,
): FootAnchors {
  const transform = placeFootOnLeg(footSpec, legJoints, side);
  return transformFootAnchors(computeFootAnchorsLocal(footSpec), transform);
}

/** Alias matching the house naming pattern. */
export const footAnchorsInLegSpace = computeFootAnchors;
