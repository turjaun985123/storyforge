// UNVERIFIED — CI pending
// storyforge / character-builder — arm-on-torso attachment.
//
// Pure placement math: given an arm and the torso's anchors, compute
// the transform that moves the arm from its own local space into
// torso (body) space so the arm's shoulder point lands EXACTLY on the
// torso's shoulder anchor for that side. No geometry is built here,
// nothing is rendered; this module only answers "where does the arm
// go, and which way does it face?".
//
// Spaces involved:
// - Arm local space (SPEC-ARMS.md): origin = shoulder point (0, 0),
//   +x = OUTWARD (away from the body), +y DOWN. Local space is the
//   same for both arms: outward is always +x locally, whichever side
//   the arm belongs to.
// - Torso local / body space (SPEC-TORSO.md): origin = neck point,
//   +x right (screen), +y DOWN. TorsoAnchors names are SCREEN sides:
//   shoulderL is the screen-left shoulder (x smaller), shoulderR the
//   screen-right one.
//
// Mirror law: in body space, outward for the RIGHT arm is +x (same as
// local), but outward for the LEFT arm is -x. So the attach transform
// is a mirror in x for the left side and the identity in x for the
// right side:
//
//   mirrorX = -1  for side 'left'
//   mirrorX = +1  for side 'right'
//   bodyPoint = (translate.x + mirrorX * local.x, translate.y + local.y)
//
// Because the arm's local shoulder is its origin (0, 0), the
// translation IS the torso shoulder anchor verbatim:
//   translate = (side === 'left' ? shoulderL : shoulderR)
// and the shoulder lands on that anchor exactly (no overlap inset —
// unlike the head/neck joint, a shoulder ball sits ON its socket
// point; any visual overlap comes from the arm outline's shoulder
// cap, which extends behind the shoulder along -dirUpper, not from
// moving the joint).

import type { ArmSide, ArmSpec } from './types';
import type { RigPoint, TorsoAnchors } from '../torso/types';

/** ArmSide ('left' | 'right') is defined in ./types and re-used here. */

/**
 * Minimal arm input for attachment: placement depends only on which
 * side the arm belongs to. A full ArmSpec is assignable to this.
 */
export type ArmAttachInput = Pick<ArmSpec, 'side'>;

/**
 * The attach transform from arm local space to torso (body) space.
 * Apply it with transformPoint: mirror x first, then translate.
 */
export interface ArmAttachTransform {
  /** Add after mirroring: the torso shoulder anchor, verbatim. */
  translate: RigPoint;
  /** -1 for the left arm (local +x outward becomes body -x), +1 for the right. */
  mirrorX: -1 | 1;
}

/** Full placement result, for callers that want more than the transform. */
export interface ArmPlacement extends ArmAttachTransform {
  /** The side this placement was computed for. */
  side: ArmSide;
  /** Where the arm's shoulder point ends up, in torso space (= the shoulder anchor). */
  shoulderInTorsoSpace: RigPoint;
}

function requireFinite(value: number, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`attachArm: ${name} must be a finite number, got ${value}`);
  }
  return value;
}

function requireSide(side: ArmSide, name: string): ArmSide {
  if (side !== 'left' && side !== 'right') {
    throw new RangeError(`attachArm: ${name} must be 'left' or 'right', got ${side}`);
  }
  return side;
}

/** The torso shoulder anchor an arm side attaches to. */
export function torsoShoulderForSide(
  torsoAnchors: TorsoAnchors,
  side: ArmSide,
): RigPoint {
  const anchor = side === 'left' ? torsoAnchors.shoulderL : torsoAnchors.shoulderR;
  requireFinite(anchor.x, `torsoAnchors.shoulder${side === 'left' ? 'L' : 'R'}.x`);
  requireFinite(anchor.y, `torsoAnchors.shoulder${side === 'left' ? 'L' : 'R'}.y`);
  return { x: anchor.x, y: anchor.y };
}

/** Mirror factor for a side: left mirrors local +x onto body -x. */
export function mirrorXForSide(side: ArmSide): -1 | 1 {
  return requireSide(side, 'side') === 'left' ? -1 : 1;
}

/**
 * Full arm placement on a torso.
 *
 * `side` defaults to `armSpec.side`; when both are given the explicit
 * `side` argument wins (it names the torso anchor being attached to).
 * Throws RangeError on an unknown side or a non-finite torso shoulder
 * anchor — placement with a bad input would silently detach the arm,
 * so it fails loud (validation of authored specs still belongs to
 * validate.ts; this is a geometry-time guard only).
 */
export function placeArmOnTorsoDetailed(
  armSpec: ArmAttachInput,
  torsoAnchors: TorsoAnchors,
  side: ArmSide = armSpec.side,
): ArmPlacement {
  const resolvedSide = requireSide(side, 'side');
  const translate = torsoShoulderForSide(torsoAnchors, resolvedSide);
  return {
    translate,
    mirrorX: mirrorXForSide(resolvedSide),
    side: resolvedSide,
    shoulderInTorsoSpace: { x: translate.x, y: translate.y },
  };
}

/**
 * The attach transform that places an arm onto a torso:
 *   placeArmOnTorso(armSpec, torsoAnchors, side) -> { translate, mirrorX }
 * The arm's shoulder point (local origin) lands exactly on the torso's
 * shoulderL (side 'left') or shoulderR (side 'right') anchor. Apply
 * the result to arm-local points with transformPoint.
 */
export function placeArmOnTorso(
  armSpec: ArmAttachInput,
  torsoAnchors: TorsoAnchors,
  side: ArmSide = armSpec.side,
): ArmAttachTransform {
  const placement = placeArmOnTorsoDetailed(armSpec, torsoAnchors, side);
  return { translate: placement.translate, mirrorX: placement.mirrorX };
}

/**
 * Apply an attach transform to an arm-local point: mirror in x
 * (left arm only), then translate into torso space.
 *   (x, y) -> (translate.x + mirrorX * x, translate.y + y)
 * The shoulder (0, 0) maps to `translate` exactly, for either side.
 */
export function transformPoint(
  point: RigPoint,
  transform: ArmAttachTransform,
): RigPoint {
  requireFinite(point.x, 'point.x');
  requireFinite(point.y, 'point.y');
  requireFinite(transform.translate.x, 'transform.translate.x');
  requireFinite(transform.translate.y, 'transform.translate.y');
  if (transform.mirrorX !== -1 && transform.mirrorX !== 1) {
    throw new RangeError(
      `attachArm: transform.mirrorX must be -1 or 1, got ${transform.mirrorX}`,
    );
  }
  return {
    x: transform.translate.x + transform.mirrorX * point.x,
    y: transform.translate.y + point.y,
  };
}

/** Alias for transformPoint, kept for call-site readability. */
export const applyArmTransform = transformPoint;
