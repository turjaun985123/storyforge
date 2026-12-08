// UNVERIFIED — CI pending
// storyforge / character-builder — foot part: 'sneaker'
//
// Pure geometry only. No imports beyond ./types, no Three.js, no
// rendering. A foot is a simple 2D shoe silhouette attached at the leg's
// footAnchor (camera-facing when painted), never a 3D model. Feet are
// OPTIONAL — characters are FOOTLESS BY DEFAULT (standing user law);
// this file only runs when a character actually wears sneakers. No
// toes, no laces geometry.
//
// This file is SELF-CONTAINED: the canonical outline formula of
// SPEC-FEET.md is inlined here verbatim, and the Rust/wgpu mirror must
// reproduce it within 0.5 rig units on the golden fixtures.
//
// Coordinate law (SPEC-FEET.md): foot LOCAL space, origin = ankle
// attach point (the leg footAnchor lands here), +x = forward (toe
// direction; the attach step mirrors for the left foot so toes point
// outward-forward), +y DOWN, units = rig units.
//
// Ground law (SPEC-FEET.md): the ankle point is 4 units above the sole
// line inside the shoe (ankleDrop = 4), so in local space:
//   soleY = height - 4
//
// Outline (canonical, SPEC-FEET.md): the foot silhouette is a
// superellipse blob CLAMPED at the sole:
//   centre C = (0.16 * length, soleY - height / 2 + 4)
//   radii  rx = 0.60 * length, ry = height * ryFactor
//   sample θ = 2πi / segments (segments = 48):
//     p = C + (rx * sign(cosθ) * |cosθ|^(2/n),
//              ry * sign(sinθ) * |sinθ|^(2/n))
//     then if p.y > soleY, p.y = soleY        (flat sole clamp)
// Exactly `segments` points are returned, closed implicitly (the last
// point is NOT repeated).
//
// 'sneaker' parameters (SPEC-FEET.md): n = 2.8, ryFactor = 0.62 — the
// chunkiest of the flat shoe types (a thick, rounded trainer blob).
//
// Effective-values law (SPEC-FEET.md): spec fields are FINAL. The
// sampler consumes spec.length / spec.height directly and applies NO
// per-type multiplier — type differences (exponent, ryFactor, default
// length/height) are baked in at registry creation, which is why
// SNEAKER_DEFAULTS below carry plain effective values.

import type { FootSpec } from './types';

/** One sampled outline point, in rig units relative to the ankle. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this foot type (SPEC-FEET.md foot types). */
export const SNEAKER_FOOT_TYPE = 'sneaker' as const;

/** Superellipse exponent for 'sneaker' (SPEC-FEET.md): n = 2.8. */
export const SNEAKER_EXPONENT = 2.8;

/** Vertical radius factor for 'sneaker' (SPEC-FEET.md): ryFactor = 0.62 (chunky). */
export const SNEAKER_RY_FACTOR = 0.62;

/** Ankle drop shared by every foot type (SPEC-FEET.md): ankleDrop = 4. */
export const ANKLE_DROP = 4;

/** Blob centre x as a fraction of length (SPEC-FEET.md): 0.16. */
export const CENTRE_X_FACTOR = 0.16;

/** Blob horizontal radius as a fraction of length (SPEC-FEET.md): 0.60. */
export const RADIUS_X_FACTOR = 0.6;

/**
 * Default FootSpec values for 'sneaker' (EFFECTIVE values, per the
 * effective-values law): the shared defaults of SPEC-FEET.md —
 * length 27 (heel->toe), height 12 (sole->top at the ankle).
 */
export const SNEAKER_DEFAULTS = {
  length: 27,
  height: 12,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
} as const;

/** Registry-style descriptor for the 'sneaker' foot type. */
export const sneakerFoot = {
  id: SNEAKER_FOOT_TYPE,
  label: 'Sneaker',
  description:
    'Chunky trainer silhouette: superellipse n=2.8, ryFactor 0.62, flat sole clamped at soleY = height - 4. Optional part — characters are footless by default.',
  exponent: SNEAKER_EXPONENT,
  ryFactor: SNEAKER_RY_FACTOR,
  defaults: SNEAKER_DEFAULTS,
} as const;

/** Returns a fresh default FootSpec for 'sneaker', with optional overrides. */
export function defaultSneakerFootSpec(overrides: Partial<FootSpec> = {}): FootSpec {
  return { type: SNEAKER_FOOT_TYPE, ...SNEAKER_DEFAULTS, ...overrides };
}

type FootDims = Pick<FootSpec, 'length' | 'height'>;

/** Sole line in foot local space (SPEC-FEET.md): soleY = height - 4. */
export function footSoleY(spec: FootDims): number {
  return spec.height - ANKLE_DROP;
}

/**
 * Blob centre in foot local space (SPEC-FEET.md):
 * C = (0.16 * length, soleY - height / 2 + 4).
 */
export function footCentre(spec: FootDims): OutlinePoint {
  return {
    x: CENTRE_X_FACTOR * spec.length,
    y: footSoleY(spec) - spec.height / 2 + ANKLE_DROP,
  };
}

/** sign(v) * |v|^p, the superellipse shaping function. signedPow(0, p) = 0. */
function signedPow(v: number, p: number): number {
  return Math.sign(v) * Math.pow(Math.abs(v), p);
}

function validateSneakerInputs(spec: FootDims, segments: number): void {
  if (!Number.isInteger(segments) || segments < 3) {
    throw new RangeError(`segments must be an integer >= 3, got ${segments}`);
  }
  if (!Number.isFinite(spec.length) || spec.length <= 0) {
    throw new RangeError(`length must be positive and finite, got ${spec.length}`);
  }
  if (!Number.isFinite(spec.height) || spec.height <= 0) {
    throw new RangeError(`height must be positive and finite, got ${spec.height}`);
  }
}

/**
 * Samples the outline of a sneaker, per the canonical formula
 * documented in the header.
 *
 * @param spec     length / height are read (effective values; the
 *                 sampler applies no type multiplier).
 * @param segments Number of outline points (default 48, per SPEC-FEET.md).
 * @returns Exactly `segments` points, closed implicitly, sole clamped
 *          flat at soleY.
 */
export function sampleSneakerFootOutline(spec: FootDims, segments = 48): OutlinePoint[] {
  validateSneakerInputs(spec, segments);
  const soleY = footSoleY(spec);
  const centre = footCentre(spec);
  const rx = RADIUS_X_FACTOR * spec.length;
  const ry = spec.height * SNEAKER_RY_FACTOR;
  const power = 2 / SNEAKER_EXPONENT;

  const points: OutlinePoint[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (2 * Math.PI * i) / segments;
    const x = centre.x + rx * signedPow(Math.cos(theta), power);
    let y = centre.y + ry * signedPow(Math.sin(theta), power);
    if (y > soleY) {
      y = soleY; // flat sole clamp (SPEC-FEET.md)
    }
    points.push({ x, y });
  }
  return points;
}

/** Generic name required by SPEC-FEET.md: sampleFootOutline(spec, segments=48). */
export const sampleFootOutline = sampleSneakerFootOutline;

/** Generic alias required by the batch brief: sampleOutline. */
export const sampleOutline = sampleSneakerFootOutline;

/** Descriptor under the generic name used by the foot registry. */
export const descriptor = sneakerFoot;

/** Defaults under the generic name used by the foot registry. */
export const defaults = SNEAKER_DEFAULTS;
