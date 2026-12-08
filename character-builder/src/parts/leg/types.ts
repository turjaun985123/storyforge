/**
 * storyforge / character-builder — leg part: shared data-model types.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-LEGS.md, "Shared data model". These types are the
 * contract shared by both render backends (Three.js preview and wgpu/Rust
 * final): TS and Rust render the SAME LegSpec data, never separate models.
 * Characters are FOOTLESS BY DEFAULT (standing user law) — a leg ends at
 * the ankle, plus a foot anchor; feet/shoes are a later batch.
 *
 * Coordinate law: leg local space, origin = hip point (0, 0),
 * +x = outward (away from the body — local space always uses +x outward,
 * the attach step mirrors for the left side), +y DOWN (screen space),
 * units = rig units. Angles are in degrees.
 *
 * Forward kinematics (canonical, SPEC-LEGS.md; fixtures pin this):
 *   dirThigh = (sin(hipAngle), cos(hipAngle))
 *   knee     = hip + dirThigh * thighLength
 *   dirShin  = (sin(hipAngle - kneeBend), cos(hipAngle - kneeBend))
 *   ankle    = knee + dirShin * shinLength
 *   footAnchor = ankle + dirShin * 6
 * with rad = deg * PI / 180. Sign law: the shin angle is hipAngle MINUS
 * kneeBend (+ kneeBend bends the shin backward / inward). Joints are
 * computed, not authored.
 *
 * Effective-values law (SPEC-LEGS.md): every field of a LegSpec is a
 * FINAL, effective value. Type multipliers are applied once, in the
 * registry, when a default spec is created — geometry code must never
 * re-apply them.
 */

/** A point in rig units, in leg local space unless stated otherwise. */
export interface RigPoint {
  x: number;
  y: number;
}

/**
 * Leg outline shapes in the registry (SPEC-LEGS.md, "Types").
 * Every type stays a recognisable stickman limb: a simple tapered 2D
 * shape grown along the leg bones, never a 3D-modelled leg.
 */
export type LegTypeId =
  | 'slim'
  | 'regular'
  | 'long'
  | 'muscular'
  | 'kid'
  | 'elder-thin';

/**
 * Which side of the body the leg belongs to. In leg local space +x is
 * always outward; the attach step mirrors local space for 'left', so
 * geometry code never branches on side.
 */
export type LegSide = 'left' | 'right';

/**
 * The leg's joint positions, computed from a LegSpec by the geometry
 * layer via the canonical FK above, never authored. `hip` is the local
 * origin and attaches to the torso's hip anchor; `footAnchor` is the
 * small stub past the ankle where the (future) foot part attaches.
 */
export interface LegJoints {
  hip: RigPoint;
  knee: RigPoint;
  ankle: RigPoint;
  footAnchor: RigPoint;
}

/** A complete, render-ready leg specification — the shared data model. */
export interface LegSpec {
  /** Registry id, e.g. 'regular'. */
  type: LegTypeId;
  /** Side of the body this leg belongs to. */
  side: LegSide;
  /** Hip-to-knee length in rig units, default 85, range 50..115. */
  thighLength: number;
  /** Knee-to-ankle length in rig units, default 82, range 48..110. */
  shinLength: number;
  /** Base half-width at the hip in rig units, default 10, range 6..17. */
  thickness: number;
  /**
   * Thigh angle in degrees: 0 = pointing straight down,
   * + = outward from the body centre, range -15..60, default 0.
   */
  hipAngle: number;
  /**
   * Knee bend in degrees: 0 = straight, + = shin bends backward
   * (heel toward the body back — in screen space: inward, i.e. the
   * shin angle decreases: dirShin angle = hipAngle - kneeBend),
   * range -10..120, default 0.
   */
  kneeBend: number;
  /** Hex colour, e.g. '#FFFFFF'. */
  fill: string;
  /** Hex colour. */
  outline: string;
  /** Outline stroke width in rig units, default 5. */
  outlineWidth: number;
  /**
   * Computed, not authored — optional on the authored spec (the
   * SPEC-LEGS.md data model carries no joints field; the registry
   * seeds them and the geometry layer recomputes them exactly via
   * the canonical FK). Optional so per-type default specs, which are
   * authored values only, remain valid LegSpecs.
   */
  joints?: LegJoints;
}
