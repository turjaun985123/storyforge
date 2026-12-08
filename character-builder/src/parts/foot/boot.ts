// UNVERIFIED — CI pending
// storyforge / character-builder — foot part: 'boot'
//
// Pure geometry only. No imports beyond ./types, no Three.js, no
// rendering. A foot is a simple 2D shoe silhouette attached at the leg's
// footAnchor (camera-facing when painted), never a 3D model. Feet are
// OPTIONAL — characters are FOOTLESS BY DEFAULT (standing user law);
// this file only runs when a character actually wears boots. No toes,
// no laces geometry.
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
// 'boot' parameters (SPEC-FEET.md): n = 2.6, ryFactor = 1.05, height
// default 26 (the shaft is included in the height). The centre law is
// the same formula as every other type — with height 26 the blob
// simply extends ABOVE the origin (the shaft rises above the ankle
// attach point); nothing special-cases that here.
//
// Effective-values law (SPEC-FEET.md): spec fields are FINAL. The
// sampler consumes spec.length / spec.height directly and applies NO
// per-type multiplier — type differences (exponent, ryFactor, default
// length/height) are baked in at registry creation, which is why
// BOOT_DEFAULTS below carry the boot's effective length 27 / height 26.

import type { FootSpec } from './types';

/** One sampled outline point, in rig units relative to the ankle. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this foot type (SPEC-FEET.md foot types). */
export const BOOT_FOOT_TYPE = 'boot' as const;

/** Superellipse exponent for 'boot' (SPEC-FEET.md): n = 2.6. */
export const BOOT_EXPONENT = 2.6;

/** Vertical radius factor for 'boot' (SPEC-FEET.md): ryFactor = 1.05 (tall shaft). */
export const BOOT_RY_FACTOR = 1.05;

/** Ankle drop shared by every foot type (SPEC-FEET.md): ankleDrop = 4. */
export const ANKLE_DROP = 4;

/** Blob centre x as a fraction of length (SPEC-FEET.md): 0.16. */
export const CENTRE_X_FACTOR = 0.16;

/** Blob horizontal radius as a fraction of length (SPEC-FEET.md): 0.60. */
export const RADIUS_X_FACTOR = 0.6;

/**
 * Default FootSpec values for 'boot' (EFFECTIVE values, per the
 * effective-values law and the batch brief): length 27 (heel->toe),
 * height 26 (sole->top of the shaft, SPEC-FEET.md boot default).
 */
export const BOOT_DEFAULTS = {
  length: 27,
  height: 26,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
} as const;

/** Registry-style descriptor for the 'boot' foot type. */
export const bootFoot = {
  id: BOOT_FOOT_TYPE,
  label: 'Boot',
  description:
    'Tall boot silhouette: superellipse n=2.6, ryFactor 1.05, height 26 with the shaft rising above the ankle attach point, flat sole clamped at soleY = height - 4. Optional part — characters are footless by default.',
  exponent: BOOT_EXPONENT,
  ryFactor: BOOT_RY_FACTOR,
  defaults: BOOT_DEFAULTS,
} as const;

/** Returns a fresh default FootSpec for 'boot', with optional overrides. */
export function defaultBootFootSpec(overrides: Partial<FootSpec> = {}): FootSpec {
  return { type: BOOT_FOOT_TYPE, ...BOOT_DEFAULTS, ...overrides };
}

type FootDims = Pick<FootSpec, 'length' | 'height'>;

/** Sole line in foot local space (SPEC-FEET.md): soleY = height - 4. */
export function footSoleY(spec: FootDims): number {
  return spec.height - ANKLE_DROP;
}

/**
 * Blob centre in foot local space (SPEC-FEET.md):
 * C = (0.16 * length, soleY - height / 2 + 4).
 * For the boot's height 26 this is y = 13, while ry = 27.3 — so the
 * blob top (y ≈ -14.3) rises above the ankle origin, as the spec
 * intends for the shaft.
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

function validateBootInputs(spec: FootDims, segments: number): void {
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
 * Samples the outline of a boot, per the canonical formula documented
 * in the header.
 *
 * @param spec     length / height are read (effective values; the
 *                 sampler applies no type multiplier).
 * @param segments Number of outline points (default 48, per SPEC-FEET.md).
 * @returns Exactly `segments` points, closed implicitly, sole clamped
 *          flat at soleY.
 */
export function sampleBootFootOutline(spec: FootDims, segments = 48): OutlinePoint[] {
  validateBootInputs(spec, segments);
  const soleY = footSoleY(spec);
  const centre = footCentre(spec);
  const rx = RADIUS_X_FACTOR * spec.length;
  const ry = spec.height * BOOT_RY_FACTOR;
  const power = 2 / BOOT_EXPONENT;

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
export const sampleFootOutline = sampleBootFootOutline;

/** Generic alias required by the batch brief: sampleOutline. */
export const sampleOutline = sampleBootFootOutline;

/** Descriptor under the generic name used by the foot registry. */
export const descriptor = bootFoot;

/** Defaults under the generic name used by the foot registry. */
export const defaults = BOOT_DEFAULTS;
