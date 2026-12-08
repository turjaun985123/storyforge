// UNVERIFIED — CI pending
// storyforge / character-builder — hand part: 'oval'
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The hand is a simple 2D shape GROWN ALONG THE FOREARM — connected geometry
// at the wrist, never a separate floating sprite, never a realistic fingered
// hand (SPEC-HANDS.md charter). No fingers, no thumb bump: 'oval' is an
// elongated ellipse hand, longer along the forearm than across it.
//
// Coordinate law (SPEC-HANDS.md): hand LOCAL space, origin = wrist attach
// point (the arm's handAnchor lands here), +y = along the forearm direction
// pointing OUTWARD (the hand grows +y from the wrist), +x = perpendicular
// (perpLeft of the forearm dir, perpLeft = (dy, -dx) as pinned in ARMS),
// units = rig units.
//
// Shape centre (SPEC-HANDS.md): centre = (0, size * 0.72). The wrist
// overlaps the shape's top by ~28% of size so the joint never gaps — the
// hand reads as grown from the arm, not pasted onto it.
//
// Shape definition: an ellipse around the centre, scaled by the spec's
// squash factors, with the 'oval' intrinsic factors 0.88 (width, across
// the forearm) / 1.12 (height, along the forearm):
//   x = centre.x + size * squashX * 0.88 * cos(theta)
//   y = centre.y + size * squashY * 1.12 * sin(theta)
// with theta = 2 * PI * i / segments for i in 0 .. segments-1.
// Point 0 is the rightmost point of the shape (centre.x + size * squashX
// * 0.88, centre.y); because +y is down (along the forearm), increasing i
// walks the outline clockwise on screen. The path is closed implicitly:
// exactly `segments` points are returned and point 0 is NOT repeated at
// the end.
//
// EFFECTIVE-VALUES LAW (INTEGRATION-ARMS ruling, restated in SPEC-HANDS.md):
// spec fields are final values — this sampler consumes spec.size /
// spec.squashX / spec.squashY directly and applies NO type multiplier to
// them (any size/squash adjustment for this type lives only at creation
// time in the registry). The intrinsic factors 0.88 / 1.12 are part of
// the centre-relative shape formula itself, not a multiplier on the
// spec. No clamping or smoothing is applied — the formula above,
// verbatim, is what keeps the TS and Rust outputs in parity (within 0.5
// rig units on golden fixtures).

import type { HandSpec } from './types';

/** One sampled outline point, in rig units, in hand local space. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this hand type (SPEC-HANDS.md hand types). */
export const OVAL_HAND_TYPE = 'oval' as const;

/** Intrinsic shape factors for 'oval' (SPEC-HANDS.md): narrower across, longer along. */
export const OVAL_WIDTH_FACTOR = 0.88;
export const OVAL_HEIGHT_FACTOR = 1.12;

/**
 * Centre offset along +y, as a fraction of size (SPEC-HANDS.md): the
 * shape centre sits at (0, size * 0.72) so the wrist overlaps the top
 * of the hand and the joint never gaps.
 */
export const HAND_CENTRE_Y_FACTOR = 0.72;

/**
 * Default HandSpec values for 'oval' (EFFECTIVE values): size 13
 * (SPEC-HANDS.md default, range 8..20), squash 1.0 / 1.0 — the oval
 * character comes from the intrinsic factors, not from the defaults.
 */
export const OVAL_DEFAULTS = {
  size: 13,
  squashX: 1.0,
  squashY: 1.0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
} as const;

/** Registry-style descriptor for the 'oval' hand type. */
export const ovalHand = {
  id: OVAL_HAND_TYPE,
  label: 'Oval',
  description:
    'Elongated ellipse stickman hand (factors 0.88 across / 1.12 along the forearm), centre at (0, size * 0.72) so it grows out of the wrist with no gap. No fingers, no thumb.',
  factors: { width: OVAL_WIDTH_FACTOR, height: OVAL_HEIGHT_FACTOR },
  defaults: OVAL_DEFAULTS,
} as const;

/** Returns a fresh default HandSpec for 'oval', with optional overrides. */
export function defaultOvalHandSpec(overrides: Partial<HandSpec> = {}): HandSpec {
  return { type: OVAL_HAND_TYPE, ...OVAL_DEFAULTS, ...overrides };
}

/** Shape centre of any hand spec, per the SPEC-HANDS.md centre law. */
export function handCentre(spec: Pick<HandSpec, 'size'>): OutlinePoint {
  return { x: 0, y: spec.size * HAND_CENTRE_Y_FACTOR };
}

function validateOvalInputs(
  spec: Pick<HandSpec, 'size' | 'squashX' | 'squashY'>,
  segments: number,
): void {
  if (!Number.isInteger(segments) || segments < 3) {
    throw new RangeError(`segments must be an integer >= 3, got ${segments}`);
  }
  const fields = { size: spec.size, squashX: spec.squashX, squashY: spec.squashY };
  for (const [name, value] of Object.entries(fields)) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(`${name} must be a positive finite number, got ${value}`);
    }
  }
}

/**
 * Samples the outline of an oval hand, per the canonical formula in the
 * header.
 *
 * @param spec     Only size / squashX / squashY are read (effective values).
 * @param segments Number of outline points to sample (default 48, min 3).
 * @returns Exactly `segments` points, closed implicitly (see header).
 */
export function sampleOvalHandOutline(
  spec: Pick<HandSpec, 'size' | 'squashX' | 'squashY'>,
  segments = 48,
): OutlinePoint[] {
  validateOvalInputs(spec, segments);
  const centre = handCentre(spec);
  const points: OutlinePoint[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (2 * Math.PI * i) / segments;
    points.push({
      x: centre.x + spec.size * spec.squashX * OVAL_WIDTH_FACTOR * Math.cos(theta),
      y: centre.y + spec.size * spec.squashY * OVAL_HEIGHT_FACTOR * Math.sin(theta),
    });
  }
  return points;
}

/** Canonical name required by SPEC-HANDS.md: sampleHandOutline(spec, segments=48). */
export const sampleHandOutline = sampleOvalHandOutline;

/** Generic alias, as in the HEAD/ARMS batches: sampleOutline(spec, segments=48). */
export const sampleOutline = sampleOvalHandOutline;

/** Descriptor under the generic name used by the hand registry. */
export const descriptor = ovalHand;

/** Defaults under the generic name used by the hand registry. */
export const defaults = OVAL_DEFAULTS;
