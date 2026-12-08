/**
 * storyforge / character-builder — head part: shared data-model types.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-HEAD.md, "Shared data model". These types are the
 * contract shared by both render backends (Three.js preview and wgpu/Rust
 * final): TS and Rust render the SAME HeadSpec data, never separate models.
 *
 * Coordinate law: head centre = (0, 0), +x right, +y DOWN (screen space),
 * units = rig units. Face positions are RELATIVE to the head centre, in
 * radius fractions (-1..1). Anchors are computed, not authored.
 */

/** A point in rig units, relative to the head centre unless stated otherwise. */
export interface RigPoint {
  x: number;
  y: number;
}

/**
 * Head outline shapes in the registry (SPEC-HEAD.md, "Head type registry").
 * No type may break stickman readability: no realistic skulls, and no
 * ears/nose geometry in the outline.
 */
export type HeadTypeId =
  | 'round'
  | 'oval-tall'
  | 'wide-flat'
  | 'round-square'
  | 'pear'
  | 'long';

/** Eye drawing styles available to a FaceSpec. Canonical set = face/eyes.ts (integration, 2026-12-08). */
export type EyeStyleId =
  | 'dot'
  | 'round-open'
  | 'happy-arc'
  | 'tired-half'
  | 'surprised-o'
  | 'closed';

/** Mouth drawing styles available to a FaceSpec. Canonical set = face/mouthBrows.ts (integration, 2026-12-08). */
export type MouthStyleId =
  | 'smile'
  | 'flat'
  | 'open-o'
  | 'grin'
  | 'sad'
  | 'smirk';

/** Eyebrow drawing styles available to a FaceSpec. Canonical set = face/mouthBrows.ts (integration, 2026-12-08). */
export type BrowStyleId = 'none' | 'neutral' | 'raised' | 'worried' | 'angry';

/**
 * Face placement and expression.
 * All positions are relative to the head centre, in radius fractions (-1..1).
 */
export interface FaceSpec {
  eyes: {
    style: EyeStyleId;
    /** 0 = fully closed, 1 = fully open. */
    openness: number; // 0..1
    /** Horizontal gaze offset. */
    gazeX: number; // -1..1
    /** Vertical gaze offset. */
    gazeY: number; // -1..1
    /** Centre-to-centre distance between the eyes, as a radius fraction (each eye at ±spacing/2). Canonical — fix round 2026-12-08. */
    spacing: number; // radius fraction
    /** Vertical position, as a radius fraction. */
    y: number;
  };
  mouth: {
    style: MouthStyleId;
    /** 0 = closed, 1 = fully open. */
    openness: number;
    /** Mouth width, as a radius fraction. */
    width: number;
    /** Vertical position, as a radius fraction. */
    y: number;
  };
  brows: {
    style: BrowStyleId;
    /** -1 = lowered / angled down, 1 = fully raised. */
    raise: number; // -1..1
    /** Vertical position, as a radius fraction. */
    y: number;
  };
}

/**
 * Named attachment / reference points on the head.
 * Computed from the head spec by the geometry layer, never authored.
 * `top` is the hair/hat anchor in this batch; `neck` is where the head
 * joins the (future) torso/neck part.
 */
export interface HeadAnchors {
  top: RigPoint;
  left: RigPoint;
  right: RigPoint;
  chin: RigPoint;
  neck: RigPoint;
  faceCentre: RigPoint;
}

/** A complete, render-ready head specification — the shared data model. */
export interface HeadSpec {
  /** Registry id, e.g. 'round'. */
  type: HeadTypeId;
  /** Base radius in rig units, default 60, range 40..80. */
  radius: number;
  /** Vertical scale, 0.65..1.10, default 1.0. */
  squashY: number;
  /** Horizontal scale, 0.80..1.25, default 1.0. */
  squashX: number;
  /** Hex colour, e.g. '#FFFFFF'. */
  fill: string;
  /** Hex colour. */
  outline: string;
  /** Outline stroke width in rig units, default 5. */
  outlineWidth: number;
  /** Eyes + mouth + brows, positions relative to the head centre. */
  face: FaceSpec;
  /** Computed, not authored. */
  anchors: HeadAnchors;
}
