// UNVERIFIED — CI pending
// storyforge / character-builder — arm part: 'slim'
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The arm is a 2D tapered shape grown along the arm bones (camera-facing
// when painted), never a 3D model. Hands are a LATER batch: this file ends
// at the wrist plus a hand anchor. The FK and taper below are INLINED and
// self-contained — this file does NOT import joints.ts; the formulas here,
// verbatim, are the shared contract the Rust/wgpu mirror must reproduce
// within 0.5 rig units on the golden fixtures.
//
// Coordinate law (SPEC-ARMS.md): arm local space, origin = shoulder point,
// +x = outward (away from the body; local space ALWAYS uses +x outward and
// the ATTACH step mirrors for side='left'), +y DOWN, units = rig units.
// Angles in degrees, rad = deg * PI / 180.
//
// FK (canonical, SPEC-ARMS.md): the upper direction is the +y axis rotated
// toward +x by shoulderAngle:
//   dirUpper = (sin(shoulderAngle), cos(shoulderAngle))
//   elbow    = shoulder + dirUpper * upperLength        (shoulder = (0,0))
// The forearm direction uses shoulderAngle + elbowBend, same convention:
//   dirFore    = (sin(shoulderAngle + elbowBend), cos(shoulderAngle + elbowBend))
//   wrist      = elbow + dirFore * foreLength
//   handAnchor = wrist + dirFore * 6
//
// Fix round (INTEGRATION-ARMS ruling 1): spec fields are EFFECTIVE values;
// this sampler consumes spec.thickness directly. The 'slim' type
// multiplier (thickness 0.75 on the base 9) is applied ONLY at creation
// time (registry createDefaultArmSpec), so SLIM_DEFAULTS carry the
// effective thickness 6.75 and the shoulder half-width at s=0 is 6.75.
//
// Taper (canonical, SPEC-ARMS.md): along the whole arm path
// (shoulder -> elbow -> wrist, total path length Lt = upperLength +
// foreLength), with s in 0..1 the arc-length fraction:
//   halfWidth(s) = thickness * taper(s)
//   taper(s) is piecewise-linear in arc length: 1.0 at s = 0,
//   0.88 at the elbow (s = upperLength / Lt), 0.62 at the wrist (s = 1).
//
// perpLeft choice (verbatim from SPEC-ARMS.md, documented as required):
//   "perpLeft = perpendicular of the local bone direction, rotated -90
//    degrees in screen space: for dir (dx,dy), perpLeft = (dy, -dx)"
// This file uses exactly perpLeft = (dy, -dx). Sanity check: for a hanging
// arm dir = (0, 1), perpLeft = (1, 0) = +x = outward in local space, so the
// "left" edge of the outline is the outward edge.
//
// Outline sampling (canonical, SPEC-ARMS.md): sampleArmOutline(spec,
// segments = 64); segments must be an even integer >= 4. n = segments / 2
// path points per side at arc-length fractions s_i = i / (n - 1) for
// i in 0..n-1, mapped over the two bones (arc distance d = s_i * Lt:
// d <= upperLength -> upper bone with dirUpper, else forearm bone with
// dirFore; a sample landing exactly on the elbow uses dirUpper). Order:
//   1. left points:  pathPoint(s_i) + perpLeft(dir_i) * halfWidth(s_i),
//      i in 0..n-1 (shoulder -> wrist)
//   2. wrist cap point: wrist + dirFore * halfWidth(1)
//   3. right points: pathPoint(s_i) - perpLeft(dir_i) * halfWidth(s_i),
//      i in n-1..0 (wrist -> shoulder)
//   4. shoulder cap point: shoulder - dirUpper * halfWidth(0)
// Exactly segments + 2 points are returned (the two cap points are extra),
// closed implicitly: the closing segment runs from the shoulder cap point
// back to the first left point, and the wrist cap connects the two edges.
// No other clamping or smoothing is applied.

import type { ArmJoints, ArmSpec } from './types';

/** One sampled outline / joint point, in rig units relative to the shoulder. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this arm type (SPEC-ARMS.md arm types). */
export const SLIM_ARM_TYPE = 'slim' as const;

/**
 * Canonical intrinsic multipliers for 'slim' (SPEC-ARMS.md): a thinner
 * version of the reference arm — same bone lengths, 3/4 the thickness.
 */
export const SLIM_MULTIPLIERS = {
  upper: 1.0,
  fore: 1.0,
  thickness: 0.75,
} as const;

/** Taper values pinned by SPEC-ARMS.md (shared by every arm type). */
export const TAPER_AT_SHOULDER = 1.0;
export const TAPER_AT_ELBOW = 0.88;
export const TAPER_AT_WRIST = 0.62;

/** Stub length past the wrist where the hand batch attaches (SPEC-ARMS.md). */
export const HAND_STUB = 6;

/**
 * Default ArmSpec values for 'slim' (EFFECTIVE values, per
 * INTEGRATION-ARMS ruling 1): upperLength 78, foreLength 70, thickness
 * 6.75 (= base 9 x 0.75, baked at creation time — the sampler applies
 * no multiplier), hanging straight: shoulderAngle 0, elbowBend 0.
 * `side` defaults to 'right';
 * local space is side-agnostic (the attach step mirrors), so it does
 * not affect sampling.
 */
export const SLIM_DEFAULTS = {
  side: 'right',
  upperLength: 78,
  foreLength: 70,
  thickness: 6.75,
  shoulderAngle: 0,
  elbowBend: 0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
} as const;

/** Registry-style descriptor for the 'slim' arm type. */
export const slimArm = {
  id: SLIM_ARM_TYPE,
  label: 'Slim',
  description:
    'Thin stickman arm: reference bone lengths, thickness multiplier 0.75 (effective shoulder half-width 6.75 on the base thickness 9).',
  multipliers: SLIM_MULTIPLIERS,
  defaults: SLIM_DEFAULTS,
} as const;

/** Returns a fresh default ArmSpec for 'slim', with optional overrides. */
export function defaultSlimArmSpec(overrides: Partial<ArmSpec> = {}): ArmSpec {
  return { type: SLIM_ARM_TYPE, ...SLIM_DEFAULTS, ...overrides };
}

type ArmPose = Pick<ArmSpec, 'upperLength' | 'foreLength' | 'shoulderAngle' | 'elbowBend'>;

function dirFromAngle(deg: number): OutlinePoint {
  const rad = (deg * Math.PI) / 180;
  return { x: Math.sin(rad), y: Math.cos(rad) };
}

/**
 * FK joints for the arm, computed with the inline canonical formula
 * documented in the header (self-contained; does not import joints.ts).
 * shoulder is always the local origin (0, 0).
 */
export function computeSlimArmJoints(spec: ArmPose): ArmJoints {
  const dirUpper = dirFromAngle(spec.shoulderAngle);
  const dirFore = dirFromAngle(spec.shoulderAngle + spec.elbowBend);
  const shoulder = { x: 0, y: 0 };
  const elbow = {
    x: shoulder.x + dirUpper.x * spec.upperLength,
    y: shoulder.y + dirUpper.y * spec.upperLength,
  };
  const wrist = {
    x: elbow.x + dirFore.x * spec.foreLength,
    y: elbow.y + dirFore.y * spec.foreLength,
  };
  const handAnchor = {
    x: wrist.x + dirFore.x * HAND_STUB,
    y: wrist.y + dirFore.y * HAND_STUB,
  };
  return { shoulder, elbow, wrist, handAnchor };
}

/**
 * Taper multiplier at arc-length fraction s in 0..1 (clamped outside).
 * Piecewise-linear: 1.0 at the shoulder, 0.88 at the elbow fraction
 * sElbow = upperLength / Lt, 0.62 at the wrist.
 */
export function slimTaperAt(spec: Pick<ArmSpec, 'upperLength' | 'foreLength'>, s: number): number {
  const lt = spec.upperLength + spec.foreLength;
  const sElbow = spec.upperLength / lt;
  const t = Math.min(1, Math.max(0, s));
  if (t <= sElbow) {
    return TAPER_AT_SHOULDER + (TAPER_AT_ELBOW - TAPER_AT_SHOULDER) * (t / sElbow);
  }
  return TAPER_AT_ELBOW + (TAPER_AT_WRIST - TAPER_AT_ELBOW) * ((t - sElbow) / (1 - sElbow));
}

/** Half width (rig units) of the 'slim' arm at arc-length fraction s. */
export function slimHalfWidthAt(
  spec: Pick<ArmSpec, 'upperLength' | 'foreLength' | 'thickness'>,
  s: number,
): number {
  return spec.thickness * slimTaperAt(spec, s);
}

/** Path point and its local bone direction at arc-length fraction s. */
export function slimArmPathPointAt(
  spec: ArmPose,
  s: number,
): { point: OutlinePoint; dir: OutlinePoint } {
  const dirUpper = dirFromAngle(spec.shoulderAngle);
  const dirFore = dirFromAngle(spec.shoulderAngle + spec.elbowBend);
  const lt = spec.upperLength + spec.foreLength;
  const d = Math.min(1, Math.max(0, s)) * lt;
  if (d <= spec.upperLength) {
    return {
      point: { x: dirUpper.x * d, y: dirUpper.y * d },
      dir: dirUpper,
    };
  }
  const past = d - spec.upperLength;
  return {
    point: {
      x: dirUpper.x * spec.upperLength + dirFore.x * past,
      y: dirUpper.y * spec.upperLength + dirFore.y * past,
    },
    dir: dirFore,
  };
}

function validateSlimInputs(spec: ArmPose & Pick<ArmSpec, 'thickness'>, segments: number): void {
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
 * Samples the outline of a slim arm, per the canonical sampling
 * documented in the header.
 *
 * @param spec     upperLength / foreLength / thickness / shoulderAngle /
 *                 elbowBend are read (`side` does not affect local space).
 * @param segments Even number >= 4 (default 64); segments/2 path points
 *                 are sampled per side.
 * @returns Exactly `segments + 2` points (per-side points plus the wrist
 *          and shoulder cap points), closed implicitly (see header).
 */
export function sampleSlimArmOutline(
  spec: ArmPose & Pick<ArmSpec, 'thickness'>,
  segments = 64,
): OutlinePoint[] {
  validateSlimInputs(spec, segments);
  const n = segments / 2;
  const joints = computeSlimArmJoints(spec);
  const dirUpper = dirFromAngle(spec.shoulderAngle);
  const dirFore = dirFromAngle(spec.shoulderAngle + spec.elbowBend);

  const left: OutlinePoint[] = [];
  const right: OutlinePoint[] = [];
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const { point, dir } = slimArmPathPointAt(spec, s);
    const half = slimHalfWidthAt(spec, s);
    // perpLeft = (dy, -dx) — see header for the verbatim spec choice.
    const perpLeft = { x: dir.y, y: -dir.x };
    left.push({ x: point.x + perpLeft.x * half, y: point.y + perpLeft.y * half });
    right.push({ x: point.x - perpLeft.x * half, y: point.y - perpLeft.y * half });
  }

  const wristCap = {
    x: joints.wrist.x + dirFore.x * slimHalfWidthAt(spec, 1),
    y: joints.wrist.y + dirFore.y * slimHalfWidthAt(spec, 1),
  };
  const shoulderCap = {
    x: joints.shoulder.x - dirUpper.x * slimHalfWidthAt(spec, 0),
    y: joints.shoulder.y - dirUpper.y * slimHalfWidthAt(spec, 0),
  };

  return [...left, wristCap, ...right.reverse(), shoulderCap];
}

/** Generic name required by SPEC-ARMS.md: sampleArmOutline(spec, segments=64). */
export const sampleOutline = sampleSlimArmOutline;

/** Descriptor under the generic name used by the arm registry. */
export const descriptor = slimArm;

/** Defaults under the generic name used by the arm registry. */
export const defaults = SLIM_DEFAULTS;
