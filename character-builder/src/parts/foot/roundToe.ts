// UNVERIFIED — CI pending
// storyforge / character-builder — foot part: 'round-toe'
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// A foot is a simple 2D shoe/foot silhouette attached at the leg's
// footAnchor (camera-facing when painted), never a 3D model, with no
// toes and no lace geometry (SPEC-FEET.md charter). Feet are OPTIONAL —
// characters are FOOTLESS BY DEFAULT (standing user law); a character
// only gets feet when a FootSpec is explicitly attached.
//
// Coordinate law (SPEC-FEET.md): foot LOCAL space, origin = ankle attach
// point (the leg's footAnchor lands here), +x = forward (toe direction;
// the attach step mirrors for the left foot so toes point
// outward-forward), +y DOWN, units = rig units.
//
// Ground law (SPEC-FEET.md): the ankle point is ANKLE_DROP = 4 units
// above the sole line inside the shoe, so the sole sits at
//   soleY = height - ANKLE_DROP = height - 4
// in local space. Fixtures pin LOCAL geometry only; the body-space
// ground line is computed by the attach file.
//
// Outline (canonical, SPEC-FEET.md): a superellipse blob CLAMPED at the
// sole. Blob centre:
//   C = (0.16 * length, soleY - height / 2 + 4)
// (the +4 is the ankleDrop term written out in the spec; with
// soleY = height - 4 the centre's y reduces to height / 2, but the
// formula is kept verbatim here so the Rust/wgpu mirror reproduces it
// exactly.) Radii:
//   rx = 0.60 * length
//   ry = height * ROUND_TOE_RY_FACTOR = height * 0.52
// Sample theta = 2 * PI * i / segments, i in 0..segments-1:
//   p = C + (rx * sign(cos) * |cos|^(2/n), ry * sign(sin) * |sin|^(2/n))
// with n = ROUND_TOE_EXPONENT = 2.4 for this type; then the flat-sole
// clamp: if p.y > soleY, p.y = soleY. Exactly `segments` points
// (default 48) are returned, closed implicitly (the first point is NOT
// repeated). No other clamping or smoothing is applied.
//
// Effective-values law (SPEC-FEET.md): spec fields are FINAL. This
// sampler consumes spec.length / spec.height directly; the type's
// intrinsic exponent and ryFactor are shape constants of the silhouette
// formula itself (pinned by the spec), not multipliers re-applied to
// spec fields — registry differences between types are baked into the
// default specs at creation time.

import type { FootSpec } from './types';

/** One sampled outline point, in rig units relative to the ankle. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this foot type (SPEC-FEET.md foot types). */
export const ROUND_TOE_FOOT_TYPE = 'round-toe' as const;

/** Superellipse exponent for 'round-toe' (SPEC-FEET.md, canonical). */
export const ROUND_TOE_EXPONENT = 2.4;

/** Vertical radius factor for 'round-toe': ry = height * 0.52. */
export const ROUND_TOE_RY_FACTOR = 0.52;

/** Ankle height above the sole line inside the shoe (SPEC-FEET.md). */
export const ANKLE_DROP = 4;

/** Default outline segment count (SPEC-FEET.md: segments = 48). */
export const FOOT_SEGMENTS = 48;

/**
 * Default FootSpec values for 'round-toe' (EFFECTIVE values, per the
 * effective-values law): length 27 (spec default, range 16..40),
 * height 12 (spec default, range 7..20).
 */
export const ROUND_TOE_DEFAULTS = {
  length: 27,
  height: 12,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
} as const;

/** Registry-style descriptor for the 'round-toe' foot type. */
export const roundToeFoot = {
  id: ROUND_TOE_FOOT_TYPE,
  label: 'Round Toe',
  description:
    'Soft rounded foot/shoe silhouette: superellipse n=2.4, ry = height * 0.52, flat sole clamped at soleY = height - 4. No toes, no laces.',
  exponent: ROUND_TOE_EXPONENT,
  ryFactor: ROUND_TOE_RY_FACTOR,
  defaults: ROUND_TOE_DEFAULTS,
} as const;

/** Returns a fresh default FootSpec for 'round-toe', with optional overrides. */
export function defaultRoundToeFootSpec(overrides: Partial<FootSpec> = {}): FootSpec {
  return { type: ROUND_TOE_FOOT_TYPE, ...ROUND_TOE_DEFAULTS, ...overrides };
}

/** Sole line y in foot local space: soleY = height - ANKLE_DROP. */
export function roundToeSoleY(spec: Pick<FootSpec, 'height'>): number {
  return spec.height - ANKLE_DROP;
}

/** Blob centre per the canonical formula in the header. */
export function roundToeBlobCentre(spec: Pick<FootSpec, 'length' | 'height'>): OutlinePoint {
  const soleY = roundToeSoleY(spec);
  return { x: 0.16 * spec.length, y: soleY - spec.height / 2 + ANKLE_DROP };
}

/** Blob radii: rx = 0.60 * length, ry = height * 0.52. */
export function roundToeBlobRadii(spec: Pick<FootSpec, 'length' | 'height'>): OutlinePoint {
  return { x: 0.6 * spec.length, y: spec.height * ROUND_TOE_RY_FACTOR };
}

function validateRoundToeInputs(
  spec: Pick<FootSpec, 'length' | 'height'>,
  segments: number,
): void {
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
 * Samples the outline of a round-toe foot, per the canonical sampling
 * documented in the header (superellipse blob + flat sole clamp).
 *
 * @param spec     length / height are read (effective values).
 * @param segments Number of outline points (default 48).
 * @returns Exactly `segments` points, closed implicitly.
 */
export function sampleRoundToeOutline(
  spec: Pick<FootSpec, 'length' | 'height'>,
  segments = FOOT_SEGMENTS,
): OutlinePoint[] {
  validateRoundToeInputs(spec, segments);
  const soleY = roundToeSoleY(spec);
  const c = roundToeBlobCentre(spec);
  const r = roundToeBlobRadii(spec);
  const power = 2 / ROUND_TOE_EXPONENT;

  const points: OutlinePoint[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (2 * Math.PI * i) / segments;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const x = c.x + r.x * Math.sign(cos) * Math.pow(Math.abs(cos), power);
    let y = c.y + r.y * Math.sign(sin) * Math.pow(Math.abs(sin), power);
    if (y > soleY) {
      y = soleY;
    }
    points.push({ x, y });
  }
  return points;
}

/** Generic name for this batch: sampleFootOutline(spec, segments=48). */
export const sampleFootOutline = sampleRoundToeOutline;

/** Generic alias required by the batch brief: sampleOutline. */
export const sampleOutline = sampleRoundToeOutline;

/** Descriptor under the generic name used by the foot registry. */
export const descriptor = roundToeFoot;

/** Defaults under the generic name used by the foot registry. */
export const defaults = ROUND_TOE_DEFAULTS;
