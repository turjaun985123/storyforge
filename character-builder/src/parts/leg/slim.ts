// UNVERIFIED — CI pending
// storyforge / character-builder — leg part: 'slim'
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The leg is a 2D tapered shape grown along the leg bones (camera-facing
// when painted), never a 3D model. Characters are FOOTLESS BY DEFAULT
// (standing user law): this file ends at the ankle plus a foot anchor;
// feet/shoes are a later batch. The FK and taper below are INLINED and
// self-contained — this file does NOT import joints.ts; the formulas here,
// verbatim, are the shared contract the Rust/wgpu mirror must reproduce
// within 0.5 rig units on the golden fixtures.
//
// Coordinate law (SPEC-LEGS.md): leg local space, origin = hip point,
// +x = outward (away from the body; local space ALWAYS uses +x outward
// and the ATTACH step mirrors for side='left'), +y DOWN, units = rig
// units. Angles in degrees, rad = deg * PI / 180.
//
// FK (canonical, SPEC-LEGS.md): the thigh direction is the +y axis
// rotated toward +x by hipAngle:
//   dirThigh = (sin(hipAngle), cos(hipAngle))
//   knee     = hip + dirThigh * thighLength           (hip = (0,0))
// The shin direction uses hipAngle - kneeBend (SIGN LAW, SPEC-LEGS.md:
// dirShin angle = hipAngle - kneeBend — kneeBend bends the shin backward,
// heel toward the body back; in screen space the angle decreases):
//   dirShin    = (sin(hipAngle - kneeBend), cos(hipAngle - kneeBend))
//   ankle      = knee + dirShin * shinLength
//   footAnchor = ankle + dirShin * 6
//
// Effective-values law (SPEC-LEGS.md, same as ARMS ruling 1): spec fields
// are FINAL; this sampler consumes spec.thickness directly. The 'slim'
// type multiplier (thickness 0.78 on the base 10) is applied ONLY at
// creation time (registry createDefaultLegSpec), so SLIM_DEFAULTS carry
// the effective thickness 7.8 and the hip half-width at s=0 is 7.8.
//
// Taper (canonical, SPEC-LEGS.md): along the whole leg path
// (hip -> knee -> ankle, total path length Lt = thighLength +
// shinLength), with s in 0..1 the arc-length fraction:
//   halfWidth(s) = thickness * taper(s)
//   taper(s) is piecewise-linear in arc length: 1.0 at s = 0,
//   0.85 at the knee (s = thighLength / Lt), 0.60 at the ankle (s = 1).
//
// perpLeft choice (verbatim from SPEC-LEGS.md, pinned): "perpLeft =
// (dy, -dx)" for the local bone direction (dx, dy). This file uses
// exactly perpLeft = (dy, -dx). Sanity check: for a standing leg
// dir = (0, 1), perpLeft = (1, 0) = +x = outward in local space, so the
// "left" edge of the outline is the outward edge.
//
// Outline sampling (canonical, SPEC-LEGS.md): sampleLegOutline(spec,
// segments = 64); segments must be an even integer >= 4. n = segments / 2
// path points per side at arc-length fractions s_i = i / (n - 1) for
// i in 0..n-1, mapped over the two bones (arc distance d = s_i * Lt:
// d <= thighLength -> thigh bone with dirThigh, else shin bone with
// dirShin; a sample landing exactly on the knee uses dirThigh). Order:
//   1. left points:  pathPoint(s_i) + perpLeft(dir_i) * halfWidth(s_i),
//      i in 0..n-1 (hip -> ankle)
//   2. ankle cap point: ankle + dirShin * halfWidth(1)
//   3. right points: pathPoint(s_i) - perpLeft(dir_i) * halfWidth(s_i),
//      i in n-1..0 (ankle -> hip)
//   4. hip cap point: hip - dirThigh * halfWidth(0)
// Exactly segments + 2 points are returned (the two cap points are
// extra), closed implicitly: the closing segment runs from the hip cap
// point back to the first left point, and the ankle cap connects the
// two edges. No other clamping or smoothing is applied.

import type { LegJoints, LegSpec } from './types';

/** One sampled outline / joint point, in rig units relative to the hip. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this leg type (SPEC-LEGS.md leg types). */
export const SLIM_LEG_TYPE = 'slim' as const;

/**
 * Canonical intrinsic multipliers for 'slim' (SPEC-LEGS.md): a thinner
 * version of the reference leg — same bone lengths, 0.78 the thickness.
 * Creation-time only; never applied inside the sampler.
 */
export const SLIM_MULTIPLIERS = {
  thigh: 1.0,
  shin: 1.0,
  thickness: 0.78,
} as const;

/** Taper values pinned by SPEC-LEGS.md (shared by every leg type). */
export const TAPER_AT_HIP = 1.0;
export const TAPER_AT_KNEE = 0.85;
export const TAPER_AT_ANKLE = 0.6;

/** Stub length past the ankle where the feet batch attaches (SPEC-LEGS.md). */
export const FOOT_STUB = 6;

/**
 * Default LegSpec values for 'slim' (EFFECTIVE values, per the
 * effective-values law): thighLength 85, shinLength 82, thickness
 * 7.8 (= base 10 x 0.78, baked at creation time — the sampler applies
 * no multiplier), standing stance (pose A): hipAngle 8, kneeBend 0.
 * `side` defaults to 'right'; local space is side-agnostic (the attach
 * step mirrors), so it does not affect sampling.
 */
export const SLIM_DEFAULTS = {
  side: 'right',
  thighLength: 85,
  shinLength: 82,
  thickness: 7.8,
  hipAngle: 8,
  kneeBend: 0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
} as const;

/** Registry-style descriptor for the 'slim' leg type. */
export const slimLeg = {
  id: SLIM_LEG_TYPE,
  label: 'Slim',
  description:
    'Thin stickman leg: reference bone lengths, thickness multiplier 0.78 (effective hip half-width 7.8 on the base thickness 10). Footless: ends at the ankle plus a foot anchor.',
  multipliers: SLIM_MULTIPLIERS,
  defaults: SLIM_DEFAULTS,
} as const;

/** Returns a fresh default LegSpec for 'slim', with optional overrides. */
export function defaultSlimLegSpec(overrides: Partial<LegSpec> = {}): LegSpec {
  return { type: SLIM_LEG_TYPE, ...SLIM_DEFAULTS, ...overrides };
}

type LegPose = Pick<LegSpec, 'thighLength' | 'shinLength' | 'hipAngle' | 'kneeBend'>;

function dirFromAngle(deg: number): OutlinePoint {
  const rad = (deg * Math.PI) / 180;
  return { x: Math.sin(rad), y: Math.cos(rad) };
}

/**
 * FK joints for the leg, computed with the inline canonical formula
 * documented in the header (self-contained; does not import joints.ts).
 * hip is always the local origin (0, 0).
 */
export function computeSlimLegJoints(spec: LegPose): LegJoints {
  const dirThigh = dirFromAngle(spec.hipAngle);
  const dirShin = dirFromAngle(spec.hipAngle - spec.kneeBend);
  const hip = { x: 0, y: 0 };
  const knee = {
    x: hip.x + dirThigh.x * spec.thighLength,
    y: hip.y + dirThigh.y * spec.thighLength,
  };
  const ankle = {
    x: knee.x + dirShin.x * spec.shinLength,
    y: knee.y + dirShin.y * spec.shinLength,
  };
  const footAnchor = {
    x: ankle.x + dirShin.x * FOOT_STUB,
    y: ankle.y + dirShin.y * FOOT_STUB,
  };
  return { hip, knee, ankle, footAnchor };
}

/**
 * Taper multiplier at arc-length fraction s in 0..1 (clamped outside).
 * Piecewise-linear: 1.0 at the hip, 0.85 at the knee fraction
 * sKnee = thighLength / Lt, 0.60 at the ankle.
 */
export function slimTaperAt(spec: Pick<LegSpec, 'thighLength' | 'shinLength'>, s: number): number {
  const lt = spec.thighLength + spec.shinLength;
  const sKnee = spec.thighLength / lt;
  const t = Math.min(1, Math.max(0, s));
  if (t <= sKnee) {
    return TAPER_AT_HIP + (TAPER_AT_KNEE - TAPER_AT_HIP) * (t / sKnee);
  }
  return TAPER_AT_KNEE + (TAPER_AT_ANKLE - TAPER_AT_KNEE) * ((t - sKnee) / (1 - sKnee));
}

/** Half width (rig units) of the 'slim' leg at arc-length fraction s. */
export function slimHalfWidthAt(
  spec: Pick<LegSpec, 'thighLength' | 'shinLength' | 'thickness'>,
  s: number,
): number {
  return spec.thickness * slimTaperAt(spec, s);
}

/** Path point and its local bone direction at arc-length fraction s. */
export function slimLegPathPointAt(
  spec: LegPose,
  s: number,
): { point: OutlinePoint; dir: OutlinePoint } {
  const dirThigh = dirFromAngle(spec.hipAngle);
  const dirShin = dirFromAngle(spec.hipAngle - spec.kneeBend);
  const lt = spec.thighLength + spec.shinLength;
  const d = Math.min(1, Math.max(0, s)) * lt;
  if (d <= spec.thighLength) {
    return {
      point: { x: dirThigh.x * d, y: dirThigh.y * d },
      dir: dirThigh,
    };
  }
  const past = d - spec.thighLength;
  return {
    point: {
      x: dirThigh.x * spec.thighLength + dirShin.x * past,
      y: dirThigh.y * spec.thighLength + dirShin.y * past,
    },
    dir: dirShin,
  };
}

function validateSlimInputs(spec: LegPose & Pick<LegSpec, 'thickness'>, segments: number): void {
  if (!Number.isInteger(segments) || segments < 4 || segments % 2 !== 0) {
    throw new RangeError(`segments must be an even integer >= 4, got ${segments}`);
  }
  const fields = {
    thighLength: spec.thighLength,
    shinLength: spec.shinLength,
    thickness: spec.thickness,
    hipAngle: spec.hipAngle,
    kneeBend: spec.kneeBend,
  };
  for (const [name, value] of Object.entries(fields)) {
    if (!Number.isFinite(value)) {
      throw new RangeError(`${name} must be finite, got ${value}`);
    }
  }
  if (spec.thighLength <= 0 || spec.shinLength <= 0 || spec.thickness <= 0) {
    throw new RangeError('thighLength, shinLength and thickness must be positive');
  }
}

/**
 * Samples the outline of a slim leg, per the canonical sampling
 * documented in the header.
 *
 * @param spec     thighLength / shinLength / thickness / hipAngle /
 *                 kneeBend are read (`side` does not affect local space).
 * @param segments Even number >= 4 (default 64); segments/2 path points
 *                 are sampled per side.
 * @returns Exactly `segments + 2` points (per-side points plus the ankle
 *          and hip cap points), closed implicitly (see header).
 */
export function sampleSlimLegOutline(
  spec: LegPose & Pick<LegSpec, 'thickness'>,
  segments = 64,
): OutlinePoint[] {
  validateSlimInputs(spec, segments);
  const n = segments / 2;
  const joints = computeSlimLegJoints(spec);
  const dirThigh = dirFromAngle(spec.hipAngle);
  const dirShin = dirFromAngle(spec.hipAngle - spec.kneeBend);

  const left: OutlinePoint[] = [];
  const right: OutlinePoint[] = [];
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const { point, dir } = slimLegPathPointAt(spec, s);
    const half = slimHalfWidthAt(spec, s);
    // perpLeft = (dy, -dx) — pinned by SPEC-LEGS.md, see header.
    const perpLeft = { x: dir.y, y: -dir.x };
    left.push({ x: point.x + perpLeft.x * half, y: point.y + perpLeft.y * half });
    right.push({ x: point.x - perpLeft.x * half, y: point.y - perpLeft.y * half });
  }

  const ankleCap = {
    x: joints.ankle.x + dirShin.x * slimHalfWidthAt(spec, 1),
    y: joints.ankle.y + dirShin.y * slimHalfWidthAt(spec, 1),
  };
  const hipCap = {
    x: joints.hip.x - dirThigh.x * slimHalfWidthAt(spec, 0),
    y: joints.hip.y - dirThigh.y * slimHalfWidthAt(spec, 0),
  };

  return [...left, ankleCap, ...right.reverse(), hipCap];
}

/** Generic name required by SPEC-LEGS.md: sampleLegOutline(spec, segments=64). */
export const sampleLegOutline = sampleSlimLegOutline;

/** Generic alias required by the batch brief: sampleOutline. */
export const sampleOutline = sampleSlimLegOutline;

/** Descriptor under the generic name used by the leg registry. */
export const descriptor = slimLeg;

/** Defaults under the generic name used by the leg registry. */
export const defaults = SLIM_DEFAULTS;
