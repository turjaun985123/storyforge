/**
 * joints.ts — Arm forward kinematics (FK) + arc-length path sampling.
 *
 * UNVERIFIED — CI pending
 *
 * Pure geometry for the ARMS batch (SPEC-ARMS.md). No renderer imports,
 * no Three.js, no wgpu. This file is the TS side of the TS↔Rust parity
 * contract for arm joints and for the arm path sampler that the outline
 * sampling is built on. Imports only `./types`.
 *
 * COORDINATE LAW (SPEC-ARMS.md): arm local space, origin = shoulder point,
 * +x = outward (away from the body; local space ALWAYS uses +x outward and
 * the attach step mirrors for side='left'), +y DOWN. Angles in degrees,
 * converted with rad = deg * PI / 180.
 *
 * CANONICAL FK (verbatim from SPEC-ARMS.md — fixtures pin this):
 *   Upper direction angle from +y axis rotated toward +x by shoulderAngle:
 *     dirUpper = (sin(shoulderAngle), cos(shoulderAngle))
 *     elbow    = shoulder + dirUpper * upperLength
 *   Forearm direction angle = shoulderAngle + elbowBend (same convention):
 *     dirFore  = (sin(shoulderAngle + elbowBend), cos(shoulderAngle + elbowBend))
 *     wrist    = elbow + dirFore * foreLength
 *   handAnchor = wrist + dirFore * 6   (small stub where the hand batch attaches)
 *
 * PERPENDICULAR CHOICE (verbatim, as required by the spec):
 *   perpLeft = perpendicular of the local bone direction, rotated -90 degrees
 *   in screen space: for dir (dx, dy), perpLeft = (dy, -dx).
 *   Consequently perpRight = (-dy, dx) = -perpLeft.
 *   For a unit direction the perpendicular is also unit length; these helpers
 *   apply the formula as written, with NO renormalisation, so TS and Rust
 *   agree bit-for-bit on unit bone directions.
 *
 * TAPER PROFILE (verbatim from SPEC-ARMS.md):
 *   halfWidth(s) = thickness * taper(s), s in 0..1 over the total path
 *   length Lt = upperLength + foreLength; taper: 1.0 at s=0, 0.88 at elbow,
 *   0.62 at wrist (piecewise-linear in arc length). The elbow sits at arc
 *   length upperLength, i.e. at sElbow = upperLength / Lt.
 */

import type { ArmJoints, ArmSpec, RigPoint } from './types';

/** Stub length beyond the wrist where the hand batch attaches (rig units). */
export const HAND_STUB_LENGTH = 6;

/** Taper factor at the shoulder (s = 0). */
export const TAPER_AT_SHOULDER = 1.0;

/** Taper factor at the elbow (s = sElbow). */
export const TAPER_AT_ELBOW = 0.88;

/** Taper factor at the wrist (s = 1). */
export const TAPER_AT_WRIST = 0.62;

/** The fields of ArmSpec the FK and path sampling actually read. */
export type ArmGeometrySpec = Pick<
  ArmSpec,
  'upperLength' | 'foreLength' | 'thickness' | 'shoulderAngle' | 'elbowBend'
>;

/** One sample of the arm centreline path, as returned by pathPointAt. */
export interface ArmPathPoint {
  /** Centreline point at arc-length fraction s. */
  point: RigPoint;
  /** Local bone direction at that point (unit vector, +y-down space). */
  direction: RigPoint;
  /** Tapered half-width at that point: thickness * taper(s), rig units. */
  halfWidth: number;
  /** The clamped arc-length fraction actually sampled, 0..1. */
  s: number;
  /** Arc length from the shoulder, rig units: s * Lt. */
  distance: number;
}

function assertFinite(value: number, field: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`joints: ${field} must be finite, got ${value}`);
  }
}

function assertSpec(spec: ArmGeometrySpec): void {
  assertFinite(spec.upperLength, 'upperLength');
  assertFinite(spec.foreLength, 'foreLength');
  assertFinite(spec.thickness, 'thickness');
  assertFinite(spec.shoulderAngle, 'shoulderAngle');
  assertFinite(spec.elbowBend, 'elbowBend');
  if (spec.upperLength < 0) {
    throw new RangeError(`joints: upperLength must be >= 0, got ${spec.upperLength}`);
  }
  if (spec.foreLength < 0) {
    throw new RangeError(`joints: foreLength must be >= 0, got ${spec.foreLength}`);
  }
}

/** Degrees to radians: rad = deg * PI / 180 (spec conversion, verbatim). */
export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Bone direction for an angle in degrees, under the spec convention:
 * angle measured from the +y axis, rotated toward +x:
 *   dir = (sin(angle), cos(angle))
 * The result is a unit vector by construction.
 */
export function boneDirection(angleDeg: number): RigPoint {
  assertFinite(angleDeg, 'angleDeg');
  const rad = degToRad(angleDeg);
  return { x: Math.sin(rad), y: Math.cos(rad) };
}

/** Upper-arm direction: dirUpper = (sin(shoulderAngle), cos(shoulderAngle)). */
export function dirUpper(spec: Pick<ArmSpec, 'shoulderAngle'>): RigPoint {
  return boneDirection(spec.shoulderAngle);
}

/**
 * Forearm direction:
 *   dirFore = (sin(shoulderAngle + elbowBend), cos(shoulderAngle + elbowBend))
 */
export function dirFore(spec: Pick<ArmSpec, 'shoulderAngle' | 'elbowBend'>): RigPoint {
  return boneDirection(spec.shoulderAngle + spec.elbowBend);
}

/**
 * Left perpendicular, spec formula verbatim: for dir (dx, dy),
 * perpLeft = (dy, -dx). No renormalisation (unit in -> unit out).
 */
export function perpLeft(dir: RigPoint): RigPoint {
  return { x: dir.y, y: -dir.x };
}

/** Right perpendicular: perpRight = (-dy, dx) = -perpLeft. */
export function perpRight(dir: RigPoint): RigPoint {
  return { x: -dir.y, y: dir.x };
}

/**
 * Forward kinematics. The shoulder is the local origin (0, 0):
 *   elbow      = shoulder + dirUpper * upperLength
 *   wrist      = elbow + dirFore * foreLength
 *   handAnchor = wrist + dirFore * HAND_STUB_LENGTH (6)
 */
export function computeArmJoints(spec: ArmGeometrySpec): ArmJoints {
  assertSpec(spec);
  const shoulder: RigPoint = { x: 0, y: 0 };
  const up = dirUpper(spec);
  const fore = dirFore(spec);
  const elbow: RigPoint = {
    x: shoulder.x + up.x * spec.upperLength,
    y: shoulder.y + up.y * spec.upperLength,
  };
  const wrist: RigPoint = {
    x: elbow.x + fore.x * spec.foreLength,
    y: elbow.y + fore.y * spec.foreLength,
  };
  const handAnchor: RigPoint = {
    x: wrist.x + fore.x * HAND_STUB_LENGTH,
    y: wrist.y + fore.y * HAND_STUB_LENGTH,
  };
  return { shoulder, elbow, wrist, handAnchor };
}

/** Alias matching the house naming pattern. */
export const computeJoints = computeArmJoints;

/** Total centreline path length Lt = upperLength + foreLength (rig units). */
export function totalPathLength(spec: Pick<ArmSpec, 'upperLength' | 'foreLength'>): number {
  return spec.upperLength + spec.foreLength;
}

/**
 * Arc-length fraction of the elbow along the whole path:
 *   sElbow = upperLength / Lt
 * Returns 0 when Lt is 0 (degenerate arm; the shoulder branch wins).
 */
export function elbowFraction(spec: Pick<ArmSpec, 'upperLength' | 'foreLength'>): number {
  const lt = totalPathLength(spec);
  if (lt <= 0) return 0;
  return spec.upperLength / lt;
}

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Taper factor at arc-length fraction s (clamped to 0..1), piecewise-linear
 * in arc length per the spec: 1.0 at s=0, 0.88 at the elbow, 0.62 at s=1:
 *   s <= sElbow: lerp(1.0, 0.88, s / sElbow)
 *   s >  sElbow: lerp(0.88, 0.62, (s - sElbow) / (1 - sElbow))
 */
export function taperAt(spec: Pick<ArmSpec, 'upperLength' | 'foreLength'>, s: number): number {
  assertFinite(s, 's');
  const t = clamp01(s);
  const sElbow = elbowFraction(spec);
  if (t <= sElbow) {
    if (sElbow <= 0) return TAPER_AT_ELBOW;
    return lerp(TAPER_AT_SHOULDER, TAPER_AT_ELBOW, t / sElbow);
  }
  const span = 1 - sElbow;
  if (span <= 0) return TAPER_AT_WRIST;
  return lerp(TAPER_AT_ELBOW, TAPER_AT_WRIST, (t - sElbow) / span);
}

/** Half-width at arc-length fraction s: halfWidth(s) = thickness * taper(s). */
export function halfWidthAt(spec: ArmGeometrySpec, s: number): number {
  return spec.thickness * taperAt(spec, s);
}

/**
 * Sample the arm centreline at arc-length fraction s (clamped to 0..1):
 *   distance d = s * Lt
 *   d <= upperLength: point = shoulder + dirUpper * d,          direction = dirUpper
 *   d >  upperLength: point = elbow + dirFore * (d - upperLength), direction = dirFore
 * At exactly the elbow (d == upperLength) the UPPER bone wins, so the
 * direction there is dirUpper. The returned halfWidth follows the taper
 * profile: thickness * taper(s). Joints are passed in (from
 * computeArmJoints) so callers sampling many points compute FK once.
 */
export function pathPointAt(spec: ArmGeometrySpec, joints: ArmJoints, s: number): ArmPathPoint {
  assertSpec(spec);
  assertFinite(s, 's');
  const t = clamp01(s);
  const lt = totalPathLength(spec);
  const distance = t * lt;
  const up = dirUpper(spec);
  const fore = dirFore(spec);
  let point: RigPoint;
  let direction: RigPoint;
  if (distance <= spec.upperLength) {
    point = {
      x: joints.shoulder.x + up.x * distance,
      y: joints.shoulder.y + up.y * distance,
    };
    direction = up;
  } else {
    const pastElbow = distance - spec.upperLength;
    point = {
      x: joints.elbow.x + fore.x * pastElbow,
      y: joints.elbow.y + fore.y * pastElbow,
    };
    direction = fore;
  }
  return { point, direction, halfWidth: halfWidthAt(spec, t), s: t, distance };
}

/** Alias matching the house naming pattern. */
export const armPathPointAt = pathPointAt;
