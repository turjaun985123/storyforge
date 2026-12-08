// Pear head: narrower at the top, wider at the jaw. Pure geometry
// only — no rendering, no imports beyond ./types.
//
// FIX ROUND 2026-12-08: this file originally sampled four cubic Bezier
// segments starting at the top centre. The canonical golden fixtures
// (tests/fixtures/head-golden.json) define pear by a closed-form
// modulated ellipse sampled from angle 0, so the sampler changed to
// that formula; exported names (samplePearOutline, sampleOutline,
// pearAnchors, pearHead) are unchanged.
//
// Coordinate law (SPEC-HEAD.md): head centre = (0, 0), +x right, +y DOWN,
// units = rig units. The sampled outline is the parity contract: the Rust
// (wgpu) mirror must reproduce these points within 0.5 rig units.
//
// Canonical formula (squash applies last), theta = 2*PI*i/segments:
//   x = 0.95 * radius * squashX * cos(theta) * (1 + 0.22 * sin(theta))
//   y = 1.10 * radius * squashY * sin(theta)
// sin(theta) > 0 is the chin side (+y down), so the jaw widens and the
// crown narrows — a pear, not an egg.

import type { HeadAnchors, HeadSpec } from './types';

export interface OutlinePoint {
  x: number;
  y: number;
}

/** Registry id for this head type (SPEC-HEAD.md head type registry). */
export const PEAR_HEAD_TYPE = 'pear' as const;

/**
 * Default face placement hints for a pear head, in radius fractions
 * relative to the head centre (-1..1). The wide jaw leaves room for a
 * slightly wider mouth; the narrower crown pushes the brows a touch
 * lower than on a round head so they stay inside the outline.
 */
export const PEAR_FACE_HINTS = {
  eyes: { spacing: 0.38, y: -0.1 },
  mouth: { width: 0.42, y: 0.46 },
  brows: { y: -0.34 },
} as const;

/** Intrinsic horizontal factor of the pear outline (canonical, per golden fixtures). */
export const PEAR_RX_FACTOR = 0.95;

/** Intrinsic vertical factor of the pear outline (canonical, per golden fixtures). */
export const PEAR_RY_FACTOR = 1.1;

/** Jaw-widening bulge term of the pear outline (canonical, per golden fixtures). */
export const PEAR_BULGE = 0.22;

/**
 * Sample the pear outline to `segments` points (default 64).
 *
 * Point i sits at theta = 2*PI*i/segments (point 0 = rightmost point),
 * following the canonical formula in the file header. The closing point
 * is NOT repeated: the last point joins back to the first.
 */
export function samplePearOutline(
  spec: HeadSpec,
  segments: number = 64,
): OutlinePoint[] {
  if (!Number.isInteger(segments) || segments < 3) {
    throw new RangeError(`segments must be an integer >= 3, got ${segments}`);
  }
  const rx = PEAR_RX_FACTOR * spec.radius * spec.squashX;
  const ry = PEAR_RY_FACTOR * spec.radius * spec.squashY;
  const points: OutlinePoint[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (2 * Math.PI * i) / segments;
    const s = Math.sin(theta);
    points.push({
      x: rx * Math.cos(theta) * (1 + PEAR_BULGE * s),
      y: ry * s,
    });
  }
  return points;
}

/** Anchors derived from the sampled pear outline's bounding box and extremes. */
export function pearAnchors(spec: HeadSpec): HeadAnchors {
  const outline = samplePearOutline(spec);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of outline) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const centreX = (minX + maxX) / 2;
  const centreY = (minY + maxY) / 2;
  return {
    top: { x: centreX, y: minY },
    left: { x: minX, y: centreY },
    right: { x: maxX, y: centreY },
    chin: { x: centreX, y: maxY },
    neck: { x: centreX, y: maxY },
    faceCentre: { x: centreX, y: centreY },
  };
}

/** Generic-name alias, matching the SPEC-HEAD.md `sampleOutline` law. */
export const sampleOutline = samplePearOutline;

/** Head-type descriptor for the registry. */
export const pearHead = {
  type: PEAR_HEAD_TYPE,
  sampleOutline: samplePearOutline,
  anchors: pearAnchors,
  faceHints: PEAR_FACE_HINTS,
} as const;
