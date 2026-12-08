// UNVERIFIED — CI pending
// storyforge / character-builder — foot part: 'sandal' (flat, thin sandal)
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// Feet are OPTIONAL (characters are footless by default — standing user
// law); a foot is a simple 2D sandal silhouette attached at the leg's
// footAnchor, sole flat on the ground line (SPEC-FEET.md charter). No toes,
// no straps geometry, no 3D modelling — the sandal reads as a flat thin
// sole slab under the ankle.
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
// The sandal's high exponent (n = 3.4) makes the blob slab-like — flat
// top and sides — and its low ryFactor (0.34) keeps it thin.
//
// EFFECTIVE-VALUES LAW: the sampler consumes the spec fields (length /
// height) directly — NO type multiplier is applied inside. The sandal
// difference is only its intrinsic superellipse parameters (n, ryFactor,
// part of this type's outline formula); its registry defaults are the
// shared height 12 / length 27 (thinness comes from ryFactor 0.34, not
// height), pinned in SANDAL_DEFAULTS below /
// at registry creation time. No other clamping or smoothing is applied —
// the formula above, verbatim (plus the sole clamp), is what keeps the
// TS and Rust outputs in parity (<= 0.5 rig units on the golden fixtures).

import type { FootSpec } from './types';

/** One sampled outline point, in rig units relative to the ankle. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id of this foot type (SPEC-FEET.md foot type registry). */
export const SANDAL_FOOT_TYPE = 'sandal' as const;

/** Superellipse exponent for 'sandal' (SPEC-FEET.md): n = 3.4 (slab-like). */
export const SANDAL_EXPONENT = 3.4;

/** Vertical radius factor for 'sandal' (SPEC-FEET.md): ry = height * 0.34 (flat, thin). */
export const SANDAL_RY_FACTOR = 0.34;

/** Ankle drop (SPEC-FEET.md): the ankle point is 4 units above the sole. */
export const FOOT_ANKLE_DROP = 4;

/** Blob centre x factor (SPEC-FEET.md): C.x = 0.16 * length. */
export const FOOT_CENTRE_X_FACTOR = 0.16;

/** Blob horizontal radius factor (SPEC-FEET.md): rx = 0.60 * length. */
export const FOOT_RX_FACTOR = 0.6;

/**
 * Default FootSpec for a sandal (EFFECTIVE values): the shared default
 * height 12 / length 27 — the flat, thin read comes from ryFactor 0.34,
 * not from height. Fill / outline / outlineWidth follow the shared
 * character defaults.
 */
export const SANDAL_DEFAULTS: FootSpec = {
  type: 'sandal',
  length: 27,
  height: 12,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

/** Registry-style descriptor for the 'sandal' foot type. */
export const sandalFoot = {
  id: SANDAL_FOOT_TYPE,
  label: 'Sandal',
  description:
    'Flat, thin sandal: slab-like superellipse blob (n = 3.4, ryFactor 0.34) clamped flat at the sole, at the default height 12 / length 27, attached at the ankle.',
  exponent: SANDAL_EXPONENT,
  ryFactor: SANDAL_RY_FACTOR,
  defaults: SANDAL_DEFAULTS,
} as const;

/** Returns a fresh default FootSpec for 'sandal', with optional overrides. */
export function defaultSandalSpec(overrides: Partial<FootSpec> = {}): FootSpec {
  return { ...SANDAL_DEFAULTS, ...overrides };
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
 * Samples the outline of a sandal.
 *
 * @param spec     Only length / height are read (effective values).
 * @param segments Number of outline points to sample (default 48, min 3).
 * @returns Exactly `segments` points, closed implicitly (see header).
 */
export function sampleSandalOutline(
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
  const ry = spec.height * SANDAL_RY_FACTOR;
  const power = 2 / SANDAL_EXPONENT;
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
export const sampleFootOutline = sampleSandalOutline;

/** Generic alias (same sampler), for registry-style consumers. */
export const sampleOutline = sampleSandalOutline;
