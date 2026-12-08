/**
 * storyforge / character-builder — props: prop-kind registry.
 *
 * UNVERIFIED — CI pending.
 *
 * Maps every PropKind to its descriptor: the kind's concrete primitive
 * list in the prop local box (SPEC-PROPS.md, "Prop model"; the box law
 * lives in types.ts). This data is the parity surface of the whole prop
 * system: the Rust mirror registry holds the IDENTICAL lists, and the
 * props-golden.json fixture is a dump of this registry compared
 * canonically across both backends. Change a number here and the Rust
 * registry and the fixture must change in the same commit.
 *
 * Shapes are deliberately simple — a few flat-coloured rectangles,
 * circles and polygons per kind, readable at a glance next to a
 * stickman. Primitives draw in list order (later = on top). All
 * coordinates are effective values, authored directly in local units;
 * nothing is derived or re-scaled at lookup time.
 */

import type { PropKind, PropPrimitive } from './types';

/** One registry entry: identity and geometry for a prop kind. */
export interface PropKindDescriptor {
  id: PropKind;
  /** Short human-readable name, e.g. 'Tree'. */
  label: string;
  /** One-line description of the shape and its typical use. */
  description: string;
  /** The kind's shapes in the local box, in draw order (later = on top). */
  primitives: PropPrimitive[];
}

/**
 * The registry, keyed by kind. Primitive counts per kind:
 * tree 3, house 3, rock 1, bush 3, table 3, chair 4, lamp 2, box 2,
 * fence 5 — 26 primitives in total.
 */
export const PROP_REGISTRY: Record<PropKind, PropKindDescriptor> = {
  /**
   * Tree: a brown trunk (rect, x -6..6, y 0..45) under two overlapping
   * green foliage circles (r 24 low-left, r 28 high-right), canopy
   * spanning roughly x -40..42, y 38..100.
   */
  tree: {
    id: 'tree',
    label: 'Tree',
    description: 'Trunk with a two-circle leafy canopy; garden and street scenes.',
    primitives: [
      { type: 'rect', x: -6, y: 0, w: 12, h: 45, color: '#8B5A2B' },
      { type: 'circle', cx: -16, cy: 62, r: 24, color: '#2F9E44' },
      { type: 'circle', cx: 14, cy: 74, r: 28, color: '#37B24D' },
    ],
  },

  /**
   * House: a cream body (rect, x -38..38, y 0..52), a red gable roof
   * (poly across the top, apex at y 84) and a brown door (rect centred,
   * y 0..30).
   */
  house: {
    id: 'house',
    label: 'House',
    description: 'Walled body with a gable roof and a front door; home exteriors.',
    primitives: [
      { type: 'rect', x: -38, y: 0, w: 76, h: 52, color: '#F2E3C6' },
      {
        type: 'poly',
        points: [
          [-46, 52],
          [46, 52],
          [0, 84],
        ],
        color: '#C0392B',
      },
      { type: 'rect', x: -9, y: 0, w: 18, h: 30, color: '#7B4B2A' },
    ],
  },

  /**
   * Rock: a single grey polygon, a low jagged boulder silhouette
   * sitting on the ground line (y 0..34).
   */
  rock: {
    id: 'rock',
    label: 'Rock',
    description: 'A single low boulder; paths, gardens and wild ground.',
    primitives: [
      {
        type: 'poly',
        points: [
          [-40, 0],
          [-30, 22],
          [-8, 34],
          [18, 28],
          [38, 10],
          [42, 0],
        ],
        color: '#95A5A6',
      },
    ],
  },

  /**
   * Bush: three overlapping green circles (r 16, 20, 16) forming a low
   * shrub mound (y 0..42).
   */
  bush: {
    id: 'bush',
    label: 'Bush',
    description: 'A low three-circle shrub; gardens and house fronts.',
    primitives: [
      { type: 'circle', cx: -20, cy: 14, r: 16, color: '#2F9E44' },
      { type: 'circle', cx: 0, cy: 22, r: 20, color: '#37B24D' },
      { type: 'circle', cx: 20, cy: 14, r: 16, color: '#2F9E44' },
    ],
  },

  /**
   * Table: a wooden top slab (rect, x -45..45, y 52..60) on two legs
   * (rects at the ends, y 0..52). Tabletop height 60 local units.
   */
  table: {
    id: 'table',
    label: 'Table',
    description: 'A slab top on two legs; rooms, markets and tea stalls.',
    primitives: [
      { type: 'rect', x: -38, y: 0, w: 7, h: 52, color: '#9C6B43' },
      { type: 'rect', x: 31, y: 0, w: 7, h: 52, color: '#9C6B43' },
      { type: 'rect', x: -45, y: 52, w: 90, h: 8, color: '#B07D4F' },
    ],
  },

  /**
   * Chair: a side-view chair facing right — backrest post (rect,
   * x -24..-18, y 34..78), seat slab (rect, x -24..22, y 28..34) and
   * two legs (rects, y 0..28).
   */
  chair: {
    id: 'chair',
    label: 'Chair',
    description: 'A side-view chair with backrest and seat; rooms and verandas.',
    primitives: [
      { type: 'rect', x: -22, y: 0, w: 6, h: 28, color: '#8A5A2B' },
      { type: 'rect', x: 14, y: 0, w: 6, h: 28, color: '#8A5A2B' },
      { type: 'rect', x: -24, y: 28, w: 46, h: 6, color: '#A9713F' },
      { type: 'rect', x: -24, y: 34, w: 6, h: 44, color: '#8A5A2B' },
    ],
  },

  /**
   * Lamp: a slim grey pole (rect, x -3..3, y 0..78) topped with a warm
   * yellow head (circle, r 11 at y 86).
   */
  lamp: {
    id: 'lamp',
    label: 'Lamp',
    description: 'A pole lamp with a glowing head; streets and evening scenes.',
    primitives: [
      { type: 'rect', x: -3, y: 0, w: 6, h: 78, color: '#5D6D7E' },
      { type: 'circle', cx: 0, cy: 86, r: 11, color: '#F9E04B' },
    ],
  },

  /**
   * Box: a cardboard body (rect, x -30..30, y 0..38) with a slightly
   * wider lid strip on top (rect, y 38..45).
   */
  box: {
    id: 'box',
    label: 'Box',
    description: 'A lidded cardboard box; deliveries, storage and moving day.',
    primitives: [
      { type: 'rect', x: -30, y: 0, w: 60, h: 38, color: '#C68B4E' },
      { type: 'rect', x: -32, y: 38, w: 64, h: 7, color: '#A9713F' },
    ],
  },

  /**
   * Fence: three vertical posts (rects, w 8, y 0..46) joined by two
   * horizontal rails (rects spanning x -46..46 at y 12..18 and
   * y 30..36). Rails are listed first so the posts draw over them.
   */
  fence: {
    id: 'fence',
    label: 'Fence',
    description: 'Three posts and two rails; yards, fields and boundaries.',
    primitives: [
      { type: 'rect', x: -46, y: 30, w: 92, h: 6, color: '#C09A63' },
      { type: 'rect', x: -46, y: 12, w: 92, h: 6, color: '#C09A63' },
      { type: 'rect', x: -42, y: 0, w: 8, h: 46, color: '#B08954' },
      { type: 'rect', x: -4, y: 0, w: 8, h: 46, color: '#B08954' },
      { type: 'rect', x: 34, y: 0, w: 8, h: 46, color: '#B08954' },
    ],
  },
};

/** Every prop kind id, in registry (spec) order. */
export const PROP_KIND_IDS: PropKind[] = [
  'tree',
  'house',
  'rock',
  'bush',
  'table',
  'chair',
  'lamp',
  'box',
  'fence',
];

/** True when `value` names a kind in the registry. */
export function isPropKind(value: string): value is PropKind {
  return (PROP_KIND_IDS as string[]).includes(value);
}

/**
 * The descriptor for a kind. Throws on an unknown kind — callers that
 * accept outside input validate with isPropKind first (scene validation
 * owns that check; see SPEC-PROPS, "Scene model").
 */
export function getPropKind(kind: PropKind): PropKindDescriptor {
  return PROP_REGISTRY[kind];
}

/** The primitive list for a kind, in draw order. */
export function getPropPrimitives(kind: PropKind): PropPrimitive[] {
  return PROP_REGISTRY[kind].primitives;
}
