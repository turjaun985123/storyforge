// UNVERIFIED — CI pending
// storyforge / character-builder — torso part: 'regular'
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The torso is a 2D vector shape (camera-facing when painted), never a 3D model.
//
// Coordinate law (SPEC-TORSO.md): torso local space, origin = neck point,
// +x right, +y DOWN, units = rig units. The sampled outline is the parity
// contract: the Rust/wgpu mirror of this function must produce the same
// points within 0.5 rig units on the golden fixtures.
//
// Spine (self-contained inline sampling — this file does NOT import spine.ts;
// the formula below, verbatim, is the shared contract):
//   The spine is a quadratic Bezier from neck P0 = (0, 0) to hip centre
//   P2 = (lean * length, length), with control point
//     C = (lean * length / 2 + bend * length, length / 2)
//   i.e. the midpoint of the neck->hip line, pushed in +x by bend * length
//   (bend > 0 = hunched / elder lean-forward, in screen space, v0.1).
//   Point on spine at t in 0..1:
//     S(t) = (1-t)^2 * P0 + 2(1-t)t * C + t^2 * P2
//   which simplifies to  y(t) = length * t  exactly, and
//     x(t) = 2(1-t)t * (lean/2 + bend) * length + t^2 * lean * length.
//
// Width profile (SPEC-TORSO.md, canonical for 'regular'):
//   intrinsic multipliers: top 1.00 (t=0), waist 0.92 (t=0.55), bottom 0.95 (t=1)
//   profile(t) interpolates piecewise-linearly top -> waist (t 0..0.55)
//   -> bottom (t 0.55..1).
//   Base width fraction interpolates linearly widthTop (t=0) -> widthBottom (t=1):
//     base(t) = widthTop + (widthBottom - widthTop) * t
//   Full width at t:  W(t) = length * base(t) * profile(t);  half = W(t) / 2.
//   The width is applied as a screen-space x offset around the spine point
//   (the v0.1 perpendicular approximation SPEC-TORSO.md allows, documented):
//     left(t)  = (S(t).x - half(t), S(t).y)
//     right(t) = (S(t).x + half(t), S(t).y)
//
// Outline sampling: `segments` must be an even integer >= 4 and is split
// evenly between the two edges (k = segments / 2 points per edge):
//   left edge:  t = i / (k - 1) for i in 0..k-1   (neck -> hip, inclusive)
//   right edge: t = 1 - i / (k - 1) for i in 0..k-1 (hip -> neck, inclusive)
// Exactly `segments` points are returned, closed implicitly: the closing
// segment runs from the last right-edge point (neck-right) back to the
// first left-edge point (neck-left), forming the flat neck edge; the hip
// edge is the segment between the last left and first right points.
// No other clamping or smoothing is applied.

import type { TorsoSpec } from './types';

/** One sampled outline / spine point, in rig units relative to the neck. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this torso type (SPEC-TORSO.md torso types). */
export const REGULAR_TORSO_TYPE = 'regular' as const;

/**
 * Canonical intrinsic width-profile multipliers for 'regular'
 * (SPEC-TORSO.md): the reference adult torso — full shoulder width,
 * a gentle waist narrowing and slightly narrower hips.
 */
export const REGULAR_PROFILE = {
  top: 1.0,
  waist: 0.92,
  bottom: 0.95,
} as const;

/** t value at which the waist multiplier applies (SPEC-TORSO.md). */
export const WAIST_T = 0.55;

/**
 * Default TorsoSpec values for 'regular'. These are the shared
 * SPEC-TORSO.md defaults (length 130, widthTop 0.42, widthBottom 0.34,
 * straight spine) — the 'regular' character comes only from
 * REGULAR_PROFILE, so TS/Rust parity needs nothing else replicated.
 */
export const REGULAR_DEFAULTS = {
  length: 130,
  widthTop: 0.42,
  widthBottom: 0.34,
  bend: 0,
  lean: 0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
} as const;

/** Registry-style descriptor for the 'regular' torso type. */
export const regularTorso = {
  id: REGULAR_TORSO_TYPE,
  label: 'Regular',
  description:
    'Reference adult stickman torso: full shoulders, gentle waist (profile 1.00 / 0.92 / 0.95).',
  profile: REGULAR_PROFILE,
  defaults: REGULAR_DEFAULTS,
} as const;

/** Returns a fresh default TorsoSpec for 'regular', with optional overrides. */
export function defaultRegularTorsoSpec(
  overrides: Partial<TorsoSpec> = {},
): TorsoSpec {
  return { type: REGULAR_TORSO_TYPE, ...REGULAR_DEFAULTS, ...overrides };
}

/** Intrinsic profile multiplier for 'regular' at spine parameter t (0..1). */
export function regularProfileAt(t: number): number {
  if (t <= WAIST_T) {
    return REGULAR_PROFILE.top + (REGULAR_PROFILE.waist - REGULAR_PROFILE.top) * (t / WAIST_T);
  }
  return (
    REGULAR_PROFILE.waist +
    (REGULAR_PROFILE.bottom - REGULAR_PROFILE.waist) * ((t - WAIST_T) / (1 - WAIST_T))
  );
}

/**
 * Point on the 'regular' torso spine at t in 0..1, using the inline
 * quadratic Bezier formula documented in the header. Exported for
 * anchors/fixtures.
 */
export function sampleRegularSpinePoint(
  spec: Pick<TorsoSpec, 'length' | 'bend' | 'lean'>,
  t: number,
): OutlinePoint {
  const { length, bend, lean } = spec;
  const cx = (lean * length) / 2 + bend * length;
  const cy = length / 2;
  const u = 1 - t;
  return {
    x: 2 * u * t * cx + t * t * lean * length,
    y: 2 * u * t * cy + t * t * length,
  };
}

/** Half width (rig units) of the 'regular' torso at spine parameter t. */
export function regularHalfWidthAt(
  spec: Pick<TorsoSpec, 'length' | 'widthTop' | 'widthBottom'>,
  t: number,
): number {
  const base = spec.widthTop + (spec.widthBottom - spec.widthTop) * t;
  return (spec.length * base * regularProfileAt(t)) / 2;
}

function validateRegularInputs(
  spec: Pick<TorsoSpec, 'length' | 'widthTop' | 'widthBottom' | 'bend' | 'lean'>,
  segments: number,
): void {
  if (!Number.isInteger(segments) || segments < 4 || segments % 2 !== 0) {
    throw new RangeError(`segments must be an even integer >= 4, got ${segments}`);
  }
  const fields = {
    length: spec.length,
    widthTop: spec.widthTop,
    widthBottom: spec.widthBottom,
    bend: spec.bend,
    lean: spec.lean,
  };
  for (const [name, value] of Object.entries(fields)) {
    if (!Number.isFinite(value)) {
      throw new RangeError(`${name} must be finite, got ${value}`);
    }
  }
  if (spec.length <= 0 || spec.widthTop <= 0 || spec.widthBottom <= 0) {
    throw new RangeError('length, widthTop and widthBottom must be positive');
  }
}

/**
 * Samples the outline of a regular torso.
 *
 * @param spec     length / widthTop / widthBottom / bend / lean are read.
 * @param segments Even number of outline points (default 64, min 4),
 *                 split evenly between the left and right edges.
 * @returns Exactly `segments` points, closed implicitly (see header).
 */
export function sampleRegularTorsoOutline(
  spec: Pick<TorsoSpec, 'length' | 'widthTop' | 'widthBottom' | 'bend' | 'lean'>,
  segments = 64,
): OutlinePoint[] {
  validateRegularInputs(spec, segments);
  const k = segments / 2;
  const points: OutlinePoint[] = [];
  for (let i = 0; i < k; i++) {
    const t = i / (k - 1);
    const s = sampleRegularSpinePoint(spec, t);
    const half = regularHalfWidthAt(spec, t);
    points.push({ x: s.x - half, y: s.y });
  }
  for (let i = 0; i < k; i++) {
    const t = 1 - i / (k - 1);
    const s = sampleRegularSpinePoint(spec, t);
    const half = regularHalfWidthAt(spec, t);
    points.push({ x: s.x + half, y: s.y });
  }
  return points;
}

/** Generic name required by SPEC-TORSO.md: sampleOutline(spec, segments=64). */
export const sampleOutline = sampleRegularTorsoOutline;

/** Descriptor under the generic name used by the torso registry. */
export const descriptor = regularTorso;

/** Defaults under the generic name used by the torso registry. */
export const defaults = REGULAR_DEFAULTS;
