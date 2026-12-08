// UNVERIFIED — CI pending
// storyforge / character-builder — hand part: 'kid-round' (small round kid hand)
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The hand is a simple 2D shape GROWN ALONG THE FOREARM — connected geometry
// at the wrist, never a separate floating sprite, never a realistic fingered
// hand (SPEC-HANDS.md charter). No fingers, no thumb bump: a plain circle.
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
// joint never gaps — the hand reads as grown from the arm.
//
// Shape definition: a circle (intrinsic factors 1.0 / 1.0, SPEC-HANDS.md)
// scaled by the spec's squash factors, sampled around the centre —
//   x = centre.x + size * 1.0 * squashX * cos(theta)
//   y = centre.y + size * 1.0 * squashY * sin(theta)
// with theta = 2 * PI * i / segments for i in 0 .. segments-1.
// Point 0 is the rightmost point (size * squashX, centre.y); because +y is
// the outward/down-screen direction, increasing i walks the outline
// clockwise on screen. The path is closed implicitly: exactly `segments`
// points are returned and point 0 is NOT repeated at the end.
//
// EFFECTIVE-VALUES LAW (INTEGRATION-ARMS ruling 1): the sampler consumes
// the spec fields directly — NO type multiplier is applied inside. The
// kid-round difference is only its registry default size (10 instead of
// the shared 13), pinned in KID_ROUND_DEFAULTS below / at registry
// creation time. No clamping or smoothing is applied — the formula above,
// verbatim, is what keeps the TS and Rust outputs in parity (<= 0.5 rig
// units on the golden fixtures).

import type { HandSpec } from './types';

/** One sampled outline point, in rig units relative to the wrist. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this hand type (SPEC-HANDS.md hand type registry). */
export const KID_ROUND_HAND_TYPE = 'kid-round' as const;

/** Intrinsic outline factors for 'kid-round' (SPEC-HANDS.md): a circle. */
export const KID_ROUND_FACTORS = { x: 1.0, y: 1.0 } as const;

/** Centre offset factor (SPEC-HANDS.md): centre = (0, size * 0.72). */
export const HAND_CENTRE_Y_FACTOR = 0.72;

/**
 * Default HandSpec for a kid-round hand (EFFECTIVE values): size 10 —
 * the smaller kid hand — with neutral squash. Fill / outline / outlineWidth
 * follow the shared character defaults.
 */
export const KID_ROUND_DEFAULTS: HandSpec = {
  type: 'kid-round',
  size: 10,
  squashX: 1.0,
  squashY: 1.0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

/** Registry-style descriptor for the 'kid-round' hand type. */
export const kidRoundHand = {
  id: KID_ROUND_HAND_TYPE,
  label: 'Kid Round',
  description:
    'Small round kid hand: plain circle (factors 1.0 / 1.0) at the kid default size 10, grown along the forearm from the wrist.',
  factors: KID_ROUND_FACTORS,
  defaults: KID_ROUND_DEFAULTS,
} as const;

/** Returns a fresh default HandSpec for 'kid-round', with optional overrides. */
export function defaultKidRoundSpec(overrides: Partial<HandSpec> = {}): HandSpec {
  return { ...KID_ROUND_DEFAULTS, ...overrides };
}

/** Shape centre for any hand spec: (0, size * 0.72) in local space. */
export function handCentre(spec: Pick<HandSpec, 'size'>): OutlinePoint {
  return { x: 0, y: spec.size * HAND_CENTRE_Y_FACTOR };
}

/**
 * Samples the outline of a kid-round hand.
 *
 * @param spec     Only size / squashX / squashY are read (effective values).
 * @param segments Number of outline points to sample (default 48, min 3).
 * @returns Exactly `segments` points, closed implicitly (see header).
 */
export function sampleKidRoundOutline(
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
      x: centre.x + spec.size * KID_ROUND_FACTORS.x * spec.squashX * Math.cos(theta),
      y: centre.y + spec.size * KID_ROUND_FACTORS.y * spec.squashY * Math.sin(theta),
    });
  }
  return points;
}

/** Canonical name required by SPEC-HANDS.md: sampleHandOutline(spec, segments=48). */
export const sampleHandOutline = sampleKidRoundOutline;

/** Generic alias (same sampler), for registry-style consumers. */
export const sampleOutline = sampleKidRoundOutline;
