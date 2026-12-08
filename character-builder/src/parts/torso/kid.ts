// UNVERIFIED — CI pending
// storyforge / character-builder — torso part: 'kid' (short, straight kid torso)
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
// INTEGRATION-TORSO ruling 2).
// Outline points are S(t) offset in screen-space x by +/- W(t) / 2
// (the v0.1 perpendicular approximation SPEC-TORSO.md allows).
//
// PROFILE — kid: 0.95 / 0.95 / 0.95 (top / waist / bottom), i.e. a constant
// multiplier profile(t) = 0.95 at every t: no taper, no bulge — a straight,
// even kid torso. Kid proportions come from the shorter default length:
// length default 85 (vs the adult spec default of 130).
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
export const KID_TORSO_TYPE = 'kid' as const;

/** Intrinsic profile multipliers for the kid torso (constant 0.95). */
export const KID_PROFILE = {
  top: 0.95,
  waist: 0.95,
  bottom: 0.95,
} as const;

/** Default TorsoSpec for a kid torso: shorter length 85, spec width defaults. */
export const KID_DEFAULTS: TorsoSpec = {
  type: 'kid',
  length: 85,
  widthTop: 0.42,
  widthBottom: 0.34,
  bend: 0,
  lean: 0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

/** Registry-style descriptor for this torso type. */
export const kidTorso = {
  id: KID_TORSO_TYPE,
  label: 'Kid',
  description:
    'Short (length 85), straight kid torso with a constant 0.95 width profile — no taper, no bulge.',
  defaults: KID_DEFAULTS,
  profile: KID_PROFILE,
} as const;

/** Returns a fresh copy of the kid default TorsoSpec. */
export function defaultKidSpec(): TorsoSpec {
  return { ...KID_DEFAULTS };
}

/** Intrinsic width multiplier at t: constant 0.95 for the kid torso. */
export function kidProfile(_t: number): number {
  return KID_PROFILE.top;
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
 * Samples the outline of a kid torso.
 *
 * @param spec     TorsoSpec; length / widthTop / widthBottom / bend / lean are read.
 * @param segments Number of outline points to sample (default 64, integer >= 4).
 * @returns Exactly `segments` points, closed implicitly (see header).
 */
export function sampleKidOutline(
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
    const half = (spec.length * baseWidthAt(spec, t) * kidProfile(t)) / 2;
    points.push({ x: s.x - half, y: s.y });
  }
  // Right edge, bottom -> top.
  for (let i = 0; i < k; i++) {
    const t = 1 - i / (k - 1);
    const s = spineAt(spec, t);
    const half = (spec.length * baseWidthAt(spec, t) * kidProfile(t)) / 2;
    points.push({ x: s.x + half, y: s.y });
  }
  return points;
}

/** Generic name required by SPEC-TORSO.md: sampleTorsoOutline(spec, segments=64). */
export const sampleTorsoOutline = sampleKidOutline;

/** Alias required by the batch pattern: sampleOutline. */
export const sampleOutline = sampleKidOutline;
