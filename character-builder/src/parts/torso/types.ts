/**
 * storyforge / character-builder — torso part: shared data-model types.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-TORSO.md, "Shared data model". These types are the
 * contract shared by both render backends (Three.js preview and wgpu/Rust
 * final): TS and Rust render the SAME TorsoSpec data, never separate models.
 *
 * Coordinate law: torso local space, origin = neck point (0, 0), +x right,
 * +y DOWN (screen space), units = rig units. The spine is a quadratic curve
 * from the neck (0, 0) to hipCentre (lean * length, length), its control
 * point pushed forward by bend. Anchors are computed, not authored.
 */

/** A point in rig units, in torso local space unless stated otherwise. */
export interface RigPoint {
  x: number;
  y: number;
}

/**
 * Torso outline shapes in the registry (SPEC-TORSO.md, "Torso types").
 * Every type stays a recognisable stickman body segment: a simple 2D
 * vector silhouette between neck and hip, never a 3D-modelled torso.
 */
export type TorsoTypeId =
  | 'slim'
  | 'regular'
  | 'broad'
  | 'round-belly'
  | 'athletic'
  | 'kid';

/**
 * Named attachment / reference points on the torso.
 * Computed from the torso spec by the geometry layer, never authored.
 * `neck` is the top centre and attaches to the head's anchors.neck;
 * `shoulderL` / `shoulderR` are where the (future) arm parts attach;
 * `hipL` / `hipR` are where the (future) leg parts attach; `waistL` /
 * `waistR` sit at 55% of the length; `chest` is the centre at 30% of
 * the length (prop / badge attach point).
 */
export interface TorsoAnchors {
  neck: RigPoint;
  shoulderL: RigPoint;
  shoulderR: RigPoint;
  hipL: RigPoint;
  hipR: RigPoint;
  hipCentre: RigPoint;
  waistL: RigPoint;
  waistR: RigPoint;
  chest: RigPoint;
}

/** A complete, render-ready torso specification — the shared data model. */
export interface TorsoSpec {
  /** Registry id, e.g. 'regular'. */
  type: TorsoTypeId;
  /** Neck-to-hip distance in rig units, default 130, range 80..180. */
  length: number;
  /** Shoulder width as a fraction of length, default 0.42, range 0.25..0.65. */
  widthTop: number;
  /** Hip width as a fraction of length, default 0.34, range 0.20..0.60. */
  widthBottom: number;
  /** Spine forward bend, -0.3..0.6 (0 = straight, >0 = hunched / elder), default 0. */
  bend: number;
  /** Sideways lean, -0.3..0.3, default 0. */
  lean: number;
  /** Hex colour — clothing / base colour of the torso shape, e.g. '#FFFFFF'. */
  fill: string;
  /** Hex colour. */
  outline: string;
  /** Outline stroke width in rig units, default 5. */
  outlineWidth: number;
  /**
   * Computed, not authored — optional on the authored spec (the
   * SPEC-TORSO.md data model carries no anchors field; the registry
   * seeds them and the geometry layer recomputes them exactly via
   * computeTorsoAnchors). Optional so per-type default specs, which
   * are authored values only, remain valid TorsoSpecs.
   */
  anchors?: TorsoAnchors;
}
