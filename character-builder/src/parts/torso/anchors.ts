// UNVERIFIED — CI pending
// storyforge / character-builder — torso anchors.
//
// Computes TorsoAnchors from a TorsoSpec using ONLY the spine + width-profile
// math defined in SPEC-TORSO.md. This module is pure geometry, knows no
// renderer, and never builds anything beyond the torso segment — shoulders,
// waist and hips are only the POINTS where later parts (arms, legs) attach,
// and `neck` is only the point where the head attaches (see attachHead.ts).
//
// Coordinate law (per SPEC-TORSO.md): torso local space, origin = neck
// point, +x right, +y DOWN (screen space), units = rig units. "Left" in
// anchor names is SCREEN left (x smaller), matching the HEAD batch
// convention in parts/head/anchors.ts.
//
// Spine law (mirrors the shared core in ./spine.ts exactly):
//   P0 = neck        = (0, 0)
//   P2 = hipCentre   = (lean * length, length)
//   P1 = control     = P0–P2 midpoint pushed FORWARD by bend:
//                      P1 = (bend * length + (lean * length) / 2, length / 2)
//   ("Forward" = +x, the character's facing direction; `lean` tilts the
//   whole segment sideways, `bend` curves the middle of the spine — a
//   hunched/elder torso bows forward, a negative bend bows back.)
//   spine(t) = (1-t)^2 * P0 + 2(1-t)t * P1 + t^2 * P2,  t in 0..1.
//   Because P1.y = length / 2, spine y is exactly length * t.
//
// Width-profile law (mirrors ./spine.ts and the per-type files exactly):
//   baseFrac(t)  = lerp(widthTop, widthBottom, t)        (fractions of length)
//   mult(t)      = intrinsic type multiplier, piecewise-linear through the
//                  knots (t=0, top) -> (t=0.55, waist) -> (t=1, bottom).
//                  round-belly instead: linear base 0.95 -> 1.00 plus a
//                  gaussian bulge (centre t=0.62, sigma 0.13, amplitude
//                  1.35 - base(0.62) = 0.369) so mult(0.62) = 1.35 exactly.
//   fullWidth(t) = length * baseFrac(t) * mult(t)
//   halfWidth(t) = fullWidth(t) / 2
// Widths are applied as SCREEN-SPACE x offsets around the spine centre
// (the spec's v0.1 "perpendicular-ish" allowance), documented here.
//
// Anchor t values (per fixture keyPoints / PARITY-TORSO.md §3):
//   neck t=0 (spine start), shoulders t=0 (the outline corners — shoulderL/R
//   must equal outline points 0 / 63), chest t=0.30 (centre only),
//   waist t=0.55, hips t=1 (spine end, outline points 31 / 32).

import type { TorsoAnchors, TorsoSpec, TorsoTypeId } from './types';

/** A point in torso local space (rig units). Structurally a plain {x, y}. */
export interface TorsoPoint {
  x: number;
  y: number;
}

/** A single sampled outline point, as produced by sampleTorsoOutline. */
export interface OutlinePoint {
  x: number;
  y: number;
}

/** Intrinsic width-profile multipliers for a torso type (spec table). */
export interface TorsoProfile {
  top: number;
  waist: number;
  bottom: number;
}

/**
 * Canonical intrinsic profiles from SPEC-TORSO.md — fixtures pin these.
 * For round-belly, `waist` records the belly PEAK value (1.35 at t=0.62);
 * its multiplier is computed by the gaussian formula in
 * profileMultiplierAt, not by the piecewise knots (see the header law).
 */
export const TORSO_PROFILES: Readonly<Record<TorsoTypeId, TorsoProfile>> = {
  slim: { top: 0.85, waist: 0.8, bottom: 0.85 },
  regular: { top: 1.0, waist: 0.92, bottom: 0.95 },
  broad: { top: 1.25, waist: 1.05, bottom: 1.05 },
  'round-belly': { top: 0.95, waist: 1.35, bottom: 1.0 },
  athletic: { top: 1.2, waist: 0.78, bottom: 0.9 },
  kid: { top: 0.95, waist: 0.95, bottom: 0.95 },
};

/** Round-belly gaussian bulge constants (mirror roundBelly.ts exactly). */
export const BELLY_CENTRE = 0.62;
export const BELLY_SIGMA = 0.13;
export const BELLY_PEAK = 1.35;

const DEFAULT_LENGTH = 130;
const DEFAULT_WIDTH_TOP = 0.42;
const DEFAULT_WIDTH_BOTTOM = 0.34;

/** t positions of the width-bearing anchors. */
export const SHOULDER_T = 0;
export const CHEST_T = 0.3;
export const WAIST_T = 0.55;
export const HIP_T = 1;

/** Half-height of the y-band used when measuring widths from an outline. */
const OUTLINE_BAND_FRACTION = 0.06;

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Point on the spine at t (0 = neck, 1 = hipCentre).
 * See the spine law in the file header for the exact control-point rule.
 */
export function spinePointAt(spec: TorsoSpec, t: number): TorsoPoint {
  const length = finiteOr(spec.length, DEFAULT_LENGTH);
  const bend = finiteOr(spec.bend, 0);
  const lean = finiteOr(spec.lean, 0);
  const tt = clamp01(t);

  const p0 = { x: 0, y: 0 };
  const p2 = { x: lean * length, y: length };
  const p1 = {
    x: bend * length + (lean * length) / 2,
    y: length / 2,
  };

  const u = 1 - tt;
  return {
    x: u * u * p0.x + 2 * u * tt * p1.x + tt * tt * p2.x,
    y: u * u * p0.y + 2 * u * tt * p1.y + tt * tt * p2.y,
  };
}

/** Torso centre (spine point) at t — alias kept for call-site readability. */
export const torsoCentreAt = spinePointAt;

/**
 * Intrinsic width-profile multiplier of the torso's type at t.
 * Piecewise-linear through (0, top) -> (0.55, waist) -> (1, bottom) for
 * every type except round-belly, which uses its gaussian-bulge formula
 * (linear base top -> bottom + bulge peaking at exactly 1.35 at t=0.62;
 * mirrors roundBelly.ts). Unknown types fall back to the `regular`
 * profile (anchors must never throw on a registry extension;
 * validate.ts owns hard errors).
 */
export function profileMultiplierAt(type: TorsoTypeId, t: number): number {
  const profile = TORSO_PROFILES[type] ?? TORSO_PROFILES.regular;
  const tt = clamp01(t);
  if (type === 'round-belly') {
    const base = lerp(profile.top, profile.bottom, tt);
    const baseAtCentre = lerp(profile.top, profile.bottom, BELLY_CENTRE);
    const d = tt - BELLY_CENTRE;
    const bump = Math.exp(-(d * d) / (2 * BELLY_SIGMA * BELLY_SIGMA));
    return base + (BELLY_PEAK - baseAtCentre) * bump;
  }
  if (tt <= WAIST_T) {
    return lerp(profile.top, profile.waist, tt / WAIST_T);
  }
  return lerp(profile.waist, profile.bottom, (tt - WAIST_T) / (1 - WAIST_T));
}

/**
 * Half width (rig units) of the torso at t, per the width-profile law in
 * the file header: length * lerp(widthTop, widthBottom, t) * mult(t) / 2.
 */
export function halfWidthAt(spec: TorsoSpec, t: number): number {
  const length = finiteOr(spec.length, DEFAULT_LENGTH);
  const widthTop = finiteOr(spec.widthTop, DEFAULT_WIDTH_TOP);
  const widthBottom = finiteOr(spec.widthBottom, DEFAULT_WIDTH_BOTTOM);
  const tt = clamp01(t);
  const baseFrac = lerp(widthTop, widthBottom, tt);
  return (length * baseFrac * profileMultiplierAt(spec.type, tt)) / 2;
}

/** Full width (rig units) of the torso at t. */
export function fullWidthAt(spec: TorsoSpec, t: number): number {
  return halfWidthAt(spec, t) * 2;
}

/**
 * Measured half width from a sampled outline: the mean of the left and
 * right extents (relative to `centreX`) of outline points whose y lies
 * within +/- band of `centreY`. Returns null when the band holds fewer
 * than 2 points or no extent on either side — caller falls back to math.
 */
function measuredHalfWidth(
  outline: readonly OutlinePoint[],
  centreX: number,
  centreY: number,
  band: number,
): number | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let count = 0;
  for (const p of outline) {
    if (Math.abs(p.y - centreY) <= band) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      count += 1;
    }
  }
  if (count < 2 || !Number.isFinite(minX) || !Number.isFinite(maxX)) {
    return null;
  }
  return ((centreX - minX) + (maxX - centreX)) / 2;
}

/**
 * Compute all torso anchors from a TorsoSpec.
 *
 * Primary derivation is ALWAYS the spine + profile math above — that is
 * the single source of truth the TS/Rust parity contract is checked
 * against. When a sampled outline (from sampleTorsoOutline) is supplied,
 * it refines ONLY the shoulder/waist/hip half-widths: the half width is
 * measured from outline points in a y-band around the anchor's spine
 * centre (see measuredHalfWidth), so the anchors hug the actually drawn
 * silhouette even if a future profile smoothing changes the outline
 * between knots. Spine points themselves (neck, chest, hipCentre, and
 * every anchor's centre/y) never come from the outline.
 *
 * Definitions:
 * - `neck`      — spine(0) = (0, 0); the head attaches here.
 * - `shoulderL/R` — spine(0) -/+ halfWidth(0) in screen x (= outline points 0 / 63).
 * - `chest`     — spine(0.30), centre only (prop/badge attach point).
 * - `waistL/R`  — spine(0.55) -/+ halfWidth(0.55) in screen x.
 * - `hipL/R`    — spine(1) -/+ halfWidth(1) in screen x.
 * - `hipCentre` — spine(1) = (lean * length, length); legs attach here.
 */
export function computeTorsoAnchors(
  spec: TorsoSpec,
  outline?: readonly OutlinePoint[],
): TorsoAnchors {
  const length = finiteOr(spec.length, DEFAULT_LENGTH);
  const points = (outline ?? []).filter(
    (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y),
  );
  const band = Math.abs(length) * OUTLINE_BAND_FRACTION;

  const pairAt = (t: number): { left: TorsoPoint; right: TorsoPoint } => {
    const centre = spinePointAt(spec, t);
    let half = halfWidthAt(spec, t);
    if (points.length >= 4) {
      const measured = measuredHalfWidth(points, centre.x, centre.y, band);
      if (measured !== null && measured > 0) half = measured;
    }
    return {
      left: { x: centre.x - half, y: centre.y },
      right: { x: centre.x + half, y: centre.y },
    };
  };

  const shoulders = pairAt(SHOULDER_T);
  const waist = pairAt(WAIST_T);
  const hips = pairAt(HIP_T);
  const hipCentre = spinePointAt(spec, HIP_T);

  return {
    neck: spinePointAt(spec, 0),
    shoulderL: shoulders.left,
    shoulderR: shoulders.right,
    hipL: hips.left,
    hipR: hips.right,
    hipCentre,
    waistL: waist.left,
    waistR: waist.right,
    chest: spinePointAt(spec, CHEST_T),
  };
}

/** Short alias for computeTorsoAnchors. */
export const computeAnchors = computeTorsoAnchors;
