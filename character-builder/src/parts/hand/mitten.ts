// mitten.ts — 'mitten' hand outline for storyforge/character-builder.
// UNVERIFIED — CI pending.
//
// Pure geometry only: no imports beyond ./types, no Three.js, no rendering.
// A mitten hand: a simple ellipse palm with ONE thumb bump merged into the
// outline — no individual fingers (SPEC-HANDS.md charter). The hand is a
// 2D shape grown along the forearm: it is sampled in hand LOCAL space,
// origin = wrist attach point (the arm's handAnchor lands here),
// +y = along the forearm direction pointing OUTWARD, +x = perpLeft of
// the forearm direction. The shape centre is
//   C = (0, size * 0.72)
// so the wrist overlaps the shape's top by ~28% of size and the joint
// never gaps.
//
// EFFECTIVE-VALUES LAW (INTEGRATION-ARMS ruling 1): spec fields are
// final values, consumed directly by this sampler. The intrinsic type
// factors below (ellipse 0.95 / 1.05, thumb 0.78 / -0.10 / 0.42) are
// part of this type's defining formula — not multipliers applied to a
// spec field — exactly as the head batch treats a superellipse exponent.
//
// Parity formula (the contract the Rust mirror must reproduce):
//   a = 0.95 * size            (ellipse semi-axis along x, shape space)
//   b = 1.05 * size            (ellipse semi-axis along y, shape space)
//   C = (0, 0.72 * size)       (hand centre, local space)
//   thumb centre, centre-relative:  d = (0.78 * size, -0.10 * size)
//   thumb radius:                   rt = 0.42 * size
//   for i in 0 .. segments-1:
//     theta = 2 * PI * i / segments,  u = (cos theta, sin theta)
//     r = max-radius-per-angle(theta)   (merge rule, below)
//     point = (C.x + r * u.x * squashX, C.y + r * u.y * squashY)
// Points start at theta = 0 (pointing +x from the centre) and proceed
// clockwise on screen (+y down). The path is closed implicitly: the
// first point is NOT repeated, so exactly `segments` points are returned.
//
// MERGE RULE (exact, as implemented — max-radius-per-angle):
// The outline is the union of the ellipse and the thumb circle, sampled
// by rays from the hand centre. For a ray in direction u:
//   - Ellipse boundary radius:
//       r_e = 1 / sqrt( (u.x / a)^2 + (u.y / b)^2 )
//   - Thumb-circle boundary radius: solve |r*u - d| = rt, i.e.
//       r^2 - 2 (u.d) r + (|d|^2 - rt^2) = 0.
//     The hand centre lies OUTSIDE the thumb circle
//     (|d| = size * sqrt(0.78^2 + 0.10^2) ~= 0.786 * size > rt), so the
//     circle's far intersection root
//       r_t = (u.d) + sqrt( (u.d)^2 - (|d|^2 - rt^2) )
//     is its boundary point on this ray. If the discriminant is negative
//     (ray misses the circle) or r_t <= 0 (circle entirely behind the
//     centre along this ray), the thumb contributes nothing on this ray.
//   - Merged radius: r = max(r_e, r_t) over whichever shapes contribute.
// Taking the farthest boundary point per angle is well-defined at every
// angle for this union (the ellipse always contributes), so no fallback
// rule is needed; where the thumb circle pokes out of the ellipse the
// outline follows the circle, elsewhere it follows the ellipse, and the
// transition happens exactly where r_t crosses r_e. The merge is
// computed in unsquashed shape space; squash is applied afterwards to
// the centre-relative offset only (the centre position itself is a
// local-space position and is never squashed).

import type { HandSpec } from './types';

/** Registry id of this hand type. */
export const HAND_TYPE_ID = 'mitten' as const;

/** Intrinsic ellipse factors for the mitten palm (SPEC-HANDS.md): x 0.95, y 1.05, times size. */
export const MITTEN_FACTORS = { x: 0.95, y: 1.05 } as const;

/**
 * Thumb bump factors, all times size (SPEC-HANDS.md): the thumb circle
 * centre sits at centre + (0.78 * size, -0.10 * size) and its radius is
 * 0.42 * size.
 */
export const MITTEN_THUMB = { offsetX: 0.78, offsetY: -0.1, radius: 0.42 } as const;

/** Hand centre along +y, as a factor of size (SPEC-HANDS.md): centre = (0, size * 0.72). */
export const HAND_CENTRE_Y_FACTOR = 0.72;

/** Canonical defaults for a mitten hand, before any per-character overrides. */
export const MITTEN_DEFAULTS = {
  size: 13,
  squashX: 1,
  squashY: 1,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
} as const;

/** A single outline point, in rig units in hand local space (origin = wrist). */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Hand centre in local space for a spec: (0, size * 0.72). */
export function mittenCentre(spec: Pick<HandSpec, 'size'>): OutlinePoint {
  assertUsableSize(spec);
  return { x: 0, y: spec.size * HAND_CENTRE_Y_FACTOR };
}

/** Generic-name alias for the hand centre helper. */
export const handCentre = mittenCentre;

/** Thumb circle centre in local space for a spec (centre + thumb offset, unsquashed). */
export function mittenThumbCentre(spec: Pick<HandSpec, 'size'>): OutlinePoint {
  const centre = mittenCentre(spec);
  return {
    x: centre.x + MITTEN_THUMB.offsetX * spec.size,
    y: centre.y + MITTEN_THUMB.offsetY * spec.size,
  };
}

/** Thumb circle radius (rig units) for a spec: 0.42 * size. */
export function mittenThumbRadius(spec: Pick<HandSpec, 'size'>): number {
  assertUsableSize(spec);
  return MITTEN_THUMB.radius * spec.size;
}

/**
 * Radius from the hand centre to the palm ellipse boundary along the
 * unit direction (ux, uy), in unsquashed shape space:
 *   r_e = 1 / sqrt( (ux / a)^2 + (uy / b)^2 ),  a = 0.95*size, b = 1.05*size.
 */
export function mittenEllipseRadiusAt(
  spec: Pick<HandSpec, 'size'>,
  ux: number,
  uy: number,
): number {
  assertUsableSize(spec);
  const a = MITTEN_FACTORS.x * spec.size;
  const b = MITTEN_FACTORS.y * spec.size;
  return 1 / Math.sqrt((ux / a) ** 2 + (uy / b) ** 2);
}

/**
 * Radius from the hand centre to the thumb circle's far boundary along
 * the unit direction (ux, uy), in unsquashed shape space, or null when
 * the thumb contributes nothing on that ray (ray misses the circle, or
 * the circle is entirely behind the centre along the ray). See the
 * header merge rule for the exact quadratic and root choice.
 */
export function mittenThumbRadiusAt(
  spec: Pick<HandSpec, 'size'>,
  ux: number,
  uy: number,
): number | null {
  assertUsableSize(spec);
  const dx = MITTEN_THUMB.offsetX * spec.size;
  const dy = MITTEN_THUMB.offsetY * spec.size;
  const rt = MITTEN_THUMB.radius * spec.size;
  const along = ux * dx + uy * dy; // u.d
  const disc = along * along - (dx * dx + dy * dy - rt * rt);
  if (disc < 0) {
    return null;
  }
  const r = along + Math.sqrt(disc);
  return r > 0 ? r : null;
}

/**
 * Merged outline radius at angle theta (radians): the max-radius-per-angle
 * merge of palm ellipse and thumb circle, per the header rule.
 */
export function mittenRadiusAt(spec: Pick<HandSpec, 'size'>, theta: number): number {
  const ux = Math.cos(theta);
  const uy = Math.sin(theta);
  const ellipse = mittenEllipseRadiusAt(spec, ux, uy);
  const thumb = mittenThumbRadiusAt(spec, ux, uy);
  return thumb === null ? ellipse : Math.max(ellipse, thumb);
}

/**
 * Sample the mitten hand outline to exactly `segments` points
 * (default 48). This is the parity-contract function required by
 * SPEC-HANDS.md (sampleHandOutline): same spec + same segment count
 * must give the same points in TS and Rust within 0.5 rig units.
 */
export function sampleHandOutline(
  spec: Pick<HandSpec, 'size' | 'squashX' | 'squashY'>,
  segments: number = 48,
): OutlinePoint[] {
  assertUsableSpec(spec);
  assertUsableSegments(segments);
  const centre = mittenCentre(spec);
  const points: OutlinePoint[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (2 * Math.PI * i) / segments;
    const r = mittenRadiusAt(spec, theta);
    points.push({
      x: centre.x + r * Math.cos(theta) * spec.squashX,
      y: centre.y + r * Math.sin(theta) * spec.squashY,
    });
  }
  return points;
}

/** Descriptive-name alias for sampleHandOutline. */
export const sampleMittenHandOutline = sampleHandOutline;

/** Generic name required by SPEC-HANDS.md: sampleOutline(spec, segments=48). */
export const sampleOutline = sampleHandOutline;

/** Registry-style descriptor for the 'mitten' hand type. */
export const mittenHand = {
  id: HAND_TYPE_ID,
  label: 'Mitten',
  description:
    'Mitten hand: ellipse palm (0.95 / 1.05) with one thumb bump (radius 0.42*size at +0.78*size, -0.10*size from centre) merged by max-radius-per-angle around the hand centre.',
  factors: MITTEN_FACTORS,
  thumb: MITTEN_THUMB,
  defaults: MITTEN_DEFAULTS,
} as const;

/** Descriptor under the generic name used by the hand registry. */
export const descriptor = mittenHand;

/** Defaults under the generic name used by the hand registry. */
export const defaults = MITTEN_DEFAULTS;

/** Returns a fresh default HandSpec for 'mitten', with optional overrides. */
export function defaultMittenHandSpec(overrides: Partial<HandSpec> = {}): HandSpec {
  return { type: HAND_TYPE_ID, ...MITTEN_DEFAULTS, ...overrides };
}

function assertUsableSize(spec: Pick<HandSpec, 'size'>): void {
  if (!Number.isFinite(spec.size) || spec.size <= 0) {
    throw new RangeError(`mitten: size must be positive and finite, got ${spec.size}`);
  }
}

function assertUsableSpec(spec: Pick<HandSpec, 'size' | 'squashX' | 'squashY'>): void {
  assertUsableSize(spec);
  if (
    !Number.isFinite(spec.squashX) ||
    spec.squashX <= 0 ||
    !Number.isFinite(spec.squashY) ||
    spec.squashY <= 0
  ) {
    throw new RangeError(
      `mitten: squash values must be positive and finite, got squashX=${spec.squashX}, squashY=${spec.squashY}`,
    );
  }
}

function assertUsableSegments(segments: number): void {
  if (!Number.isInteger(segments) || segments < 3) {
    throw new RangeError(`mitten: segments must be an integer >= 3, got ${segments}`);
  }
}
