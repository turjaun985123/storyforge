/**
 * storyforge / character-builder — foot part: shared data-model types.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-FEET.md, "Shared data model". These types are the
 * contract shared by both render backends (Three.js preview and wgpu/Rust
 * final): TS and Rust render the SAME FootSpec data, never separate models.
 *
 * Charter: feet are OPTIONAL — characters are footless by default
 * (standing user law). A foot is a simple 2D shoe/foot silhouette attached
 * at the leg's footAnchor, sole flat on the ground line. No toes, no
 * laces geometry, no realistic feet, no 3D modelling.
 *
 * Coordinate law: foot LOCAL space, origin = ankle attach point (the
 * leg's footAnchor lands here), +x = forward (toe direction; the attach
 * step mirrors for the left foot so toes point outward-forward),
 * +y DOWN. Units = rig units.
 *
 * Ground law: the ankle point sits ANKLE_DROP rig units above the sole
 * line inside the shoe, so the sole sits at
 *   soleY = height - ANKLE_DROP
 * in foot local space (see the `soleY` helper below). The standing ground
 * line in body space is derived from this local sole line by the attach
 * step; the golden fixtures pin LOCAL geometry only.
 *
 * EFFECTIVE-VALUES LAW (from the ARMS integration): spec fields are final
 * values. Type differences that are expressed as spec fields (e.g. the
 * 'boot' height of 26 and the 'kid-shoe' length of 19) are baked in at
 * creation time by the registry; the outline samplers consume spec fields
 * directly and never re-scale them. The per-type intrinsic shape factors
 * (superellipse exponent n and ryFactor in SPEC-FEET.md, "Outline") are
 * part of each type's centre-relative outline formula, not of the spec.
 */

/** A point in rig units, in foot local space unless stated otherwise. */
export interface RigPoint {
  x: number;
  y: number;
}

/**
 * Foot silhouette shapes in the registry (SPEC-FEET.md, "Types").
 * Every type stays a recognisable stickman foot: a simple 2D shoe/foot
 * silhouette with a flat sole, never a realistic foot.
 */
export type FootTypeId =
  | 'round-toe'
  | 'shoe'
  | 'sneaker'
  | 'boot'
  | 'kid-shoe'
  | 'sandal';

/**
 * How far the ankle attach point (foot local origin) sits above the sole
 * line, in rig units. The ankle point is inside the shoe, 4 units above
 * the sole, for every foot type — so a taller `height` raises the top of
 * the shoe (or, for 'boot', the shaft) above the ankle, never the sole
 * below its ground line.
 */
export const ANKLE_DROP = 4;

/**
 * The sole line of a foot, in foot local space: `height - ANKLE_DROP`.
 * The outline samplers clamp every sampled point to `p.y <= soleY(spec)`
 * (the flat-sole clamp in SPEC-FEET.md, "Outline"), and the attach step
 * places this line on the standing ground line in body space.
 */
export function soleY(spec: Pick<FootSpec, 'height'>): number {
  return spec.height - ANKLE_DROP;
}

/** A complete, render-ready foot specification — the shared data model. */
export interface FootSpec {
  /** Registry id, e.g. 'shoe'. */
  type: FootTypeId;
  /** Heel-to-toe length in rig units, default 27, range 16..40 ('kid-shoe' defaults to 19). */
  length: number;
  /**
   * Sole-to-top height at the ankle in rig units, default 12, range
   * 7..20. 'boot' is the one exception: its registry default is 26,
   * shaft included, rising above the ankle.
   */
  height: number;
  /** Hex colour, e.g. '#FFFFFF'. */
  fill: string;
  /** Hex colour. */
  outline: string;
  /** Outline stroke width in rig units, default 5. */
  outlineWidth: number;
}
