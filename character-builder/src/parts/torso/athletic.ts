// UNVERIFIED — CI pending
// storyforge / character-builder — torso part: 'athletic' (broad chest, tapered waist)
//
// Pure geometry only. Imports only ./types, no Three.js, no rendering.
// The torso is a 2D vector shape (camera-facing when painted), never a 3D model.
// The spine sampler is inlined in this file on purpose (self-contained per
// SPEC-TORSO.md batch assignment) — it does NOT import any shared spine module.
//
// Coordinate law (SPEC-TORSO.md): torso local space, origin = neck point (0, 0),
// +x right, +y DOWN, units = rig units.
//
// ---------------------------------------------------------------------------
// CANONICAL FORMULA (the parity contract — Rust/wgpu must mirror verbatim)
// ---------------------------------------------------------------------------
// Spine: quadratic Bezier from neck to hipCentre.
//   L  = spec.length
//   P0 = (0, 0)
//   P2 = (spec.lean * L, L)                                   // hipCentre
//   P1 = (spec.bend * L + spec.lean * L / 2, L / 2)           // control point:
//        midpoint of P0..P2 pushed in +x (screen-space "forward", v0.1) by
//        bend * L (canonical spine, INTEGRATION-TORSO ruling 1).
//   spine(t) = (1-t)^2 * P0 + 2*(1-t)*t * P1 + t^2 * P2,  t in 0..1
//
// Width profile (intrinsic multipliers for 'athletic', pinned by SPEC-TORSO.md):
//   profileTop = 1.20, profileWaist = 0.78 (the taper), profileBottom = 0.90
//   m(t) = piecewise-linear through (0, profileTop), (0.55, profileWaist),
//          (1, profileBottom)
//   base(t) = lerp(spec.widthTop, spec.widthBottom, t)   (fractions of L)
//   halfWidth(t) = L * base(t) * m(t) / 2   (canonical, INTEGRATION-TORSO ruling 2)
// With the spec defaults (widthTop 0.42, widthBottom 0.34) this gives a chest
// fraction of 0.504, a waist fraction of 0.293 and a hip fraction of 0.306 —
// the V-taper: chest clearly widest, waist pinched, hips near waist width.
//
// Outline point at spine parameter t (screen-space x offset for the width,
// the v0.1 simplification SPEC-TORSO.md explicitly allows):
//   left(t)  = (spine(t).x - halfWidth(t), spine(t).y)
//   right(t) = (spine(t).x + halfWidth(t), spine(t).y)
//
// Sampling: exactly `segments` points (default 64), closed implicitly (last
// point connects back to point 0; point 0 is NOT repeated). `segments` must
// be even and is split evenly between the two edges (k = segments / 2):
//   left edge, top -> bottom:  i in 0..k-1,  t = i / (k - 1)   (inclusive)
//   right edge, bottom -> top: i in 0..k-1,  t = 1 - i / (k - 1) (inclusive)
// (canonical, INTEGRATION-TORSO ruling 3). So point 0 = shoulderL,
// point k-1 = hipL, point k = hipR, point segments-1 = shoulderR.
// No clamping or smoothing beyond the formulas above.

import type { TorsoSpec } from './types';

/** One sampled outline point, in rig units relative to the neck point. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Intrinsic width-profile multipliers of a torso type (SPEC-TORSO.md). */
export interface TorsoProfile {
  top: number;
  waist: number;
  bottom: number;
}

/** Registry id of this torso type (SPEC-TORSO.md torso types). */
export const ATHLETIC_TORSO_TYPE = 'athletic' as const;

/** Canonical intrinsic width profile for 'athletic': 1.20 / 0.78 taper / 0.90. */
export const ATHLETIC_PROFILE: TorsoProfile = {
  top: 1.2,
  waist: 0.78,
  bottom: 0.9,
};

/**
 * Default TorsoSpec fields for 'athletic' (the SPEC-TORSO.md generic defaults:
 * length 130, widthTop 0.42, widthBottom 0.34, bend 0, lean 0). The athletic
 * silhouette comes from ATHLETIC_PROFILE, not from changed spec defaults.
 */
export const ATHLETIC_DEFAULTS = {
  length: 130,
  widthTop: 0.42,
  widthBottom: 0.34,
  bend: 0,
  lean: 0,
} as const;

/** Descriptor for registry use: id, intrinsic profile and spec defaults. */
export const athleticTorso = {
  id: ATHLETIC_TORSO_TYPE,
  label: 'Athletic',
  description:
    'V-taper frame: chest profile 1.20, waist pinched to 0.78, hips 0.90.',
  profile: ATHLETIC_PROFILE,
  defaults: ATHLETIC_DEFAULTS,
} as const;

/** Returns a fresh copy of the athletic torso's spec defaults. */
export function defaultAthleticSpec(): typeof ATHLETIC_DEFAULTS {
  return { ...ATHLETIC_DEFAULTS };
}

type TorsoGeometrySpec = Pick<
  TorsoSpec,
  'length' | 'widthTop' | 'widthBottom' | 'bend' | 'lean'
>;

/** Quadratic-Bezier spine point at t (formula in the header, verbatim). */
function spinePoint(spec: TorsoGeometrySpec, t: number): OutlinePoint {
  const L = spec.length;
  const p1x = spec.bend * L + (spec.lean * L) / 2;
  const p1y = L / 2;
  const p2x = spec.lean * L;
  const p2y = L;
  const u = 1 - t;
  return {
    x: u * u * 0 + 2 * u * t * p1x + t * t * p2x,
    y: u * u * 0 + 2 * u * t * p1y + t * t * p2y,
  };
}

/** Half width in rig units at spine parameter t (formula in the header). */
function halfWidthAt(spec: TorsoGeometrySpec, t: number): number {
  const base = spec.widthTop + (spec.widthBottom - spec.widthTop) * t;
  let m: number;
  if (t <= 0.55) {
    m = ATHLETIC_PROFILE.top + (ATHLETIC_PROFILE.waist - ATHLETIC_PROFILE.top) * (t / 0.55);
  } else {
    m =
      ATHLETIC_PROFILE.waist +
      (ATHLETIC_PROFILE.bottom - ATHLETIC_PROFILE.waist) * ((t - 0.55) / 0.45);
  }
  return (spec.length * base * m) / 2;
}

function outlinePointAt(
  spec: TorsoGeometrySpec,
  t: number,
  side: -1 | 1,
): OutlinePoint {
  const spine = spinePoint(spec, t);
  return { x: spine.x + side * halfWidthAt(spec, t), y: spine.y };
}

/**
 * Samples the outline of an athletic torso.
 *
 * @param spec     Only length / widthTop / widthBottom / bend / lean are read.
 * @param segments Number of outline points (default 64, min 4), split between
 *                 the left edge (top->bottom) and the right edge (bottom->top).
 * @returns Exactly `segments` points, closed implicitly (see header).
 */
export function sampleAthleticOutline(
  spec: TorsoGeometrySpec,
  segments = 64,
): OutlinePoint[] {
  if (!Number.isInteger(segments) || segments < 4 || segments % 2 !== 0) {
    throw new RangeError(`segments must be an even integer >= 4, got ${segments}`);
  }
  if (!Number.isFinite(spec.length) || spec.length <= 0) {
    throw new RangeError(`length must be finite and > 0, got ${spec.length}`);
  }
  const k = segments / 2;
  const points: OutlinePoint[] = [];
  for (let i = 0; i < k; i++) {
    points.push(outlinePointAt(spec, i / (k - 1), -1));
  }
  for (let i = 0; i < k; i++) {
    points.push(outlinePointAt(spec, 1 - i / (k - 1), 1));
  }
  return points;
}

/** Generic name required by SPEC-TORSO.md: sampleTorsoOutline(spec, segments=64). */
export const sampleTorsoOutline = sampleAthleticOutline;

/** Generic sampleOutline alias (HEAD batch convention). */
export const sampleOutline = sampleAthleticOutline;
