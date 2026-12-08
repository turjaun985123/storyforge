// UNVERIFIED — CI pending
// storyforge / character-builder — torso part: 'round-belly' (soft round belly torso)
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The torso is a 2D vector shape (camera-facing when painted), never a 3D model.
//
// Coordinate law (SPEC-TORSO.md): torso local space, origin = neck point,
// +x right, +y DOWN, units = rig units. The sampled outline is the parity
// contract: the Rust/wgpu mirror of this function must produce the same
// points within 0.5 rig units on the golden fixtures.
//
// SPINE (self-contained, sampled inline — this file does NOT import spine.ts):
// a quadratic Bezier from neck P0 = (0, 0) to hipCentre P2 = (lean * length,
// length), with control point
//   P1 = (bend * length + lean * length / 2, length / 2)
// (canonical spine, INTEGRATION-TORSO ruling 1); `lean` shifts the hip
// endpoint sideways. Spine point:
//   S(t) = (1-t)^2 * P0 + 2 * (1-t) * t * P1 + t^2 * P2.
//
// WIDTH: full width at parameter t is
//   W(t) = length * baseWidth(t) * profile(t)
// where baseWidth(t) = lerp(widthTop, widthBottom, t) (canonical,
// INTEGRATION-TORSO ruling 2) and profile(t) is this type's intrinsic
// multiplier (below).
// Outline points are S(t) offset in screen-space x by +/- W(t) / 2
// (the v0.1 perpendicular approximation SPEC-TORSO.md allows).
//
// PROFILE — round-belly: top 0.95, bottom 1.00, plus a belly bulge whose
// multiplier peaks at exactly 1.35 at t = 0.62. Exact definition:
//   baseProfile(t) = 0.95 + (1.00 - 0.95) * t            // linear top->bottom
//   bump(t)        = exp( -((t - 0.62)^2) / (2 * 0.13^2) )  // gaussian, sigma 0.13
//   profile(t)     = baseProfile(t)
//                    + (1.35 - baseProfile(0.62)) * bump(t)
// Since baseProfile(0.62) = 0.981, the bulge amplitude is 0.369, and
// profile(0.62) = 1.35 exactly (canonical, INTEGRATION-TORSO ruling 4 —
// the golden-fixture formula). The bump is smooth everywhere, ~0.00001 at
// t = 0 and ~0.014 of amplitude at t = 1 — no kinks, no clamping, and the
// endpoints are NOT re-normalised to the bare 0.95 / 1.00 values.
//
// OUTLINE SAMPLING: exactly `segments` points (default 64), closed
// implicitly (last point connects back to point 0, point 0 not repeated).
// `segments` must be even, split evenly (k = segments / 2): the left edge
// (top -> bottom) takes k points at t = i / (k - 1); the right edge
// (bottom -> top) takes k points at t = 1 - i / (k - 1) (canonical,
// INTEGRATION-TORSO ruling 3). Point 0 is the top-left (neck-left) corner.

import type { TorsoSpec } from './types';

/** One sampled outline point, in rig units relative to the neck point. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this torso type (SPEC-TORSO.md torso types). */
export const ROUND_BELLY_TORSO_TYPE = 'round-belly' as const;

/** Intrinsic profile multipliers for the round-belly torso. */
export const ROUND_BELLY_PROFILE = {
  top: 0.95,
  bottom: 1.00,
  bellyPeak: 1.35,
  bellyCentre: 0.62,
  bellySigma: 0.13,
} as const;

/** Default TorsoSpec for a round-belly torso (spec defaults, SPEC-TORSO.md). */
export const ROUND_BELLY_DEFAULTS: TorsoSpec = {
  type: 'round-belly',
  length: 130,
  widthTop: 0.42,
  widthBottom: 0.34,
  bend: 0,
  lean: 0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

/** Registry-style descriptor for this torso type. */
export const roundBellyTorso = {
  id: ROUND_BELLY_TORSO_TYPE,
  label: 'Round belly',
  description:
    'Soft torso with a smooth gaussian belly bulge peaking at t=0.62 (multiplier 1.35).',
  defaults: ROUND_BELLY_DEFAULTS,
  profile: ROUND_BELLY_PROFILE,
} as const;

/** Returns a fresh copy of the round-belly default TorsoSpec. */
export function defaultRoundBellySpec(): TorsoSpec {
  return { ...ROUND_BELLY_DEFAULTS };
}

/**
 * The belly bump, exactly as documented in the header:
 * bump(t) = exp( -((t - 0.62)^2) / (2 * 0.13^2) ), in [0, 1], peak 1 at t = 0.62.
 */
export function bellyBump(t: number): number {
  const d = t - ROUND_BELLY_PROFILE.bellyCentre;
  const sigma = ROUND_BELLY_PROFILE.bellySigma;
  return Math.exp(-(d * d) / (2 * sigma * sigma));
}

/** Linear top->bottom base profile, before the belly bulge is added. */
export function roundBellyBaseProfile(t: number): number {
  return (
    ROUND_BELLY_PROFILE.top +
    (ROUND_BELLY_PROFILE.bottom - ROUND_BELLY_PROFILE.top) * t
  );
}

/**
 * Intrinsic width multiplier at t, exactly as documented in the header.
 * profile(0.62) = 1.35 exactly; profile(0) ~= 0.9500; profile(1) ~= 1.0052.
 */
export function roundBellyProfile(t: number): number {
  const peakBase = roundBellyBaseProfile(ROUND_BELLY_PROFILE.bellyCentre);
  return (
    roundBellyBaseProfile(t) +
    (ROUND_BELLY_PROFILE.bellyPeak - peakBase) * bellyBump(t)
  );
}

/** Base width fraction: plain lerp widthTop -> widthBottom (ruling 2). */
function baseWidthAt(spec: Pick<TorsoSpec, 'widthTop' | 'widthBottom'>, t: number): number {
  return spec.widthTop + (spec.widthBottom - spec.widthTop) * t;
}

/** Inline spine sampling (quadratic Bezier, see header). Not imported. */
function spineAt(spec: Pick<TorsoSpec, 'length' | 'bend' | 'lean'>, t: number): OutlinePoint {
  const p1x = spec.bend * spec.length + (spec.lean * spec.length) / 2;
  const p1y = spec.length / 2;
  const p2x = spec.lean * spec.length;
  const p2y = spec.length;
  const u = 1 - t;
  return {
    x: 2 * u * t * p1x + t * t * p2x,
    y: 2 * u * t * p1y + t * t * p2y,
  };
}

/**
 * Samples the outline of a round-belly torso.
 *
 * @param spec     TorsoSpec; length / widthTop / widthBottom / bend / lean are read.
 * @param segments Number of outline points to sample (default 64, integer >= 4).
 * @returns Exactly `segments` points, closed implicitly (see header).
 */
export function sampleRoundBellyOutline(
  spec: Pick<TorsoSpec, 'length' | 'widthTop' | 'widthBottom' | 'bend' | 'lean'>,
  segments = 64,
): OutlinePoint[] {
  if (!Number.isInteger(segments) || segments < 4 || segments % 2 !== 0) {
    throw new RangeError(`segments must be an even integer >= 4, got ${segments}`);
  }
  if (!Number.isFinite(spec.length) || spec.length <= 0) {
    throw new RangeError(`length must be a positive finite number, got ${spec.length}`);
  }
  const k = segments / 2;
  const points: OutlinePoint[] = [];
  // Left edge, top -> bottom.
  for (let i = 0; i < k; i++) {
    const t = i / (k - 1);
    const s = spineAt(spec, t);
    const half = (spec.length * baseWidthAt(spec, t) * roundBellyProfile(t)) / 2;
    points.push({ x: s.x - half, y: s.y });
  }
  // Right edge, bottom -> top.
  for (let i = 0; i < k; i++) {
    const t = 1 - i / (k - 1);
    const s = spineAt(spec, t);
    const half = (spec.length * baseWidthAt(spec, t) * roundBellyProfile(t)) / 2;
    points.push({ x: s.x + half, y: s.y });
  }
  return points;
}

/** Generic name required by SPEC-TORSO.md: sampleTorsoOutline(spec, segments=64). */
export const sampleTorsoOutline = sampleRoundBellyOutline;

/** Alias required by the batch pattern: sampleOutline. */
export const sampleOutline = sampleRoundBellyOutline;
