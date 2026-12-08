// UNVERIFIED — CI pending
// storyforge / character-builder — foot part: 'kid-shoe' (small kid shoe)
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// Feet are OPTIONAL (characters are footless by default — standing user
// law); a foot is a simple 2D shoe silhouette attached at the leg's
// footAnchor, sole flat on the ground line (SPEC-FEET.md charter). No toes,
// no laces geometry, no 3D modelling.
//
// Coordinate law (SPEC-FEET.md): foot LOCAL space, origin = ankle attach
// point (the leg's footAnchor lands here), +x = forward (toe direction;
// attach mirrors for the left foot), +y DOWN. Units = rig units.
//
// Ground law (SPEC-FEET.md): ankleDrop = 4 — the ankle point sits 4 units
// above the sole line inside the shoe, so the sole sits at
//   soleY = height - 4
// in local space.
//
// OUTLINE (canonical, SPEC-FEET.md): a superellipse blob CLAMPED at the
// sole. Centre
//   C = (0.16 * length, soleY - height / 2 + 4)
// radii rx = 0.60 * length, ry = height * ryFactor; sample
// theta = 2 * PI * i / segments for i in 0 .. segments-1:
//   p = C + (rx * sign(cos) * |cos|^(2/n), ry * sign(sin) * |sin|^(2/n))
// then if p.y > soleY, p.y = soleY (flat sole clamp).
// Exactly `segments` points are returned, closed implicitly: point 0 is
// NOT repeated at the end. Point 0 is the rightmost (toe-side) point.
//
// EFFECTIVE-VALUES LAW: the sampler consumes the spec fields (length /
// height) directly — NO type multiplier is applied inside. The kid-shoe
// difference is only its intrinsic superellipse parameters (n, ryFactor,
// part of this type's outline formula) and its registry defaults
// (length 19 instead of the shared 27; height keeps the shared 12), pinned in
// KID_SHOE_DEFAULTS below / at registry creation time. No other clamping
// or smoothing is applied — the formula above, verbatim (plus the sole
// clamp), is what keeps the TS and Rust outputs in parity (<= 0.5 rig
// units on the golden fixtures).

import type { FootSpec } from './types';

/** One sampled outline point, in rig units relative to the ankle. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this foot type (SPEC-FEET.md foot type registry). */
export const KID_SHOE_FOOT_TYPE = 'kid-shoe' as const;

/** Superellipse exponent for 'kid-shoe' (SPEC-FEET.md): n = 2.6. */
export const KID_SHOE_EXPONENT = 2.6;

/** Vertical radius factor for 'kid-shoe' (SPEC-FEET.md): ry = height * 0.55. */
export const KID_SHOE_RY_FACTOR = 0.55;

/** Ankle drop (SPEC-FEET.md): the ankle point is 4 units above the sole. */
export const FOOT_ANKLE_DROP = 4;

/** Blob centre x factor (SPEC-FEET.md): C.x = 0.16 * length. */
export const FOOT_CENTRE_X_FACTOR = 0.16;

/** Blob horizontal radius factor (SPEC-FEET.md): rx = 0.60 * length. */
export const FOOT_RX_FACTOR = 0.6;

/**
 * Default FootSpec for a kid shoe (EFFECTIVE values): length 19 — the
 * smaller kid foot — and the shared height 12. Fill / outline /
 * outlineWidth follow the shared character defaults.
 */
export const KID_SHOE_DEFAULTS: FootSpec = {
  type: 'kid-shoe',
  length: 19,
  height: 12,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

/** Registry-style descriptor for the 'kid-shoe' foot type. */
export const kidShoeFoot = {
  id: KID_SHOE_FOOT_TYPE,
  label: 'Kid Shoe',
  description:
    'Small kid shoe: superellipse blob (n = 2.6, ryFactor 0.55) clamped flat at the sole, at the kid defaults length 19 / height 12, attached at the ankle.',
  exponent: KID_SHOE_EXPONENT,
  ryFactor: KID_SHOE_RY_FACTOR,
  defaults: KID_SHOE_DEFAULTS,
} as const;

/** Returns a fresh default FootSpec for 'kid-shoe', with optional overrides. */
export function defaultKidShoeSpec(overrides: Partial<FootSpec> = {}): FootSpec {
  return { ...KID_SHOE_DEFAULTS, ...overrides };
}

/** Sole line in local space for any foot spec: soleY = height - ankleDrop. */
export function footSoleY(spec: Pick<FootSpec, 'height'>): number {
  return spec.height - FOOT_ANKLE_DROP;
}

/**
 * Blob centre for any foot spec (SPEC-FEET.md):
 * C = (0.16 * length, soleY - height / 2 + 4) in local space.
 */
export function footCentre(spec: Pick<FootSpec, 'length' | 'height'>): OutlinePoint {
  return {
    x: FOOT_CENTRE_X_FACTOR * spec.length,
    y: footSoleY(spec) - spec.height / 2 + FOOT_ANKLE_DROP,
  };
}

/**
 * Samples the outline of a kid shoe.
 *
 * @param spec     Only length / height are read (effective values).
 * @param segments Number of outline points to sample (default 48, min 3).
 * @returns Exactly `segments` points, closed implicitly (see header).
 */
export function sampleKidShoeOutline(
  spec: Pick<FootSpec, 'length' | 'height'>,
  segments = 48,
): OutlinePoint[] {
  if (!Number.isInteger(segments) || segments < 3) {
    throw new RangeError(`segments must be an integer >= 3, got ${segments}`);
  }
  if (!Number.isFinite(spec.length) || spec.length <= 0) {
    throw new RangeError(`length must be a positive finite number, got ${spec.length}`);
  }
  if (!Number.isFinite(spec.height) || spec.height <= 0) {
    throw new RangeError(`height must be a positive finite number, got ${spec.height}`);
  }
  const centre = footCentre(spec);
  const soleY = footSoleY(spec);
  const rx = FOOT_RX_FACTOR * spec.length;
  const ry = spec.height * KID_SHOE_RY_FACTOR;
  const power = 2 / KID_SHOE_EXPONENT;
  const points: OutlinePoint[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (2 * Math.PI * i) / segments;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const x = centre.x + rx * Math.sign(cos) * Math.pow(Math.abs(cos), power);
    let y = centre.y + ry * Math.sign(sin) * Math.pow(Math.abs(sin), power);
    if (y > soleY) {
      y = soleY;
    }
    points.push({ x, y });
  }
  return points;
}

/** Canonical name required by SPEC-FEET.md: sampleFootOutline(spec, segments=48). */
export const sampleFootOutline = sampleKidShoeOutline;

/** Generic alias (same sampler), for registry-style consumers. */
export const sampleOutline = sampleKidShoeOutline;
