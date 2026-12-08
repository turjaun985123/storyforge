/**
 * storyforge / character-builder — scene: character placement.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-SCENE.md, "Placement law (canonical)".
 * This module takes ONE assembled character rig (body space, from
 * assembleCharacter) and ONE cast member's placement fields, and
 * produces the SAME rig in STAGE space: scaled, optionally mirrored
 * for facing, and translated so the character's ground lands EXACTLY
 * on the scene's authored groundLineY at the member's stage x. Both
 * backends (Three.js preview, wgpu/Rust final) apply this one law and
 * never re-derive placement.
 *
 * Placement law (canonical, SPEC-SCENE):
 *   s  = member.scale ?? 1
 *   m  = member.facing === 'left' ? -1 : 1
 *   tx = member.x
 *   ty = groundLineY - s * rig.groundY
 *   stagePoint(p) = (tx + m * s * p.x, ty + s * p.y)
 * The rig's body-space ground point (0, rig.groundY) therefore maps to
 * (member.x, groundLineY) exactly — whatever the pose or footwear, the
 * character stands ON the scene's ground line, never sunk or floating.
 * Facing mirrors x ONLY (outlines and joints alike); y is never
 * mirrored — stage space is +x right, +y DOWN, origin top-left.
 *
 * This module derives NO character geometry: outlines and joints are
 * copied point-for-point through the transform, the input rig is
 * never mutated, and point counts / draw order survive unchanged.
 * Member resolution (preset id / pose id -> spec / pose) and scene
 * validation live in sibling modules; this file assumes the member's
 * numeric fields were already validated.
 */

import type {
  AssembledCharacter,
  CharacterBBox,
  CharacterJoints,
  CharacterOutlines,
  CharacterPartId,
  CharacterSpec,
  RigPoint,
} from '../character/types';

/**
 * The placement-relevant fields of a cast member (SPEC-SCENE
 * CastMember). Declared structurally here so this module imports
 * character types only: the scene model's full CastMember — which
 * adds `character` and `pose` — is assignable to this shape as-is.
 */
export interface PlaceableMember {
  /** Unique-in-scene member id, e.g. 'hero'. Carried onto the placed rig. */
  id: string;
  /** Stage x of the character's ground point, in stage units. */
  x: number;
  /** Uniform scale, default 1 (SPEC-SCENE range 0.3..3, enforced by scene validation). */
  scale?: number;
  /** Default 'right'; 'left' mirrors the whole rig in x. */
  facing?: 'right' | 'left';
}

/**
 * The affine placement for one member: a stage point is
 * (tx + mirrorX * scale * p.x, ty + scale * p.y). `mirrorX` is -1
 * only for facing 'left', +1 otherwise; there is no y mirror and no
 * rotation — placement is translate + uniform scale + optional
 * x-flip, nothing else.
 */
export interface PlacementTransform {
  /** Uniform scale s (member.scale ?? 1). */
  scale: number;
  /** x mirror m: -1 for facing 'left', +1 for facing 'right'. */
  mirrorX: 1 | -1;
  /** Stage x the rig's ground point lands on (member.x). */
  tx: number;
  /** Stage y offset: groundLineY - scale * rig.groundY. */
  ty: number;
}

/**
 * One cast member placed in stage space — the per-member entry of
 * SceneRig (SPEC-SCENE). `groundY` is the SCENE's groundLineY (the
 * member stands on it by construction), not the rig's body-space
 * groundY. `bbox` is recomputed over the transformed outlines, so it
 * already accounts for scale and mirroring.
 */
export interface PlacedCharacter {
  /** The cast member's id, copied from PlaceableMember.id. */
  id: string;
  /**
   * The resolved CharacterSpec the rig was assembled from, passed
   * through untouched (INTEGRATION-SCENE ruling 2): renderers use
   * it as the paint source, since an AssembledCharacter carries no
   * spec or colours. Placement never modifies it.
   */
  character: CharacterSpec;
  /** Stage-space outlines per part; optional feet present only when the rig has them. */
  outlines: CharacterOutlines;
  /** Stage-space joints / anchors, mirrored with the outlines. */
  joints: CharacterJoints;
  /** The scene groundLineY this member was snapped onto. */
  groundY: number;
  /** Axis-aligned bounding box over the stage-space outlines. */
  bbox: CharacterBBox;
}

/** Alias matching the scene model's vocabulary. */
export type PlacedCastMember = PlacedCharacter;

/**
 * The placement transform for one member, per the canonical law in
 * the header. Pure arithmetic on the rig's derived groundY — the
 * rig itself is not inspected beyond that.
 */
export function placementTransform(
  rig: AssembledCharacter,
  member: PlaceableMember,
  groundLineY: number,
): PlacementTransform {
  const scale = member.scale ?? 1;
  const mirrorX: 1 | -1 = member.facing === 'left' ? -1 : 1;
  return {
    scale,
    mirrorX,
    tx: member.x,
    ty: groundLineY - scale * rig.groundY,
  };
}

/**
 * Map one body-space point to stage space through a placement
 * transform: (tx + mirrorX * scale * p.x, ty + scale * p.y).
 * Returns a fresh point; the input is never mutated.
 */
export function transformPoint(p: RigPoint, t: PlacementTransform): RigPoint {
  return {
    x: t.tx + t.mirrorX * t.scale * p.x,
    y: t.ty + t.scale * p.y,
  };
}

/** Every joint of the rig, transformed; key set preserved exactly. */
function placeJoints(joints: CharacterJoints, t: PlacementTransform): CharacterJoints {
  const placed = {} as CharacterJoints;
  for (const key of Object.keys(joints) as (keyof CharacterJoints)[]) {
    placed[key] = transformPoint(joints[key], t);
  }
  return placed;
}

/**
 * Every outline of the rig, transformed point-for-point. Optional
 * parts absent from the rig (footless sides) stay absent; present
 * parts keep their exact point counts and ordering.
 */
function placeOutlines(outlines: CharacterOutlines, t: PlacementTransform): CharacterOutlines {
  const placed = {} as CharacterOutlines;
  for (const key of Object.keys(outlines) as CharacterPartId[]) {
    const points = outlines[key];
    if (points) {
      placed[key] = points.map((p) => transformPoint(p, t));
    }
  }
  return placed;
}

/** Axis-aligned bounds over all placed outlines, stage space. */
function boundsOf(outlines: CharacterOutlines): CharacterBBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const key of Object.keys(outlines) as CharacterPartId[]) {
    const points = outlines[key];
    if (!points) continue;
    for (const p of points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Place one assembled rig into stage space for one cast member:
 * scale, facing mirror, and the ground snap, per the canonical law.
 * The returned member's `groundY` IS the scene's groundLineY — the
 * snap is exact by construction (ty is computed from rig.groundY),
 * not approximated. The input rig is never mutated.
 */
export function placeCharacter(
  rig: AssembledCharacter,
  member: PlaceableMember,
  groundLineY: number,
  character: CharacterSpec,
): PlacedCharacter {
  const t = placementTransform(rig, member, groundLineY);
  const outlines = placeOutlines(rig.outlines, t);
  return {
    id: member.id,
    character,
    outlines,
    joints: placeJoints(rig.joints, t),
    groundY: groundLineY,
    bbox: boundsOf(outlines),
  };
}
