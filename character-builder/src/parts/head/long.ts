// Long head: long and narrow — a tall, slim ellipse. Pure geometry
// only — no rendering, no imports beyond ./types.
//
// FIX ROUND 2026-12-08: this file originally sampled four cubic Bezier
// segments (half-width 0.74, half-height 1.30) starting at the top
// centre. The canonical golden fixtures (tests/fixtures/head-golden.json)
// define long as a plain ellipse sampled from angle 0, so the sampler
// changed to that formula; exported names (sampleLongOutline,
// sampleOutline, longAnchors, longHead, LONG_HALF_WIDTH,
// LONG_HALF_HEIGHT) are unchanged.
//
// Coordinate law (SPEC-HEAD.md): head centre = (0, 0), +x right, +y DOWN,
// units = rig units. The sampled outline is the parity contract: the Rust
// (wgpu) mirror must reproduce these points within 0.5 rig units.
//
// Canonical formula (squash applies last), theta = 2*PI*i/segments:
//   x = 0.70 * radius * squashX * cos(theta)
//   y = 1.35 * radius * squashY * sin(theta)
// No ears, nose or skull detail — stickman readable.

import type { HeadAnchors, HeadSpec } from './types';

export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id for this head type (SPEC-HEAD.md head type registry). */
export const LONG_HEAD_TYPE = 'long' as const;

/** Intrinsic proportions of the long head, in radius units. */
export const LONG_HALF_WIDTH = 0.7;
export const LONG_HALF_HEIGHT = 1.35;

/**
 * Default face placement hints for a long head, in radius fractions
 * relative to the head centre (-1..1). The narrow width pulls the eye
 * spacing in; the extra height spreads the face vertically — eyes sit
 * above centre, the mouth well below it, leaving a long chin.
 */
export const LONG_FACE_HINTS = {
  eyes: { spacing: 0.32, y: -0.28 },
  mouth: { width: 0.34, y: 0.52 },
  brows: { y: -0.52 },
} as const;

/**
 * Sample the long outline to `segments` points (default 64).
 *
 * Point i sits at theta = 2*PI*i/segments (point 0 = rightmost point),
 * following the canonical ellipse formula in the file header. The
 * closing point is NOT repeated: the last point joins back to the first.
 */
export function sampleLongOutline(
  spec: HeadSpec,
  segments: number = 64,
): OutlinePoint[] {
  if (!Number.isInteger(segments) || segments < 3) {
    throw new RangeError(`segments must be an integer >= 3, got ${segments}`);
  }
  const rx = LONG_HALF_WIDTH * spec.radius * spec.squashX;
  const ry = LONG_HALF_HEIGHT * spec.radius * spec.squashY;
  const points: OutlinePoint[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (2 * Math.PI * i) / segments;
    points.push({
      x: rx * Math.cos(theta),
      y: ry * Math.sin(theta),
    });
  }
  return points;
}

/** Anchors derived from the long ellipse's extrema (bbox centre = head centre). */
export function longAnchors(spec: HeadSpec): HeadAnchors {
  const rx = LONG_HALF_WIDTH * spec.radius * spec.squashX;
  const ry = LONG_HALF_HEIGHT * spec.radius * spec.squashY;
  return {
    top: { x: 0, y: -ry },
    left: { x: -rx, y: 0 },
    right: { x: rx, y: 0 },
    chin: { x: 0, y: ry },
    neck: { x: 0, y: ry },
    faceCentre: { x: 0, y: 0 },
  };
}

/** Generic-name alias, matching the SPEC-HEAD.md `sampleOutline` law. */
export const sampleOutline = sampleLongOutline;

/** Head-type descriptor for the registry. */
export const longHead = {
  type: LONG_HEAD_TYPE,
  sampleOutline: sampleLongOutline,
  anchors: longAnchors,
  faceHints: LONG_FACE_HINTS,
} as const;
