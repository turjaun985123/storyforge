// UNVERIFIED — CI pending
// storyforge / character-builder — arm part: 'elder-thin' (thin elder arm)
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The arm is a 2D tapered shape grown along the arm bones (camera-facing
// when painted), never a 3D model. This batch ends at the wrist plus a
// hand anchor — hands are a later batch.
//
// Coordinate law (SPEC-ARMS.md): arm local space, origin = shoulder point,
// +x = outward (away from the body; local space always uses +x outward and
// the ATTACH step mirrors for side='left'), +y DOWN, units = rig units.
// Angles in degrees, rad = deg * PI / 180.
//
// FK (canonical, self-contained inline — this file does NOT import
// joints.ts): upper direction measured from the +y axis rotated toward +x
// by shoulderAngle:
//   dirUpper = (sin(shoulderAngle), cos(shoulderAngle))
//   elbow    = shoulder + dirUpper * upperLength
// Forearm direction angle = shoulderAngle + elbowBend (same convention):
//   dirFore    = (sin(shoulderAngle + elbowBend), cos(shoulderAngle + elbowBend))
//   wrist      = elbow + dirFore * foreLength
//   handAnchor = wrist + dirFore * 6
//
// TAPER (canonical, inline): halfWidth(s) = thickness * taper(s), with s in
// 0..1 over the total path length Lt = upperLength + foreLength; taper is
// piecewise-linear in arc length: 1.0 at s = 0, 0.88 at the elbow
// (s = upperLength / Lt), 0.62 at the wrist (s = 1).
//
// OUTLINE SAMPLING (canonical): sampleArmOutline(spec, segments = 64) —
// n = segments / 2 points per side; path points at arc-length fractions
// s_i = i / (n - 1) mapped over the two bones (a path point uses the bone
// direction of the bone it lies on; a point exactly at the elbow uses
// dirUpper). Order: left points shoulder -> wrist, then the wrist cap
// point (wrist + dirFore * halfWidth(1)), then right points wrist ->
// shoulder, then the shoulder cap point (shoulder - dirUpper *
// halfWidth(0)). Total points = segments + 2; the path is closed
// implicitly (last point connects back to point 0, point 0 not repeated).
//
// PERPLEFT CHOICE (verbatim from SPEC-ARMS.md): perpLeft = perpendicular
// of the local bone direction, rotated -90 degrees in screen space: for
// dir (dx, dy), perpLeft = (dy, -dx). Left points are
// pathPoint + perpLeft * halfWidth; right points are
// pathPoint - perpLeft * halfWidth.
//
// TYPE FACTORS: elder-thin multipliers are upper 0.97 / fore 0.95 /
// thickness 0.65 on the spec defaults (78 / 70 / 9), so this file's
// defaults are upperLength 75.66 (= 78 * 0.97), foreLength 66.5
// (= 70 * 0.95), thickness 5.85 (= 9 * 0.65) — near-adult length, much
// thinner than the regular arm.
// Fix round (INTEGRATION-ARMS ruling 1): spec fields are EFFECTIVE
// values; this sampler consumes them directly (multipliers live only
// at registry creation time) — the in-sampler scaling is stripped /
// was verified absent, and the defaults above already carry the
// effective values.

import type { ArmJoints, ArmSpec } from './types';

/** One sampled outline point, in rig units relative to the shoulder. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this arm type (SPEC-ARMS.md arm types). */
export const ELDER_THIN_ARM_TYPE = 'elder-thin' as const;

/** Intrinsic length / thickness multipliers for the elder-thin arm. */
export const ELDER_THIN_MULTIPLIERS = {
  upper: 0.97,
  fore: 0.95,
  thickness: 0.65,
} as const;

/** Default ArmSpec for an elder-thin arm: 78*0.97 / 70*0.95 / 9*0.65. */
export const ELDER_THIN_DEFAULTS: ArmSpec = {
  type: 'elder-thin',
  side: 'right',
  upperLength: 75.66,
  foreLength: 66.5,
  thickness: 5.85,
  shoulderAngle: 0,
  elbowBend: 0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

/** Registry-style descriptor for this arm type. */
export const elderThinArm = {
  id: ELDER_THIN_ARM_TYPE,
  label: 'Elder Thin',
  description:
    'Near-adult length elder arm (upper 75.66, fore 66.5) with a 0.65 thickness multiplier (half-width 5.85 at the shoulder), canonical taper to 0.62 at the wrist.',
  defaults: ELDER_THIN_DEFAULTS,
  multipliers: ELDER_THIN_MULTIPLIERS,
} as const;

/** Returns a fresh copy of the elder-thin default ArmSpec. */
export function defaultElderThinSpec(): ArmSpec {
  return { ...ELDER_THIN_DEFAULTS };
}

type ArmGeometrySpec = Pick<
  ArmSpec,
  'upperLength' | 'foreLength' | 'shoulderAngle' | 'elbowBend'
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

/** Inline FK: shoulder (origin) -> elbow -> wrist -> handAnchor. */
export function computeElderThinJoints(spec: ArmGeometrySpec): ArmJoints {
  const dirUpper = dirFromDown(spec.shoulderAngle);
  const dirFore = dirFromDown(spec.shoulderAngle + spec.elbowBend);
  const shoulder = { x: 0, y: 0 };
  const elbow = {
    x: shoulder.x + dirUpper.x * spec.upperLength,
    y: shoulder.y + dirUpper.y * spec.upperLength,
  };
  const wrist = {
    x: elbow.x + dirFore.x * spec.foreLength,
    y: elbow.y + dirFore.y * spec.foreLength,
  };
  const handAnchor = { x: wrist.x + dirFore.x * 6, y: wrist.y + dirFore.y * 6 };
  return { shoulder, elbow, wrist, handAnchor };
}

/** Canonical taper at arc-length fraction s (see header). */
function taperAt(spec: Pick<ArmSpec, 'upperLength' | 'foreLength'>, s: number): number {
  const lt = spec.upperLength + spec.foreLength;
  const sElbow = spec.upperLength / lt;
  if (s <= sElbow) {
    return 1.0 + (0.88 - 1.0) * (s / sElbow);
  }
  return 0.88 + (0.62 - 0.88) * ((s - sElbow) / (1 - sElbow));
}

/** perpLeft for dir (dx, dy) is (dy, -dx) — see header choice. */
function perpLeft(dir: Dir): Dir {
  return { x: dir.y, y: -dir.x };
}

/** Path point and its bone direction at arc-length fraction s. */
function pathAt(
  spec: ArmGeometrySpec,
  joints: ArmJoints,
  s: number,
): { point: OutlinePoint; dir: Dir } {
  const lt = spec.upperLength + spec.foreLength;
  const d = s * lt;
  const dirUpper = dirFromDown(spec.shoulderAngle);
  const dirFore = dirFromDown(spec.shoulderAngle + spec.elbowBend);
  if (d <= spec.upperLength) {
    return {
      point: { x: joints.shoulder.x + dirUpper.x * d, y: joints.shoulder.y + dirUpper.y * d },
      dir: dirUpper,
    };
  }
  const dFore = d - spec.upperLength;
  return {
    point: { x: joints.elbow.x + dirFore.x * dFore, y: joints.elbow.y + dirFore.y * dFore },
    dir: dirFore,
  };
}

/**
 * Samples the outline of an elder-thin arm.
 *
 * @param spec     ArmSpec; upperLength / foreLength / thickness /
 *                 shoulderAngle / elbowBend are read.
 * @param segments Number of side points in total (default 64, even
 *                 integer >= 4); the returned outline has segments + 2
 *                 points including the wrist and shoulder caps.
 * @returns segments + 2 points, closed implicitly (see header).
 */
export function sampleElderThinOutline(
  spec: Pick<
    ArmSpec,
    'upperLength' | 'foreLength' | 'thickness' | 'shoulderAngle' | 'elbowBend'
  >,
  segments = 64,
): OutlinePoint[] {
  if (!Number.isInteger(segments) || segments < 4 || segments % 2 !== 0) {
    throw new RangeError(`segments must be an even integer >= 4, got ${segments}`);
  }
  if (!Number.isFinite(spec.upperLength) || spec.upperLength <= 0) {
    throw new RangeError(`upperLength must be a positive finite number, got ${spec.upperLength}`);
  }
  if (!Number.isFinite(spec.foreLength) || spec.foreLength <= 0) {
    throw new RangeError(`foreLength must be a positive finite number, got ${spec.foreLength}`);
  }
  if (!Number.isFinite(spec.thickness) || spec.thickness <= 0) {
    throw new RangeError(`thickness must be a positive finite number, got ${spec.thickness}`);
  }
  const joints = computeElderThinJoints(spec);
  const dirUpper = dirFromDown(spec.shoulderAngle);
  const dirFore = dirFromDown(spec.shoulderAngle + spec.elbowBend);
  const n = segments / 2;
  const points: OutlinePoint[] = [];
  // Left side, shoulder -> wrist.
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const { point, dir } = pathAt(spec, joints, s);
    const perp = perpLeft(dir);
    const half = spec.thickness * taperAt(spec, s);
    points.push({ x: point.x + perp.x * half, y: point.y + perp.y * half });
  }
  // Wrist cap.
  const halfWrist = spec.thickness * taperAt(spec, 1);
  points.push({
    x: joints.wrist.x + dirFore.x * halfWrist,
    y: joints.wrist.y + dirFore.y * halfWrist,
  });
  // Right side, wrist -> shoulder.
  for (let i = 0; i < n; i++) {
    const s = 1 - i / (n - 1);
    const { point, dir } = pathAt(spec, joints, s);
    const perp = perpLeft(dir);
    const half = spec.thickness * taperAt(spec, s);
    points.push({ x: point.x - perp.x * half, y: point.y - perp.y * half });
  }
  // Shoulder cap.
  const halfShoulder = spec.thickness * taperAt(spec, 0);
  points.push({
    x: joints.shoulder.x - dirUpper.x * halfShoulder,
    y: joints.shoulder.y - dirUpper.y * halfShoulder,
  });
  return points;
}

/** Generic name required by SPEC-ARMS.md: sampleArmOutline(spec, segments=64). */
export const sampleArmOutline = sampleElderThinOutline;

/** Alias required by the batch pattern: sampleOutline. */
export const sampleOutline = sampleElderThinOutline;
