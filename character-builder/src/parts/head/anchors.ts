// UNVERIFIED — CI pending
// storyforge / character-builder — head anchors.
//
// Computes HeadAnchors from ANY sampled head outline (the parity-contract
// point list produced by sampleOutline). This module is pure geometry: it
// does not know about head types, and it never builds anything beyond the
// head — `neck` is only the attachment POINT where a torso will join later.
//
// Coordinate law (per SPEC-HEAD.md): head centre = (0,0), +x right,
// +y DOWN (screen space), units = rig units.

import type { HeadAnchors } from './types';

/** A single sampled outline point. Structurally identical to the outline points. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Tolerance for "same extreme value" tie-breaking, in rig units. */
const EPS = 1e-9;

/**
 * Mean of `pick(p)` over every point whose `key(p)` is within EPS of the
 * extreme (minimum or maximum) key value. Averaging ties keeps the anchor
 * centred on flat extremes (e.g. the flat top of a `wide-flat` head or the
 * flat bottom of a `round-square` head) instead of snapping to whichever
 * sampled point happens to come first.
 */
function tiedMean(
  points: readonly OutlinePoint[],
  key: (p: OutlinePoint) => number,
  pick: (p: OutlinePoint) => number,
  mode: 'min' | 'max',
): number {
  let extreme = mode === 'min' ? Infinity : -Infinity;
  for (const p of points) {
    const v = key(p);
    if (mode === 'min' ? v < extreme : v > extreme) extreme = v;
  }
  let sum = 0;
  let count = 0;
  for (const p of points) {
    if (Math.abs(key(p) - extreme) <= EPS) {
      sum += pick(p);
      count += 1;
    }
  }
  return count > 0 ? sum / count : 0;
}

/**
 * Compute all head anchors from a sampled outline.
 *
 * Definitions (all derived from the outline alone, so TS and Rust agree):
 * - `top`        — topmost point of the outline; x is the mean x of all
 *                  points tied for the minimum y (top centre on flat tops).
 * - `left`       — leftmost point; y is the mean y of points tied for min x.
 * - `right`      — rightmost point; y is the mean y of points tied for max x.
 * - `chin`       — bottommost point; x is the mean x of points tied for the
 *                  maximum y (follows the actual outline, so on an asymmetric
 *                  outline such as `pear` the chin may sit off-centre).
 * - `neck`       — bottom CENTRE of the outline's bounding box:
 *                  x = (minX + maxX) / 2, y = maxY. This is where the torso
 *                  attaches later, so it stays on the head's horizontal
 *                  centre even when the chin point itself is off-centre.
 *                  On symmetric outlines `neck` and `chin` coincide.
 * - `faceCentre` — centre of the outline's bounding box:
 *                  ((minX + maxX) / 2, (minY + maxY) / 2). Bounding-box
 *                  centre is used (not a point average) so the result does
 *                  not depend on how densely the outline was sampled.
 *
 * An empty outline (or one with no finite points) yields all-zero anchors;
 * callers that need validity guarantees should run validate.ts first.
 */
export function computeHeadAnchors(
  outline: readonly OutlinePoint[],
): HeadAnchors {
  const points = (outline ?? []).filter(
    (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y),
  );

  if (points.length === 0) {
    const zero = { x: 0, y: 0 };
    return {
      top: { ...zero },
      left: { ...zero },
      right: { ...zero },
      chin: { ...zero },
      neck: { ...zero },
      faceCentre: { ...zero },
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const centreX = (minX + maxX) / 2;
  const centreY = (minY + maxY) / 2;

  return {
    top: { x: tiedMean(points, (p) => p.y, (p) => p.x, 'min'), y: minY },
    left: { x: minX, y: tiedMean(points, (p) => p.x, (p) => p.y, 'min') },
    right: { x: maxX, y: tiedMean(points, (p) => p.x, (p) => p.y, 'max') },
    chin: { x: tiedMean(points, (p) => p.y, (p) => p.x, 'max'), y: maxY },
    neck: { x: centreX, y: maxY },
    faceCentre: { x: centreX, y: centreY },
  };
}

/** Short alias for computeHeadAnchors. */
export const computeAnchors = computeHeadAnchors;
