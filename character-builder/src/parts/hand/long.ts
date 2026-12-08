// UNVERIFIED — CI pending
// storyforge / character-builder — hand part: 'long' (elongated hand)
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The hand is a simple 2D shape GROWN ALONG THE FOREARM — connected geometry
// at the wrist, never a separate floating sprite, never a realistic fingered
// hand (SPEC-HANDS.md charter). No fingers, no thumb bump: a plain ellipse,
// stretched along the forearm direction.
//
// Coordinate law (SPEC-HANDS.md): hand LOCAL space, origin = wrist attach
// point (the arm's handAnchor lands here), +y = along the forearm direction
// pointing OUTWARD (the hand grows +y from the wrist), +x = perpendicular
// (perpLeft of the forearm dir, perpLeft = (dy, -dx) as pinned in ARMS).
// Units = rig units.
//
// CENTRE / OVERLAP LAW (SPEC-HANDS.md): the shape centre is
//   centre = (0, size * 0.72)
// so the wrist (origin) overlaps the shape's top by ~28% of size and the
// joint never gaps — the hand reads as grown from the arm. (For this type
// the ellipse's y-radius exceeds `size`, so the top of the outline reaches
// above the wrist into the forearm — the overlap is larger, never a gap.)
//
// Shape definition: an ellipse with intrinsic factors 0.80 / 1.30
// (SPEC-HANDS.md) — narrower across (+x), longer along the forearm (+y) —
// scaled by the spec's squash factors, sampled around the centre —
//   x = centre.x + size * 0.80 * squashX * cos(theta)
//   y = centre.y + size * 1.30 * squashY * sin(theta)
// with theta = 2 * PI * i / segments for i in 0 .. segments-1.
// Point 0 is the rightmost point (0.80 * size * squashX, centre.y); because
// +y is the outward/down-screen direction, increasing i walks the outline
// clockwise on screen. The path is closed implicitly: exactly `segments`
// points are returned and point 0 is NOT repeated at the end.
//
// EFFECTIVE-VALUES LAW (INTEGRATION-ARMS ruling 1): the sampler consumes
// the spec fields directly — size / squashX / squashY are final values and
// NO type multiplier is applied to them inside. The 0.80 / 1.30 factors are
// this type's intrinsic outline shape (SPEC-HANDS.md), not spec-field
// multipliers. No clamping or smoothing is applied — the formula above,
// verbatim, is what keeps the TS and Rust outputs in parity (<= 0.5 rig
// units on the golden fixtures).

import type { HandSpec } from './types';

/** One sampled outline point, in rig units relative to the wrist. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this hand type (SPEC-HANDS.md hand type registry). */
export const LONG_HAND_TYPE = 'long' as const;

/** Intrinsic outline factors for 'long' (SPEC-HANDS.md): ellipse 0.80 / 1.30. */
export const LONG_FACTORS = { x: 0.8, y: 1.3 } as const;

/** Centre offset factor (SPEC-HANDS.md): centre = (0, size * 0.72). */
export const HAND_CENTRE_Y_FACTOR = 0.72;

/**
 * Default HandSpec for a long hand (EFFECTIVE values): the shared default
 * size 13 with neutral squash. Fill / outline / outlineWidth follow the
 * shared character defaults.
 */
export const LONG_DEFAULTS: HandSpec = {
  type: 'long',
  size: 13,
  squashX: 1.0,
  squashY: 1.0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

/** Registry-style descriptor for the 'long' hand type. */
export const longHand = {
  id: LONG_HAND_TYPE,
  label: 'Long',
  description:
    'Elongated hand: ellipse factors 0.80 / 1.30, stretched along the forearm and grown from the wrist at the shared default size 13.',
  factors: LONG_FACTORS,
  defaults: LONG_DEFAULTS,
} as const;

/** Returns a fresh default HandSpec for 'long', with optional overrides. */
export function defaultLongSpec(overrides: Partial<HandSpec> = {}): HandSpec {
  return { ...LONG_DEFAULTS, ...overrides };
}

/** Shape centre for any hand spec: (0, size * 0.72) in local space. */
export function handCentre(spec: Pick<HandSpec, 'size'>): OutlinePoint {
  return { x: 0, y: spec.size * HAND_CENTRE_Y_FACTOR };
}

/**
 * Samples the outline of a long hand.
 *
 * @param spec     Only size / squashX / squashY are read (effective values).
 * @param segments Number of outline points to sample (default 48, min 3).
 * @returns Exactly `segments` points, closed implicitly (see header).
 */
export function sampleLongOutline(
  spec: Pick<HandSpec, 'size' | 'squashX' | 'squashY'>,
  segments = 48,
): OutlinePoint[] {
  if (!Number.isInteger(segments) || segments < 3) {
    throw new RangeError(`segments must be an integer >= 3, got ${segments}`);
  }
  if (!Number.isFinite(spec.size) || spec.size <= 0) {
    throw new RangeError(`size must be a positive finite number, got ${spec.size}`);
  }
  if (!Number.isFinite(spec.squashX) || spec.squashX <= 0) {
    throw new RangeError(`squashX must be a positive finite number, got ${spec.squashX}`);
  }
  if (!Number.isFinite(spec.squashY) || spec.squashY <= 0) {
    throw new RangeError(`squashY must be a positive finite number, got ${spec.squashY}`);
  }
  const centre = handCentre(spec);
  const points: OutlinePoint[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (2 * Math.PI * i) / segments;
    points.push({
      x: centre.x + spec.size * LONG_FACTORS.x * spec.squashX * Math.cos(theta),
      y: centre.y + spec.size * LONG_FACTORS.y * spec.squashY * Math.sin(theta),
    });
  }
  return points;
}

/** Canonical name required by SPEC-HANDS.md: sampleHandOutline(spec, segments=48). */
export const sampleHandOutline = sampleLongOutline;

/** Generic alias (same sampler), for registry-style consumers. */
export const sampleOutline = sampleLongOutline;
