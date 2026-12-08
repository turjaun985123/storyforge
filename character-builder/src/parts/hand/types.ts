/**
 * storyforge / character-builder — hand part: shared data-model types.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-HANDS.md, "Shared data model". These types are the
 * contract shared by both render backends (Three.js preview and wgpu/Rust
 * final): TS and Rust render the SAME HandSpec data, never separate models.
 *
 * Charter: hands are simple 2D shapes GROWN ALONG THE FOREARM — connected
 * geometry at the wrist, never separate floating sprites, never realistic
 * fingered hands. One thumb bump max (the 'mitten' type); no individual
 * fingers in this batch.
 *
 * Coordinate law: hand LOCAL space, origin = wrist attach point (the arm's
 * handAnchor lands here), +y = along the forearm direction pointing
 * OUTWARD (the hand grows +y from the wrist), +x = perpendicular
 * (perpLeft of the forearm dir, as pinned in SPEC-ARMS.md:
 * perpLeft = (dy, -dx) for a forearm direction (dx, dy)). Units = rig
 * units.
 *
 * Hand shape centre = (0, size * 0.72) in local space — the wrist overlaps
 * the shape's top by ~28% of size so the joint never gaps (the same
 * overlap idea as the head/neck 0.12 law, bigger here because the hand
 * must read as grown from the arm).
 *
 * EFFECTIVE-VALUES LAW (from the ARMS integration): spec fields are final
 * values. Type differences that are expressed as spec fields (e.g. the
 * 'kid-round' size) are baked in at creation time by the registry; the
 * outline samplers consume spec fields directly and never re-scale them.
 * The per-type intrinsic shape factors (ellipse / superellipse factors in
 * SPEC-HANDS.md, "Types") are part of each type's centre-relative outline
 * formula, not of the spec.
 */

/** A point in rig units, in hand local space unless stated otherwise. */
export interface RigPoint {
  x: number;
  y: number;
}

/**
 * Hand outline shapes in the registry (SPEC-HANDS.md, "Types").
 * Every type stays a recognisable stickman hand: a simple 2D blob grown
 * from the wrist, never a realistic fingered hand.
 */
export type HandTypeId =
  | 'round'
  | 'oval'
  | 'mitten'
  | 'soft-square'
  | 'kid-round'
  | 'long';

/**
 * Where a hand sits in its parent (arm / character) space, and how hand
 * local space maps into it. Computed by the attach step from the arm's
 * joints, never authored.
 *
 * - `origin` is the arm's handAnchor point: the hand local origin (the
 *   wrist attach point) lands exactly here.
 * - `dirFore` is the unit forearm direction at the wrist, pointing
 *   outward — hand local +y runs along it.
 * - `perp` is perpLeft of `dirFore`, pinned in SPEC-ARMS.md as
 *   `perpLeft = (dirFore.y, -dirFore.x)` — hand local +x runs along it.
 *
 * Local-to-parent transform (the parity contract for both backends):
 *   parent = origin + perp * local.x + dirFore * local.y
 */
export interface HandPlacement {
  /** The arm's handAnchor, in parent space: hand local (0, 0) lands here. */
  origin: RigPoint;
  /** Unit forearm direction at the wrist, pointing outward (local +y). */
  dirFore: RigPoint;
  /** perpLeft of dirFore = (dirFore.y, -dirFore.x) (local +x). */
  perp: RigPoint;
}

/**
 * The hand shape centre's distance from the wrist, as a fraction of
 * `size`: centre = (0, size * HAND_CENTRE_FACTOR) in local space. The
 * wrist overlaps the shape's top by ~28% of size so the joint never gaps.
 */
export const HAND_CENTRE_FACTOR = 0.72;

/** A complete, render-ready hand specification — the shared data model. */
export interface HandSpec {
  /** Registry id, e.g. 'round'. */
  type: HandTypeId;
  /** Hand radius in rig units, default 13, range 8..20 ('kid-round' defaults to 10). */
  size: number;
  /** Horizontal scale of the outline, default 1.0, range 0.8..1.25. */
  squashX: number;
  /** Vertical scale of the outline, default 1.0, range 0.8..1.3. */
  squashY: number;
  /** Hex colour, e.g. '#FFFFFF'. */
  fill: string;
  /** Hex colour. */
  outline: string;
  /** Outline stroke width in rig units, default 5. */
  outlineWidth: number;
}
