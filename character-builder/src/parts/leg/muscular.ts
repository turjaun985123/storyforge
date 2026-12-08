// UNVERIFIED — CI pending
// storyforge / character-builder — leg part: 'muscular'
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
// The 'muscular' multipliers (thigh 0.98, shin 0.96, thickness 1.42 on
// the base 85 / 82 / 10) live ONLY at creation time (registry), so
// MUSCULAR_DEFAULTS carry the effective dimensions thigh 83.3
// (85 * 0.98), shin 78.72 (82 * 0.96), thickness 14.2 (10 * 1.42).
//
// Width profile (SPEC-LEGS.md, canonical, same for every leg type):
//   halfWidth(s) = thickness * taper(s), s in 0..1 over the total path
//   length Lt = thighLength + shinLength. taper is piecewise-linear in
//   arc length: 1.0 at s = 0, 0.85 at the knee (s = thighLength / Lt),
//   0.60 at the ankle (s = 1). The muscular read comes entirely from
//   the larger effective thickness — the taper knots are NOT changed.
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
export const MUSCULAR_LEG_TYPE = 'muscular' as const;

/**
 * Canonical intrinsic multipliers for 'muscular' (SPEC-LEGS.md):
 * thigh 0.98, shin 0.96, thickness 1.42 — near-regular length with a
 * much thicker silhouette. Creation-time only; never applied in-sampler.
 */
export const MUSCULAR_MULTIPLIERS = {
  thigh: 0.98,
  shin: 0.96,
  thickness: 1.42,
} as const;

/** Canonical taper knots (SPEC-LEGS.md): half-width factor at s = 0 / knee / ankle. */
export const MUSCULAR_TAPER = {
  hip: 1.0,
  knee: 0.85,
  ankle: 0.6,
} as const;

/** Stub length past the ankle where the feet batch will attach (SPEC-LEGS.md). */
export const FOOT_ANCHOR_STUB = 6;

/**
 * Default LegSpec values for 'muscular' (EFFECTIVE values, per the
 * effective-values law): thigh 83.3, shin 78.72, thickness 14.2 — the
 * type multipliers baked at creation time; the sampler applies none,
 * so TS/Rust parity needs nothing else replicated.
 */
export const MUSCULAR_DEFAULTS = {
  side: 'right',
  thighLength: 83.3,
  shinLength: 78.72,
  thickness: 14.2,
  hipAngle: 8,
  kneeBend: 0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
} as const;

/** Registry-style descriptor for the 'muscular' leg type. */
export const muscularLeg = {
  id: MUSCULAR_LEG_TYPE,
  label: 'Muscular',
  description:
    'Muscular stickman leg: thigh x0.98, shin x0.96, thickness x1.42 (effective 83.3 / 78.72 / 14.2 on shared defaults).',
  multipliers: MUSCULAR_MULTIPLIERS,
  defaults: MUSCULAR_DEFAULTS,
} as const;

/** Returns a fresh default LegSpec for 'muscular', with optional overrides. */
export function defaultMuscularLegSpec(overrides: Partial<LegSpec> = {}): LegSpec {
  return { type: MUSCULAR_LEG_TYPE, ...MUSCULAR_DEFAULTS, ...overrides };
}

/**
 * Dimensions of a 'muscular' leg spec. Per the effective-values law
 * the spec fields ARE the effective dimensions — returned verbatim.
 */
export function muscularEffectiveDims(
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
 * FK joints of a 'muscular' leg (inline canonical FK from the header):
 * hip (origin), knee, ankle and the foot anchor stub.
 */
export function muscularLegJoints(
  spec: Pick<LegSpec, 'thighLength' | 'shinLength' | 'thickness' | 'hipAngle' | 'kneeBend'>,
): LegJoints {
  const dims = muscularEffectiveDims(spec);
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
 * Canonical taper factor at arc-length fraction s (0..1) for a
 * 'muscular' leg whose knee sits at arc-length fraction kneeS:
 * piecewise-linear 1.0 -> 0.85 (knee) -> 0.60 (ankle).
 */
export function muscularTaperAt(s: number, kneeS: number): number {
  if (s <= kneeS) {
    return MUSCULAR_TAPER.hip + (MUSCULAR_TAPER.knee - MUSCULAR_TAPER.hip) * (s / kneeS);
  }
  return (
    MUSCULAR_TAPER.knee +
    (MUSCULAR_TAPER.ankle - MUSCULAR_TAPER.knee) * ((s - kneeS) / (1 - kneeS))
  );
}

/** Half width (rig units) of a 'muscular' leg at arc-length fraction s. */
export function muscularHalfWidthAt(
  spec: Pick<LegSpec, 'thighLength' | 'shinLength' | 'thickness'>,
  s: number,
): number {
  const dims = muscularEffectiveDims(spec);
  return dims.thickness * muscularTaperAt(s, dims.thigh / dims.total);
}

/** Path point + local bone direction at arc-length fraction s. */
function muscularPathPointAt(
  spec: Pick<LegSpec, 'thighLength' | 'shinLength' | 'thickness' | 'hipAngle' | 'kneeBend'>,
  s: number,
): { point: OutlinePoint; dir: OutlinePoint } {
  const dims = muscularEffectiveDims(spec);
  const joints = muscularLegJoints(spec);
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

function validateMuscularInputs(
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
 * Samples the outline of a muscular leg.
 *
 * @param spec     thighLength / shinLength / thickness / hipAngle /
 *                 kneeBend are read (effective values, consumed directly).
 * @param segments Even number >= 4 (default 64), split as n = segments/2
 *                 points per side; segments + 2 points are returned
 *                 (the two cap points, see header).
 */
export function sampleMuscularLegOutline(
  spec: Pick<LegSpec, 'thighLength' | 'shinLength' | 'thickness' | 'hipAngle' | 'kneeBend'>,
  segments = 64,
): OutlinePoint[] {
  validateMuscularInputs(spec, segments);
  const n = segments / 2;
  const joints = muscularLegJoints(spec);
  const dirThigh = dirFromDegrees(spec.hipAngle);
  const dirShin = dirFromDegrees(spec.hipAngle - spec.kneeBend);

  const left: OutlinePoint[] = [];
  const right: OutlinePoint[] = [];
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const { point, dir } = muscularPathPointAt(spec, s);
    // perpLeft = (dy, -dx) — verbatim SPEC-LEGS.md choice, see header.
    const perpLeft = { x: dir.y, y: -dir.x };
    const half = muscularHalfWidthAt(spec, s);
    left.push({ x: point.x + perpLeft.x * half, y: point.y + perpLeft.y * half });
    right.push({ x: point.x - perpLeft.x * half, y: point.y - perpLeft.y * half });
  }

  const ankleHalf = muscularHalfWidthAt(spec, 1);
  const hipHalf = muscularHalfWidthAt(spec, 0);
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
export const sampleLegOutline = sampleMuscularLegOutline;

/** Generic name required by SPEC-LEGS.md: sampleOutline(spec, segments=64). */
export const sampleOutline = sampleMuscularLegOutline;

/** Descriptor under the generic name used by the leg registry. */
export const descriptor = muscularLeg;

/** Defaults under the generic name used by the leg registry. */
export const defaults = MUSCULAR_DEFAULTS;
