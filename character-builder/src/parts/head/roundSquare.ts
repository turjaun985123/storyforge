// roundSquare.ts — 'round-square' head outline for storyforge/character-builder.
// UNVERIFIED — CI pending.
//
// Pure geometry only: no imports beyond ./types, no Three.js, no rendering.
// A soft-cornered square head: a superellipse with a high exponent, which
// pushes the outline out towards a square while keeping every corner
// generously rounded — no sharp corners, no skull detail, so the head
// always reads as a stickman head.
//
// Parity formula (the contract the Rust mirror must reproduce):
//   rx = spec.radius * spec.squashX
//   ry = spec.radius * spec.squashY
//   n  = ROUND_SQUARE_EXPONENT                  (superellipse exponent)
//   for i in 0 .. segments-1:
//     t = 2 * PI * i / segments
//     x = rx * sign(cos t) * |cos t| ^ (2 / n)
//     y = ry * sign(sin t) * |sin t| ^ (2 / n)
// Coordinates: head centre = (0, 0), +x right, +y DOWN (screen space).
// Points start at (rx, 0) and proceed clockwise on screen. The path is
// closed implicitly: the first point is NOT repeated at the end, so the
// result has exactly `segments` points. There is no hidden intrinsic
// scaling — width and height come entirely from the spec's squash
// values, and this type's character comes from the exponent alone:
// n = 3.5 gives flat-ish sides and top with soft, round corners.
// Canonical exponent per tests/fixtures/head-golden.json (fix round 2026-12-08).

import type { HeadAnchors, HeadSpec } from './types';

/** Registry id of this head type. */
export const HEAD_TYPE_ID = 'round-square' as const;

/** Superellipse exponent for the round-square outline. 2 = ellipse; 3.5 = soft square (canonical). */
export const ROUND_SQUARE_EXPONENT = 3.5;

/** Canonical defaults for a round-square head, before any per-character overrides. */
export const ROUND_SQUARE_DEFAULTS = {
  radius: 60,
  squashX: 1,
  squashY: 1,
  outlineWidth: 5,
} as const;

/** A single outline point, in rig units relative to the head centre. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/**
 * Numeric default face placement for this head type, in radius fractions
 * (-1..1, relative to the head centre). Style choices are left to the
 * face layer; this type only says WHERE the features sit on a squarish
 * head: the broad flat front takes a standard-width face, placed a
 * touch high so the wide chin band stays clear.
 */
export interface HeadFaceHints {
  eyes: { spacing: number; y: number };
  mouth: { width: number; y: number };
  brows: { y: number };
}

export const ROUND_SQUARE_FACE_HINTS: HeadFaceHints = {
  eyes: { spacing: 0.36, y: -0.12 },
  mouth: { width: 0.44, y: 0.36 },
  brows: { y: -0.36 },
};

/** Default face placement hints for the round-square head. */
export function defaultFaceHints(): HeadFaceHints {
  return {
    eyes: { ...ROUND_SQUARE_FACE_HINTS.eyes },
    mouth: { ...ROUND_SQUARE_FACE_HINTS.mouth },
    brows: { ...ROUND_SQUARE_FACE_HINTS.brows },
  };
}

/** Horizontal outline radius (rig units) implied by a spec. */
export function roundSquareRadiusX(spec: HeadSpec): number {
  assertUsableSpec(spec);
  return spec.radius * spec.squashX;
}

/** Vertical outline radius (rig units) implied by a spec. */
export function roundSquareRadiusY(spec: HeadSpec): number {
  assertUsableSpec(spec);
  return spec.radius * spec.squashY;
}

/**
 * Compute the head anchors from the outline extremes. For a superellipse
 * the extremes lie exactly on the axes, so the anchors are exact, not
 * fitted: top/chin at (0, -/+ry), sides at (-/+rx, 0). The neck anchor
 * sits on the chin point, where the head joins the neck line; the face
 * centre is the head centre.
 */
export function computeAnchors(spec: HeadSpec): HeadAnchors {
  const rx = roundSquareRadiusX(spec);
  const ry = roundSquareRadiusY(spec);
  return {
    top: { x: 0, y: -ry },
    left: { x: -rx, y: 0 },
    right: { x: rx, y: 0 },
    chin: { x: 0, y: ry },
    neck: { x: 0, y: ry },
    faceCentre: { x: 0, y: 0 },
  };
}

/** Generic-name alias so a registry can use every head type uniformly. */
export const computeRoundSquareAnchors = computeAnchors;

/**
 * Sample the round-square outline to `segments` points (default 64).
 * This is the parity-contract function: same spec + same segment count
 * must give the same points in TS and Rust within 0.5 rig units.
 */
export function sampleOutline(
  spec: HeadSpec,
  segments: number = 64,
): OutlinePoint[] {
  const rx = roundSquareRadiusX(spec);
  const ry = roundSquareRadiusY(spec);
  assertUsableSegments(segments);
  const power = 2 / ROUND_SQUARE_EXPONENT;
  const points: OutlinePoint[] = [];
  for (let i = 0; i < segments; i++) {
    const t = (2 * Math.PI * i) / segments;
    points.push({
      x: rx * signedPow(Math.cos(t), power),
      y: ry * signedPow(Math.sin(t), power),
    });
  }
  return points;
}

/** Descriptive-name alias for sampleOutline. */
export const sampleRoundSquareOutline = sampleOutline;

/** sign(v) * |v|^p, the superellipse shaping function. signedPow(0, p) = 0. */
function signedPow(v: number, p: number): number {
  if (v === 0) {
    return 0;
  }
  return Math.sign(v) * Math.pow(Math.abs(v), p);
}

function assertUsableSpec(spec: HeadSpec): void {
  if (
    !Number.isFinite(spec.radius) ||
    spec.radius <= 0 ||
    !Number.isFinite(spec.squashX) ||
    spec.squashX <= 0 ||
    !Number.isFinite(spec.squashY) ||
    spec.squashY <= 0
  ) {
    throw new RangeError(
      `round-square: radius and squash values must be positive and finite, got radius=${spec.radius}, squashX=${spec.squashX}, squashY=${spec.squashY}`,
    );
  }
}

function assertUsableSegments(segments: number): void {
  if (!Number.isInteger(segments) || segments < 3) {
    throw new RangeError(
      `round-square: segments must be an integer >= 3, got ${segments}`,
    );
  }
}
