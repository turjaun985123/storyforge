/**
 * storyforge / character-builder — props: shared data-model types.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-PROPS.md, "Prop model" and "Scene model". These
 * types are the contract shared by both render backends (Three.js preview
 * and wgpu/Rust final): TS and Rust place the SAME PropPlacement data
 * with the SAME registry geometry, never separate models. Props are the
 * furniture and nature a scene is dressed with — houses, trees, tables —
 * drawn as simple flat 2D shapes around the stickman cast.
 *
 * Charter: props are flat, readable silhouettes built from a handful of
 * rectangles, circles and polygons. No textures, no gradients, no 3D
 * modelling.
 *
 * LOCAL-BOX LAW: every prop kind is authored in a local box with its
 * origin at the prop's BOTTOM-CENTRE (its ground contact point):
 *   x in [-50, 50]  (PROP_BOX_HALF_WIDTH = 50 to each side)
 *   y in [0, 100]   (PROP_BOX_HEIGHT = 100, pointing UP)
 * A kind's primitives (see registry.ts) live entirely inside this box,
 * so every kind shares one placement law whatever its real proportions:
 * a lamp and a house are both "100 tall" in local space, and the
 * placement's scale decides how big each one stands on stage.
 *
 * PLACEMENT LAW: a PropPlacement anchors the local origin at the stage
 * point (x, y) — the prop's ground contact point, normally on the
 * scene's ground line. Stage space is +y DOWN (see scene/types.ts), so
 * a local point (lx, ly) lands at
 *   (x + lx * scale, y - ly * scale)
 * with scale defaulting to 1 (PROP_SCALE_DEFAULT, range
 * PROP_SCALE_MIN..PROP_SCALE_MAX). place.ts applies this transform.
 *
 * DRAW-ORDER LAW: layer 'back' props draw after the background and
 * before the cast; layer 'front' props draw after the cast (SPEC-PROPS,
 * "Scene model"). Within a layer, authored order is draw order.
 */

/** A point in rig units, in PROP LOCAL space unless stated otherwise. */
export interface PropPoint {
  x: number;
  y: number;
}

/**
 * A rectangle primitive, in prop local space. (x, y) is the BOTTOM-LEFT
 * corner (y up, like every local coordinate); w and h are positive
 * extents. The placed form in stage space is a top-left rect — see
 * place.ts for the conversion.
 */
export interface PropRect {
  type: 'rect';
  /** Bottom-left corner x, local units. */
  x: number;
  /** Bottom-left corner y, local units (up). */
  y: number;
  /** Width in local units, > 0. */
  w: number;
  /** Height in local units, > 0. */
  h: number;
  /** Hex colour, e.g. '#8B5A2B'. */
  color: string;
}

/** A circle primitive, in prop local space: centre (cx, cy), y up. */
export interface PropCircle {
  type: 'circle';
  /** Centre x, local units. */
  cx: number;
  /** Centre y, local units (up). */
  cy: number;
  /** Radius in local units, > 0. */
  r: number;
  /** Hex colour, e.g. '#2F9E44'. */
  color: string;
}

/**
 * A polygon primitive, in prop local space: a closed outline through
 * `points` in order (each an [x, y] pair, y up), filled with `color`.
 * The outline closes back to the first point; authors do not repeat it.
 */
export interface PropPoly {
  type: 'poly';
  /** Outline vertices as [x, y] pairs, local units, in drawing order. */
  points: Array<[number, number]>;
  /** Hex colour, e.g. '#95A5A6'. */
  color: string;
}

/** One flat shape of a prop kind, in prop local space. */
export type PropPrimitive = PropRect | PropCircle | PropPoly;

/**
 * The prop kinds in the registry (SPEC-PROPS.md, "Prop model"). Every
 * kind is a simple readable flat shape; the concrete primitive lists
 * live in registry.ts and are identical in the Rust mirror.
 */
export type PropKind =
  | 'tree'
  | 'house'
  | 'rock'
  | 'bush'
  | 'table'
  | 'chair'
  | 'lamp'
  | 'box'
  | 'fence'
  | 'kite'
  | 'ball'
  | 'book'
  | 'flower'
  | 'umbrella'
  | 'watering-can'
  | 'window'
  | 'door'
  | 'rug';

/** Half-width of the prop local box: local x spans [-50, 50]. */
export const PROP_BOX_HALF_WIDTH = 50;

/** Height of the prop local box: local y spans [0, 100], pointing up. */
export const PROP_BOX_HEIGHT = 100;

/** Which side of the cast a prop draws on (SPEC-PROPS draw-order law). */
export type PropLayer = 'back' | 'front';

/** The layer a placement gets when none is authored: behind the cast. */
export const DEFAULT_PROP_LAYER: PropLayer = 'back';

/** Scale of a placement that authors no scale. */
export const PROP_SCALE_DEFAULT = 1;

/** Smallest legal placement scale (SPEC-PROPS, "Prop model"). */
export const PROP_SCALE_MIN = 0.25;

/** Largest legal placement scale (SPEC-PROPS, "Prop model"). */
export const PROP_SCALE_MAX = 4;

/**
 * One prop placed on a stage — the shared data model. (x, y) is the
 * prop's ground contact point in STAGE space (see scene/types.ts):
 * the local box's bottom-centre lands exactly there.
 */
export interface PropPlacement {
  /** Unique within the scene's props (props have their own namespace, separate from cast member ids). */
  id: string;
  /** Registry kind, e.g. 'tree'. */
  kind: PropKind;
  /** Stage x of the ground contact point, rig units. */
  x: number;
  /** Stage y of the ground contact point, rig units (normally the scene's ground line). */
  y: number;
  /** Placement scale, default PROP_SCALE_DEFAULT (1), range PROP_SCALE_MIN..PROP_SCALE_MAX. */
  scale?: number;
  /** Draw layer: 'back' (default) behind the cast, 'front' in front of it. */
  layer: PropLayer;
}

/**
 * The effective scale of a placement: the authored `scale`, or
 * PROP_SCALE_DEFAULT when absent. Placement consumers use this and
 * never re-check for undefined.
 */
export function propScale(placement: Pick<PropPlacement, 'scale'>): number {
  return placement.scale ?? PROP_SCALE_DEFAULT;
}
