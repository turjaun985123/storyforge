// softSquare.ts — 'soft-square' hand outline for storyforge/character-builder.
// UNVERIFIED — CI pending.
//
// Pure geometry only: no imports beyond ./types, no Three.js, no rendering.
// A soft-square hand: a superellipse with exponent n = 3.2, which pushes
// the outline out towards a square while keeping every corner generously
// rounded — a broad, flat-fingered mitten-like palm with no individual
// fingers and no sharp corners (SPEC-HANDS.md charter). The hand is a 2D
// shape grown along the forearm: it is sampled in hand LOCAL space,
// origin = wrist attach point (the arm's handAnchor lands here),
// +y = along the forearm direction pointing OUTWARD, +x = perpLeft of
// the forearm direction. The shape centre is
//   C = (0, size * 0.72)
// so the wrist overlaps the shape's top by ~28% of size and the joint
// never gaps.
//
// EFFECTIVE-VALUES LAW (INTEGRATION-ARMS ruling 1): spec fields are
// final values, consumed directly by this sampler. The superellipse
// exponent is part of this type's defining formula — not a multiplier
// applied to a spec field — exactly as the head batch treats it.
//
// Parity formula (the contract the Rust mirror must reproduce):
//   rx = size * squashX        (factors 1.0 / 1.0, SPEC-HANDS.md)
//   ry = size * squashY
//   n  = SOFT_SQUARE_EXPONENT  (superellipse exponent, 3.2)
//   C  = (0, size * 0.72)
//   for i in 0 .. segments-1:
//     theta = 2 * PI * i / segments
//     x = C.x + rx * sign(cos theta) * |cos theta| ^ (2 / n)
//     y = C.y + ry * sign(sin theta) * |sin theta| ^ (2 / n)
// Points start at theta = 0 (the +x extreme, (rx, C.y)) and proceed
// clockwise on screen (+y down). The path is closed implicitly: the
// first point is NOT repeated, so exactly `segments` points are
// returned. There is no hidden intrinsic scaling — width and height
// come entirely from the spec's size and squash values, and this type's
// character comes from the exponent alone.

import type { HandSpec } from './types';

/** Registry id of this hand type. */
export const HAND_TYPE_ID = 'soft-square' as const;

/** Superellipse exponent for the soft-square outline. 2 = ellipse; 3.2 = soft square (SPEC-HANDS.md). */
export const SOFT_SQUARE_EXPONENT = 3.2;

/** Hand centre along +y, as a factor of size (SPEC-HANDS.md): centre = (0, size * 0.72). */
export const HAND_CENTRE_Y_FACTOR = 0.72;

/** Canonical defaults for a soft-square hand, before any per-character overrides. */
export const SOFT_SQUARE_DEFAULTS = {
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
export function softSquareCentre(spec: Pick<HandSpec, 'size'>): OutlinePoint {
  assertUsableSize(spec);
  return { x: 0, y: spec.size * HAND_CENTRE_Y_FACTOR };
}

/** Generic-name alias for the hand centre helper. */
export const handCentre = softSquareCentre;

/** Horizontal outline radius (rig units) implied by a spec: size * squashX (factor 1.0). */
export function softSquareRadiusX(spec: Pick<HandSpec, 'size' | 'squashX' | 'squashY'>): number {
  assertUsableSpec(spec);
  return spec.size * spec.squashX;
}

/** Vertical outline radius (rig units) implied by a spec: size * squashY (factor 1.0). */
export function softSquareRadiusY(spec: Pick<HandSpec, 'size' | 'squashX' | 'squashY'>): number {
  assertUsableSpec(spec);
  return spec.size * spec.squashY;
}

/**
 * Sample the soft-square hand outline to exactly `segments` points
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
  const rx = spec.size * spec.squashX;
  const ry = spec.size * spec.squashY;
  const centre = softSquareCentre(spec);
  const power = 2 / SOFT_SQUARE_EXPONENT;
  const points: OutlinePoint[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (2 * Math.PI * i) / segments;
    points.push({
      x: centre.x + rx * signedPow(Math.cos(theta), power),
      y: centre.y + ry * signedPow(Math.sin(theta), power),
    });
  }
  return points;
}

/** Descriptive-name alias for sampleHandOutline. */
export const sampleSoftSquareHandOutline = sampleHandOutline;

/** Generic name required by SPEC-HANDS.md: sampleOutline(spec, segments=48). */
export const sampleOutline = sampleHandOutline;

/** Registry-style descriptor for the 'soft-square' hand type. */
export const softSquareHand = {
  id: HAND_TYPE_ID,
  label: 'Soft Square',
  description:
    'Soft-square hand: superellipse n=3.2, factors 1.0 / 1.0 — flat-ish sides with soft round corners, no fingers.',
  exponent: SOFT_SQUARE_EXPONENT,
  defaults: SOFT_SQUARE_DEFAULTS,
} as const;

/** Descriptor under the generic name used by the hand registry. */
export const descriptor = softSquareHand;

/** Defaults under the generic name used by the hand registry. */
export const defaults = SOFT_SQUARE_DEFAULTS;

/** Returns a fresh default HandSpec for 'soft-square', with optional overrides. */
export function defaultSoftSquareHandSpec(overrides: Partial<HandSpec> = {}): HandSpec {
  return { type: HAND_TYPE_ID, ...SOFT_SQUARE_DEFAULTS, ...overrides };
}

/** sign(v) * |v|^p, the superellipse shaping function. signedPow(0, p) = 0. */
function signedPow(v: number, p: number): number {
  if (v === 0) {
    return 0;
  }
  return Math.sign(v) * Math.pow(Math.abs(v), p);
}

function assertUsableSize(spec: Pick<HandSpec, 'size'>): void {
  if (!Number.isFinite(spec.size) || spec.size <= 0) {
    throw new RangeError(`soft-square: size must be positive and finite, got ${spec.size}`);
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
      `soft-square: squash values must be positive and finite, got squashX=${spec.squashX}, squashY=${spec.squashY}`,
    );
  }
}

function assertUsableSegments(segments: number): void {
  if (!Number.isInteger(segments) || segments < 3) {
    throw new RangeError(`soft-square: segments must be an integer >= 3, got ${segments}`);
  }
}
