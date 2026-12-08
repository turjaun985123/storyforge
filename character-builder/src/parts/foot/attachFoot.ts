// UNVERIFIED — CI pending
// storyforge / character-builder — foot-on-leg attachment.
//
// Pure placement math: given a foot and a leg's joints, compute the
// transform that moves the foot from its own local space into the
// leg's parent space (torso/body space when the joints are body-space
// joints — see "Which space are legJoints in?" below). No geometry is
// built here, nothing is rendered; this module only answers "where
// does the foot go, and which way do its toes point?". Mirrors
// ../leg/attachLeg.ts in shape.
//
// THE FOOT FRAME IS GROUND-ALIGNED — this is the whole point of this
// module, and it is where feet differ from hands. A hand grows ALONG
// the forearm (its frame rotates with the arm); a foot does NOT align
// to the shin. However the shin is tilted, a standing foot's sole
// stays flat on the ground, so the foot frame is never rotated:
//
// - Origin: the leg's footAnchor point (SPEC-FEET.md: the foot local
//   origin is the ankle attach point, "the leg footAnchor lands
//   here"). translate IS legJoints.footAnchor, verbatim.
// - +y in foot local space maps to STRAIGHT DOWN in the parent space
//   (+y down, torso/body convention) — NOT along dirShin. A point's
//   y is never mixed with x: there is no rotation term at all.
// - +x in foot local space is FORWARD (the toe direction, SPEC-FEET.md)
//   and is mirrored by side: for the RIGHT foot forward is body +x,
//   for the LEFT foot forward is body -x (left toes point -x in body
//   space, right toes point +x). So:
//
//   mirrorX = -1  for side 'left'
//   mirrorX = +1  for side 'right'
//   parentPoint = (translate.x + mirrorX * local.x, translate.y + local.y)
//
// Consequence, stated plainly: because there is no rotation, the shin
// can lean (pose B, a step, a kick) while the foot stays level — the
// ankle joint absorbs the angle difference visually, exactly as a real
// foot stays flat while the shin above it tilts. An implementation
// that rotates the foot by the shin angle (hipAngle - kneeBend) is
// WRONG here, however natural it looks for other parts.
//
// GROUND COMPUTATION (exact formula used by this module):
//
//   The ankle point in parent space is recovered from the footAnchor
//   by removing the leg's 6-unit foot stub, which the leg FK lays
//   along the shin (SPEC-LEGS.md: footAnchor = ankle + dirShin * 6):
//
//     stubVec         = legJoints.footAnchor - legJoints.ankle
//                       (length 6 by FK; direction = dirShin in the
//                        parent space the joints are expressed in)
//     ankleParent     = legJoints.footAnchor - stubVec
//                     = legJoints.ankle        (same point, derived
//                       from the footAnchor as the task specifies)
//     groundY(parent) = ankleParent.y + (footSpec.height - ANKLE_DROP)
//                     = ankleParent.y + soleY
//   where ANKLE_DROP = 4 (SPEC-FEET.md: the ankle point sits 4 units
//   above the sole line inside the shoe) and soleY = height - 4 is
//   the sole line in foot LOCAL space.
//
//   In the task's naming, "footAnchorBody" is that stub-corrected
//   point: the leg's footAnchor (in body space) MINUS the 6-unit stub
//   along the shin, i.e. the ankle in body space, and the formula is
//     groundY(body) = footAnchorBody.y + (height - 4).
//
// WHY THE GROUND IS NOT DERIVED FROM THE RAW footAnchor:
// PARITY-LEGS.md §2 (ground-line law) is explicit — the character
// stands on the ANKLE, never on footAnchor: standing on footAnchor
// sinks the character by the stub's drop along the shin. So the
// assembly ground line is groundY above, derived from the ankle.
//
// FLAGGED ASSUMPTIONS / OPEN SEAM (integrator: read before wiring):
// 1. Because the foot ORIGIN is the raw footAnchor while the ground
//    line is derived from the stub-corrected ankle, the foot's own
//    sole in parent space sits at
//      soleY(parent) = footAnchor.y + (height - 4)
//                    = groundY + stubVec.y
//    i.e. lower than groundY by stubVec.y = dirShin.y * 6 (≈ 5.94
//    units at pose A, shin at 8°). If the assembly wants the drawn
//    sole to lie EXACTLY on groundY, the foot origin must instead be
//    the stub-corrected ankle point (ankleParent); this module
//    exports ankleInParentSpace in the detailed placement so the
//    assembly batch can make that call. This file follows the task's
//    literal origin law (origin = footAnchor) and flags the gap
//    rather than silently choosing.
// 2. The stub length is assumed to be exactly FOOT_STUB_LENGTH = 6
//    (SPEC-LEGS.md FK). groundYBody does NOT assume it: it derives
//    stubVec from the two joints it is given, so it stays correct
//    for any stub the leg layer actually produced; the 6 is only
//    used by stubDirectionBody's validation-free normalisation and
//    is documented wherever it appears.
// 3. Which space are legJoints in? This module is space-agnostic: it
//    returns points in WHATEVER space the input joints are in. The
//    intended input is the BODY-space joints from
//    ../leg/anchors.ts (computeLegAnchors — "later parts should
//    consume THESE body-space anchors"), in which case translate,
//    groundY etc. are body-space values and "straight down" is body
//    +y. Passing leg-LOCAL joints yields leg-local results (and
//    "down" is then leg-local +y, which is NOT body down once the
//    leg is mirrored/leaning) — callers must pass body-space joints
//    for the ground-aligned law to mean what it says.
// 4. `side` is the BODY side whose foot this is (screen side in body
//    space, as in attachLeg). It is an explicit argument because
//    FootSpec carries no side field (SPEC-FEET.md data model).
// 5. footSpec fields are EFFECTIVE values (SPEC-FEET.md): height is
//    consumed verbatim; no type factor is applied here.

import type { FootSpec } from './types';
import type { LegJoints, LegSide, RigPoint } from '../leg/types';

/** The ankle point sits this far above the sole line inside the shoe (SPEC-FEET.md). */
export const ANKLE_DROP = 4;

/** Length of the leg's foot stub: footAnchor = ankle + dirShin * 6 (SPEC-LEGS.md). */
export const FOOT_STUB_LENGTH = 6;

/** Minimal foot input for attachment: placement and ground read only `height`. */
export type FootAttachInput = Pick<FootSpec, 'height'>;

/**
 * The attach transform from foot local space to the leg's parent
 * space. Ground-aligned: NO rotation — apply with transformPoint:
 * mirror x first, then translate.
 */
export interface FootAttachTransform {
  /** Add after mirroring: the leg's footAnchor, verbatim. */
  translate: RigPoint;
  /** -1 for the left foot (local +x forward becomes body -x), +1 for the right. */
  mirrorX: -1 | 1;
}

/** Full placement result, for callers that want more than the transform. */
export interface FootPlacement extends FootAttachTransform {
  /** The body side this placement was computed for. */
  side: LegSide;
  /** Where the foot's local origin ends up (= legJoints.footAnchor). */
  originInParentSpace: RigPoint;
  /** The raw footAnchor, in the parent space of the input joints. */
  footAnchorInParentSpace: RigPoint;
  /**
   * The stub-corrected ankle point: footAnchor - (footAnchor - ankle).
   * This is the task's "footAnchorBody" point for the ground formula.
   */
  ankleInParentSpace: RigPoint;
  /** Sole line of the foot local frame, in foot local space: height - ANKLE_DROP. */
  soleY: number;
  /** The foot's own sole in parent space: origin.y + soleY. See flagged assumption 1. */
  soleYInParentSpace: number;
  /**
   * The assembly ground line in parent space, from the stub-corrected
   * ankle: ankleInParentSpace.y + (height - ANKLE_DROP). The
   * character stands on THIS line (PARITY-LEGS.md ground-line law).
   */
  groundY: number;
}

function requireFinite(value: number, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`attachFoot: ${name} must be a finite number, got ${value}`);
  }
  return value;
}

function requirePoint(point: RigPoint, name: string): RigPoint {
  requireFinite(point.x, `${name}.x`);
  requireFinite(point.y, `${name}.y`);
  return point;
}

function requireSide(side: LegSide, name: string): LegSide {
  if (side !== 'left' && side !== 'right') {
    throw new RangeError(`attachFoot: ${name} must be 'left' or 'right', got ${side}`);
  }
  return side;
}

function requireHeight(footSpec: FootAttachInput): number {
  requireFinite(footSpec.height, 'footSpec.height');
  if (footSpec.height <= 0) {
    throw new RangeError(`attachFoot: footSpec.height must be > 0, got ${footSpec.height}`);
  }
  return footSpec.height;
}

/** Mirror factor for a side: left foot's forward (+x local) points to body -x. */
export function mirrorXForSide(side: LegSide): -1 | 1 {
  return requireSide(side, 'side') === 'left' ? -1 : 1;
}

/** Sole line in foot local space: soleY = height - ANKLE_DROP (SPEC-FEET.md). */
export function soleYForFoot(footSpec: FootAttachInput): number {
  return requireHeight(footSpec) - ANKLE_DROP;
}

/**
 * The stub vector in the parent space of the given joints:
 *   stubVec = footAnchor - ankle
 * By the leg FK this is dirShin * 6 in that space; it is derived from
 * the joints as given, never assumed (see flagged assumption 2).
 */
export function stubVector(legJoints: LegJoints): RigPoint {
  requirePoint(legJoints.ankle, 'legJoints.ankle');
  requirePoint(legJoints.footAnchor, 'legJoints.footAnchor');
  return {
    x: legJoints.footAnchor.x - legJoints.ankle.x,
    y: legJoints.footAnchor.y - legJoints.ankle.y,
  };
}

/**
 * Unit shin direction in the parent space of the given joints,
 * recovered from the stub: dirShin = (footAnchor - ankle) / |stub|.
 * Throws RangeError if the stub has zero length (degenerate joints —
 * no shin direction exists to correct along).
 */
export function stubDirectionBody(legJoints: LegJoints): RigPoint {
  const stub = stubVector(legJoints);
  const length = Math.hypot(stub.x, stub.y);
  if (!(length > 0)) {
    throw new RangeError(
      `attachFoot: leg stub (footAnchor - ankle) must have non-zero length, got ${length}`,
    );
  }
  return { x: stub.x / length, y: stub.y / length };
}

/**
 * The stub-corrected ankle point in parent space — the task's
 * "footAnchorBody": the leg's footAnchor minus the 6-unit stub along
 * the shin:
 *   footAnchor - stubVec = footAnchor - (footAnchor - ankle) = ankle
 * Computed via the footAnchor derivation (not by returning
 * legJoints.ankle directly) so the formula in the header is the code.
 */
export function ankleInParentSpace(legJoints: LegJoints): RigPoint {
  const stub = stubVector(legJoints);
  return {
    x: legJoints.footAnchor.x - stub.x,
    y: legJoints.footAnchor.y - stub.y,
  };
}

/**
 * The assembly ground line in the parent space of the given joints:
 *   groundY = footAnchorBody.y + (height - ANKLE_DROP)
 * where footAnchorBody is the stub-corrected ankle point above
 * (SPEC-FEET.md ground law; PARITY-LEGS.md: stand on the ankle,
 * never on footAnchor).
 */
export function groundYBody(footSpec: FootAttachInput, legJoints: LegJoints): number {
  const soleY = soleYForFoot(footSpec);
  return ankleInParentSpace(legJoints).y + soleY;
}

/** Alias for groundYBody, named for assembly call sites. */
export const groundLineY = groundYBody;

/**
 * Full foot placement on a leg.
 *
 * Throws RangeError on an unknown side, a non-finite joint, or a
 * non-positive foot height — placement with a bad input would
 * silently detach or sink the foot, so it fails loud (validation of
 * authored specs still belongs to validate.ts; this is a
 * geometry-time guard only).
 */
export function placeFootOnLegDetailed(
  footSpec: FootAttachInput,
  legJoints: LegJoints,
  side: LegSide,
): FootPlacement {
  const resolvedSide = requireSide(side, 'side');
  const soleY = soleYForFoot(footSpec);
  requirePoint(legJoints.footAnchor, 'legJoints.footAnchor');
  const ankle = ankleInParentSpace(legJoints);
  const translate: RigPoint = {
    x: legJoints.footAnchor.x,
    y: legJoints.footAnchor.y,
  };
  return {
    translate,
    mirrorX: mirrorXForSide(resolvedSide),
    side: resolvedSide,
    originInParentSpace: { x: translate.x, y: translate.y },
    footAnchorInParentSpace: { x: translate.x, y: translate.y },
    ankleInParentSpace: ankle,
    soleY,
    soleYInParentSpace: translate.y + soleY,
    groundY: ankle.y + soleY,
  };
}

/**
 * The attach transform that places a foot onto a leg:
 *   placeFootOnLeg(footSpec, legJoints, side) -> { translate, mirrorX }
 * translate is the leg's footAnchor verbatim (the foot local origin
 * lands exactly there); mirrorX is -1 for 'left' (toes point -x in
 * body space), +1 for 'right'. The frame is ground-aligned — no
 * rotation, whatever the shin angle. Apply the result to foot-local
 * points with transformPoint.
 */
export function placeFootOnLeg(
  footSpec: FootAttachInput,
  legJoints: LegJoints,
  side: LegSide,
): FootAttachTransform {
  const placement = placeFootOnLegDetailed(footSpec, legJoints, side);
  return { translate: placement.translate, mirrorX: placement.mirrorX };
}

/**
 * Apply an attach transform to a foot-local point: mirror in x
 * (left foot only), then translate. NO rotation — local +y stays
 * straight down in the parent space (the ground-aligned law):
 *   (x, y) -> (translate.x + mirrorX * x, translate.y + y)
 * The foot origin (0, 0) maps to `translate` exactly, for either side,
 * and the local sole line (y = soleY) maps to the horizontal line
 * y = translate.y + soleY, for any shin angle.
 */
export function transformPoint(
  point: RigPoint,
  transform: FootAttachTransform,
): RigPoint {
  requireFinite(point.x, 'point.x');
  requireFinite(point.y, 'point.y');
  requireFinite(transform.translate.x, 'transform.translate.x');
  requireFinite(transform.translate.y, 'transform.translate.y');
  if (transform.mirrorX !== -1 && transform.mirrorX !== 1) {
    throw new RangeError(
      `attachFoot: transform.mirrorX must be -1 or 1, got ${transform.mirrorX}`,
    );
  }
  return {
    x: transform.translate.x + transform.mirrorX * point.x,
    y: transform.translate.y + point.y,
  };
}

/** Alias for transformPoint, kept for call-site readability. */
export const applyFootTransform = transformPoint;
