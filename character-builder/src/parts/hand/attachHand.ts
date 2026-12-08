// UNVERIFIED — CI pending
// storyforge / character-builder — hand-on-arm attachment.
//
// Pure placement math: given a hand and an arm's joints, compute the
// transform that moves the hand from its own local space into ARM
// space so the hand's origin (its wrist attach point) lands EXACTLY
// on the arm's handAnchor. No geometry is built here, nothing is
// rendered; this module only answers "where does the hand go, and
// which way does it grow?".
//
// NOTE on placement.ts: SPEC-HANDS.md placement formulas do not yet
// live in a shared ./placement module (no such file exists in this
// batch's tree at write time), so the formula is implemented INLINE
// in this file, verbatim from the spec, below. If a placement.ts is
// added later it must reproduce this math exactly, and this module
// should then re-export it instead of owning a second copy.
//
// Spaces involved:
// - Hand local space (SPEC-HANDS.md): origin = wrist attach point,
//   +y = along the forearm direction pointing OUTWARD (the hand
//   grows +y from the wrist; its shape centre is (0, size * 0.72)),
//   +x = perpendicular to the forearm: perpLeft of the forearm
//   direction. Units = rig units.
// - Arm space (SPEC-ARMS.md): origin = shoulder point, +x = outward
//   (away from the body, local space always +x outward; the arm's
//   own attach step mirrors for the left side later), +y DOWN.
//   The arm's joints (shoulder / elbow / wrist / handAnchor) are
//   computed in this space by the canonical arm FK.
//
// Placement formula (SPEC-HANDS.md, inline — see note above):
//   dirFore  = (handAnchor - wrist) / |handAnchor - wrist|
//              (the arm FK defines handAnchor = wrist + dirFore * 6,
//              so this recovers the forearm direction from the joints
//              alone, with no need to re-run the FK or know the arm's
//              angles; for a non-degenerate arm |handAnchor - wrist|
//              is exactly the 6-unit stub length)
//   perpLeft = (dirFore.y, -dirFore.x)
//              (ARMS-pinned formula: for dir (dx, dy), perpLeft =
//              (dy, -dx); a unit direction gives a unit perpendicular,
//              applied as written with NO renormalisation)
//   armPoint = handAnchor
//            + perpLeft * local.x
//            + dirFore  * local.y
//
// Because the hand's local origin (0, 0) is its wrist attach point,
// the translation IS the arm's handAnchor verbatim:
//   translate = handAnchor
// and the origin lands on that anchor exactly (no overlap inset —
// the wrist overlap that keeps the joint from gapping lives in the
// hand's own geometry: its shape centre sits at (0, size * 0.72),
// so the shape's top reaches back over the wrist; the joint point
// itself is not moved).

import type { HandSpec } from './types';
import type { ArmJoints, RigPoint } from '../arm/types';

/**
 * Minimal hand input for attachment: placement depends only on the
 * hand's size/squash being sane values (the basis itself comes from
 * the arm's joints). A full HandSpec is assignable to this.
 */
export type HandAttachInput = Pick<HandSpec, 'size' | 'squashX' | 'squashY'>;

/**
 * The attach transform from hand local space to arm space. Apply it
 * with transformPoint: basis combination first, then translate.
 *   armPoint = translate + basisX * local.x + basisY * local.y
 */
export interface HandAttachTransform {
  /** Add after the basis combination: the arm's handAnchor, verbatim. */
  translate: RigPoint;
  /** Local +x axis in arm space: perpLeft of the forearm direction. */
  basisX: RigPoint;
  /** Local +y axis in arm space: the forearm direction (dirFore). */
  basisY: RigPoint;
}

/** Full placement result, for callers that want more than the transform. */
export interface HandPlacement extends HandAttachTransform {
  /** The arm's wrist joint, in arm space (verbatim from the joints). */
  wrist: RigPoint;
  /** Where the hand's origin ends up, in arm space (= the handAnchor). */
  handAnchorInArmSpace: RigPoint;
  /** Forearm direction recovered from the joints (unit vector). */
  dirFore: RigPoint;
  /** perpLeft of dirFore: (dirFore.y, -dirFore.x), unit vector. */
  perpLeft: RigPoint;
}

function requireFinite(value: number, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`attachHand: ${name} must be a finite number, got ${value}`);
  }
  return value;
}

function requirePoint(point: RigPoint, name: string): RigPoint {
  requireFinite(point.x, `${name}.x`);
  requireFinite(point.y, `${name}.y`);
  return point;
}

/**
 * Forearm direction recovered from an arm's joints:
 *   dirFore = (handAnchor - wrist) / |handAnchor - wrist|
 * Throws RangeError when the wrist and handAnchor coincide (or are
 * non-finite): a degenerate forearm has no direction, and placing a
 * hand on it would silently detach the hand, so it fails loud
 * (validation of authored specs still belongs to validate.ts; this
 * is a geometry-time guard only).
 */
export function dirForeFromJoints(armJoints: ArmJoints): RigPoint {
  requirePoint(armJoints.wrist, 'armJoints.wrist');
  requirePoint(armJoints.handAnchor, 'armJoints.handAnchor');
  const dx = armJoints.handAnchor.x - armJoints.wrist.x;
  const dy = armJoints.handAnchor.y - armJoints.wrist.y;
  const length = Math.hypot(dx, dy);
  if (!(length > 0) || !Number.isFinite(length)) {
    throw new RangeError(
      `attachHand: armJoints wrist and handAnchor must differ, got wrist ` +
        `(${armJoints.wrist.x}, ${armJoints.wrist.y}) and handAnchor ` +
        `(${armJoints.handAnchor.x}, ${armJoints.handAnchor.y})`,
    );
  }
  return { x: dx / length, y: dy / length };
}

/**
 * Left perpendicular, ARMS-pinned formula verbatim: for a direction
 * (dx, dy), perpLeft = (dy, -dx). No renormalisation (unit in ->
 * unit out). This is the hand local +x axis in arm space.
 */
export function perpLeftOf(dir: RigPoint): RigPoint {
  requirePoint(dir, 'dir');
  return { x: dir.y, y: -dir.x };
}

/**
 * Full hand placement on an arm.
 *
 * The handSpec contributes only a sanity guard: size must be a
 * positive finite number and the squash factors finite, so a broken
 * spec fails here instead of producing a transform for a hand that
 * can never be drawn. The basis itself is entirely determined by
 * the arm's joints. Throws RangeError on a degenerate forearm (see
 * dirForeFromJoints) or non-finite joint coordinates.
 */
export function placeHandOnArmDetailed(
  handSpec: HandAttachInput,
  armJoints: ArmJoints,
): HandPlacement {
  requireFinite(handSpec.size, 'handSpec.size');
  if (handSpec.size <= 0) {
    throw new RangeError(`attachHand: handSpec.size must be > 0, got ${handSpec.size}`);
  }
  requireFinite(handSpec.squashX, 'handSpec.squashX');
  requireFinite(handSpec.squashY, 'handSpec.squashY');
  requirePoint(armJoints.wrist, 'armJoints.wrist');
  requirePoint(armJoints.handAnchor, 'armJoints.handAnchor');

  const dirFore = dirForeFromJoints(armJoints);
  const perpLeft = perpLeftOf(dirFore);
  const translate: RigPoint = {
    x: armJoints.handAnchor.x,
    y: armJoints.handAnchor.y,
  };
  return {
    translate,
    basisX: perpLeft,
    basisY: dirFore,
    wrist: { x: armJoints.wrist.x, y: armJoints.wrist.y },
    handAnchorInArmSpace: { x: translate.x, y: translate.y },
    dirFore,
    perpLeft,
  };
}

/**
 * The attach transform that places a hand onto an arm:
 *   placeHandOnArm(handSpec, armJoints) -> { translate, basisX, basisY }
 * The hand's origin (local (0, 0), its wrist attach point) lands
 * exactly on the arm's handAnchor. Apply the result to hand-local
 * points with transformPoint.
 */
export function placeHandOnArm(
  handSpec: HandAttachInput,
  armJoints: ArmJoints,
): HandAttachTransform {
  const placement = placeHandOnArmDetailed(handSpec, armJoints);
  return {
    translate: placement.translate,
    basisX: placement.basisX,
    basisY: placement.basisY,
  };
}

/**
 * Apply an attach transform to a hand-local point:
 *   (x, y) -> translate + basisX * x + basisY * y
 * i.e. handAnchor + perpLeft * local.x + dirFore * local.y.
 * The hand origin (0, 0) maps to `translate` (the handAnchor)
 * exactly, and the hand shape centre (0, size * 0.72) maps to
 * handAnchor + dirFore * size * 0.72 — the hand grows outward along
 * the forearm, as the charter's connected-geometry law requires.
 */
export function transformPoint(
  point: RigPoint,
  transform: HandAttachTransform,
): RigPoint {
  requirePoint(point, 'point');
  requirePoint(transform.translate, 'transform.translate');
  requirePoint(transform.basisX, 'transform.basisX');
  requirePoint(transform.basisY, 'transform.basisY');
  return {
    x:
      transform.translate.x +
      transform.basisX.x * point.x +
      transform.basisY.x * point.y,
    y:
      transform.translate.y +
      transform.basisX.y * point.x +
      transform.basisY.y * point.y,
  };
}

/** Alias for transformPoint, kept for call-site readability. */
export const applyHandTransform = transformPoint;

/** Alias for transformPoint, kept for call-site readability. */
export const transformHandPoint = transformPoint;
