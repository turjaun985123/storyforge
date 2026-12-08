// wideFlat.ts — 'wide-flat' head outline for storyforge/character-builder.
// UNVERIFIED — CI pending.
//
// Pure geometry only: no imports beyond ./types, no Three.js, no rendering.
// Wide, flattened head (elder / stranger proportions): a plain ELLIPSE
// with intrinsic type factors, the authored squash applied last.
//
// FIX ROUND 2026-12-08: this file originally used a superellipse (n = 2.8)
// driven entirely by the spec's squash. The canonical golden fixtures
// (tests/fixtures/head-golden.json) define wide-flat as an ellipse, so the
// formula changed to match them; exported names are unchanged.
//
// Parity formula (the contract the Rust mirror must reproduce):
//   rx = spec.radius * 1.20 * spec.squashX     (WIDE_FLAT_RX_FACTOR)
//   ry = spec.radius * 0.80 * spec.squashY     (WIDE_FLAT_RY_FACTOR)
//   for i in 0 .. segments-1:
//     t = 2 * PI * i / segments
//     x = rx * cos t
//     y = ry * sin t
// Coordinates: head centre = (0, 0), +x right, +y DOWN (screen space).
// Points start at (rx, 0) and proceed clockwise on screen. The path is
// closed implicitly: the first point is NOT repeated at the end, so the
// result has exactly `segments` points. The intrinsic factors (1.20 wide,
// 0.80 flat) give the wide, low elder silhouette at default squash (1, 1).
// The outline stays a smooth convex blob — no ears, nose or skull detail,
// so the head always reads as a stickman head.

import type { HeadAnchors, HeadSpec } from './types';

/** Registry id of this head type. */
export const HEAD_TYPE_ID = 'wide-flat' as const;

/** Intrinsic horizontal factor of the wide-flat ellipse (canonical, per golden fixtures). */
export const WIDE_FLAT_RX_FACTOR = 1.2;

/** Intrinsic vertical factor of the wide-flat ellipse (canonical, per golden fixtures). */
export const WIDE_FLAT_RY_FACTOR = 0.8;

/** Canonical defaults for a wide-flat head, before any per-character overrides. */
export const WIDE_FLAT_DEFAULTS = {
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
 * face layer; this type only says WHERE the features sit on a wide,
 * low head: eyes spread wider than on a round head, everything pulled
 * slightly up so the long chin area stays empty and calm.
 */
export interface HeadFaceHints {
  eyes: { spacing: number; y: number };
  mouth: { width: number; y: number };
  brows: { y: number };
}

export const WIDE_FLAT_FACE_HINTS: HeadFaceHints = {
  eyes: { spacing: 0.4, y: -0.1 },
  mouth: { width: 0.42, y: 0.34 },
  brows: { y: -0.34 },
};

/** Default face placement hints for the wide-flat head. */
export function defaultFaceHints(): HeadFaceHints {
  return {
    eyes: { ...WIDE_FLAT_FACE_HINTS.eyes },
    mouth: { ...WIDE_FLAT_FACE_HINTS.mouth },
    brows: { ...WIDE_FLAT_FACE_HINTS.brows },
  };
}

/** Horizontal outline radius (rig units) implied by a spec. */
export function wideFlatRadiusX(spec: HeadSpec): number {
  assertUsableSpec(spec);
  return spec.radius * WIDE_FLAT_RX_FACTOR * spec.squashX;
}

/** Vertical outline radius (rig units) implied by a spec. */
export function wideFlatRadiusY(spec: HeadSpec): number {
  assertUsableSpec(spec);
  return spec.radius * WIDE_FLAT_RY_FACTOR * spec.squashY;
}

/**
 * Compute the head anchors from the outline extremes. For an ellipse
 * the extremes lie exactly on the axes, so the anchors are exact, not
 * fitted: top/chin at (0, -/+ry), sides at (-/+rx, 0). The neck anchor
 * sits on the chin point, where the head joins the neck line; the face
 * centre is the head centre.
 */
export function computeAnchors(spec: HeadSpec): HeadAnchors {
  const rx = wideFlatRadiusX(spec);
  const ry = wideFlatRadiusY(spec);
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
export const computeWideFlatAnchors = computeAnchors;

/**
 * Sample the wide-flat outline to `segments` points (default 64).
 * This is the parity-contract function: same spec + same segment count
 * must give the same points in TS and Rust within 0.5 rig units.
 */
export function sampleOutline(
  spec: HeadSpec,
  segments: number = 64,
): OutlinePoint[] {
  const rx = wideFlatRadiusX(spec);
  const ry = wideFlatRadiusY(spec);
  assertUsableSegments(segments);
  const points: OutlinePoint[] = [];
  for (let i = 0; i < segments; i++) {
    const t = (2 * Math.PI * i) / segments;
    points.push({
      x: rx * Math.cos(t),
      y: ry * Math.sin(t),
    });
  }
  return points;
}

/** Descriptive-name alias for sampleOutline. */
export const sampleWideFlatOutline = sampleOutline;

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
      `wide-flat: radius and squash values must be positive and finite, got radius=${spec.radius}, squashX=${spec.squashX}, squashY=${spec.squashY}`,
    );
  }
}

function assertUsableSegments(segments: number): void {
  if (!Number.isInteger(segments) || segments < 3) {
    throw new RangeError(
      `wide-flat: segments must be an integer >= 3, got ${segments}`,
    );
  }
}
