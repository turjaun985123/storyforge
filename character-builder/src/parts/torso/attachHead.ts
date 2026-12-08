// UNVERIFIED — CI pending
// storyforge / character-builder — head-on-torso attachment.
//
// Pure placement math: given a head (minimal spec) and the torso's
// anchors, compute the translation that moves the head from its own
// local space into torso local space so the head's neck anchor lands
// on the torso's neck anchor — pushed a little INTO the torso so the
// neck joint can never show a gap. No geometry is built here, nothing
// is rendered; this module only answers "where does the head go?".
//
// Spaces involved:
// - Head local space (SPEC-HEAD.md): head centre = (0, 0), +x right,
//   +y DOWN. The head's neck anchor is the bottom centre of its
//   outline's bounding box (see parts/head/anchors.ts): for a centred
//   head that is (0, maxY), and maxY = radius * squashY for a head
//   whose outline is the unit shape scaled by (squashX, squashY).
// - Torso local space (SPEC-TORSO.md): origin = torso neck point,
//   +x right, +y DOWN.
//
// Overlap law: the head is translated DOWN (+y, into the torso) by
// HEAD_NECK_OVERLAP_FRACTION * radius (= 0.12 * radius) past exact
// neck-on-neck contact. The bottom rim of the head therefore sits
// inside the torso's top edge instead of touching it at one tangent
// point, so spine bend/lean or a re-sampled outline can never open a
// visible gap at the joint. The overlap is proportional to the head
// radius, so kid and adult heads keep the same relative joint depth.

import type { HeadAnchors, HeadSpec, RigPoint } from '../head/types';
import type { TorsoAnchors } from './types';

/** Fraction of the head radius by which the neck joint overlaps. */
export const HEAD_NECK_OVERLAP_FRACTION = 0.12;

/**
 * Minimal head input for attachment: the fields of HeadSpec that
 * placement depends on, plus — optionally — the head's real computed
 * anchors. When `anchors` is supplied its `neck` is used verbatim
 * (exact for non-round types whose intrinsic outline factors make
 * maxY differ from radius * squashY); when omitted, the neck is
 * derived as (0, radius * squashY), exact for a centred head outline
 * scaled by squash (the canonical round case).
 */
export interface HeadAttachInput extends Pick<HeadSpec, 'radius' | 'squashY'> {
  anchors?: Pick<HeadAnchors, 'neck'>;
}

/** Full placement result, for callers that want more than the shift. */
export interface HeadPlacement {
  /** Add to any head-local point to get its torso-space position. */
  translation: RigPoint;
  /** Where the head's neck anchor ends up, in torso space. */
  headNeckInTorsoSpace: RigPoint;
  /** Where the head centre (0, 0) ends up, in torso space. */
  headCentreInTorsoSpace: RigPoint;
  /** The overlap depth actually applied, in rig units. */
  overlap: number;
}

/** The head's neck anchor in head local space (see header for the law). */
export function headNeckLocal(head: HeadAttachInput): RigPoint {
  if (head.anchors && head.anchors.neck) {
    return { x: head.anchors.neck.x, y: head.anchors.neck.y };
  }
  return { x: 0, y: head.radius * head.squashY };
}

function requireFinite(value: number, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`attachHead: ${name} must be a finite number, got ${value}`);
  }
  return value;
}

/**
 * Full head placement on a torso. Throws RangeError on non-finite or
 * non-positive head dimensions or a non-finite torso neck — placement
 * with a bad input would silently detach the head, so it fails loud
 * (validation of authored specs still belongs to validate.ts; this is
 * a geometry-time guard only).
 */
export function placeHeadOnTorsoDetailed(
  head: HeadAttachInput,
  torsoAnchors: TorsoAnchors,
): HeadPlacement {
  const radius = requireFinite(head.radius, 'head.radius');
  if (radius <= 0) {
    throw new RangeError(`attachHead: head.radius must be > 0, got ${radius}`);
  }
  const squashY = requireFinite(head.squashY, 'head.squashY');
  if (squashY <= 0) {
    throw new RangeError(`attachHead: head.squashY must be > 0, got ${squashY}`);
  }
  const neck = torsoAnchors.neck;
  requireFinite(neck.x, 'torsoAnchors.neck.x');
  requireFinite(neck.y, 'torsoAnchors.neck.y');

  const local = headNeckLocal(head);
  requireFinite(local.x, 'head neck anchor x');
  requireFinite(local.y, 'head neck anchor y');

  const overlap = HEAD_NECK_OVERLAP_FRACTION * radius;

  // Target for the head's neck anchor: exactly on the torso neck,
  // then pushed DOWN (+y) by the overlap, into the torso.
  const target = { x: neck.x, y: neck.y + overlap };

  const translation = {
    x: target.x - local.x,
    y: target.y - local.y,
  };

  return {
    translation,
    headNeckInTorsoSpace: target,
    headCentreInTorsoSpace: { x: translation.x, y: translation.y },
    overlap,
  };
}

/**
 * The translation that places a head onto a torso: add the returned
 * {x, y} to every head-local point (outline, face, anchors) to get
 * torso-space coordinates where the head's neck anchor sits on the
 * torso's neck anchor with a 0.12 * radius overlap (see header).
 */
export function placeHeadOnTorso(
  head: HeadAttachInput,
  torsoAnchors: TorsoAnchors,
): RigPoint {
  return placeHeadOnTorsoDetailed(head, torsoAnchors).translation;
}

/** Apply a translation returned by placeHeadOnTorso to a head-local point. */
export function applyTranslation(point: RigPoint, translation: RigPoint): RigPoint {
  return { x: point.x + translation.x, y: point.y + translation.y };
}
