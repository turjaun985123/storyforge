// UNVERIFIED — CI pending
// storyforge / character-builder — leg-on-torso attachment.
//
// Pure placement math: given a leg and the torso's anchors, compute
// the transform that moves the leg from its own local space into
// torso (body) space so the leg's hip point lands EXACTLY on the
// torso's hip anchor for that side. No geometry is built here,
// nothing is rendered; this module only answers "where does the leg
// go, and which way does it face?". Mirrors ../arm/attachArm.ts.
//
// Spaces involved:
// - Leg local space (SPEC-LEGS.md): origin = hip point (0, 0),
//   +x = OUTWARD (away from the body), +y DOWN. Local space is the
//   same for both legs: outward is always +x locally, whichever side
//   the leg belongs to.
// - Torso local / body space (SPEC-TORSO.md): origin = neck point,
//   +x right (screen), +y DOWN. TorsoAnchors names are SCREEN sides:
//   hipL is the screen-left hip (x smaller), hipR the screen-right one.
//
// Mirror law: in body space, outward for the RIGHT leg is +x (same
// as local), but outward for the LEFT leg is -x. So the attach
// transform is a mirror in x for the left side and the identity in
// x for the right side:
//
//   mirrorX = -1  for side 'left'
//   mirrorX = +1  for side 'right'
//   bodyPoint = (translate.x + mirrorX * local.x, translate.y + local.y)
//
// Because the leg's local hip is its origin (0, 0), the translation
// IS the torso hip anchor verbatim:
//   translate = (side === 'left' ? hipL : hipR)
// and the hip lands on that anchor exactly (no overlap inset — the
// hip joint sits ON its socket point; any visual overlap comes from
// the leg outline's hip cap, which extends behind the hip along
// -dirThigh, not from moving the joint).

import type { LegSide, LegSpec } from './types';
import type { RigPoint, TorsoAnchors } from '../torso/types';

/** LegSide ('left' | 'right') is defined in ./types and re-used here. */

/**
 * Minimal leg input for attachment: placement depends only on which
 * side the leg belongs to. A full LegSpec is assignable to this.
 */
export type LegAttachInput = Pick<LegSpec, 'side'>;

/**
 * The attach transform from leg local space to torso (body) space.
 * Apply it with transformPoint: mirror x first, then translate.
 */
export interface LegAttachTransform {
  /** Add after mirroring: the torso hip anchor, verbatim. */
  translate: RigPoint;
  /** -1 for the left leg (local +x outward becomes body -x), +1 for the right. */
  mirrorX: -1 | 1;
}

/** Full placement result, for callers that want more than the transform. */
export interface LegPlacement extends LegAttachTransform {
  /** The side this placement was computed for. */
  side: LegSide;
  /** Where the leg's hip point ends up, in torso space (= the hip anchor). */
  hipInTorsoSpace: RigPoint;
}

function requireFinite(value: number, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`attachLeg: ${name} must be a finite number, got ${value}`);
  }
  return value;
}

function requireSide(side: LegSide, name: string): LegSide {
  if (side !== 'left' && side !== 'right') {
    throw new RangeError(`attachLeg: ${name} must be 'left' or 'right', got ${side}`);
  }
  return side;
}

/** The torso hip anchor a leg side attaches to. */
export function torsoHipForSide(
  torsoAnchors: TorsoAnchors,
  side: LegSide,
): RigPoint {
  const anchor = side === 'left' ? torsoAnchors.hipL : torsoAnchors.hipR;
  requireFinite(anchor.x, `torsoAnchors.hip${side === 'left' ? 'L' : 'R'}.x`);
  requireFinite(anchor.y, `torsoAnchors.hip${side === 'left' ? 'L' : 'R'}.y`);
  return { x: anchor.x, y: anchor.y };
}

/** Mirror factor for a side: left mirrors local +x onto body -x. */
export function mirrorXForSide(side: LegSide): -1 | 1 {
  return requireSide(side, 'side') === 'left' ? -1 : 1;
}

/**
 * Full leg placement on a torso.
 *
 * `side` defaults to `legSpec.side`; when both are given the explicit
 * `side` argument wins (it names the torso anchor being attached to).
 * Throws RangeError on an unknown side or a non-finite torso hip
 * anchor — placement with a bad input would silently detach the leg,
 * so it fails loud (validation of authored specs still belongs to
 * validate.ts; this is a geometry-time guard only).
 */
export function placeLegOnTorsoDetailed(
  legSpec: LegAttachInput,
  torsoAnchors: TorsoAnchors,
  side: LegSide = legSpec.side,
): LegPlacement {
  const resolvedSide = requireSide(side, 'side');
  const translate = torsoHipForSide(torsoAnchors, resolvedSide);
  return {
    translate,
    mirrorX: mirrorXForSide(resolvedSide),
    side: resolvedSide,
    hipInTorsoSpace: { x: translate.x, y: translate.y },
  };
}

/**
 * The attach transform that places a leg onto a torso:
 *   placeLegOnTorso(legSpec, torsoAnchors, side) -> { translate, mirrorX }
 * The leg's hip point (local origin) lands exactly on the torso's
 * hipL (side 'left') or hipR (side 'right') anchor. Apply the result
 * to leg-local points with transformPoint.
 */
export function placeLegOnTorso(
  legSpec: LegAttachInput,
  torsoAnchors: TorsoAnchors,
  side: LegSide = legSpec.side,
): LegAttachTransform {
  const placement = placeLegOnTorsoDetailed(legSpec, torsoAnchors, side);
  return { translate: placement.translate, mirrorX: placement.mirrorX };
}

/**
 * Apply an attach transform to a leg-local point: mirror in x
 * (left leg only), then translate into torso space.
 *   (x, y) -> (translate.x + mirrorX * x, translate.y + y)
 * The hip (0, 0) maps to `translate` exactly, for either side.
 */
export function transformPoint(
  point: RigPoint,
  transform: LegAttachTransform,
): RigPoint {
  requireFinite(point.x, 'point.x');
  requireFinite(point.y, 'point.y');
  requireFinite(transform.translate.x, 'transform.translate.x');
  requireFinite(transform.translate.y, 'transform.translate.y');
  if (transform.mirrorX !== -1 && transform.mirrorX !== 1) {
    throw new RangeError(
      `attachLeg: transform.mirrorX must be -1 or 1, got ${transform.mirrorX}`,
    );
  }
  return {
    x: transform.translate.x + transform.mirrorX * point.x,
    y: transform.translate.y + point.y,
  };
}

/** Alias for transformPoint, kept for call-site readability. */
export const applyLegTransform = transformPoint;
