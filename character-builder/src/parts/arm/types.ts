/**
 * storyforge / character-builder — arm part: shared data-model types.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-ARMS.md, "Shared data model". These types are the
 * contract shared by both render backends (Three.js preview and wgpu/Rust
 * final): TS and Rust render the SAME ArmSpec data, never separate models.
 * Hands are a later batch — an arm ends at the wrist, plus a hand anchor.
 *
 * Coordinate law: arm local space, origin = shoulder point (0, 0),
 * +x = outward (away from the body — local space always uses +x outward,
 * the attach step mirrors for the left side), +y DOWN (screen space),
 * units = rig units. Angles are in degrees.
 *
 * Forward kinematics (canonical, SPEC-ARMS.md; fixtures pin this):
 *   dirUpper = (sin(shoulderAngle), cos(shoulderAngle))
 *   elbow    = shoulder + dirUpper * upperLength
 *   dirFore  = (sin(shoulderAngle + elbowBend), cos(shoulderAngle + elbowBend))
 *   wrist    = elbow + dirFore * foreLength
 *   handAnchor = wrist + dirFore * 6
 * with rad = deg * PI / 180. Joints are computed, not authored.
 */

/** A point in rig units, in arm local space unless stated otherwise. */
export interface RigPoint {
  x: number;
  y: number;
}

/**
 * Arm outline shapes in the registry (SPEC-ARMS.md, "Types").
 * Every type stays a recognisable stickman limb: a simple tapered 2D
 * shape grown along the arm bones, never a 3D-modelled arm.
 */
export type ArmTypeId =
  | 'slim'
  | 'regular'
  | 'long'
  | 'muscular'
  | 'kid'
  | 'elder-thin';

/**
 * Which side of the body the arm belongs to. In arm local space +x is
 * always outward; the attach step mirrors local space for 'left', so
 * geometry code never branches on side.
 */
export type ArmSide = 'left' | 'right';

/**
 * The arm's joint positions, computed from an ArmSpec by the geometry
 * layer via the canonical FK above, never authored. `shoulder` is the
 * local origin and attaches to the torso's shoulderL / shoulderR anchor;
 * `handAnchor` is the small stub past the wrist where the (future) hand
 * part attaches.
 */
export interface ArmJoints {
  shoulder: RigPoint;
  elbow: RigPoint;
  wrist: RigPoint;
  handAnchor: RigPoint;
}

/** A complete, render-ready arm specification — the shared data model. */
export interface ArmSpec {
  /** Registry id, e.g. 'regular'. */
  type: ArmTypeId;
  /** Side of the body this arm belongs to. */
  side: ArmSide;
  /** Shoulder-to-elbow length in rig units, default 78, range 45..110. */
  upperLength: number;
  /** Elbow-to-wrist length in rig units, default 70, range 40..100. */
  foreLength: number;
  /** Base half-width at the shoulder in rig units, default 9, range 5..16. */
  thickness: number;
  /**
   * Upper-arm angle in degrees: 0 = hanging straight down,
   * + = raised outward from the body, range -20..170, default 0.
   */
  shoulderAngle: number;
  /**
   * Elbow bend in degrees: 0 = straight, + = forearm bends
   * forward / inward, range 0..150, default 0.
   */
  elbowBend: number;
  /** Hex colour, e.g. '#FFFFFF'. */
  fill: string;
  /** Hex colour. */
  outline: string;
  /** Outline stroke width in rig units, default 5. */
  outlineWidth: number;
  /**
   * Computed, not authored — optional on the authored spec (the
   * SPEC-ARMS.md data model carries no joints field; the registry
   * seeds them and the geometry layer recomputes them exactly via
   * the canonical FK). Optional so per-type default specs, which are
   * authored values only, remain valid ArmSpecs.
   */
  joints?: ArmJoints;
}
