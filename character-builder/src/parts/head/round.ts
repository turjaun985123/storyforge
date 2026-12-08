// UNVERIFIED — CI pending
// storyforge / character-builder — head part: 'round' (classic round head)
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// The head is a 2D vector shape (camera-facing when painted), never a 3D model.
//
// Coordinate law (SPEC-HEAD.md): head centre = (0, 0), +x right, +y DOWN
// (screen space), units = rig units. The sampled outline is the parity
// contract: the Rust/wgpu mirror of this function must produce the same
// points within 0.5 rig units on the golden fixtures.
//
// Shape definition: a circle scaled by the spec's squash factors —
//   x = radius * squashX * cos(theta)
//   y = radius * squashY * sin(theta)
// with theta = 2 * PI * i / segments for i in 0 .. segments-1.
// Point 0 is the rightmost point (radius * squashX, 0); because +y is down,
// increasing i walks the outline clockwise on screen. The path is closed
// implicitly: the last point connects back to point 0, so exactly
// `segments` points are returned and point 0 is NOT repeated at the end.
// No clamping or smoothing is applied — the formula above, verbatim, is
// what keeps the TS and Rust outputs in parity.

import type { HeadSpec } from './types';

/** One sampled outline point, in rig units relative to the head centre. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/**
 * Default face *placement* hints for the round head.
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
export const ROUND_HEAD_TYPE = 'round' as const;

/**
 * Default face placement for a classic round head: eyes just above the
 * centre line, mouth comfortably above the chin, brows above the eyes
 * with headroom to the top of the outline.
 */
export const DEFAULT_ROUND_FACE_HINTS: FacePlacementHints = {
  eyes: { spacing: 0.38, y: -0.08 },
  mouth: { width: 0.42, y: 0.38 },
  brows: { y: -0.34 },
};

/** Returns a fresh copy of the round head's default face placement hints. */
export function defaultRoundFaceHints(): FacePlacementHints {
  return {
    eyes: { ...DEFAULT_ROUND_FACE_HINTS.eyes },
    mouth: { ...DEFAULT_ROUND_FACE_HINTS.mouth },
    brows: { ...DEFAULT_ROUND_FACE_HINTS.brows },
  };
}

/**
 * Samples the outline of a round head.
 *
 * @param spec     Only radius / squashX / squashY are read.
 * @param segments Number of outline points to sample (default 64, min 3).
 * @returns Exactly `segments` points, closed implicitly (see header).
 */
export function sampleRoundOutline(
  spec: Pick<HeadSpec, 'radius' | 'squashX' | 'squashY'>,
  segments = 64,
): OutlinePoint[] {
  if (!Number.isInteger(segments) || segments < 3) {
    throw new RangeError(`segments must be an integer >= 3, got ${segments}`);
  }
  const points: OutlinePoint[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (2 * Math.PI * i) / segments;
    points.push({
      x: spec.radius * spec.squashX * Math.cos(theta),
      y: spec.radius * spec.squashY * Math.sin(theta),
    });
  }
  return points;
}

/** Generic name required by SPEC-HEAD.md: sampleOutline(spec, segments=64). */
export const sampleOutline = sampleRoundOutline;
