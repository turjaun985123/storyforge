// UNVERIFIED — CI pending
// storyforge / character-builder — hand anchors in ARM space.
//
// The hand is authored in its own local space (SPEC-HANDS.md: origin
// = wrist attach point, +y along the forearm pointing outward, +x =
// perpLeft of the forearm direction), then placed onto the arm by
// ./attachHand (placeHandOnArm: the hand origin lands exactly on the
// arm's handAnchor). The anchors exported here are the hand's named
// points pushed through that attach transform into ARM space.
// Renderers and later parts (props, held items, accessory anchors)
// should consume THESE arm-space anchors, never hand-local points,
// once a hand is placed on an arm.
//
// Anchor definitions (all in arm space):
//   wrist    — the arm's wrist joint, verbatim from the arm joints.
//              NOTE: this is NOT the hand's origin. The hand origin
//              sits on the handAnchor, one 6-unit stub past the
//              wrist (arm FK: handAnchor = wrist + dirFore * 6), so
//              wrist = handAnchor - dirFore * |handAnchor - wrist|.
//   centre   — the hand shape's centre: hand-local (0, size * 0.72)
//              mapped to arm space. The 0.72 factor is the SPEC-HANDS
//              overlap law: the shape overlaps the wrist by ~28% of
//              size so the hand reads as grown from the arm and the
//              joint never gaps.
//   tip      — the far end of the hand along the forearm:
//                tip = centre + dirFore * size * squashY
//              (the centre-relative extent along local +y is the
//              hand radius scaled by squashY — the EFFECTIVE value,
//              read straight off the spec per the effective-values
//              law; no type multiplier is applied here).
//   thumbTip — mitten only, an APPROXIMATION (see below); null for
//              every other hand type.
//
// Thumb approximation (type 'mitten' only): SPEC-HANDS.md gives the
// mitten a thumb bump = an extra circle of radius 0.42 * size whose
// centre sits at hand-local (+0.78 * size, centre.y - 0.10 * size),
// i.e. local (0.78 * size, size * 0.72 - 0.10 * size). The bump's
// outermost point along local +x is that centre plus one radius
// along +x, with the x offset scaled by squashX (the same effective
// squash the outline sampler applies to centre-relative x):
//   thumbTipLocal = ((0.78 + 0.42) * size * squashX,
//                    size * 0.72 - 0.10 * size)
//                 = (1.20 * size * squashX, 0.62 * size)
// mapped through the attach transform. This names where the thumb
// visually ends; the exact outline there comes from the mitten
// sampler's max-radius-per-angle merge, not from this anchor, so
// consumers must treat thumbTip as approximate (within the bump's
// own radius), never as an outline point.

import type { HandSpec } from './types';
import type { ArmJoints, RigPoint } from '../arm/types';
import {
  placeHandOnArm,
  transformPoint,
  type HandAttachTransform,
} from './attachHand';

/**
 * Hand shape centre distance from the wrist attach point, as a
 * fraction of size (SPEC-HANDS.md: centre = (0, size * 0.72)).
 */
export const HAND_CENTRE_FACTOR = 0.72;

/** Mitten thumb-bump centre x offset, as a fraction of size (SPEC-HANDS.md). */
export const THUMB_CENTRE_X_FACTOR = 0.78;

/** Mitten thumb-bump centre y offset above the centre, as a fraction of size. */
export const THUMB_CENTRE_Y_FACTOR = -0.1;

/** Mitten thumb-bump radius, as a fraction of size (SPEC-HANDS.md). */
export const THUMB_RADIUS_FACTOR = 0.42;

/** The hand's named points in arm space. See the file header for definitions. */
export interface HandAnchors {
  /** The arm's wrist joint, in arm space (verbatim from the arm joints). */
  wrist: RigPoint;
  /** The hand shape's centre, in arm space: local (0, size * 0.72) attached. */
  centre: RigPoint;
  /** Far end of the hand: centre + dirFore * size * squashY, in arm space. */
  tip: RigPoint;
  /**
   * Outermost thumb-bump point for type 'mitten', in arm space
   * (approximation — see the file header). Null for all other types,
   * which have no thumb bump in this batch.
   */
  thumbTip: RigPoint | null;
}

/** The hand shape centre in hand LOCAL space: (0, size * 0.72). */
export function handCentreLocal(handSpec: Pick<HandSpec, 'size'>): RigPoint {
  return { x: 0, y: handSpec.size * HAND_CENTRE_FACTOR };
}

/**
 * The mitten thumb tip in hand LOCAL space (approximation — see the
 * file header): ((0.78 + 0.42) * size * squashX, 0.62 * size).
 * Returns null for non-mitten types.
 */
export function thumbTipLocal(
  handSpec: Pick<HandSpec, 'type' | 'size' | 'squashX'>,
): RigPoint | null {
  if (handSpec.type !== 'mitten') return null;
  return {
    x:
      (THUMB_CENTRE_X_FACTOR + THUMB_RADIUS_FACTOR) *
      handSpec.size *
      handSpec.squashX,
    y: handSpec.size * (HAND_CENTRE_FACTOR + THUMB_CENTRE_Y_FACTOR),
  };
}

/**
 * Compute all hand anchors in arm space from a hand spec and a
 * precomputed attach transform (from placeHandOnArm), plus the
 * arm's wrist joint for the `wrist` anchor. Prefer
 * computeHandAnchors unless the caller already holds a transform
 * (e.g. for a detached / posed hand).
 *
 * Guarantees:
 * - `centre` is the attach image of local (0, size * 0.72).
 * - `tip` is exactly centre + dirFore * size * squashY, where
 *   dirFore is the transform's basisY.
 * - `thumbTip` is non-null exactly when handSpec.type is 'mitten'.
 */
export function handAnchorsFromTransform(
  handSpec: HandSpec,
  transform: HandAttachTransform,
  wrist: RigPoint,
): HandAnchors {
  const centre = transformPoint(handCentreLocal(handSpec), transform);
  const dirFore = transform.basisY;
  const tip: RigPoint = {
    x: centre.x + dirFore.x * handSpec.size * handSpec.squashY,
    y: centre.y + dirFore.y * handSpec.size * handSpec.squashY,
  };
  const thumbLocal = thumbTipLocal(handSpec);
  return {
    wrist: { x: wrist.x, y: wrist.y },
    centre,
    tip,
    thumbTip: thumbLocal === null ? null : transformPoint(thumbLocal, transform),
  };
}

/**
 * Compute all hand anchors in arm space: place the hand on the arm
 * with placeHandOnArm(handSpec, armJoints), then push the hand's
 * named local points through that transform. The `wrist` anchor is
 * the arm's wrist joint verbatim.
 */
export function computeHandAnchors(
  handSpec: HandSpec,
  armJoints: ArmJoints,
): HandAnchors {
  const transform = placeHandOnArm(handSpec, armJoints);
  return handAnchorsFromTransform(handSpec, transform, armJoints.wrist);
}

/** Descriptive alias for computeHandAnchors. */
export const computeHandAnchorsInArmSpace = computeHandAnchors;
