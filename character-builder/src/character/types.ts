/**
 * storyforge / character-builder — character assembly: shared data-model types.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-ASSEMBLY.md, "Data model" + "Assembly output".
 * These types are the contract shared by both render backends (Three.js
 * preview and wgpu/Rust final): TS and Rust assemble the SAME
 * CharacterSpec data into the SAME body-space rig, never separate models.
 * This is the layer the story agent authors: ONE CharacterSpec plus a
 * CharacterPose -> one complete AssembledCharacter.
 *
 * Charter: a character stays a recognisable stickman built from simple
 * 2D parts — never a 3D-modelled character. Characters are FOOTLESS BY
 * DEFAULT (standing user law): feet are optional parts, absent unless a
 * spec authors them. A preset IS a character — identity consistency
 * means the same CharacterSpec always assembles to the same rig.
 *
 * Coordinate law: BODY space is the torso's local space — origin = the
 * torso local origin (the neck point, per SPEC-TORSO), +x right,
 * +y DOWN (screen space), units = rig units. Every outline, joint,
 * anchor, bbox and ground line in an AssembledCharacter lives in this
 * one space. Angles are in degrees.
 *
 * Ground law (SPEC-ASSEMBLY, FEET ruling 2): the ground line is DERIVED,
 * never authored. If any foot is present, groundY = the max over present
 * feet of the DRAWN sole line (footAnchorBody.y + that foot's soleY,
 * soleY = height - ANKLE_DROP per SPEC-FEET). Otherwise groundY =
 * max(ankleL.y, ankleR.y) — the footless stance line.
 *
 * Effective-values law (all part specs): every field of every part spec
 * is a FINAL, effective value; geometry code never re-applies type
 * multipliers. Pose application COPIES part specs with the pose fields
 * overwritten — authored specs are never mutated.
 */

import type { ArmSpec } from '../parts/arm/types';
import type { FootSpec } from '../parts/foot/types';
import type { HandSpec } from '../parts/hand/types';
import type { HeadSpec } from '../parts/head/types';
import type { LegSpec } from '../parts/leg/types';
import type { TorsoSpec } from '../parts/torso/types';

export type { ArmSpec } from '../parts/arm/types';
export type { FootSpec } from '../parts/foot/types';
export type { HandSpec } from '../parts/hand/types';
export type { HeadSpec } from '../parts/head/types';
export type { LegSpec } from '../parts/leg/types';
export type { TorsoSpec } from '../parts/torso/types';

/** A point in rig units, in BODY space unless stated otherwise. */
export interface RigPoint {
  x: number;
  y: number;
}

/**
 * Reserved palette slot. In v0.1 the parts carry their own fill /
 * outline colours; the palette exists so a future batch can theme a
 * whole character from one place without changing CharacterSpec's
 * shape. Assembly ignores it.
 */
export interface CharacterPalette {
  /** Skin tone for exposed parts (head / hands), reserved. */
  skin?: string;
}

/**
 * A complete, authorable character: one spec per part, composed from
 * the part registries (directly or via a preset in the character
 * registry). This is the unit the story agent writes and the unit a
 * preset registers.
 *
 * Side law: `armLeft.side` / `legLeft.side` are 'left' and the right
 * specs' are 'right' — each part's local space always uses +x outward
 * and the parts' own attach steps mirror for the left side, exactly as
 * in the part batches.
 *
 * Hands: when a hand spec is absent, assembly uses the default hand
 * (round, size 13, per SPEC-ASSEMBLY) for that side.
 * Feet: when a foot spec is absent, that side is FOOTLESS — the leg
 * ends at the ankle (the default and the standing law).
 */
export interface CharacterSpec {
  /** Character name — a preset id ('regular-adult', 'kid', ...) or any author-chosen name. */
  name: string;
  head: HeadSpec;
  torso: TorsoSpec;
  armLeft: ArmSpec;
  armRight: ArmSpec;
  /** Optional; absent = default round hand, size 13. */
  handLeft?: HandSpec;
  /** Optional; absent = default round hand, size 13. */
  handRight?: HandSpec;
  legLeft: LegSpec;
  legRight: LegSpec;
  /** Optional; absent = footless on this side (DEFAULT). */
  footLeft?: FootSpec;
  /** Optional; absent = footless on this side (DEFAULT). */
  footRight?: FootSpec;
  /** Reserved; see CharacterPalette. */
  palette?: CharacterPalette;
}

/** Pose fields for one arm — the poseable fields of ArmSpec, in degrees. */
export interface ArmPose {
  /** Shoulder angle, degrees (ArmSpec.shoulderAngle). */
  shoulderAngle: number;
  /** Elbow bend, degrees (ArmSpec.elbowBend). */
  elbowBend: number;
}

/** Pose fields for one leg — the poseable fields of LegSpec, in degrees. */
export interface LegPose {
  /** Hip angle, degrees (LegSpec.hipAngle). */
  hipAngle: number;
  /** Knee bend, degrees (LegSpec.kneeBend; shin angle = hipAngle - kneeBend). */
  kneeBend: number;
}

/**
 * A pose for a whole character: per-limb angles plus the torso's
 * bend / lean. Applying a pose copies each part spec with these fields
 * overwritten (torsoBend -> TorsoSpec.bend, torsoLean -> TorsoSpec.lean)
 * — authored specs are never mutated.
 */
export interface CharacterPose {
  armLeft: ArmPose;
  armRight: ArmPose;
  legLeft: LegPose;
  legRight: LegPose;
  /** Spine forward bend (TorsoSpec.bend), -0.3..0.6, 0 = straight. */
  torsoBend: number;
  /** Sideways lean (TorsoSpec.lean), -0.3..0.3, 0 = upright. */
  torsoLean: number;
}

/**
 * The canonical resting pose (SPEC-ASSEMBLY): arms hang with a slight
 * natural bend (shoulderAngle 10, elbowBend 8) on both sides — the
 * mirror for the left side comes from the arm's side, never from
 * negated angles; legs stand at hipAngle 8, kneeBend 0 on both sides;
 * torso straight (bend 0, lean 0).
 */
export const REST_POSE: CharacterPose = {
  armLeft: { shoulderAngle: 10, elbowBend: 8 },
  armRight: { shoulderAngle: 10, elbowBend: 8 },
  legLeft: { hipAngle: 8, kneeBend: 0 },
  legRight: { hipAngle: 8, kneeBend: 0 },
  torsoBend: 0,
  torsoLean: 0,
};

/**
 * Ids of the parts that make up an assembled character, used for the
 * draw order and for keying render lists. Hands and feet appear only
 * when the corresponding outline exists (feet only when authored;
 * hands always assemble — authored or default — so they always appear).
 */
export type CharacterPartId =
  | 'legLeft'
  | 'legRight'
  | 'footLeft'
  | 'footRight'
  | 'torso'
  | 'armLeft'
  | 'armRight'
  | 'handLeft'
  | 'handRight'
  | 'head';

/**
 * Paint order for an assembled character, back to front
 * (SPEC-ASSEMBLY): legs first (behind the torso hem), then feet, the
 * torso, arms, hands, and the head last (on top). Optional parts are
 * omitted when absent. Renderers draw outlines in exactly this order
 * and never re-sort.
 */
export type DrawOrder = CharacterPartId[];

/**
 * Every part's outline as body-space points, sampled by the parts' own
 * samplers and placed by the parts' own attach steps — assembly never
 * re-derives part geometry. `handLeft` / `handRight` are always
 * present (authored spec or the default round hand); `footLeft` /
 * `footRight` are present only when the CharacterSpec authors them.
 */
export interface CharacterOutlines {
  torso: RigPoint[];
  head: RigPoint[];
  armLeft: RigPoint[];
  armRight: RigPoint[];
  handLeft: RigPoint[];
  handRight: RigPoint[];
  legLeft: RigPoint[];
  legRight: RigPoint[];
  /** Present only when CharacterSpec.footLeft is authored. */
  footLeft?: RigPoint[];
  /** Present only when CharacterSpec.footRight is authored. */
  footRight?: RigPoint[];
}

/**
 * All named joints / anchors of the assembled character, in body
 * space, computed through the parts' own anchor functions — never
 * authored and never re-derived by assembly. `neck`, `shoulderL/R`
 * and `hipL/R` are the torso's anchors; elbow / wrist / handAnchor
 * come from the arms' FK (the hand anchor exists whether or not a
 * hand spec was authored); knee / ankle / footAnchor come from the
 * legs' FK (the foot anchor exists whether or not a foot was
 * authored — it is where a foot WOULD attach).
 */
export interface CharacterJoints {
  neck: RigPoint;
  shoulderL: RigPoint;
  shoulderR: RigPoint;
  elbowL: RigPoint;
  elbowR: RigPoint;
  wristL: RigPoint;
  wristR: RigPoint;
  handAnchorL: RigPoint;
  handAnchorR: RigPoint;
  hipL: RigPoint;
  hipR: RigPoint;
  kneeL: RigPoint;
  kneeR: RigPoint;
  ankleL: RigPoint;
  ankleR: RigPoint;
  footAnchorL: RigPoint;
  footAnchorR: RigPoint;
}

/** Axis-aligned bounding box over all assembled outlines, body space. */
export interface CharacterBBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * The output of assembleCharacter(spec, pose): a complete, render-ready
 * rig in body space. Both backends must produce this identically from
 * the same CharacterSpec + CharacterPose (parity tolerance per the
 * batch gates). Everything in it is computed, nothing is authored.
 */
export interface AssembledCharacter {
  /** The character's name, copied from CharacterSpec.name. */
  name: string;
  /** Body-space outlines per part (see CharacterOutlines). */
  outlines: CharacterOutlines;
  /** Body-space joints / anchors (see CharacterJoints). */
  joints: CharacterJoints;
  /**
   * Derived ground line in body space (see the ground law in the
   * header): drawn-sole max when feet are present, else the lower
   * ankle. A renderer places this y on the floor; the character's
   * feet (or ankles) rest exactly on it.
   */
  groundY: number;
  /** Total standing height: groundY - min y over all outlines (normally the top of the head). */
  height: number;
  /** Bounding box over all outlines, body space. */
  bbox: CharacterBBox;
  /** Back-to-front paint order for `outlines` (see DrawOrder). */
  drawOrder: DrawOrder;
}

/** Alias for AssembledCharacter — the assembled rig is the character, posed. */
export type CharacterRig = AssembledCharacter;
