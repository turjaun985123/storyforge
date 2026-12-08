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
 * fence 5, kite 4, ball 2, book 2, flower 7, umbrella 3,
 * watering-can 4, window 5, door 3, rug 2 — 58 primitives in total.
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

  /**
   * Kite: a bright red diamond (poly, apex at y 100, side points at
   * y 62, bottom point at y 14) with a darker segmented tail — three
   * small triangles stacked down the centre line from y 14 to y 2.
   * The prop is the kite resting/displayed at its ground anchor, not
   * one in flight (SPEC-PROPS-PLUS §1).
   */
  kite: {
    id: 'kite',
    label: 'Kite',
    description: 'A red diamond kite with a segmented tail, resting at its anchor; parks and open fields.',
    primitives: [
      {
        type: 'poly',
        points: [
          [0, 100],
          [38, 62],
          [0, 14],
          [-38, 62],
        ],
        color: '#E03131',
      },
      {
        type: 'poly',
        points: [
          [0, 14],
          [-8, 10],
          [8, 10],
        ],
        color: '#9B2226',
      },
      {
        type: 'poly',
        points: [
          [0, 10],
          [-8, 6],
          [8, 6],
        ],
        color: '#9B2226',
      },
      {
        type: 'poly',
        points: [
          [0, 6],
          [-8, 2],
          [8, 2],
        ],
        color: '#9B2226',
      },
    ],
  },

  /**
   * Ball: a blue circle (centre y 22, r 22, resting on the ground
   * line) crossed by one white horizontal stripe (poly band y 16..28,
   * its ends cut to the circle's chord at those heights).
   */
  ball: {
    id: 'ball',
    label: 'Ball',
    description: 'A round play ball with a white stripe; parks, schools and play scenes.',
    primitives: [
      { type: 'circle', cx: 0, cy: 22, r: 22, color: '#1971C2' },
      {
        type: 'poly',
        points: [
          [-21, 16],
          [21, 16],
          [21, 28],
          [-21, 28],
        ],
        color: '#F8F9FA',
      },
    ],
  },

  /**
   * Book: a standing book seen from the front — a purple cover (rect,
   * x -26..26, y 0..64) with the cream page block inset on top of it
   * (rect, x -21..21, y 5..59), leaving a cover border all round.
   */
  book: {
    id: 'book',
    label: 'Book',
    description: 'A standing hardcover book with a visible page block; schools, rooms and reading scenes.',
    primitives: [
      { type: 'rect', x: -26, y: 0, w: 52, h: 64, color: '#6741D9' },
      { type: 'rect', x: -21, y: 5, w: 42, h: 54, color: '#FFF4E6' },
    ],
  },

  /**
   * Flower: a green stem (rect, x -2..2, y 0..62) topped with five
   * pink petal circles (r 9) ringed around a yellow centre (circle,
   * r 7 at y 78); the ring spans roughly x -19.5..19.5, y 60..98.
   */
  flower: {
    id: 'flower',
    label: 'Flower',
    description: 'A single five-petal flower on a stem; gardens, pots and gifts.',
    primitives: [
      { type: 'rect', x: -2, y: 0, w: 4, h: 62, color: '#2F9E44' },
      { type: 'circle', cx: 0, cy: 89, r: 9, color: '#E64980' },
      { type: 'circle', cx: 10.5, cy: 81.5, r: 9, color: '#E64980' },
      { type: 'circle', cx: 6.5, cy: 69, r: 9, color: '#E64980' },
      { type: 'circle', cx: -6.5, cy: 69, r: 9, color: '#E64980' },
      { type: 'circle', cx: -10.5, cy: 81.5, r: 9, color: '#E64980' },
      { type: 'circle', cx: 0, cy: 78, r: 7, color: '#FFD43B' },
    ],
  },

  /**
   * Umbrella: a red half-disc canopy (poly, 13 arc points, r 44
   * centred at y 56, apex at y 100, chord across y 56) over a grey
   * shaft (rect, x -2..2, y 14..58) ending in a J-shaped hook handle
   * (poly, y 2..16, bowl curving right to x 10).
   */
  umbrella: {
    id: 'umbrella',
    label: 'Umbrella',
    description: 'An open umbrella with a hook handle; rain, sun and street scenes.',
    primitives: [
      {
        type: 'poly',
        points: [
          [-44, 56],
          [-42.5, 67.4],
          [-38.1, 78],
          [-31.1, 87.1],
          [-22, 94.1],
          [-11.4, 98.5],
          [0, 100],
          [11.4, 98.5],
          [22, 94.1],
          [31.1, 87.1],
          [38.1, 78],
          [42.5, 67.4],
          [44, 56],
        ],
        color: '#E03131',
      },
      { type: 'rect', x: -2, y: 14, w: 4, h: 44, color: '#5D6D7E' },
      {
        type: 'poly',
        points: [
          [-2, 16],
          [2, 16],
          [2, 8],
          [4, 5.5],
          [6.5, 8],
          [6.5, 13],
          [10, 13],
          [10, 8],
          [7, 3.5],
          [4, 2],
          [1, 3.5],
          [-2, 8],
        ],
        color: '#5D6D7E',
      },
    ],
  },

  /**
   * Watering can: a blue body (rect, x -22..18, y 0..40) with an
   * arched handle over the top (poly band, apex at y 58), a tapered
   * spout angling down-left (poly, body side y 24..34 out to
   * x -42, y 6..16) and a darker rose head at its tip (rect,
   * x -47..-33, y 1..7).
   */
  'watering-can': {
    id: 'watering-can',
    label: 'Watering Can',
    description: 'A spouted watering can with an arched handle; gardens and planting scenes.',
    primitives: [
      {
        type: 'poly',
        points: [
          [-16, 40],
          [-16, 50],
          [-9, 58],
          [5, 58],
          [12, 50],
          [12, 40],
          [6, 40],
          [6, 47],
          [2, 52],
          [-4, 52],
          [-10, 47],
          [-10, 40],
        ],
        color: '#5B8DB8',
      },
      { type: 'rect', x: -22, y: 0, w: 40, h: 40, color: '#5B8DB8' },
      {
        type: 'poly',
        points: [
          [-22, 34],
          [-42, 16],
          [-42, 6],
          [-34, 6],
          [-34, 12],
          [-14, 24],
        ],
        color: '#5B8DB8',
      },
      { type: 'rect', x: -47, y: 1, w: 14, h: 6, color: '#3D6A8F' },
    ],
  },

  /**
   * Window: a brown frame (rect, x -34..34, y 18..96) holding two
   * light-blue panes inset by 6 on every side (rects, x -28..-3 and
   * x 3..28, y 24..90), crossed by a vertical muntin bar (rect,
   * x -3..3, y 18..96) and a horizontal muntin bar (rect,
   * x -34..34, y 54..60), both in the frame colour and drawn over
   * the panes.
   */
  window: {
    id: 'window',
    label: 'Window',
    description: 'A framed window with two glass panes and cross muntins; room walls and house fronts.',
    primitives: [
      { type: 'rect', x: -34, y: 18, w: 68, h: 78, color: '#8A5A2B' },
      { type: 'rect', x: -28, y: 24, w: 25, h: 66, color: '#BFE7FF' },
      { type: 'rect', x: 3, y: 24, w: 25, h: 66, color: '#BFE7FF' },
      { type: 'rect', x: -3, y: 18, w: 6, h: 78, color: '#8A5A2B' },
      { type: 'rect', x: -34, y: 54, w: 68, h: 6, color: '#8A5A2B' },
    ],
  },

  /**
   * Door: a sienna slab (rect, x -26..26, y 0..92) with a darker
   * inset panel (rect, x -18..18, y 12..80) and a small brass knob
   * (circle, r 3.5 at (17, 46)) drawn on top at the panel's right
   * edge.
   */
  door: {
    id: 'door',
    label: 'Door',
    description: 'A panelled door with a brass knob; rooms and house fronts.',
    primitives: [
      { type: 'rect', x: -26, y: 0, w: 52, h: 92, color: '#A0522D' },
      { type: 'rect', x: -18, y: 12, w: 36, h: 68, color: '#7C3A1D' },
      { type: 'circle', cx: 17, cy: 46, r: 3.5, color: '#FFD43B' },
    ],
  },

  /**
   * Rug: a flat ellipse lying on the floor, drawn as a 16-point
   * polygon (rx 46, ry 9, centred at (0, 9), so it spans y 0..18),
   * with a second two-tone inner polygon scaled 0.62 about the same
   * centre (rx 28.52, ry 5.58, spanning y 3.42..14.58).
   */
  rug: {
    id: 'rug',
    label: 'Rug',
    description: 'A flat two-tone oval rug; room floors.',
    primitives: [
      {
        type: 'poly',
        points: [
          [46, 9],
          [42.5, 12.44],
          [32.53, 15.36],
          [17.6, 17.31],
          [0, 18],
          [-17.6, 17.31],
          [-32.53, 15.36],
          [-42.5, 12.44],
          [-46, 9],
          [-42.5, 5.56],
          [-32.53, 2.64],
          [-17.6, 0.69],
          [0, 0],
          [17.6, 0.69],
          [32.53, 2.64],
          [42.5, 5.56],
        ],
        color: '#A93226',
      },
      {
        type: 'poly',
        points: [
          [28.52, 9],
          [26.35, 11.14],
          [20.17, 12.95],
          [10.91, 14.16],
          [0, 14.58],
          [-10.91, 14.16],
          [-20.17, 12.95],
          [-26.35, 11.14],
          [-28.52, 9],
          [-26.35, 6.86],
          [-20.17, 5.05],
          [-10.91, 3.84],
          [0, 3.42],
          [10.91, 3.84],
          [20.17, 5.05],
          [26.35, 6.86],
        ],
        color: '#F0D9A8',
      },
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
  'kite',
  'ball',
  'book',
  'flower',
  'umbrella',
  'watering-can',
  'window',
  'door',
  'rug',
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
