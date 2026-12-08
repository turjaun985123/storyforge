// UNVERIFIED — CI pending
// storyforge / character-builder — torso part: shared spine curve + width profile
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The torso is a 2D vector shape (camera-facing when painted), never a 3D model.
// This file is the shared geometry core the other torso files import: every
// torso outline is the spine curve below, widened by the width profile below.
// The Rust/wgpu mirror and the golden fixtures must reproduce BOTH formulas
// verbatim (parity contract: within 0.5 rig units, same as the HEAD batch).
//
// Coordinate law (SPEC-TORSO.md): torso local space, origin = neck point,
// +x right, +y DOWN, units = rig units.
//
// ── SPINE FORMULA (exact) ──────────────────────────────────────────────────
// Quadratic Bézier from neck to hipCentre, control point pushed by bend:
//   P0 = (0, 0)                                   neck
//   P2 = (lean * length, length)                  hipCentre
//   P1 = (bend * length + lean * length / 2, length / 2)
//        i.e. the P0–P2 midpoint, shifted +x by bend * length.
//        (bend > 0 hunches the mid-spine toward +x; bend = lean = 0 gives
//        the straight spine P1 = (0, length/2).)
//   pointAt(t) = (1-t)²·P0 + 2(1-t)t·P1 + t²·P2 ,  t in 0..1 (not clamped)
// Expanded, this is:
//   x(t) = length * ( 2t(1-t) * (bend + lean/2) + t² * lean )
//   y(t) = length * t
// (y is exactly linear: the control point sits at half height, so the
// curve's y collapses to t * length. Fixtures may rely on this.)
// Endpoints: pointAt(0) = (0, 0); pointAt(1) = (lean * length, length).
// Tangent (derivative, for orientation only — NOT normalised):
//   tangentAt(t) = 2(1-t)·(P1-P0) + 2t·(P2-P1)
//
// ── WIDTH PROFILE FORMULA (exact) ──────────────────────────────────────────
// widthProfileAt(profile, t) returns a UNITLESS multiplier. t is clamped
// to 0..1 first. Piecewise-linear through three control values:
//   t in [0, 0.55]:  m = top   + (waist  - top)   * (t / 0.55)
//   t in [0.55, 1]:  m = waist + (bottom - waist) * ((t - 0.55) / 0.45)
// (waist sits at t = 0.55, per SPEC-TORSO.md.)
// Optional belly bulge (round-belly; amplitude 0 = no bulge, the default):
//   m += bellyAmplitude * exp( -((t - bellyCentre)²) / (2 * bellySigma²) )
// with bellyCentre default 0.62 and bellySigma default 0.13. The bulge is
// ADDED to the piecewise base above; it does not replace the waist value.
// No other smoothing, easing or clamping is applied anywhere in this file.

import type { TorsoSpec } from './types';

/** One spine point, in rig units relative to the neck point. */
export interface SpinePoint {
  x: number;
  y: number;
}

/**
 * Intrinsic width-profile multipliers of a torso type (SPEC-TORSO.md):
 * the multiplier at the top (t=0), waist (t=0.55) and bottom (t=1) of the
 * torso, plus the optional gaussian belly bulge (round-belly only).
 */
export interface TorsoWidthProfile {
  top: number;
  waist: number;
  bottom: number;
  /** Extra multiplier added at the belly peak. Default 0 (no bulge). */
  bellyAmplitude?: number;
  /** Centre of the belly bulge along the spine. Default 0.62. */
  bellyCentre?: number;
  /** Gaussian sigma of the belly bulge, in t units. Default 0.13. */
  bellySigma?: number;
}

/** The spine parameter at which the waist width applies. */
export const WAIST_T = 0.55;

/** Default belly-bulge centre (t) for round-belly, per SPEC-TORSO.md. */
export const BELLY_CENTRE = 0.62;

/** Default belly-bulge gaussian sigma, in t units. */
export const BELLY_SIGMA = 0.13;

/** The spine fields this file reads from a TorsoSpec. */
export type SpineSpec = Pick<TorsoSpec, 'length' | 'bend' | 'lean'>;

function requireFinite(name: string, value: number): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be finite, got ${value}`);
  }
}

/**
 * The quadratic spine's control point P1:
 * the neck–hip midpoint shifted +x by bend * length.
 * See the header for the exact formula.
 */
export function spineControlPoint(spec: SpineSpec): SpinePoint {
  requireFinite('length', spec.length);
  requireFinite('bend', spec.bend);
  requireFinite('lean', spec.lean);
  if (spec.length <= 0) {
    throw new RangeError(`length must be > 0, got ${spec.length}`);
  }
  return {
    x: spec.bend * spec.length + (spec.lean * spec.length) / 2,
    y: spec.length / 2,
  };
}

/** Generic alias: the spine control point. */
export const controlPoint = spineControlPoint;

/**
 * Point on the spine at parameter t (0 = neck, 1 = hipCentre).
 * Quadratic Bézier, formula in the header; t is NOT clamped, so values
 * outside 0..1 extrapolate the curve.
 */
export function pointAt(spec: SpineSpec, t: number): SpinePoint {
  requireFinite('t', t);
  const p1 = spineControlPoint(spec);
  const u = 1 - t;
  return {
    x: 2 * u * t * p1.x + t * t * (spec.lean * spec.length),
    y: 2 * u * t * p1.y + t * t * spec.length,
  };
}

/** Descriptive alias for pointAt. */
export const spinePointAt = pointAt;

/**
 * Unnormalised spine tangent at t: 2(1-t)·(P1-P0) + 2t·(P2-P1),
 * with P0 = (0,0). Orientation only; length is not 1.
 */
export function spineTangentAt(spec: SpineSpec, t: number): SpinePoint {
  requireFinite('t', t);
  const p1 = spineControlPoint(spec);
  const p2x = spec.lean * spec.length;
  const p2y = spec.length;
  const u = 1 - t;
  return {
    x: 2 * u * p1.x + 2 * t * (p2x - p1.x),
    y: 2 * u * p1.y + 2 * t * (p2y - p1.y),
  };
}

/** Descriptive alias for spineTangentAt. */
export const tangentAt = spineTangentAt;

/**
 * Samples the spine at `count` evenly spaced parameters t = i/(count-1),
 * i in 0..count-1, so the first point is the neck and the last is the
 * hipCentre, both exact.
 */
export function sampleSpine(spec: SpineSpec, count = 33): SpinePoint[] {
  if (!Number.isInteger(count) || count < 2) {
    throw new RangeError(`count must be an integer >= 2, got ${count}`);
  }
  const points: SpinePoint[] = [];
  for (let i = 0; i < count; i++) {
    points.push(pointAt(spec, i / (count - 1)));
  }
  return points;
}

/**
 * Width-profile multiplier at spine parameter t.
 * Piecewise-linear top (t=0) -> waist (t=0.55) -> bottom (t=1), plus the
 * optional gaussian belly bulge. Exact formula in the header; t is
 * clamped to 0..1 before interpolation.
 */
export function widthProfileAt(profile: TorsoWidthProfile, t: number): number {
  requireFinite('top', profile.top);
  requireFinite('waist', profile.waist);
  requireFinite('bottom', profile.bottom);
  requireFinite('t', t);
  const tc = Math.min(1, Math.max(0, t));
  let m: number;
  if (tc <= WAIST_T) {
    m = profile.top + (profile.waist - profile.top) * (tc / WAIST_T);
  } else {
    m = profile.waist + (profile.bottom - profile.waist) * ((tc - WAIST_T) / (1 - WAIST_T));
  }
  const amplitude = profile.bellyAmplitude ?? 0;
  if (amplitude !== 0) {
    const centre = profile.bellyCentre ?? BELLY_CENTRE;
    const sigma = profile.bellySigma ?? BELLY_SIGMA;
    requireFinite('bellyAmplitude', amplitude);
    requireFinite('bellyCentre', centre);
    if (!Number.isFinite(sigma) || sigma <= 0) {
      throw new RangeError(`bellySigma must be finite and > 0, got ${sigma}`);
    }
    const d = tc - centre;
    m += amplitude * Math.exp(-(d * d) / (2 * sigma * sigma));
  }
  return m;
}
