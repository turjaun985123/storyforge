// mouthBrows.ts — storyforge / character-builder
// UNVERIFIED — CI pending
//
// Mouth and brow styles for the head part, as pure functions returning
// drawing primitives (paths / arcs / lines) in head-relative coordinates.
//
// Coordinate law (SPEC-HEAD.md): head centre = (0, 0), +x right, +y DOWN
// (screen space), units = rig units. FaceSpec positions are radius
// fractions (-1..1) relative to the head centre; this module multiplies
// them by the head radius to produce rig-unit primitives.
//
// Angles on arc primitives are radians in screen space: 0 = +x direction,
// positive angles rotate towards +y (down). So the bottom half of a
// circle is 0..PI and the top half is PI..2*PI.
//
// No imports beyond ../types. No renderer code here: Three.js (preview)
// and wgpu/Rust (final) both consume these same primitives — that is the
// parity contract.

import type { BrowStyleId, FaceSpec, MouthStyleId } from '../types';

// ---------------------------------------------------------------------------
// Drawing primitives
// ---------------------------------------------------------------------------

export interface Point {
  x: number;
  y: number;
}

/** Straight segment between two points. */
export interface LinePrimitive {
  kind: 'line';
  from: Point;
  to: Point;
}

/**
 * Elliptical arc. Centre (cx, cy), radii (rx, ry), swept from startAngle
 * to endAngle (radians, screen space, see header). `filled` asks the
 * renderer to close the arc through its centre and fill it (open mouths,
 * grins); unfilled arcs are stroked curves.
 */
export interface ArcPrimitive {
  kind: 'arc';
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  startAngle: number;
  endAngle: number;
  filled: boolean;
}

/** Polyline through `points`; `closed` joins the last point to the first. */
export interface PathPrimitive {
  kind: 'path';
  points: Point[];
  closed: boolean;
  filled: boolean;
}

export type DrawPrimitive = LinePrimitive | ArcPrimitive | PathPrimitive;

// ---------------------------------------------------------------------------
// Style registries
// ---------------------------------------------------------------------------
//
// Batch 28 sweep note: MOUTH_STYLES / BROW_STYLES below are the
// CANONICAL runtime id lists for this module and must stay
// hand-kept copies of the MouthStyleId / BrowStyleId unions —
// mouth and brow dispatch in this module is by `switch` on the
// style id, so (unlike eyes.ts, whose EYE_STYLE_IDS derives from
// its EYE_STYLE_FNS dispatch record) there is no record here for
// the lists to derive from. A new style means: extend the union,
// the switch, and the matching list below, together.

export const MOUTH_STYLES: readonly MouthStyleId[] = [
  'smile',
  'flat',
  'open-o',
  'grin',
  'sad',
  'smirk',
];

export const BROW_STYLES: readonly BrowStyleId[] = [
  'none',
  'neutral',
  'raised',
  'worried',
  'angry',
];

// ---------------------------------------------------------------------------
// Helpers (pure, local)
// ---------------------------------------------------------------------------

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Sample a quadratic Bezier curve into `segments` points (inclusive ends). */
function sampleQuadratic(
  p0: Point,
  p1: Point,
  p2: Point,
  segments: number,
): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const u = 1 - t;
    points.push({
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    });
  }
  return points;
}

// ---------------------------------------------------------------------------
// Mouth
//
// FaceSpec.mouth:
//   style    — one of MOUTH_STYLES
//   openness — 0..1, how open the mouth is (mainly 'open-o' / 'grin';
//              also deepens 'smile' / 'sad' slightly)
//   width    — radius fraction: total mouth width = width * radius
//   y        — radius fraction: mouth centre y = y * radius
// ---------------------------------------------------------------------------

export type MouthSpec = FaceSpec['mouth'];

export function mouthPrimitives(
  mouth: MouthSpec,
  radius: number,
): DrawPrimitive[] {
  const openness = clamp(mouth.openness, 0, 1);
  const halfWidth = (clamp(mouth.width, 0, 1.6) * radius) / 2;
  const cy = mouth.y * radius;

  switch (mouth.style) {
    case 'smile':
      return smileMouth(halfWidth, cy, openness);
    case 'flat':
      return flatMouth(halfWidth, cy);
    case 'open-o':
      return openOMouth(halfWidth, cy, openness);
    case 'grin':
      return grinMouth(halfWidth, cy, openness);
    case 'sad':
      return sadMouth(halfWidth, cy, openness);
    case 'smirk':
      return smirkMouth(halfWidth, cy, openness);
  }
}

/** Upward-curving open smile: bottom-half elliptical arc, stroked. */
export function smileMouth(
  halfWidth: number,
  cy: number,
  openness: number,
): DrawPrimitive[] {
  const depth = halfWidth * (0.45 + 0.35 * openness);
  return [
    {
      kind: 'arc',
      cx: 0,
      cy: cy - depth / 2,
      rx: halfWidth,
      ry: depth,
      startAngle: 0.15 * Math.PI,
      endAngle: 0.85 * Math.PI,
      filled: false,
    },
  ];
}

/** Neutral straight mouth: a single horizontal line. */
export function flatMouth(halfWidth: number, cy: number): DrawPrimitive[] {
  return [
    {
      kind: 'line',
      from: { x: -halfWidth, y: cy },
      to: { x: halfWidth, y: cy },
    },
  ];
}

/**
 * Round open mouth ("o"): a filled ellipse centred on the mouth point.
 * Width stays modest even at full width param — an "o" is taller than
 * wide; openness drives its height (and slightly its width).
 */
export function openOMouth(
  halfWidth: number,
  cy: number,
  openness: number,
): DrawPrimitive[] {
  const rx = halfWidth * (0.35 + 0.3 * openness);
  const ry = rx * (0.7 + 0.9 * openness) + 1;
  return [
    {
      kind: 'arc',
      cx: 0,
      cy,
      rx,
      ry,
      startAngle: 0,
      endAngle: 2 * Math.PI,
      filled: true,
    },
  ];
}

/**
 * Wide toothy grin: a closed filled shape — flat top chord, deep bottom
 * arc — plus two short vertical tooth-separator lines inside it.
 */
export function grinMouth(
  halfWidth: number,
  cy: number,
  openness: number,
): DrawPrimitive[] {
  const depth = halfWidth * (0.55 + 0.45 * openness);
  const topY = cy - depth * 0.35;
  const segments = 16;

  const points: Point[] = [{ x: -halfWidth, y: topY }];
  for (let i = 1; i < segments; i++) {
    const a = (i / segments) * Math.PI; // 0..PI = bottom half (+y down)
    points.push({
      x: halfWidth * Math.cos(a),
      y: topY + depth * Math.sin(a),
    });
  }
  points.push({ x: halfWidth, y: topY });

  const bottomAt = (x: number): number =>
    topY + depth * Math.sqrt(Math.max(0, 1 - (x / halfWidth) * (x / halfWidth)));

  const tooth = (x: number): LinePrimitive => ({
    kind: 'line',
    from: { x, y: topY },
    to: { x, y: bottomAt(x) },
  });

  return [
    { kind: 'path', points, closed: true, filled: true },
    tooth(-halfWidth / 3),
    tooth(halfWidth / 3),
  ];
}

/** Downward-curving frown: top-half elliptical arc, stroked. */
export function sadMouth(
  halfWidth: number,
  cy: number,
  openness: number,
): DrawPrimitive[] {
  const depth = halfWidth * (0.4 + 0.3 * openness);
  return [
    {
      kind: 'arc',
      cx: 0,
      cy: cy + depth / 2,
      rx: halfWidth,
      ry: depth,
      startAngle: 1.15 * Math.PI,
      endAngle: 1.85 * Math.PI,
      filled: false,
    },
  ];
}

/**
 * Asymmetric smirk: a shallow curve pulled up at the character's right
 * end (+x), finished with a short upward tick at that corner. Sampled as
 * a quadratic-Bezier path — no arc fits the asymmetry.
 */
export function smirkMouth(
  halfWidth: number,
  cy: number,
  openness: number,
): DrawPrimitive[] {
  const lift = halfWidth * (0.25 + 0.2 * openness);
  const start: Point = { x: -halfWidth, y: cy + lift * 0.3 };
  const end: Point = { x: halfWidth, y: cy - lift };
  const control: Point = { x: halfWidth * 0.1, y: cy + lift * 0.55 };
  const curve = sampleQuadratic(start, control, end, 12);
  const tick: LinePrimitive = {
    kind: 'line',
    from: end,
    to: { x: end.x + halfWidth * 0.18, y: end.y - lift * 0.45 },
  };
  return [{ kind: 'path', points: curve, closed: false, filled: false }, tick];
}

// ---------------------------------------------------------------------------
// Brows
//
// FaceSpec.brows:
//   style — one of BROW_STYLES
//   raise — -1..1: positive lifts both brows (-y), negative lowers them;
//           applied on top of each style's own baseline offset
//   y     — radius fraction: brow baseline y = y * radius
//
// FaceSpec.eyes.spacing is the centre-to-centre eye distance as a radius
// fraction, so each eye (and its brow) sits at x = ±(spacing / 2) * radius.
// Brow length defaults to 0.34 * radius, centred over its eye.
// ---------------------------------------------------------------------------

export type BrowSpec = FaceSpec['brows'];
export type EyeSpec = FaceSpec['eyes'];

const BROW_LENGTH_FRACTION = 0.34; // of radius
const RAISE_TRAVEL_FRACTION = 0.1; // of radius, at |raise| = 1

export function browPrimitives(
  brows: BrowSpec,
  eyes: EyeSpec,
  radius: number,
): DrawPrimitive[] {
  return [
    ...browPrimitivesForSide(brows, eyes, radius, -1),
    ...browPrimitivesForSide(brows, eyes, radius, 1),
  ];
}

/**
 * Primitives for ONE brow (-1 = character's left, +1 = right, matching
 * the EyeSide convention in face/eyes.ts). Added for SPEC-FACES
 * (Batch 17): the render list emits one entry per brow, so consumers
 * need the sides separately; `browPrimitives` above is exactly this
 * function applied to both sides, left first. Brow style 'none'
 * yields [] for either side.
 */
export function browPrimitivesForSide(
  brows: BrowSpec,
  eyes: EyeSpec,
  radius: number,
  side: -1 | 1,
): DrawPrimitive[] {
  if (brows.style === 'none') {
    return [];
  }

  const eyeX = (clamp(eyes.spacing, 0, 2) * radius) / 2;
  const halfLen = (BROW_LENGTH_FRACTION * radius) / 2;
  const lift = -clamp(brows.raise, -1, 1) * RAISE_TRAVEL_FRACTION * radius;
  const baseY = brows.y * radius + lift;

  return oneBrow(brows.style, side * eyeX, halfLen, baseY, radius);
}

/**
 * One brow centred at cx. Slant sign convention: for the left brow the
 * "inner" end is its +x end; for the right brow it is its -x end. Worried
 * raises the inner ends, angry lowers them.
 */
function oneBrow(
  style: BrowStyleId,
  cx: number,
  halfLen: number,
  baseY: number,
  radius: number,
): DrawPrimitive[] {
  const innerSign = cx < 0 ? 1 : -1; // direction from brow centre to nose
  const inner: Point = { x: cx + innerSign * halfLen, y: baseY };
  const outer: Point = { x: cx - innerSign * halfLen, y: baseY };
  const slant = radius * 0.09;
  const arch = radius * 0.045;

  switch (style) {
    case 'none':
      return [];
    case 'neutral':
      return [{ kind: 'line', from: outer, to: inner }];
    case 'raised': {
      // Lifted, gently arched: shallow arc bulging up (-y).
      const mid: Point = { x: cx, y: baseY - arch * 2 };
      const points = sampleQuadratic(
        { x: outer.x, y: outer.y - arch },
        mid,
        { x: inner.x, y: inner.y - arch },
        8,
      );
      return [{ kind: 'path', points, closed: false, filled: false }];
    }
    case 'worried':
      // Inner end up, outer end down — the classic /\ worry slant.
      return [
        {
          kind: 'line',
          from: { x: outer.x, y: outer.y + slant * 0.6 },
          to: { x: inner.x, y: inner.y - slant },
        },
      ];
    case 'angry':
      // Inner end down, outer end up — the classic \/ angry slant.
      return [
        {
          kind: 'line',
          from: { x: outer.x, y: outer.y - slant * 0.6 },
          to: { x: inner.x, y: inner.y + slant },
        },
      ];
  }
}

// ---------------------------------------------------------------------------
// Combined convenience
// ---------------------------------------------------------------------------

/** All mouth + brow primitives for a face, in drawing order (brows last). */
export function mouthAndBrowPrimitives(
  face: FaceSpec,
  radius: number,
): DrawPrimitive[] {
  return [
    ...mouthPrimitives(face.mouth, radius),
    ...browPrimitives(face.brows, face.eyes, radius),
  ];
}
