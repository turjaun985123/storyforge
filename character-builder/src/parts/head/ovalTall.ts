// UNVERIFIED — CI pending
// storyforge / character-builder — head part: 'oval-tall' (taller oval variant)
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The head is a 2D vector shape (camera-facing when painted), never a 3D model.
//
// Coordinate law (SPEC-HEAD.md): head centre = (0, 0), +x right, +y DOWN
// (screen space), units = rig units. The sampled outline is the parity
// contract: the Rust/wgpu mirror of this function must produce the same
// points within 0.5 rig units on the golden fixtures.
//
// Shape definition: an ellipse with the type's OWN intrinsic aspect applied
// on top of the spec's squash factors —
//   effectiveSquashX = squashX * OVAL_TALL_WIDTH_FACTOR   (0.85, narrower)
//   effectiveSquashY = squashY * OVAL_TALL_HEIGHT_FACTOR  (1.20, taller)
// Canonical factors per tests/fixtures/head-golden.json (fix round 2026-12-08).
//   x = radius * effectiveSquashX * cos(theta)
//   y = radius * effectiveSquashY * sin(theta)
// with theta = 2 * PI * i / segments for i in 0 .. segments-1.
// So at default squash (1, 1) this head is already visibly taller than
// 'round'; the authored squash then stretches it further. Point 0 is the
// rightmost point; because +y is down, increasing i walks the outline
// clockwise on screen. The path is closed implicitly: exactly `segments`
// points are returned and point 0 is NOT repeated at the end.
// No clamping or smoothing is applied — the formula above, verbatim, is
// what keeps the TS and Rust outputs in parity. Still a plain oval: no
// jaw, ears or nose geometry — stickman readability is preserved.

import type { HeadSpec } from './types';

/** One sampled outline point, in rig units relative to the head centre. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/**
 * Default face *placement* hints for the oval-tall head.
 * Positions are radius fractions (-1..1) relative to the head centre,
 * matching FaceSpec in SPEC-HEAD.md. Styles (eye/mouth/brow style ids)
 * are not placement, so they are deliberately not set here — the face
 * system owns styles; this part only says where things sit on this shape.
 */
export interface FacePlacementHints {
  eyes: { spacing: number; y: number };
  mouth: { width: number; y: number };
  brows: { y: number };
}

/** Registry id of this head type (SPEC-HEAD.md head type registry). */
export const OVAL_TALL_HEAD_TYPE = 'oval-tall' as const;

/** Intrinsic horizontal factor of the oval-tall shape (narrower than round). */
export const OVAL_TALL_WIDTH_FACTOR = 0.85;

/** Intrinsic vertical factor of the oval-tall shape (taller than round). */
export const OVAL_TALL_HEIGHT_FACTOR = 1.2;

/**
 * Default face placement for a taller oval head: the face sits slightly
 * higher and narrower than on 'round' — eyes a touch closer together,
 * brows higher, and the mouth lower to use the longer chin space without
 * crowding the chin outline.
 */
export const DEFAULT_OVAL_TALL_FACE_HINTS: FacePlacementHints = {
  eyes: { spacing: 0.34, y: -0.12 },
  mouth: { width: 0.36, y: 0.44 },
  brows: { y: -0.4 },
};

/** Returns a fresh copy of the oval-tall head's default face placement hints. */
export function defaultOvalTallFaceHints(): FacePlacementHints {
  return {
    eyes: { ...DEFAULT_OVAL_TALL_FACE_HINTS.eyes },
    mouth: { ...DEFAULT_OVAL_TALL_FACE_HINTS.mouth },
    brows: { ...DEFAULT_OVAL_TALL_FACE_HINTS.brows },
  };
}

/**
 * Samples the outline of an oval-tall head.
 *
 * @param spec     Only radius / squashX / squashY are read; the type's
 *                 intrinsic aspect factors are applied on top (see header).
 * @param segments Number of outline points to sample (default 64, min 3).
 * @returns Exactly `segments` points, closed implicitly (see header).
 */
export function sampleOvalTallOutline(
  spec: Pick<HeadSpec, 'radius' | 'squashX' | 'squashY'>,
  segments = 64,
): OutlinePoint[] {
  if (!Number.isInteger(segments) || segments < 3) {
    throw new RangeError(`segments must be an integer >= 3, got ${segments}`);
  }
  const effectiveSquashX = spec.squashX * OVAL_TALL_WIDTH_FACTOR;
  const effectiveSquashY = spec.squashY * OVAL_TALL_HEIGHT_FACTOR;
  const points: OutlinePoint[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (2 * Math.PI * i) / segments;
    points.push({
      x: spec.radius * effectiveSquashX * Math.cos(theta),
      y: spec.radius * effectiveSquashY * Math.sin(theta),
    });
  }
  return points;
}

/** Generic name required by SPEC-HEAD.md: sampleOutline(spec, segments=64). */
export const sampleOutline = sampleOvalTallOutline;
