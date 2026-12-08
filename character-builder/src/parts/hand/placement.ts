/**
 * placement.ts — Hand placement: hand-local space <-> arm local space.
 *
 * UNVERIFIED — CI pending
 *
 * Pure geometry for the HANDS batch (SPEC-HANDS.md). No renderer imports,
 * no Three.js, no wgpu. This file is the TS side of the TS↔Rust parity
 * contract for placing a hand on an arm. Imports only `../arm/types`,
 * `../arm/joints` (the pinned perpLeft) and `./types`.
 *
 * HAND LOCAL SPACE (SPEC-HANDS.md): origin = wrist attach point (the arm's
 * handAnchor lands here), +y = along the forearm direction pointing
 * OUTWARD (the hand grows +y from the wrist), +x = perpendicular
 * (perpLeft of the forearm dir, as pinned in ARMS: perpLeft = (dy, -dx)).
 *
 * HAND CENTRE LAW (verbatim from SPEC-HANDS.md):
 *   Hand shape centre = (0, size * 0.72) in local space — the wrist
 *   overlaps the shape's top by ~28% of size so the joint never gaps
 *   (same overlap idea as the head/neck 0.12 law, bigger here because
 *   the hand must read as grown from the arm).
 *
 * PLACEMENT FORMULA (verbatim, as required by the task):
 *   armPoint = handAnchor + perpLeft(dirFore) * p.x + dirFore * p.y
 * where p is a hand-local point, handAnchor and dirFore come from the
 * arm's joints, and perpLeft is the ARMS-pinned perpendicular:
 * for dir (dx, dy), perpLeft = (dy, -dx).
 *
 * dirFore is recovered from the joints alone (no ArmSpec needed): by the
 * canonical arm FK, handAnchor = wrist + dirFore * 6, so
 *   dirFore = (handAnchor - wrist) / |handAnchor - wrist|
 * is exactly the forearm direction (unit vector by construction).
 *
 * INVERSE: (perpLeft(dirFore), dirFore) is an orthonormal basis (both
 * unit, mutually perpendicular), so the inverse is pure projection —
 * no matrix inversion, TS and Rust agree bit-for-bit:
 *   rel = armPoint - handAnchor
 *   p.x = rel . perpLeft(dirFore)
 *   p.y = rel . dirFore
 *
 * EFFECTIVE-VALUES LAW (SPEC-HANDS.md): spec fields are final values;
 * handCentre consumes spec.size directly, no type multipliers here.
 */

import type { ArmJoints, RigPoint } from '../arm/types';
import { perpLeft } from '../arm/joints';
import type { HandSpec } from './types';

/** Hand centre offset along local +y, as a fraction of size (spec: 0.72). */
export const HAND_CENTRE_Y_FACTOR = 0.72;

/** The fields of HandSpec the placement actually reads. */
export type HandPlacementSpec = Pick<HandSpec, 'size'>;

function assertFinite(value: number, field: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`placement: ${field} must be finite, got ${value}`);
  }
}

function assertPoint(point: RigPoint, field: string): void {
  assertFinite(point.x, `${field}.x`);
  assertFinite(point.y, `${field}.y`);
}

function assertJoints(joints: ArmJoints): void {
  assertPoint(joints.wrist, 'joints.wrist');
  assertPoint(joints.handAnchor, 'joints.handAnchor');
}

/**
 * Hand shape centre in hand LOCAL space, per the spec law verbatim:
 *   handCentre = (0, size * 0.72)
 * The wrist (local origin) overlaps the shape's top by ~28% of size.
 */
export function handCentre(spec: HandPlacementSpec): RigPoint {
  assertFinite(spec.size, 'size');
  return { x: 0, y: spec.size * HAND_CENTRE_Y_FACTOR };
}

/**
 * Forearm direction recovered from the joints alone: by the canonical
 * arm FK, handAnchor = wrist + dirFore * 6, so the normalised stub
 * vector (handAnchor - wrist) IS dirFore. Throws on a degenerate arm
 * (wrist == handAnchor), where the forearm direction is undefined.
 */
export function dirForeFromJoints(joints: ArmJoints): RigPoint {
  assertJoints(joints);
  const dx = joints.handAnchor.x - joints.wrist.x;
  const dy = joints.handAnchor.y - joints.wrist.y;
  const len = Math.hypot(dx, dy);
  if (!(len > 0)) {
    throw new RangeError(
      'placement: degenerate arm joints — wrist and handAnchor coincide, dirFore undefined',
    );
  }
  return { x: dx / len, y: dy / len };
}

/**
 * Map a hand-LOCAL point into ARM local space, placement formula verbatim:
 *   armPoint = handAnchor + perpLeft(dirFore) * p.x + dirFore * p.y
 * with dirFore from dirForeFromJoints(joints) and perpLeft the
 * ARMS-pinned (dy, -dx) perpendicular imported from `../arm/joints`.
 */
export function localToArmSpace(point: RigPoint, joints: ArmJoints): RigPoint {
  assertPoint(point, 'point');
  const fore = dirForeFromJoints(joints);
  const perp = perpLeft(fore);
  const anchor = joints.handAnchor;
  return {
    x: anchor.x + perp.x * point.x + fore.x * point.y,
    y: anchor.y + perp.y * point.x + fore.y * point.y,
  };
}

/** Alias matching the house naming pattern. */
export const handLocalToArmSpace = localToArmSpace;

/**
 * Inverse of localToArmSpace: map an ARM-local point back into hand
 * LOCAL space. The basis (perpLeft(dirFore), dirFore) is orthonormal,
 * so the inverse is projection onto the basis vectors:
 *   rel = armPoint - handAnchor
 *   p.x = rel . perpLeft(dirFore)
 *   p.y = rel . dirFore
 * localToArmSpace(armToLocalSpace(p, j), j) === p (up to float error).
 */
export function armToLocalSpace(point: RigPoint, joints: ArmJoints): RigPoint {
  assertPoint(point, 'point');
  const fore = dirForeFromJoints(joints);
  const perp = perpLeft(fore);
  const relX = point.x - joints.handAnchor.x;
  const relY = point.y - joints.handAnchor.y;
  return {
    x: relX * perp.x + relY * perp.y,
    y: relX * fore.x + relY * fore.y,
  };
}

/** Alias matching the house naming pattern. */
export const armSpaceToHandLocal = armToLocalSpace;

/**
 * Convenience: the hand shape centre directly in ARM local space —
 * localToArmSpace(handCentre(spec), joints). Renderers that draw the
 * hand in arm space use this as the outline sampler's centre.
 */
export function handCentreInArmSpace(spec: HandPlacementSpec, joints: ArmJoints): RigPoint {
  return localToArmSpace(handCentre(spec), joints);
}
