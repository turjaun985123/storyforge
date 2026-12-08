/**
 * joints.ts — Leg forward kinematics (FK) + arc-length path sampling.
 *
 * UNVERIFIED — CI pending
 *
 * Pure geometry for the LEGS batch (SPEC-LEGS.md). No renderer imports,
 * no Three.js, no wgpu. This file is the TS side of the TS↔Rust parity
 * contract for leg joints and for the leg path sampler that the outline
 * sampling is built on. It mirrors src/parts/arm/joints.ts in structure.
 * Imports only `./types`.
 *
 * COORDINATE LAW (SPEC-LEGS.md): leg local space, origin = hip point,
 * +x = outward (away from the body; local space ALWAYS uses +x outward and
 * the attach step mirrors for side='left'), +y DOWN. Angles in degrees,
 * converted with rad = deg * PI / 180.
 *
 * CANONICAL FK (verbatim from SPEC-LEGS.md — fixtures pin this):
 *   Thigh direction angle from +y axis rotated toward +x by hipAngle:
 *     dirThigh = (sin(hipAngle), cos(hipAngle))
 *     knee     = hip + dirThigh * thighLength
 *   Shin direction angle = hipAngle - kneeBend (SIGN LAW: the knee bend
 *   SUBTRACTS — the shin bends backward/inward, so its angle decreases):
 *     dirShin  = (sin(hipAngle - kneeBend), cos(hipAngle - kneeBend))
 *     ankle    = knee + dirShin * shinLength
 *   footAnchor = ankle + dirShin * 6   (stub where the feet batch attaches;
 *   characters are footless by default — the leg itself ends at the ankle)
 *
 * PERPENDICULAR CHOICE (verbatim, as pinned by the spec):
 *   perpLeft = perpendicular of the local bone direction, rotated -90 degrees
 *   in screen space: for dir (dx, dy), perpLeft = (dy, -dx).
 *   Consequently perpRight = (-dy, dx) = -perpLeft.
 *   For a unit direction the perpendicular is also unit length; these helpers
 *   apply the formula as written, with NO renormalisation, so TS and Rust
 *   agree bit-for-bit on unit bone directions.
 *
 * TAPER PROFILE (verbatim from SPEC-LEGS.md):
 *   halfWidth(s) = thickness * taper(s), s in 0..1 over the total path
 *   length Lt = thighLength + shinLength; taper: 1.0 at s=0, 0.85 at knee,
 *   0.60 at ankle (piecewise-linear in arc length). The knee sits at arc
 *   length thighLength, i.e. at sKnee = thighLength / Lt.
 */

import type { LegJoints, LegSpec, RigPoint } from './types';

/** Stub length beyond the ankle where the feet batch attaches (rig units). */
export const FOOT_STUB_LENGTH = 6;

/** Taper factor at the hip (s = 0). */
export const TAPER_AT_HIP = 1.0;

/** Taper factor at the knee (s = sKnee). */
export const TAPER_AT_KNEE = 0.85;

/** Taper factor at the ankle (s = 1). */
export const TAPER_AT_ANKLE = 0.6;

/** The fields of LegSpec the FK and path sampling actually read. */
export type LegGeometrySpec = Pick<
  LegSpec,
  'thighLength' | 'shinLength' | 'thickness' | 'hipAngle' | 'kneeBend'
>;

/** One sample of the leg centreline path, as returned by pathPointAt. */
export interface LegPathPoint {
  /** Centreline point at arc-length fraction s. */
  point: RigPoint;
  /** Local bone direction at that point (unit vector, +y-down space). */
  direction: RigPoint;
  /** Tapered half-width at that point: thickness * taper(s), rig units. */
  halfWidth: number;
  /** The clamped arc-length fraction actually sampled, 0..1. */
  s: number;
  /** Arc length from the hip, rig units: s * Lt. */
  distance: number;
}

function assertFinite(value: number, field: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`joints: ${field} must be finite, got ${value}`);
  }
}

function assertSpec(spec: LegGeometrySpec): void {
  assertFinite(spec.thighLength, 'thighLength');
  assertFinite(spec.shinLength, 'shinLength');
  assertFinite(spec.thickness, 'thickness');
  assertFinite(spec.hipAngle, 'hipAngle');
  assertFinite(spec.kneeBend, 'kneeBend');
  if (spec.thighLength < 0) {
    throw new RangeError(`joints: thighLength must be >= 0, got ${spec.thighLength}`);
  }
  if (spec.shinLength < 0) {
    throw new RangeError(`joints: shinLength must be >= 0, got ${spec.shinLength}`);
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

/** Thigh direction: dirThigh = (sin(hipAngle), cos(hipAngle)). */
export function dirThigh(spec: Pick<LegSpec, 'hipAngle'>): RigPoint {
  return boneDirection(spec.hipAngle);
}

/**
 * Shin direction (sign law — kneeBend SUBTRACTS from the hip angle):
 *   dirShin = (sin(hipAngle - kneeBend), cos(hipAngle - kneeBend))
 */
export function dirShin(spec: Pick<LegSpec, 'hipAngle' | 'kneeBend'>): RigPoint {
  return boneDirection(spec.hipAngle - spec.kneeBend);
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
 * Forward kinematics. The hip is the local origin (0, 0):
 *   knee       = hip + dirThigh * thighLength
 *   ankle      = knee + dirShin * shinLength
 *   footAnchor = ankle + dirShin * FOOT_STUB_LENGTH (6)
 */
export function computeLegJoints(spec: LegGeometrySpec): LegJoints {
  assertSpec(spec);
  const hip: RigPoint = { x: 0, y: 0 };
  const thigh = dirThigh(spec);
  const shin = dirShin(spec);
  const knee: RigPoint = {
    x: hip.x + thigh.x * spec.thighLength,
    y: hip.y + thigh.y * spec.thighLength,
  };
  const ankle: RigPoint = {
    x: knee.x + shin.x * spec.shinLength,
    y: knee.y + shin.y * spec.shinLength,
  };
  const footAnchor: RigPoint = {
    x: ankle.x + shin.x * FOOT_STUB_LENGTH,
    y: ankle.y + shin.y * FOOT_STUB_LENGTH,
  };
  return { hip, knee, ankle, footAnchor };
}

/** Alias matching the house naming pattern. */
export const computeJoints = computeLegJoints;

/** Total centreline path length Lt = thighLength + shinLength (rig units). */
export function totalPathLength(spec: Pick<LegSpec, 'thighLength' | 'shinLength'>): number {
  return spec.thighLength + spec.shinLength;
}

/**
 * Arc-length fraction of the knee along the whole path:
 *   sKnee = thighLength / Lt
 * Returns 0 when Lt is 0 (degenerate leg; the thigh branch wins).
 */
export function kneeFraction(spec: Pick<LegSpec, 'thighLength' | 'shinLength'>): number {
  const lt = totalPathLength(spec);
  if (lt <= 0) return 0;
  return spec.thighLength / lt;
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
 * in arc length per the spec: 1.0 at s=0, 0.85 at the knee, 0.60 at s=1:
 *   s <= sKnee: lerp(1.0, 0.85, s / sKnee)
 *   s >  sKnee: lerp(0.85, 0.60, (s - sKnee) / (1 - sKnee))
 */
export function taperAt(spec: Pick<LegSpec, 'thighLength' | 'shinLength'>, s: number): number {
  assertFinite(s, 's');
  const t = clamp01(s);
  const sKnee = kneeFraction(spec);
  if (t <= sKnee) {
    if (sKnee <= 0) return TAPER_AT_KNEE;
    return lerp(TAPER_AT_HIP, TAPER_AT_KNEE, t / sKnee);
  }
  const span = 1 - sKnee;
  if (span <= 0) return TAPER_AT_ANKLE;
  return lerp(TAPER_AT_KNEE, TAPER_AT_ANKLE, (t - sKnee) / span);
}

/** Half-width at arc-length fraction s: halfWidth(s) = thickness * taper(s). */
export function halfWidthAt(spec: LegGeometrySpec, s: number): number {
  return spec.thickness * taperAt(spec, s);
}

/**
 * Sample the leg centreline at arc-length fraction s (clamped to 0..1):
 *   distance d = s * Lt
 *   d <= thighLength: point = hip + dirThigh * d,           direction = dirThigh
 *   d >  thighLength: point = knee + dirShin * (d - thighLength), direction = dirShin
 * At exactly the knee (d == thighLength) the THIGH bone wins, so the
 * direction there is dirThigh (spec: "Knee path point uses dirThigh").
 * The returned halfWidth follows the taper profile: thickness * taper(s).
 * Joints are passed in (from computeLegJoints) so callers sampling many
 * points compute FK once.
 */
export function pathPointAt(spec: LegGeometrySpec, joints: LegJoints, s: number): LegPathPoint {
  assertSpec(spec);
  assertFinite(s, 's');
  const t = clamp01(s);
  const lt = totalPathLength(spec);
  const distance = t * lt;
  const thigh = dirThigh(spec);
  const shin = dirShin(spec);
  let point: RigPoint;
  let direction: RigPoint;
  if (distance <= spec.thighLength) {
    point = {
      x: joints.hip.x + thigh.x * distance,
      y: joints.hip.y + thigh.y * distance,
    };
    direction = thigh;
  } else {
    const pastKnee = distance - spec.thighLength;
    point = {
      x: joints.knee.x + shin.x * pastKnee,
      y: joints.knee.y + shin.y * pastKnee,
    };
    direction = shin;
  }
  return { point, direction, halfWidth: halfWidthAt(spec, t), s: t, distance };
}

/** Alias matching the house naming pattern. */
export const legPathPointAt = pathPointAt;
