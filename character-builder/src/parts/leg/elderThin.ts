// UNVERIFIED — CI pending
// storyforge / character-builder — leg part: 'elder-thin' (thin elder leg)
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The leg is a 2D tapered shape grown along the leg bones (camera-facing
// when painted), never a 3D model. Characters are FOOTLESS BY DEFAULT
// (standing user law): this batch ends at the ankle plus a foot anchor —
// feet/shoes are a later batch.
//
// Coordinate law (SPEC-LEGS.md): leg local space, origin = hip point,
// +x = outward (away from the body; local space always uses +x outward and
// the ATTACH step mirrors for side='left'), +y DOWN, units = rig units.
// Angles in degrees, rad = deg * PI / 180.
//
// FK (canonical, self-contained inline — this file does NOT import a
// joints module): thigh direction measured from the +y axis rotated
// toward +x by hipAngle:
//   dirThigh = (sin(hipAngle), cos(hipAngle))
//   knee     = hip + dirThigh * thighLength
// Shin direction angle = hipAngle - kneeBend (SIGN LAW: kneeBend SUBTRACTS):
//   dirShin    = (sin(hipAngle - kneeBend), cos(hipAngle - kneeBend))
//   ankle      = knee + dirShin * shinLength
//   footAnchor = ankle + dirShin * 6
//
// TAPER (canonical, inline): halfWidth(s) = thickness * taper(s), with s in
// 0..1 over the total path length Lt = thighLength + shinLength; taper is
// piecewise-linear in arc length: 1.0 at s = 0, 0.85 at the knee
// (s = thighLength / Lt), 0.60 at the ankle (s = 1).
//
// OUTLINE SAMPLING (canonical): sampleLegOutline(spec, segments = 64) —
// n = segments / 2 points per side; path points at arc-length fractions
// s_i = i / (n - 1) mapped over the two bones (a path point uses the bone
// direction of the bone it lies on; a point exactly at the knee uses
// dirThigh). Order: left points hip -> ankle, then the ankle cap point
// (ankle + dirShin * halfWidth(1)), then right points ankle -> hip, then
// the hip cap point (hip - dirThigh * halfWidth(0)). Total points =
// segments + 2; the path is closed implicitly (last point connects back
// to point 0, point 0 not repeated).
//
// PERPLEFT (pinned by SPEC-LEGS.md): perpLeft = perpendicular of the local
// bone direction, for dir (dx, dy), perpLeft = (dy, -dx). Left points are
// pathPoint + perpLeft * halfWidth; right points are
// pathPoint - perpLeft * halfWidth.
//
// TYPE FACTORS: elder-thin multipliers are thigh 0.97 / shin 0.96 /
// thickness 0.68 on the spec defaults (85 / 82 / 10), so this file's
// defaults are thighLength 82.45 (= 85 * 0.97), shinLength 78.72
// (= 82 * 0.96), thickness 6.8 (= 10 * 0.68) — near-adult length, much
// thinner than the regular leg.
// EFFECTIVE-VALUES LAW: spec fields are final; this sampler consumes the
// EFFECTIVE spec fields directly (multipliers live only at registry
// creation time); the defaults above already carry the effective values.

import type { LegJoints, LegSpec } from './types';

/** One sampled outline point, in rig units relative to the hip. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this leg type (SPEC-LEGS.md leg types). */
export const ELDER_THIN_LEG_TYPE = 'elder-thin' as const;

/** Intrinsic length / thickness multipliers for the elder-thin leg. */
export const ELDER_THIN_MULTIPLIERS = {
  thigh: 0.97,
  shin: 0.96,
  thickness: 0.68,
} as const;

/** Default LegSpec for an elder-thin leg: 85*0.97 / 82*0.96 / 10*0.68. */
export const ELDER_THIN_DEFAULTS: LegSpec = {
  type: 'elder-thin',
  side: 'right',
  thighLength: 82.45,
  shinLength: 78.72,
  thickness: 6.8,
  hipAngle: 8,
  kneeBend: 0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

/** Registry-style descriptor for this leg type. */
export const elderThinLeg = {
  id: ELDER_THIN_LEG_TYPE,
  label: 'Elder Thin',
  description:
    'Near-adult length elder leg (thigh 82.45, shin 78.72) with a 0.68 thickness multiplier (half-width 6.8 at the hip), canonical taper to 0.60 at the ankle, footless ending at the ankle plus a foot anchor.',
  defaults: ELDER_THIN_DEFAULTS,
  multipliers: ELDER_THIN_MULTIPLIERS,
} as const;

/** Returns a fresh copy of the elder-thin default LegSpec. */
export function defaultElderThinSpec(): LegSpec {
  return { ...ELDER_THIN_DEFAULTS };
}

type LegGeometrySpec = Pick<
  LegSpec,
  'thighLength' | 'shinLength' | 'hipAngle' | 'kneeBend'
>;

/** A 2D direction, rig units. */
interface Dir {
  x: number;
  y: number;
}

/** Direction from the +y axis rotated toward +x by `deg` degrees. */
function dirFromDown(deg: number): Dir {
  const rad = (deg * Math.PI) / 180;
  return { x: Math.sin(rad), y: Math.cos(rad) };
}

/** Inline FK: hip (origin) -> knee -> ankle -> footAnchor. */
export function computeElderThinJoints(spec: LegGeometrySpec): LegJoints {
  const dirThigh = dirFromDown(spec.hipAngle);
  const dirShin = dirFromDown(spec.hipAngle - spec.kneeBend);
  const hip = { x: 0, y: 0 };
  const knee = {
    x: hip.x + dirThigh.x * spec.thighLength,
    y: hip.y + dirThigh.y * spec.thighLength,
  };
  const ankle = {
    x: knee.x + dirShin.x * spec.shinLength,
    y: knee.y + dirShin.y * spec.shinLength,
  };
  const footAnchor = { x: ankle.x + dirShin.x * 6, y: ankle.y + dirShin.y * 6 };
  return { hip, knee, ankle, footAnchor };
}

/** Canonical taper at arc-length fraction s (see header). */
function taperAt(spec: Pick<LegSpec, 'thighLength' | 'shinLength'>, s: number): number {
  const lt = spec.thighLength + spec.shinLength;
  const sKnee = spec.thighLength / lt;
  if (s <= sKnee) {
    return 1.0 + (0.85 - 1.0) * (s / sKnee);
  }
  return 0.85 + (0.60 - 0.85) * ((s - sKnee) / (1 - sKnee));
}

/** perpLeft for dir (dx, dy) is (dy, -dx) — see header. */
function perpLeft(dir: Dir): Dir {
  return { x: dir.y, y: -dir.x };
}

/** Path point and its bone direction at arc-length fraction s. */
function pathAt(
  spec: LegGeometrySpec,
  joints: LegJoints,
  s: number,
): { point: OutlinePoint; dir: Dir } {
  const lt = spec.thighLength + spec.shinLength;
  const d = s * lt;
  const dirThigh = dirFromDown(spec.hipAngle);
  const dirShin = dirFromDown(spec.hipAngle - spec.kneeBend);
  if (d <= spec.thighLength) {
    return {
      point: { x: joints.hip.x + dirThigh.x * d, y: joints.hip.y + dirThigh.y * d },
      dir: dirThigh,
    };
  }
  const dShin = d - spec.thighLength;
  return {
    point: { x: joints.knee.x + dirShin.x * dShin, y: joints.knee.y + dirShin.y * dShin },
    dir: dirShin,
  };
}

/**
 * Samples the outline of an elder-thin leg.
 *
 * @param spec     LegSpec; thighLength / shinLength / thickness /
 *                 hipAngle / kneeBend are read (effective values, used
 *                 directly — no multipliers are applied here).
 * @param segments Number of side points in total (default 64, even
 *                 integer >= 4); the returned outline has segments + 2
 *                 points including the ankle and hip caps.
 * @returns segments + 2 points, closed implicitly (see header).
 */
export function sampleElderThinOutline(
  spec: Pick<
    LegSpec,
    'thighLength' | 'shinLength' | 'thickness' | 'hipAngle' | 'kneeBend'
  >,
  segments = 64,
): OutlinePoint[] {
  if (!Number.isInteger(segments) || segments < 4 || segments % 2 !== 0) {
    throw new RangeError(`segments must be an even integer >= 4, got ${segments}`);
  }
  if (!Number.isFinite(spec.thighLength) || spec.thighLength <= 0) {
    throw new RangeError(`thighLength must be a positive finite number, got ${spec.thighLength}`);
  }
  if (!Number.isFinite(spec.shinLength) || spec.shinLength <= 0) {
    throw new RangeError(`shinLength must be a positive finite number, got ${spec.shinLength}`);
  }
  if (!Number.isFinite(spec.thickness) || spec.thickness <= 0) {
    throw new RangeError(`thickness must be a positive finite number, got ${spec.thickness}`);
  }
  const joints = computeElderThinJoints(spec);
  const dirThigh = dirFromDown(spec.hipAngle);
  const dirShin = dirFromDown(spec.hipAngle - spec.kneeBend);
  const n = segments / 2;
  const points: OutlinePoint[] = [];
  // Left side, hip -> ankle.
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const { point, dir } = pathAt(spec, joints, s);
    const perp = perpLeft(dir);
    const half = spec.thickness * taperAt(spec, s);
    points.push({ x: point.x + perp.x * half, y: point.y + perp.y * half });
  }
  // Ankle cap.
  const halfAnkle = spec.thickness * taperAt(spec, 1);
  points.push({
    x: joints.ankle.x + dirShin.x * halfAnkle,
    y: joints.ankle.y + dirShin.y * halfAnkle,
  });
  // Right side, ankle -> hip.
  for (let i = 0; i < n; i++) {
    const s = 1 - i / (n - 1);
    const { point, dir } = pathAt(spec, joints, s);
    const perp = perpLeft(dir);
    const half = spec.thickness * taperAt(spec, s);
    points.push({ x: point.x - perp.x * half, y: point.y - perp.y * half });
  }
  // Hip cap.
  const halfHip = spec.thickness * taperAt(spec, 0);
  points.push({
    x: joints.hip.x - dirThigh.x * halfHip,
    y: joints.hip.y - dirThigh.y * halfHip,
  });
  return points;
}

/** Generic name required by SPEC-LEGS.md: sampleLegOutline(spec, segments=64). */
export const sampleLegOutline = sampleElderThinOutline;

/** Alias required by the batch pattern: sampleOutline. */
export const sampleOutline = sampleElderThinOutline;
