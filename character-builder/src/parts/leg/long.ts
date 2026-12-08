// UNVERIFIED — CI pending
// storyforge / character-builder — leg part: 'long'
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The leg is a 2D tapered shape grown along the leg bones (camera-facing
// when painted), never a 3D model. Characters are FOOTLESS BY DEFAULT —
// this batch ends at the ankle plus a foot anchor; feet are a later batch.
//
// Coordinate law (SPEC-LEGS.md): leg local space, origin = hip point,
// +x = outward (away from body; local space always uses +x outward and
// the ATTACH step mirrors for side='left'), +y DOWN, units = rig units.
// Angles in degrees, rad = deg * PI / 180.
//
// FK (canonical, self-contained inline — this file does NOT import
// joints.ts; the formulas below, verbatim, are the shared contract):
//   dirThigh = (sin(hipAngle), cos(hipAngle))
//     — the thigh direction, i.e. the +y axis rotated toward +x by
//     hipAngle (0 deg = standing straight down).
//   knee = hip + dirThigh * thighLength, hip = (0, 0)
//   dirShin = (sin(hipAngle - kneeBend), cos(hipAngle - kneeBend))
//     — SIGN LAW (SPEC-LEGS.md): shin angle = hipAngle - kneeBend.
//   ankle = knee + dirShin * shinLength
//   footAnchor = ankle + dirShin * 6
// EFFECTIVE-VALUES LAW (SPEC-LEGS.md): spec fields are final — this
// sampler consumes them directly, NO type multiplier is applied inside.
// The 'long' multipliers (thigh 1.16, shin 1.18, thickness 0.92 on the
// base 85 / 82 / 10) live ONLY at creation time (registry), so
// LONG_DEFAULTS carry the effective dimensions thigh 98.6
// (85 * 1.16), shin 96.76 (82 * 1.18), thickness 9.2 (10 * 0.92).
//
// Width profile (SPEC-LEGS.md, canonical, same for every leg type):
//   halfWidth(s) = thickness * taper(s), s in 0..1 over the total path
//   length Lt = thighLength + shinLength. taper is piecewise-linear in
//   arc length: 1.0 at s = 0, 0.85 at the knee (s = thighLength / Lt),
//   0.60 at the ankle (s = 1).
//
// Outline sampling (SPEC-LEGS.md, canonical): sampleLegOutline(spec,
// segments = 64) returns segments + 2 points, n = segments / 2 per side:
//   path point at arc-length fraction s_i = i / (n - 1), i in 0..n-1,
//   mapped over the two bones (arc distance d = s_i * Lt; d <= thighLength
//   uses dirThigh from the hip — so the knee point itself takes
//   dirThigh — larger d uses dirShin from the knee). The local bone
//   direction at a path point also gives its perpendicular:
//     perpLeft = (dy, -dx) for dir (dx, dy)
//   — verbatim the SPEC-LEGS.md choice (for the standing leg, dir (0, 1),
//   perpLeft = (1, 0), i.e. +x / outward).
//   Returned points, in order:
//     1. left points:  pathPoint + perpLeft * halfWidth(s_i), i in 0..n-1
//        (hip -> ankle)
//     2. ankle cap point: ankle + dirShin * halfWidth(1)
//     3. right points: pathPoint - perpLeft * halfWidth(s_i), reversed
//        (ankle -> hip)
//     4. hip cap point: hip - dirThigh * halfWidth(0)
//   Total points returned = segments + 2 (n per side plus the two caps),
//   closed implicitly (the closing segment runs from the hip cap point
//   back to the first left point). No other clamping or smoothing.

import type { LegJoints, LegSpec } from './types';

/** One sampled outline / joint point, in rig units relative to the hip. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this leg type (SPEC-LEGS.md leg types). */
export const LONG_LEG_TYPE = 'long' as const;

/**
 * Canonical intrinsic multipliers for 'long' (SPEC-LEGS.md): thigh 1.16,
 * shin 1.18, thickness 0.92 — the longest legs of the set, slightly
 * slimmer than 'regular'. Creation-time only; never applied in-sampler.
 */
export const LONG_MULTIPLIERS = {
  thigh: 1.16,
  shin: 1.18,
  thickness: 0.92,
} as const;

/** Canonical taper knots (SPEC-LEGS.md): half-width factor at s = 0 / knee / ankle. */
export const LONG_TAPER = {
  hip: 1.0,
  knee: 0.85,
  ankle: 0.6,
} as const;

/** Stub length past the ankle where the feet batch will attach (SPEC-LEGS.md). */
export const FOOT_ANCHOR_STUB = 6;

/**
 * Default LegSpec values for 'long' (EFFECTIVE values, per the
 * effective-values law): thigh 98.6, shin 96.76, thickness 9.2 — the
 * type multipliers baked at creation time; the sampler applies none,
 * so TS/Rust parity needs nothing else replicated.
 */
export const LONG_DEFAULTS = {
  side: 'right',
  thighLength: 98.6,
  shinLength: 96.76,
  thickness: 9.2,
  hipAngle: 8,
  kneeBend: 0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
} as const;

/** Registry-style descriptor for the 'long' leg type. */
export const longLeg = {
  id: LONG_LEG_TYPE,
  label: 'Long',
  description:
    'Long-legged stickman leg: thigh x1.16, shin x1.18, thickness x0.92 (effective 98.6 / 96.76 / 9.2 on shared defaults).',
  multipliers: LONG_MULTIPLIERS,
  defaults: LONG_DEFAULTS,
} as const;

/** Returns a fresh default LegSpec for 'long', with optional overrides. */
export function defaultLongLegSpec(overrides: Partial<LegSpec> = {}): LegSpec {
  return { type: LONG_LEG_TYPE, ...LONG_DEFAULTS, ...overrides };
}

/**
 * Dimensions of a 'long' leg spec. Per the effective-values law the
 * spec fields ARE the effective dimensions — returned verbatim.
 */
export function longEffectiveDims(
  spec: Pick<LegSpec, 'thighLength' | 'shinLength' | 'thickness'>,
): { thigh: number; shin: number; thickness: number; total: number } {
  const thigh = spec.thighLength;
  const shin = spec.shinLength;
  return {
    thigh,
    shin,
    thickness: spec.thickness,
    total: thigh + shin,
  };
}

function dirFromDegrees(deg: number): OutlinePoint {
  const rad = (deg * Math.PI) / 180;
  return { x: Math.sin(rad), y: Math.cos(rad) };
}

/**
 * FK joints of a 'long' leg (inline canonical FK from the header):
 * hip (origin), knee, ankle and the foot anchor stub.
 */
export function longLegJoints(
  spec: Pick<LegSpec, 'thighLength' | 'shinLength' | 'thickness' | 'hipAngle' | 'kneeBend'>,
): LegJoints {
  const dims = longEffectiveDims(spec);
  const dirThigh = dirFromDegrees(spec.hipAngle);
  const dirShin = dirFromDegrees(spec.hipAngle - spec.kneeBend);
  const hip = { x: 0, y: 0 };
  const knee = {
    x: hip.x + dirThigh.x * dims.thigh,
    y: hip.y + dirThigh.y * dims.thigh,
  };
  const ankle = {
    x: knee.x + dirShin.x * dims.shin,
    y: knee.y + dirShin.y * dims.shin,
  };
  const footAnchor = {
    x: ankle.x + dirShin.x * FOOT_ANCHOR_STUB,
    y: ankle.y + dirShin.y * FOOT_ANCHOR_STUB,
  };
  return { hip, knee, ankle, footAnchor };
}

/**
 * Canonical taper factor at arc-length fraction s (0..1) for a 'long'
 * leg whose knee sits at arc-length fraction kneeS: piecewise-linear
 * 1.0 -> 0.85 (knee) -> 0.60 (ankle).
 */
export function longTaperAt(s: number, kneeS: number): number {
  if (s <= kneeS) {
    return LONG_TAPER.hip + (LONG_TAPER.knee - LONG_TAPER.hip) * (s / kneeS);
  }
  return (
    LONG_TAPER.knee +
    (LONG_TAPER.ankle - LONG_TAPER.knee) * ((s - kneeS) / (1 - kneeS))
  );
}

/** Half width (rig units) of a 'long' leg at arc-length fraction s. */
export function longHalfWidthAt(
  spec: Pick<LegSpec, 'thighLength' | 'shinLength' | 'thickness'>,
  s: number,
): number {
  const dims = longEffectiveDims(spec);
  return dims.thickness * longTaperAt(s, dims.thigh / dims.total);
}

/** Path point + local bone direction at arc-length fraction s. */
function longPathPointAt(
  spec: Pick<LegSpec, 'thighLength' | 'shinLength' | 'thickness' | 'hipAngle' | 'kneeBend'>,
  s: number,
): { point: OutlinePoint; dir: OutlinePoint } {
  const dims = longEffectiveDims(spec);
  const joints = longLegJoints(spec);
  const dirThigh = dirFromDegrees(spec.hipAngle);
  const dirShin = dirFromDegrees(spec.hipAngle - spec.kneeBend);
  const d = s * dims.total;
  if (d <= dims.thigh) {
    return {
      point: { x: joints.hip.x + dirThigh.x * d, y: joints.hip.y + dirThigh.y * d },
      dir: dirThigh,
    };
  }
  const past = d - dims.thigh;
  return {
    point: { x: joints.knee.x + dirShin.x * past, y: joints.knee.y + dirShin.y * past },
    dir: dirShin,
  };
}

function validateLongInputs(
  spec: Pick<LegSpec, 'thighLength' | 'shinLength' | 'thickness' | 'hipAngle' | 'kneeBend'>,
  segments: number,
): void {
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
 * Samples the outline of a long leg.
 *
 * @param spec     thighLength / shinLength / thickness / hipAngle /
 *                 kneeBend are read (effective values, consumed directly).
 * @param segments Even number >= 4 (default 64), split as n = segments/2
 *                 points per side; segments + 2 points are returned
 *                 (the two cap points, see header).
 */
export function sampleLongLegOutline(
  spec: Pick<LegSpec, 'thighLength' | 'shinLength' | 'thickness' | 'hipAngle' | 'kneeBend'>,
  segments = 64,
): OutlinePoint[] {
  validateLongInputs(spec, segments);
  const n = segments / 2;
  const joints = longLegJoints(spec);
  const dirThigh = dirFromDegrees(spec.hipAngle);
  const dirShin = dirFromDegrees(spec.hipAngle - spec.kneeBend);

  const left: OutlinePoint[] = [];
  const right: OutlinePoint[] = [];
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const { point, dir } = longPathPointAt(spec, s);
    // perpLeft = (dy, -dx) — verbatim SPEC-LEGS.md choice, see header.
    const perpLeft = { x: dir.y, y: -dir.x };
    const half = longHalfWidthAt(spec, s);
    left.push({ x: point.x + perpLeft.x * half, y: point.y + perpLeft.y * half });
    right.push({ x: point.x - perpLeft.x * half, y: point.y - perpLeft.y * half });
  }

  const ankleHalf = longHalfWidthAt(spec, 1);
  const hipHalf = longHalfWidthAt(spec, 0);
  return [
    ...left,
    { x: joints.ankle.x + dirShin.x * ankleHalf, y: joints.ankle.y + dirShin.y * ankleHalf },
    ...right.reverse(),
    {
      x: joints.hip.x - dirThigh.x * hipHalf,
      y: joints.hip.y - dirThigh.y * hipHalf,
    },
  ];
}

/** Canonical name required by SPEC-LEGS.md: sampleLegOutline(spec, segments=64). */
export const sampleLegOutline = sampleLongLegOutline;

/** Generic name required by SPEC-LEGS.md: sampleOutline(spec, segments=64). */
export const sampleOutline = sampleLongLegOutline;

/** Descriptor under the generic name used by the leg registry. */
export const descriptor = longLeg;

/** Defaults under the generic name used by the leg registry. */
export const defaults = LONG_DEFAULTS;
