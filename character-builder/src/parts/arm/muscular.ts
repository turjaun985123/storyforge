// UNVERIFIED — CI pending
// storyforge / character-builder — arm part: 'muscular'
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The arm is a 2D tapered shape grown along the arm bones (camera-facing
// when painted), never a 3D model. This batch ends at the wrist plus a
// hand anchor — hands are a later batch.
//
// Coordinate law (SPEC-ARMS.md): arm local space, origin = shoulder point,
// +x = outward (away from body; local space always uses +x outward and the
// ATTACH step mirrors for side='left'), +y DOWN, units = rig units.
// Angles in degrees, rad = deg * PI / 180.
//
// FK (canonical, self-contained inline — this file does NOT import
// joints.ts; the formulas below, verbatim, are the shared contract):
//   dirUpper = (sin(shoulderAngle), cos(shoulderAngle))
//     — the upper-arm direction, i.e. the +y axis rotated toward +x by
//     shoulderAngle (0 deg = hanging straight down).
//   elbow = shoulder + dirUpper * upperLength, shoulder = (0, 0)
//   dirFore = (sin(shoulderAngle + elbowBend), cos(shoulderAngle + elbowBend))
//   wrist = elbow + dirFore * foreLength
//   handAnchor = wrist + dirFore * 6
// Fix round (INTEGRATION-ARMS ruling 1): spec fields are EFFECTIVE
// values — this sampler consumes them directly, NO type multiplier is
// applied inside. The 'muscular' multipliers (upper 0.98, fore 0.95,
// thickness 1.45 on the base 78 / 70 / 9) are applied ONLY at creation
// time (registry createDefaultArmSpec), so MUSCULAR_DEFAULTS carry the
// effective dimensions upper 76.44, fore 66.5, thickness 13.05.
// The muscular read comes ONLY from that effective thickness: the taper
// profile below is the canonical one shared by every arm type — no
// extra bicep bulge is invented here, so TS/Rust parity stays exact.
//
// Width profile (SPEC-ARMS.md, canonical, same for every arm type):
//   halfWidth(s) = thickness * taper(s), s in 0..1 over the total path
//   length Lt = upperLength + foreLength. taper is piecewise-linear in
//   arc length: 1.0 at s = 0, 0.88 at the elbow (s = upperLength / Lt),
//   0.62 at the wrist (s = 1). On the shared defaults the half width runs
//   13.05 at the shoulder -> 11.484 at the elbow -> 8.091 at the wrist.
//
// Outline sampling (SPEC-ARMS.md, canonical): sampleArmOutline(spec,
// segments = 64), n = segments / 2 points per side:
//   path point at arc-length fraction s_i = i / (n - 1), i in 0..n-1,
//   mapped over the two bones (arc distance d = s_i * Lt; d <= upperLength
//   uses dirUpper from the shoulder — so the elbow point itself takes
//   dirUpper — larger d uses dirFore from the elbow). The local bone
//   direction at a path point also gives its perpendicular:
//     perpLeft = (dy, -dx) for dir (dx, dy)
//   — verbatim the SPEC-ARMS.md choice: the perpendicular of the local
//   bone direction rotated -90 degrees in screen space (for the hanging
//   arm, dir (0, 1), perpLeft = (1, 0), i.e. +x / outward).
//   Returned points, in order:
//     1. left points:  pathPoint + perpLeft * halfWidth(s_i), i in 0..n-1
//        (shoulder -> wrist)
//     2. wrist cap point: wrist + dirFore * halfWidth(1)
//     3. right points: pathPoint - perpLeft * halfWidth(s_i), reversed
//        (wrist -> shoulder)
//     4. shoulder cap point: shoulder - dirUpper * halfWidth(0)
//   Total points returned = segments + 2 (n per side plus the two caps),
//   closed implicitly (the closing segment runs from the shoulder cap
//   point back to the first left point). No other clamping or smoothing.

import type { ArmJoints, ArmSpec } from './types';

/** One sampled outline / joint point, in rig units relative to the shoulder. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this arm type (SPEC-ARMS.md arm types). */
export const MUSCULAR_ARM_TYPE = 'muscular' as const;

/**
 * Canonical intrinsic multipliers for 'muscular' (SPEC-ARMS.md):
 * upper 0.98, fore 0.95, thickness 1.45 — near-regular length with a
 * much heavier silhouette.
 */
export const MUSCULAR_MULTIPLIERS = {
  upper: 0.98,
  fore: 0.95,
  thickness: 1.45,
} as const;

/** Canonical taper knots (SPEC-ARMS.md): half-width factor at s = 0 / elbow / wrist. */
export const MUSCULAR_TAPER = {
  shoulder: 1.0,
  elbow: 0.88,
  wrist: 0.62,
} as const;

/** Stub length past the wrist where the hand batch will attach (SPEC-ARMS.md). */
export const HAND_ANCHOR_STUB = 6;

/**
 * Default ArmSpec values for 'muscular' (EFFECTIVE values, per
 * INTEGRATION-ARMS ruling 1): upper 76.44, fore 66.5, thickness 13.05
 * — the type multipliers baked at creation time; the sampler applies
 * none, so TS/Rust parity needs nothing else replicated.
 */
export const MUSCULAR_DEFAULTS = {
  side: 'right',
  upperLength: 76.44,
  foreLength: 66.5,
  thickness: 13.05,
  shoulderAngle: 0,
  elbowBend: 0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
} as const;

/** Registry-style descriptor for the 'muscular' arm type. */
export const muscularArm = {
  id: MUSCULAR_ARM_TYPE,
  label: 'Muscular',
  description:
    'Heavy stickman arm: upper x0.98, fore x0.95, thickness x1.45 (effective 76.44 / 66.5 / 13.05 on shared defaults).',
  multipliers: MUSCULAR_MULTIPLIERS,
  defaults: MUSCULAR_DEFAULTS,
} as const;

/** Returns a fresh default ArmSpec for 'muscular', with optional overrides. */
export function defaultMuscularArmSpec(overrides: Partial<ArmSpec> = {}): ArmSpec {
  return { type: MUSCULAR_ARM_TYPE, ...MUSCULAR_DEFAULTS, ...overrides };
}

/**
 * Dimensions of a 'muscular' arm spec. Per INTEGRATION-ARMS ruling 1
 * the spec fields ARE the effective dimensions — returned verbatim
 * (the exported name/shape are kept for compatibility).
 */
export function muscularEffectiveDims(
  spec: Pick<ArmSpec, 'upperLength' | 'foreLength' | 'thickness'>,
): { upper: number; fore: number; thickness: number; total: number } {
  const upper = spec.upperLength;
  const fore = spec.foreLength;
  return {
    upper,
    fore,
    thickness: spec.thickness,
    total: upper + fore,
  };
}

function dirFromDegrees(deg: number): OutlinePoint {
  const rad = (deg * Math.PI) / 180;
  return { x: Math.sin(rad), y: Math.cos(rad) };
}

/**
 * FK joints of a 'muscular' arm (inline canonical FK from the header):
 * shoulder (origin), elbow, wrist and the hand anchor stub.
 */
export function muscularArmJoints(
  spec: Pick<ArmSpec, 'upperLength' | 'foreLength' | 'thickness' | 'shoulderAngle' | 'elbowBend'>,
): ArmJoints {
  const dims = muscularEffectiveDims(spec);
  const dirUpper = dirFromDegrees(spec.shoulderAngle);
  const dirFore = dirFromDegrees(spec.shoulderAngle + spec.elbowBend);
  const shoulder = { x: 0, y: 0 };
  const elbow = {
    x: shoulder.x + dirUpper.x * dims.upper,
    y: shoulder.y + dirUpper.y * dims.upper,
  };
  const wrist = {
    x: elbow.x + dirFore.x * dims.fore,
    y: elbow.y + dirFore.y * dims.fore,
  };
  const handAnchor = {
    x: wrist.x + dirFore.x * HAND_ANCHOR_STUB,
    y: wrist.y + dirFore.y * HAND_ANCHOR_STUB,
  };
  return { shoulder, elbow, wrist, handAnchor };
}

/**
 * Canonical taper factor at arc-length fraction s (0..1) for a
 * 'muscular' arm whose elbow sits at arc-length fraction elbowS:
 * piecewise-linear 1.0 -> 0.88 (elbow) -> 0.62 (wrist).
 */
export function muscularTaperAt(s: number, elbowS: number): number {
  if (s <= elbowS) {
    return MUSCULAR_TAPER.shoulder + (MUSCULAR_TAPER.elbow - MUSCULAR_TAPER.shoulder) * (s / elbowS);
  }
  return (
    MUSCULAR_TAPER.elbow +
    (MUSCULAR_TAPER.wrist - MUSCULAR_TAPER.elbow) * ((s - elbowS) / (1 - elbowS))
  );
}

/** Half width (rig units) of a 'muscular' arm at arc-length fraction s. */
export function muscularHalfWidthAt(
  spec: Pick<ArmSpec, 'upperLength' | 'foreLength' | 'thickness'>,
  s: number,
): number {
  const dims = muscularEffectiveDims(spec);
  return dims.thickness * muscularTaperAt(s, dims.upper / dims.total);
}

/** Path point + local bone direction at arc-length fraction s. */
function muscularPathPointAt(
  spec: Pick<ArmSpec, 'upperLength' | 'foreLength' | 'thickness' | 'shoulderAngle' | 'elbowBend'>,
  s: number,
): { point: OutlinePoint; dir: OutlinePoint } {
  const dims = muscularEffectiveDims(spec);
  const joints = muscularArmJoints(spec);
  const dirUpper = dirFromDegrees(spec.shoulderAngle);
  const dirFore = dirFromDegrees(spec.shoulderAngle + spec.elbowBend);
  const d = s * dims.total;
  if (d <= dims.upper) {
    return {
      point: { x: joints.shoulder.x + dirUpper.x * d, y: joints.shoulder.y + dirUpper.y * d },
      dir: dirUpper,
    };
  }
  const past = d - dims.upper;
  return {
    point: { x: joints.elbow.x + dirFore.x * past, y: joints.elbow.y + dirFore.y * past },
    dir: dirFore,
  };
}

function validateMuscularInputs(
  spec: Pick<ArmSpec, 'upperLength' | 'foreLength' | 'thickness' | 'shoulderAngle' | 'elbowBend'>,
  segments: number,
): void {
  if (!Number.isInteger(segments) || segments < 4 || segments % 2 !== 0) {
    throw new RangeError(`segments must be an even integer >= 4, got ${segments}`);
  }
  const fields = {
    upperLength: spec.upperLength,
    foreLength: spec.foreLength,
    thickness: spec.thickness,
    shoulderAngle: spec.shoulderAngle,
    elbowBend: spec.elbowBend,
  };
  for (const [name, value] of Object.entries(fields)) {
    if (!Number.isFinite(value)) {
      throw new RangeError(`${name} must be finite, got ${value}`);
    }
  }
  if (spec.upperLength <= 0 || spec.foreLength <= 0 || spec.thickness <= 0) {
    throw new RangeError('upperLength, foreLength and thickness must be positive');
  }
}

/**
 * Samples the outline of a muscular arm.
 *
 * @param spec     upperLength / foreLength / thickness / shoulderAngle /
 *                 elbowBend are read (effective values, consumed directly).
 * @param segments Even number >= 4 (default 64), split as n = segments/2
 *                 points per side; segments + 2 points are returned
 *                 (the two cap points, see header).
 */
export function sampleMuscularArmOutline(
  spec: Pick<ArmSpec, 'upperLength' | 'foreLength' | 'thickness' | 'shoulderAngle' | 'elbowBend'>,
  segments = 64,
): OutlinePoint[] {
  validateMuscularInputs(spec, segments);
  const n = segments / 2;
  const joints = muscularArmJoints(spec);
  const dirUpper = dirFromDegrees(spec.shoulderAngle);
  const dirFore = dirFromDegrees(spec.shoulderAngle + spec.elbowBend);

  const left: OutlinePoint[] = [];
  const right: OutlinePoint[] = [];
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const { point, dir } = muscularPathPointAt(spec, s);
    // perpLeft = (dy, -dx) — verbatim SPEC-ARMS.md choice, see header.
    const perpLeft = { x: dir.y, y: -dir.x };
    const half = muscularHalfWidthAt(spec, s);
    left.push({ x: point.x + perpLeft.x * half, y: point.y + perpLeft.y * half });
    right.push({ x: point.x - perpLeft.x * half, y: point.y - perpLeft.y * half });
  }

  const wristHalf = muscularHalfWidthAt(spec, 1);
  const shoulderHalf = muscularHalfWidthAt(spec, 0);
  return [
    ...left,
    { x: joints.wrist.x + dirFore.x * wristHalf, y: joints.wrist.y + dirFore.y * wristHalf },
    ...right.reverse(),
    {
      x: joints.shoulder.x - dirUpper.x * shoulderHalf,
      y: joints.shoulder.y - dirUpper.y * shoulderHalf,
    },
  ];
}

/** Canonical name required by SPEC-ARMS.md: sampleArmOutline(spec, segments=64). */
export const sampleArmOutline = sampleMuscularArmOutline;

/** Generic name required by SPEC-ARMS.md: sampleOutline(spec, segments=64). */
export const sampleOutline = sampleMuscularArmOutline;

/** Descriptor under the generic name used by the arm registry. */
export const descriptor = muscularArm;

/** Defaults under the generic name used by the arm registry. */
export const defaults = MUSCULAR_DEFAULTS;
