// eyes.ts — storyforge / character-builder
// UNVERIFIED — CI pending
//
// Eye styles for stickman heads. Every style is a pure function from the
// authored eye parameters to a flat list of drawing primitives, so the
// Three.js (preview) and wgpu/Rust (final) backends render the SAME eyes
// from the SAME data — primitives are the parity surface, not pixels.
//
// Coordinate law (SPEC-HEAD.md): head centre = (0, 0), +x right, +y DOWN
// (screen space), units = rig units. Face positions are authored in
// HeadSpec as radius fractions (-1..1) and are scaled by `radius` here.
//
//   eyes.spacing : radius fraction, centre-x distance of each eye from
//                  the head centre line (left eye at -spacing, right at
//                  +spacing, times radius)
//   eyes.y       : radius fraction, centre-y of both eyes (times radius)
//   eyes.openness: 0..1, 0 = shut, 1 = fully open; each style interprets
//                  it in its own way (lid height, arc size, dot size)
//   eyes.gazeX/Y : -1..1, where the pupil / eye focus is looking; only
//                  styles with a visible pupil use it, the rest ignore it
//
// No imports beyond ../types. No renderer imports: a backend walks the
// returned primitives and strokes/fills them with the head outline style.

import type { EyeStyleId, FaceSpec } from '../types';

/** The authored eye parameters, exactly as nested inside FaceSpec. */
export type EyesSpec = FaceSpec['eyes'];

/** -1 = character's left eye (screen-left at rest), +1 = right eye. */
export type EyeSide = -1 | 1;

// ---------------------------------------------------------------------------
// Drawing primitives (head-relative, rig units)
// ---------------------------------------------------------------------------

/** Filled or outlined circle. Angles are not needed; see ArcPrimitive. */
export interface CirclePrimitive {
  kind: 'circle';
  cx: number;
  cy: number;
  r: number;
  /** true = filled disc (pupils, dot eyes); false = stroked outline. */
  filled: boolean;
}

/**
 * Circular arc. Angles are in radians, 0 = +x axis, positive angles turn
 * CLOCKWISE (because +y is down): PI/2 is straight down, PI is -x,
 * 3*PI/2 / -PI/2 is straight up.
 */
export interface ArcPrimitive {
  kind: 'arc';
  cx: number;
  cy: number;
  r: number;
  startAngle: number;
  endAngle: number;
  filled: false;
}

/** Straight segment (closed lids, tired lids). */
export interface LinePrimitive {
  kind: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  filled: false;
}

export type EyePrimitive = CirclePrimitive | ArcPrimitive | LinePrimitive;

// ---------------------------------------------------------------------------
// Helpers (internal)
// ---------------------------------------------------------------------------

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

/** Eye centre for one side, in rig units. */
function eyeCentre(eyes: EyesSpec, radius: number, side: EyeSide): { x: number; y: number } {
  const spacing = clamp(eyes.spacing, 0, 0.9);
  return {
    x: side * spacing * radius,
    y: clamp(eyes.y, -1, 1) * radius,
  };
}

/** Pupil offset from the eye centre for a gaze direction, in rig units. */
function gazeOffset(eyes: EyesSpec, maxOffset: number): { x: number; y: number } {
  return {
    x: clamp(eyes.gazeX, -1, 1) * maxOffset,
    y: clamp(eyes.gazeY, -1, 1) * maxOffset * 0.75,
  };
}

/** Horizontal closed-lid line through (cx, cy), half-width `half`. */
function closedLid(cx: number, cy: number, half: number): LinePrimitive {
  return { kind: 'line', x1: cx - half, y1: cy, x2: cx + half, y2: cy, filled: false };
}

const OPEN_EPSILON = 0.05;

// ---------------------------------------------------------------------------
// Eye styles — one pure function per style
// Signature: (eyes, radius, side) -> primitives for that ONE eye.
// ---------------------------------------------------------------------------

/**
 * 'dot' — the classic stickman eye: one small filled disc.
 * openness scales the dot (a nearly-shut dot shrinks to a lid line);
 * gaze shifts the dot slightly inside its socket.
 */
export function dotEye(eyes: EyesSpec, radius: number, side: EyeSide): EyePrimitive[] {
  const openness = clamp(eyes.openness, 0, 1);
  const { x, y } = eyeCentre(eyes, radius, side);
  if (openness <= OPEN_EPSILON) return [closedLid(x, y, radius * 0.09)];
  const r = radius * 0.05 * (0.45 + 0.55 * openness);
  const gaze = gazeOffset(eyes, radius * 0.03);
  return [{ kind: 'circle', cx: x + gaze.x, cy: y + gaze.y, r, filled: true }];
}

/**
 * 'round-open' — outlined round eye with a filled pupil.
 * openness scales the eye radius; the pupil follows gaze, clamped so it
 * always stays inside the outline.
 */
export function roundOpenEye(eyes: EyesSpec, radius: number, side: EyeSide): EyePrimitive[] {
  const openness = clamp(eyes.openness, 0, 1);
  const { x, y } = eyeCentre(eyes, radius, side);
  if (openness <= OPEN_EPSILON) return [closedLid(x, y, radius * 0.11)];
  const r = radius * 0.13 * (0.35 + 0.65 * openness);
  const pupilR = r * 0.42;
  const gaze = gazeOffset(eyes, Math.max(0, r - pupilR));
  return [
    { kind: 'circle', cx: x, cy: y, r, filled: false },
    { kind: 'circle', cx: x + gaze.x, cy: y + gaze.y, r: pupilR, filled: true },
  ];
}

/**
 * 'happy-arc' — upturned closed happy eye: an inverted-U arc (the upper
 * half of a circle in screen space). openness scales the arc; a nearly
 * shut happy eye flattens to a lid line. Gaze is ignored: the eye is shut.
 */
export function happyArcEye(eyes: EyesSpec, radius: number, side: EyeSide): EyePrimitive[] {
  const openness = clamp(eyes.openness, 0, 1);
  const { x, y } = eyeCentre(eyes, radius, side);
  if (openness <= OPEN_EPSILON) return [closedLid(x, y, radius * 0.1)];
  const r = radius * 0.11 * (0.4 + 0.6 * openness);
  // Upper half: from PI (left) through 3*PI/2 (top) to 2*PI (right).
  return [
    { kind: 'arc', cx: x, cy: y, r, startAngle: Math.PI, endAngle: Math.PI * 2, filled: false },
  ];
}

/**
 * 'tired-half' — half-lidded eye: a straight lid line with a small pupil
 * peeking out below it. openness raises the lid: at 0 the pupil is fully
 * covered (lid line only), at 1 the lid sits at the top of the eye.
 */
export function tiredHalfEye(eyes: EyesSpec, radius: number, side: EyeSide): EyePrimitive[] {
  const openness = clamp(eyes.openness, 0, 1);
  const { x, y } = eyeCentre(eyes, radius, side);
  const eyeR = radius * 0.12;
  if (openness <= OPEN_EPSILON) return [closedLid(x, y, eyeR)];
  // Lid height: openness 0 -> centre (pupil hidden), 1 -> top of the eye.
  const lidY = y + eyeR * (0.1 - 0.9 * openness);
  const halfChord = Math.sqrt(Math.max(0, eyeR * eyeR - (lidY - y) * (lidY - y)));
  // Lower outline of the visible eye. Angles increase clockwise in
  // screen space, so the arc below the lid runs from the lid's RIGHT end
  // (angle near 0 / -PI/2) through the bottom (PI/2) to its LEFT end.
  const arcStart = Math.atan2(lidY - y, halfChord);
  let arcEnd = Math.atan2(lidY - y, -halfChord);
  if (arcEnd <= arcStart) arcEnd += Math.PI * 2;
  const primitives: EyePrimitive[] = [
    {
      kind: 'arc',
      cx: x,
      cy: y,
      r: eyeR,
      startAngle: arcStart,
      endAngle: arcEnd,
      filled: false,
    },
    closedLid(x, lidY, halfChord),
  ];
  // Pupil peeks below the lid only when the lid is raised enough.
  const pupilR = eyeR * 0.36;
  const pupilY = y + eyeR * 0.45;
  if (pupilY - pupilR > lidY) {
    const gaze = gazeOffset(eyes, eyeR * 0.3);
    primitives.push({
      kind: 'circle',
      cx: x + gaze.x,
      cy: pupilY + gaze.y * 0.5,
      r: pupilR,
      filled: true,
    });
  }
  return primitives;
}

/**
 * 'surprised-o' — wide round "O" eye: a large outline circle with a tiny
 * centred pupil. openness mostly widens it further (a surprised eye is
 * never half-shut; even at 0 it stays a recognisable ring, just smaller).
 */
export function surprisedOEye(eyes: EyesSpec, radius: number, side: EyeSide): EyePrimitive[] {
  const openness = clamp(eyes.openness, 0, 1);
  const { x, y } = eyeCentre(eyes, radius, side);
  const r = radius * 0.15 * (0.65 + 0.35 * openness);
  const pupilR = r * 0.28;
  const gaze = gazeOffset(eyes, r * 0.3);
  return [
    { kind: 'circle', cx: x, cy: y, r, filled: false },
    { kind: 'circle', cx: x + gaze.x, cy: y + gaze.y, r: pupilR, filled: true },
  ];
}

/**
 * 'closed' — a peacefully shut eye: one gently curved line, drawn as a
 * very shallow downward arc (lashes-down curve), falling back to a
 * straight line when the arc radius would be degenerate.
 * openness and gaze are ignored: the eye is closed by definition.
 */
export function closedEye(eyes: EyesSpec, radius: number, side: EyeSide): EyePrimitive[] {
  const { x, y } = eyeCentre(eyes, radius, side);
  const half = radius * 0.1;
  if (half <= 0) return [closedLid(x, y, 0)];
  // Shallow arc: chord = 2*half, sag (dip) = 0.25*half below the chord.
  // Circle through (-half, 0), (0, sag), (+half, 0) in eye-local space.
  const sag = half * 0.25;
  const r = (half * half + sag * sag) / (2 * sag);
  const cy = y + sag - r;
  // Angles increase clockwise in screen space: start at the RIGHT chord
  // end and sweep through the circle's bottom (PI/2, the dip point at
  // y + sag) to the LEFT chord end — the shallow downward curve.
  const startAngle = Math.atan2(y - cy, half);
  const endAngle = Math.atan2(y - cy, -half);
  return [{ kind: 'arc', cx: x, cy, r, startAngle, endAngle, filled: false }];
}

// ---------------------------------------------------------------------------
// Registry + dispatcher
// ---------------------------------------------------------------------------

export type EyeStyleFn = (eyes: EyesSpec, radius: number, side: EyeSide) => EyePrimitive[];

export const EYE_STYLE_FNS: Record<EyeStyleId, EyeStyleFn> = {
  'dot': dotEye,
  'round-open': roundOpenEye,
  'happy-arc': happyArcEye,
  'tired-half': tiredHalfEye,
  'surprised-o': surprisedOEye,
  'closed': closedEye,
};

/**
 * Every eye style id, DERIVED from EYE_STYLE_FNS above (Batch 28
 * sweep): the dispatch record is typed Record<EyeStyleId, ...>, so
 * its keys are exactly the registered ids, in registration order —
 * a hand-kept copy of the list would only be a second place for a
 * new style to be forgotten.
 */
export const EYE_STYLE_IDS: readonly EyeStyleId[] = Object.keys(
  EYE_STYLE_FNS,
) as EyeStyleId[];

/** Primitives for ONE eye, dispatched on eyes.style. Unknown styles fall back to 'dot'. */
export function eyePrimitives(eyes: EyesSpec, radius: number, side: EyeSide): EyePrimitive[] {
  const fn = EYE_STYLE_FNS[eyes.style] ?? dotEye;
  return fn(eyes, Math.max(0, radius), side);
}

/**
 * Primitives for BOTH eyes of a face, left eye first, then right.
 * This is the entry point render backends should call.
 */
export function eyesPrimitives(face: FaceSpec, radius: number): EyePrimitive[] {
  return [
    ...eyePrimitives(face.eyes, radius, -1),
    ...eyePrimitives(face.eyes, radius, 1),
  ];
}
