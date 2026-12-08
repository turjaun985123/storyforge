/**
 * storyforge / character-builder — props: placement (local → stage).
 *
 * UNVERIFIED — CI pending.
 *
 * Applies the SPEC-PROPS.md placement law: a PropPlacement anchors its
 * kind's local box (types.ts: origin at bottom-centre, y UP) at the
 * stage point (x, y) with the placement's scale, producing primitives
 * in STAGE space (scene/types.ts: origin top-left, y DOWN) that the
 * renderers draw directly. The transform of a local point is
 *   (x + lx * scale, y - ly * scale)
 * — the minus is the y-flip between the two spaces.
 *
 * PLACED SHAPE LAW: placed primitives keep the registry's three shape
 * kinds, converted to stage conventions:
 *   - rect:   (x, y) becomes the TOP-LEFT corner (stage y is down, so
 *             the local rect's top edge — its bottom-left y + h — lands
 *             highest on stage); w and h stay positive extents, scaled.
 *   - circle: centre transforms as a point; radius scales.
 *   - poly:   every vertex transforms as a point, order preserved.
 * Colours pass through untouched. Numbers are raw transform results —
 * canonical rounding for fixture comparison is the comparator's job,
 * exactly as in the part batches.
 *
 * This module is pure geometry: no rendering, no Three.js import. The
 * dump helpers at the bottom produce the plain-data shape the
 * props-golden.json fixture pins (the transform proof): a placement
 * plus its placed primitives, with the effective scale resolved.
 */

import type { StagePoint } from '../scene/types';
import { getPropPrimitives } from './registry';
import { propScale } from './types';
import type {
  PropCircle,
  PropLayer,
  PropPlacement,
  PropPoly,
  PropPrimitive,
  PropRect,
} from './types';

/** A rectangle in STAGE space: (x, y) is the TOP-LEFT corner, y down. */
export interface StageRect {
  type: 'rect';
  /** Top-left corner x, stage units. */
  x: number;
  /** Top-left corner y, stage units (down). */
  y: number;
  /** Width in stage units, > 0. */
  w: number;
  /** Height in stage units, > 0. */
  h: number;
  /** Hex colour, passed through from the local primitive. */
  color: string;
}

/** A circle in STAGE space: centre (cx, cy), y down. */
export interface StageCircle {
  type: 'circle';
  /** Centre x, stage units. */
  cx: number;
  /** Centre y, stage units (down). */
  cy: number;
  /** Radius in stage units, > 0. */
  r: number;
  /** Hex colour, passed through from the local primitive. */
  color: string;
}

/** A polygon in STAGE space: vertices as [x, y] pairs, y down. */
export interface StagePoly {
  type: 'poly';
  /** Outline vertices as [x, y] pairs, stage units, order preserved from the local primitive. */
  points: Array<[number, number]>;
  /** Hex colour, passed through from the local primitive. */
  color: string;
}

/** One placed shape of a prop, in stage space. */
export type PlacedPropPrimitive = StageRect | StageCircle | StagePoly;

/**
 * The placement transform for one local point:
 * (x + lx * scale, y - ly * scale), with the placement's effective
 * scale. Exported for callers that need a prop's stage anchor points
 * (e.g. its top centre) without walking the primitives.
 */
export function placeLocalPoint(
  lx: number,
  ly: number,
  placement: Pick<PropPlacement, 'x' | 'y' | 'scale'>,
): StagePoint {
  const scale = propScale(placement);
  return {
    x: placement.x + lx * scale,
    y: placement.y - ly * scale,
  };
}

/** Place one local rect: bottom-left (y up) → top-left (y down). */
function placeRect(
  rect: PropRect,
  placement: Pick<PropPlacement, 'x' | 'y' | 'scale'>,
): StageRect {
  const scale = propScale(placement);
  const topLeft = placeLocalPoint(rect.x, rect.y + rect.h, placement);
  return {
    type: 'rect',
    x: topLeft.x,
    y: topLeft.y,
    w: rect.w * scale,
    h: rect.h * scale,
    color: rect.color,
  };
}

/** Place one local circle: centre as a point, radius scaled. */
function placeCircle(
  circle: PropCircle,
  placement: Pick<PropPlacement, 'x' | 'y' | 'scale'>,
): StageCircle {
  const scale = propScale(placement);
  const centre = placeLocalPoint(circle.cx, circle.cy, placement);
  return {
    type: 'circle',
    cx: centre.x,
    cy: centre.y,
    r: circle.r * scale,
    color: circle.color,
  };
}

/** Place one local polygon: every vertex as a point, order preserved. */
function placePoly(
  poly: PropPoly,
  placement: Pick<PropPlacement, 'x' | 'y' | 'scale'>,
): StagePoly {
  return {
    type: 'poly',
    points: poly.points.map(([lx, ly]): [number, number] => {
      const p = placeLocalPoint(lx, ly, placement);
      return [p.x, p.y];
    }),
    color: poly.color,
  };
}

/** Place a single local primitive under a placement. */
export function placePropPrimitive(
  primitive: PropPrimitive,
  placement: Pick<PropPlacement, 'x' | 'y' | 'scale'>,
): PlacedPropPrimitive {
  switch (primitive.type) {
    case 'rect':
      return placeRect(primitive, placement);
    case 'circle':
      return placeCircle(primitive, placement);
    case 'poly':
      return placePoly(primitive, placement);
  }
}

/** Place a list of local primitives under one placement, order preserved. */
export function placePropPrimitives(
  primitives: PropPrimitive[],
  placement: Pick<PropPlacement, 'x' | 'y' | 'scale'>,
): PlacedPropPrimitive[] {
  return primitives.map((primitive) => placePropPrimitive(primitive, placement));
}

/**
 * Place a whole placement: look up its kind's primitives in the
 * registry and transform them into stage space, in draw order.
 */
export function placeProp(placement: PropPlacement): PlacedPropPrimitive[] {
  return placePropPrimitives(getPropPrimitives(placement.kind), placement);
}

/**
 * The fixture/dump shape for one placement (SPEC-PROPS, "Fixture": the
 * placed primitive dump is the transform proof). `scale` is the
 * EFFECTIVE scale (propScale), so a dump fully determines the placed
 * geometry; `layer` is carried for draw-order checks.
 */
export interface PlacedPropDump {
  id: string;
  kind: PropPlacement['kind'];
  /** Stage x of the ground contact point. */
  x: number;
  /** Stage y of the ground contact point. */
  y: number;
  /** Effective scale (authored scale, or the default when absent). */
  scale: number;
  layer: PropLayer;
  /** The kind's primitives in stage space, in draw order. */
  primitives: PlacedPropPrimitive[];
}

/** Build the dump entry for one placement. */
export function dumpPlacedProp(placement: PropPlacement): PlacedPropDump {
  return {
    id: placement.id,
    kind: placement.kind,
    x: placement.x,
    y: placement.y,
    scale: propScale(placement),
    layer: placement.layer,
    primitives: placeProp(placement),
  };
}

/** Build dump entries for a scene's placements, authored order preserved. */
export function dumpPlacedProps(placements: PropPlacement[]): PlacedPropDump[] {
  return placements.map(dumpPlacedProp);
}
