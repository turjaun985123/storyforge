// UNVERIFIED — CI pending
// storyforge / character-builder — foot part: shared geometry core
//
// Pure geometry only. No imports beyond ./types, no Three.js, no rendering.
// This file is the DOCUMENTED CORE of the canonical foot outline math
// (SPEC-FEET.md, "Outline (canonical)"): the per-type files stay
// self-contained per the house pattern and inline the same formulas, and
// renderers / fixture generators may reference this core directly. The
// formulas here, verbatim, are the shared contract the Rust/wgpu mirror
// must reproduce within 0.5 rig units on the golden fixtures.
//
// Charter / scope: feet are OPTIONAL — characters are FOOTLESS BY DEFAULT
// (standing user law). A foot is a simple 2D shoe/foot silhouette attached
// at the leg's footAnchor, sole flat on the ground line. No toes, no laces
// geometry, no 3D modelling.
//
// Coordinate law (SPEC-FEET.md): foot LOCAL space, origin = ankle attach
// point (the leg footAnchor lands here), +x = forward (toe direction; the
// attach step mirrors for the left foot so toes point outward-forward),
// +y DOWN (screen space), units = rig units. Fixtures pin LOCAL geometry
// only; the body-space ground computation lives in the attach file.
//
// Ground law (SPEC-FEET.md): the sole sits at y = height - ankleDrop,
// where ankleDrop = 4 (the ankle point is 4 units above the sole line
// inside the shoe):
//   soleY = height - 4                         (local space)
//
// Outline (canonical, SPEC-FEET.md): the foot silhouette is a superellipse
// blob CLAMPED at the sole:
//   centre C = (0.16 * length, soleY - height/2 + 4)
//     — the blob centre sits so its top is near the ankle. For 'boot'
//     (height default 26, shaft included) the same centre law applies;
//     the blob simply extends above the origin.
//   radii rx = 0.60 * length, ry = height * typeRyFactor
//   sample θ = 2πi/segments (segments = 48):
//     p = C + (rx * sign(cosθ)*|cosθ|^(2/n), ry * sign(sinθ)*|sinθ|^(2/n))
//   then if p.y > soleY, p.y = soleY           (flat sole clamp)
//   Exactly `segments` points, closed implicitly (point 0 not repeated).
//
// Per-type (n, ryFactor) — SPEC-FEET.md; the TYPE files / registry own
// these values, this core only consumes them as parameters:
//   round-toe n=2.4, ryFactor 0.52 | shoe    n=3.0, ryFactor 0.55
//   sneaker   n=2.8, ryFactor 0.62 | boot    n=2.6, ryFactor 1.05
//   kid-shoe  n=2.6, ryFactor 0.55 | sandal  n=3.4, ryFactor 0.34
//
// Effective-values law (SPEC-FEET.md): spec fields are FINAL, effective
// values — type differences (e.g. kid-shoe length 19, boot height 26)
// bake in at registry creation. This core never re-applies a type
// multiplier; it consumes spec.length / spec.height exactly as authored.

import type { FootSpec, RigPoint } from './types';

/** Ankle drop: the ankle attach point sits this far above the sole line. */
export const ANKLE_DROP = 4;

/** Canonical outline sample count (SPEC-FEET.md: segments = 48). */
export const FOOT_SEGMENTS = 48;

/** Blob centre x, as a fraction of length: Cx = CENTRE_X_FRACTION * length. */
export const CENTRE_X_FRACTION = 0.16;

/** Blob radius x, as a fraction of length: rx = RX_FRACTION * length. */
export const RX_FRACTION = 0.6;

/**
 * Sole line in foot local space (SPEC-FEET.md ground law):
 *   soleY = height - 4
 * Every outline point is clamped to y <= soleY, so the sole is flat and
 * the standing ground line passes through this y (in local space).
 */
export function soleY(spec: FootSpec): number {
  return spec.height - ANKLE_DROP;
}

/**
 * Blob centre C (SPEC-FEET.md, verbatim):
 *   C = (0.16 * length, soleY - height/2 + 4)
 * `ryFactor` is part of the shared signature so callers pass the type's
 * full (n, ryFactor) pair uniformly; the centre law itself does not
 * depend on ryFactor — the blob's vertical extent comes from
 * ry = height * ryFactor in superellipsePoint, around this centre.
 */
export function blobCentre(spec: FootSpec, ryFactor: number): RigPoint {
  void ryFactor; // centre law is ryFactor-independent (see header)
  return {
    x: CENTRE_X_FRACTION * spec.length,
    y: soleY(spec) - spec.height / 2 + ANKLE_DROP,
  };
}

/**
 * One UNCLAMPED superellipse outline point at angle `theta` (radians),
 * SPEC-FEET.md verbatim:
 *   rx = 0.60 * length, ry = height * ryFactor
 *   p = C + (rx * sign(cosθ)*|cosθ|^(2/n), ry * sign(sinθ)*|sinθ|^(2/n))
 * Apply clampSole to the result for the final outline point. Splitting
 * the clamp out keeps the raw blob available to fixtures/debugging while
 * the sampled outline always goes through both steps.
 */
export function superellipsePoint(
  spec: FootSpec,
  n: number,
  ryFactor: number,
  theta: number,
): RigPoint {
  const c = blobCentre(spec, ryFactor);
  const rx = RX_FRACTION * spec.length;
  const ry = spec.height * ryFactor;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const exponent = 2 / n;
  return {
    x: c.x + rx * Math.sign(cos) * Math.pow(Math.abs(cos), exponent),
    y: c.y + ry * Math.sign(sin) * Math.pow(Math.abs(sin), exponent),
  };
}

/**
 * Flat sole clamp (SPEC-FEET.md, verbatim): if p.y > soleY, p.y = soleY.
 * Returns a new point; the input is not mutated. Points above the sole
 * line pass through unchanged.
 */
export function clampSole(point: RigPoint, spec: FootSpec): RigPoint {
  const sy = soleY(spec);
  return point.y > sy ? { x: point.x, y: sy } : { x: point.x, y: point.y };
}

/**
 * Canonical sampled outline, composed from the three steps above:
 * for i in 0..segments-1, θ = 2πi/segments,
 *   point = clampSole(superellipsePoint(spec, n, ryFactor, θ), spec)
 * Exactly `segments` points (default FOOT_SEGMENTS = 48), closed
 * implicitly — point 0 is NOT repeated at the end.
 */
export function sampleOutline(
  spec: FootSpec,
  n: number,
  ryFactor: number,
  segments: number = FOOT_SEGMENTS,
): RigPoint[] {
  if (!Number.isInteger(segments) || segments < 3) {
    throw new RangeError(`segments must be an integer >= 3, got ${segments}`);
  }
  const points: RigPoint[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (2 * Math.PI * i) / segments;
    points.push(clampSole(superellipsePoint(spec, n, ryFactor, theta), spec));
  }
  return points;
}
