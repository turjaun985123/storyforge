// UNVERIFIED — CI pending
// storyforge / character-builder — scene: background geometry
//
// Pure geometry only. No rendering, no Three.js, no validation — this
// module turns a BackgroundSpec into stage-space shapes; renderers
// (Three.js preview, wgpu/Rust final) draw the SAME shapes, and the
// scene validator (a sibling module) owns rejecting bad specs.
//
// Source of truth: SPEC-SCENE.md, "Data model" (BackgroundSpec) +
// "SceneRig output" (background shapes as stage-space geometry).
//
// Coordinate law (SPEC-SCENE.md): STAGE space — origin top-left,
// +x right, +y DOWN (screen space), units = rig units. Every shape
// returned here lives in stage space.
//
// Shape law (canonical, SPEC-SCENE.md):
//   flat:    ONE rect covering the whole stage, filled with `colour`.
//   horizon: a sky rect from y = 0 to y = horizonY, a ground rect from
//            y = horizonY to y = stage.height, and — only when the
//            spec authors one — a sun circle at (sun.x, sun.y) with
//            radius sun.r, filled with sun.colour.
//   room:    (SPEC-INTERIORS §1) a wall rect from y = 0 to
//            y = horizonY and a floor rect from y = horizonY to
//            y = stage.height — the same two-band geometry as
//            horizon, with roles 'wall' / 'floor', and NEVER a sun
//            (the room variant carries no sun field).
// Shapes are returned in painter's order (back to front): sky, ground,
// sun — the sun is drawn last so nothing in the background covers it.
// buildBackground derives geometry ONLY: horizonY is used exactly as
// authored (the scene spec carries its own stage size; snapping cast
// members onto groundLineY is the placement module's law, not this
// one's).
//
// Shape SPELLING (INTEGRATION-SCENE.md ruling 1): the canonical
// SceneShape is the one declared in scene/types.ts — rects carry
// `width` / `height` and a `role` ('flat' | 'sky' | 'ground'), the
// sun circle carries role 'sun'. This module returns THAT shape
// directly; there is no second spelling and no adapter downstream.

import type { BackgroundSpec, SceneSpec, SceneShape } from './types';

export type { SceneShape } from './types';

/** The stage size a background is built for (SceneSpec's stage field). */
export type StageSize = SceneSpec['stage'];

/**
 * Build the background shapes for a scene, in stage space, in
 * painter's order (back to front).
 *
 * - `flat`: a single rect covering the whole stage.
 * - `horizon`: sky rect (0 .. horizonY), ground rect
 *   (horizonY .. stage.height), plus the sun circle when authored.
 * - `room`: wall rect (0 .. horizonY), floor rect
 *   (horizonY .. stage.height). Never a sun.
 *
 * Pure: the inputs are never mutated and no state is kept.
 */
export function buildBackground(
  spec: BackgroundSpec,
  stage: StageSize,
): SceneShape[] {
  if (spec.kind === 'flat') {
    return [
      {
        kind: 'rect',
        role: 'flat',
        x: 0,
        y: 0,
        width: stage.width,
        height: stage.height,
        fill: spec.colour,
      },
    ];
  }

  if (spec.kind === 'room') {
    // Interior (SPEC-INTERIORS §1): the same two-band split as
    // horizon — wall above horizonY, floor below — and no sun
    // branch at all: a room never has a sun.
    return [
      {
        kind: 'rect',
        role: 'wall',
        x: 0,
        y: 0,
        width: stage.width,
        height: spec.horizonY,
        fill: spec.wall,
      },
      {
        kind: 'rect',
        role: 'floor',
        x: 0,
        y: spec.horizonY,
        width: stage.width,
        height: stage.height - spec.horizonY,
        fill: spec.floor,
      },
    ];
  }

  // horizon
  const shapes: SceneShape[] = [
    {
      kind: 'rect',
      role: 'sky',
      x: 0,
      y: 0,
      width: stage.width,
      height: spec.horizonY,
      fill: spec.sky,
    },
    {
      kind: 'rect',
      role: 'ground',
      x: 0,
      y: spec.horizonY,
      width: stage.width,
      height: stage.height - spec.horizonY,
      fill: spec.ground,
    },
  ];

  if (spec.sun !== undefined) {
    shapes.push({
      kind: 'circle',
      role: 'sun',
      cx: spec.sun.x,
      cy: spec.sun.y,
      r: spec.sun.r,
      fill: spec.sun.colour,
    });
  }

  return shapes;
}
