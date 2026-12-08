/**
 * storyforge / character-builder — character assembly: render list.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-ASSEMBLY.md, "Assembly output" (drawOrder).
 * This module flattens an AssembledCharacter into the ONE ordered list
 * both render backends consume: the Three.js preview and the wgpu/Rust
 * final renderer iterate the SAME RenderPart[] in the SAME order and
 * never re-sort, re-place or re-colour anything. All geometry arrives
 * body-space from assembly; all colours arrive from the part specs.
 * This file derives NO geometry — it only re-keys what assembly and
 * the specs already decided.
 *
 * Field-name note (for the integrator): SPEC-ASSEMBLY's RenderPart
 * sketch lists `outline` twice — once for the body-space point array
 * and once for the stroke colour (the part specs' `outline` field).
 * One object cannot carry both under one key, so the point array keeps
 * the name `outline` (as annotated in the sketch) and the colour is
 * `outlineColor`. `fill` / `outlineWidth` keep their spec names.
 *
 * Colour law: colours are pose-invariant (a pose overwrites angle
 * fields only), so they are read from the authored CharacterSpec that
 * produced the rig — buildRenderList takes it as its second argument
 * because AssembledCharacter deliberately carries no spec. Hands are
 * the one exception: a hand outline always assembles (SPEC-ASSEMBLY:
 * absent hand spec = default round hand, size 13), so when the spec
 * authors no hand for a side, that side's colours fall back to
 * DEFAULT_HAND_STYLE below, which mirrors the hand registry's
 * createDefaultHandSpec('round') defaults — the same default assembly
 * itself uses.
 *
 * Draw order law: the list follows AssembledCharacter.drawOrder
 * EXACTLY (legs, feet, torso, arms, hands, head — back to front).
 * `z` is the part's index in that order: 0 is drawn first (furthest
 * back), larger z is drawn later (closer to the viewer). Optional
 * parts absent from the rig (footless sides) never appear.
 *
 * Face entries (SPEC-FACES, Batch 17): immediately after the head
 * entry, the list gains one entry per face feature — face.browLeft,
 * face.browRight, face.eyeLeft, face.eyeRight, face.mouth — in that
 * order, with brow entries omitted when the head spec's brow style
 * is 'none' (3 face entries instead of 5). Pre-existing part entries
 * are untouched: same points, same colours, same z (the head is
 * last in the draw order, so the face entries simply append). Face
 * entries are the ONE place this file composes geometry: the head
 * face samplers' head-local primitives are converted to outlines
 * under the conversion law below and composed with the head's own
 * placement in the rig — the placement (translation, facing
 * mirror, scale) recovered from the placed head outline against
 * the head-local outline (see headPlacementOf). A pure-translation
 * recovery is NOT enough: scene placement mirrors a left-facing
 * member's outline point-for-point and scales it, and a face
 * composed by translation alone lands outside a mirrored head.
 * No other geometry is derived here.
 *
 * Held entries (SPEC-HELD, Batch 26): a member holding a prop
 * gains ONE entry named 'held:<kind>' immediately after its hand
 * entries, built by buildHeldPropEntry below. A held prop is not
 * a RenderPart — it is a kind's whole primitive list (rects,
 * circles, polys in several colours), not one outline — so it
 * travels as its own entry shape carrying the kind's registry
 * primitives already transformed into the rig's space, and
 * renderers serialise them with the same primitive serialiser
 * they use for placed scene props. The transform is the SPEC-HELD
 * law: the prop's local bottom-centre sits at the rig's RIGHT
 * hand anchor (joints.handAnchorR), scaled by
 * HELD_PROP_SCALE * the member's scale, with the facing mirror
 * applied around the anchor. Member scale and mirror are the
 * placement values recovered exactly as headPlacementOf recovers
 * them (they are member-wide: one placement transforms every
 * outline and joint of the rig), so the entry works in whatever
 * space the rig it is handed lives in — body space (scale 1, no
 * mirror) or stage space (the placed rig the SVG renderer
 * builds), with no placement fields needed on the rig.
 *
 * Held flip (SPEC-REFINEMENTS, Batch 31): the holder may flip the
 * prop (Keyframe.holdFlip, resolved beside hold in the story
 * layer). buildHeldPropEntry takes the resolved flip as its
 * fourth argument: when true, the prop's local x is mirrored
 * (lx -> -lx) BEFORE the facing mirror is applied, so the two
 * mirrors compose — flip + facing-left lands the prop back in its
 * unflipped orientation, its position law unchanged apart from
 * the prop's own geometry. When the flip is false or the argument
 * omitted, the transform is exactly the Batch-26 law, so
 * unflipped holds render byte-identically.
 */

import type {
  AssembledCharacter,
  CharacterBBox,
  CharacterPartId,
  CharacterSpec,
  HeadSpec,
  RigPoint,
} from './types';
import type { HeadTypeId } from '../parts/head/types';
import { sampleOutline as sampleRoundHead } from '../parts/head/round';
import { sampleOutline as sampleOvalTallHead } from '../parts/head/ovalTall';
import { sampleOutline as sampleWideFlatHead } from '../parts/head/wideFlat';
import { sampleOutline as sampleRoundSquareHead } from '../parts/head/roundSquare';
import { sampleOutline as samplePearHead } from '../parts/head/pear';
import { sampleOutline as sampleLongHead } from '../parts/head/long';
import { eyePrimitives } from '../parts/head/face/eyes';
import type { EyePrimitive } from '../parts/head/face/eyes';
import {
  browPrimitivesForSide,
  mouthPrimitives,
} from '../parts/head/face/mouthBrows';
import type { DrawPrimitive } from '../parts/head/face/mouthBrows';
import { getPropPrimitives, isPropKind } from '../props/registry';
import type { PropKind, PropPrimitive } from '../props/types';
import type { PlacedPropPrimitive } from '../props/place';

/** Which side of the body a part belongs to; absent for centred parts (torso, head). */
export type CharacterSide = 'left' | 'right';

/** Names of the face entries emitted after the head entry (SPEC-FACES). */
export type FaceEntryName =
  | 'face.browLeft'
  | 'face.browRight'
  | 'face.eyeLeft'
  | 'face.eyeRight'
  | 'face.mouth';

/**
 * One drawable part of an assembled character, in body space, ready
 * for either backend: fill `outline` as a closed polygon with `fill`,
 * then stroke it with `outlineColor` at `outlineWidth`. Drawn in
 * ascending `z` (array order IS z order).
 */
export interface RenderPart {
  /** Which part this is (SPEC-ASSEMBLY part id). Face entries carry 'head' — the part they belong to. */
  partId: CharacterPartId;
  /**
   * Feature name for face entries (SPEC-FACES): 'face.browLeft',
   * 'face.browRight', 'face.eyeLeft', 'face.eyeRight' or
   * 'face.mouth'. Absent on ordinary part entries, whose identity
   * is their partId. Consumers select face entries by this name's
   * 'face.' prefix.
   */
  name?: FaceEntryName;
  /** Body side for limb parts; absent for 'torso' and 'head'. */
  side?: CharacterSide;
  /** Closed body-space outline polygon, sampled and placed by assembly. */
  outline: RigPoint[];
  /** Fill colour, copied from the part spec's `fill`. */
  fill: string;
  /** Stroke colour, copied from the part spec's `outline` (see header note). */
  outlineColor: string;
  /** Stroke width in rig units, copied from the part spec's `outlineWidth`. */
  outlineWidth: number;
  /** Paint order: index in AssembledCharacter.drawOrder, 0 = back. */
  z: number;
}

/** The ordered render list both backends consume. */
export type RenderList = RenderPart[];

/** The colour-bearing fields every part spec carries. */
interface PartStyle {
  fill: string;
  outline: string;
  outlineWidth: number;
}

/**
 * Style of the default hand (round, size 13) that assembly substitutes
 * when a CharacterSpec authors no hand for a side. Mirrors the hand
 * registry's createDefaultHandSpec('round') defaults — if those
 * defaults ever change, this constant must change with them.
 */
const DEFAULT_HAND_STYLE: PartStyle = {
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

/** Body side for a part id, or undefined for the centred parts. */
function sideOf(partId: CharacterPartId): CharacterSide | undefined {
  if (partId.endsWith('Left')) return 'left';
  if (partId.endsWith('Right')) return 'right';
  return undefined;
}

/** The assembled outline for a part id, or undefined when the part is absent (footless side). */
function outlineOf(character: AssembledCharacter, partId: CharacterPartId): RigPoint[] | undefined {
  return character.outlines[partId];
}

/**
 * The style for a part id, read from the authored spec. Always defined
 * except for a foot whose spec was never authored — assembly only
 * emits a foot outline for an authored foot, so that combination means
 * the rig and the spec disagree.
 */
function styleOf(spec: CharacterSpec, partId: CharacterPartId): PartStyle | undefined {
  switch (partId) {
    case 'legLeft':
      return spec.legLeft;
    case 'legRight':
      return spec.legRight;
    case 'footLeft':
      return spec.footLeft;
    case 'footRight':
      return spec.footRight;
    case 'torso':
      return spec.torso;
    case 'armLeft':
      return spec.armLeft;
    case 'armRight':
      return spec.armRight;
    case 'handLeft':
      return spec.handLeft ?? DEFAULT_HAND_STYLE;
    case 'handRight':
      return spec.handRight ?? DEFAULT_HAND_STYLE;
    case 'head':
      return spec.head;
  }
}

// ---------------------------------------------------------------------------
// Face entries (SPEC-FACES, Batch 17)
// ---------------------------------------------------------------------------

/** Head outline samplers, keyed by type — the same table assembly uses. */
const HEAD_OUTLINE_SAMPLERS: Record<HeadTypeId, (spec: HeadSpec) => RigPoint[]> = {
  round: sampleRoundHead,
  'oval-tall': sampleOvalTallHead,
  'wide-flat': sampleWideFlatHead,
  'round-square': sampleRoundSquareHead,
  pear: samplePearHead,
  long: sampleLongHead,
};

/**
 * Default face fill (SPEC-FACES fill law). The current HeadSpec
 * model authors NO face-colour field, so this default applies
 * unless a spec object carries one in the `faceColor` slot (the
 * name the export template reads); the Rust painter pins the same
 * default (its FACE_FILL), so both backends agree on every spec
 * the model can currently express.
 */
const FACE_FILL_DEFAULT = '#1A1A1A';

/** The fill every face entry of this head carries (see FACE_FILL_DEFAULT). */
function faceFillOf(head: HeadSpec): string {
  const authored = (head as { faceColor?: unknown }).faceColor;
  return typeof authored === 'string' && authored.length > 0
    ? authored
    : FACE_FILL_DEFAULT;
}

const TAU = Math.PI * 2;
/** Points on a full ellipse/circle loop. */
const FACE_LOOP_POINTS = 24;
/** Segments an open arc is sampled into (endpoints included). */
const FACE_ARC_SEGMENTS = 16;

/**
 * Primitive -> outline conversion law (SPEC-FACES). The head face
 * samplers return drawing primitives (circles, arcs, lines, paths)
 * in head-local space; a render entry carries ONE point list per
 * feature, so a feature's outline is the concatenation, in
 * primitive order, of its primitives' point lists:
 *
 * - circle: FACE_LOOP_POINTS points on the circle, point i at
 *   angle i * TAU / FACE_LOOP_POINTS (0 = +x, sweeping towards
 *   +y — clockwise in screen space). Filled and unfilled circles
 *   alike: a stroked ring becomes its disc in this filled-outline
 *   surface (a round-open eye is its outer disc plus its pupil
 *   disc, same fill).
 * - arc: FACE_ARC_SEGMENTS + 1 points from startAngle to
 *   endAngle, endpoints included; a full-turn arc (sweep >= TAU)
 *   becomes the closed FACE_LOOP_POINTS loop instead.
 * - line: its 2 endpoints.
 * - path: its points verbatim.
 *
 * Angles are the samplers' own screen-space radians. The Rust
 * mirror implements this same law point for point (the
 * PARITY-FACES dump gate compares the results).
 */
function arcOutlinePoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startAngle: number,
  endAngle: number,
): RigPoint[] {
  const sweep = endAngle - startAngle;
  const points: RigPoint[] = [];
  if (sweep >= TAU - 1e-9) {
    for (let i = 0; i < FACE_LOOP_POINTS; i++) {
      const a = startAngle + (i * TAU) / FACE_LOOP_POINTS;
      points.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
    }
    return points;
  }
  for (let i = 0; i <= FACE_ARC_SEGMENTS; i++) {
    const a = startAngle + (sweep * i) / FACE_ARC_SEGMENTS;
    points.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
  }
  return points;
}

/** Point list for one eye primitive (face/eyes.ts shapes). */
function eyePrimitivePoints(primitive: EyePrimitive): RigPoint[] {
  switch (primitive.kind) {
    case 'circle':
      return arcOutlinePoints(primitive.cx, primitive.cy, primitive.r, primitive.r, 0, TAU);
    case 'arc':
      return arcOutlinePoints(
        primitive.cx,
        primitive.cy,
        primitive.r,
        primitive.r,
        primitive.startAngle,
        primitive.endAngle,
      );
    case 'line':
      return [
        { x: primitive.x1, y: primitive.y1 },
        { x: primitive.x2, y: primitive.y2 },
      ];
  }
}

/** Point list for one mouth/brow primitive (face/mouthBrows.ts shapes). */
function drawPrimitivePoints(primitive: DrawPrimitive): RigPoint[] {
  switch (primitive.kind) {
    case 'line':
      return [
        { x: primitive.from.x, y: primitive.from.y },
        { x: primitive.to.x, y: primitive.to.y },
      ];
    case 'arc':
      return arcOutlinePoints(
        primitive.cx,
        primitive.cy,
        primitive.rx,
        primitive.ry,
        primitive.startAngle,
        primitive.endAngle,
      );
    case 'path':
      return primitive.points.map((p) => ({ x: p.x, y: p.y }));
  }
}

/** Axis-aligned bounds over a raw point array. */
function pointsBounds(points: RigPoint[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

/**
 * The placement the rig applied to this character's head, as
 * (origin, mirror, scale): a head-local point p lands at
 * `origin + (mirror * scale * p.x, scale * p.y)`, where origin is
 * where the head-local origin (0, 0) sits in the rig's space.
 *
 * Recovery: placement maps the head-local outline point-for-point
 * (scene placement transforms every outline point by the same
 * member transform, order preserved), so the transform is read
 * back off the placed outline against the re-sampled local one —
 * the local outline is re-sampled with the head module's own
 * sampler, the same pure function assembly used, on the same
 * unposed spec:
 *
 * - scale is the placed/local outline WIDTH ratio (member scale;
 *   1 for a body-space rig);
 * - mirror is -1 when the member faces left: every head sampler
 *   starts at angle 0, so local[0] sits right of the local bbox
 *   centre; when placed[0] sits LEFT of the placed bbox centre,
 *   the placement mirrored x. (Body-space rigs are never
 *   mirrored: mirror is +1 there and scale is 1, so this reduces
 *   to assembly's pure head translation — the face dump gate's
 *   case.)
 * - origin then solves from point 0:
 *   origin = placed[0] - (mirror * scale * local[0].x,
 *   scale * local[0].y).
 *
 * The Rust SVG painter recovers the placement with this same
 * formula (svg.rs), operation for operation, so the pinned
 * frames agree byte-for-byte.
 */
function headPlacementOf(
  character: AssembledCharacter,
  spec: CharacterSpec,
): { origin: RigPoint; mirror: 1 | -1; scale: number } {
  const placed = character.outlines.head;
  const sampler = HEAD_OUTLINE_SAMPLERS[spec.head.type];
  if (!sampler) {
    throw new Error(
      `renderList: no head outline sampler for type '${spec.head.type}' ` +
        `of character '${character.name}' — cannot place face features`,
    );
  }
  const local = sampler(spec.head);
  if (placed.length === 0 || local.length === 0) {
    return { origin: { x: 0, y: 0 }, mirror: 1, scale: 1 };
  }
  const localBounds = pointsBounds(local);
  const placedBounds = pointsBounds(placed);
  const localWidth = localBounds.maxX - localBounds.minX;
  const placedWidth = placedBounds.maxX - placedBounds.minX;
  const scale = localWidth > 0 ? placedWidth / localWidth : 1;
  const placedCentreX = (placedBounds.minX + placedBounds.maxX) / 2;
  const mirror: 1 | -1 = placed[0].x >= placedCentreX ? 1 : -1;
  const origin = {
    x: placed[0].x - mirror * scale * local[0].x,
    y: placed[0].y - scale * local[0].y,
  };
  return { origin, mirror, scale };
}

/** One face feature's render data, before it becomes a RenderPart. */
interface FaceEntryData {
  name: FaceEntryName;
  outline: RigPoint[];
  fill: string;
}

/**
 * The face entries for one assembled character, in SPEC-FACES
 * order (browLeft, browRight, eyeLeft, eyeRight, mouth; brows
 * omitted under brow style 'none'). Geometry is the head face
 * samplers' head-local primitives, converted under the law above
 * and composed with the head's placement in the rig (see
 * headPlacementOf: translation + facing mirror + scale). The
 * samplers position features from the face anchors in head-local
 * space (face centre at the local origin, eyes at the authored
 * spacing, brows above, mouth below) — placement in the rig is
 * that composition and nothing else.
 */
function faceEntryData(character: AssembledCharacter, spec: CharacterSpec): FaceEntryData[] {
  const head = spec.head;
  const fill = faceFillOf(head);
  const { origin, mirror, scale } = headPlacementOf(character, spec);
  const place = (points: RigPoint[]): RigPoint[] =>
    points.map((p) => ({
      x: origin.x + mirror * scale * p.x,
      y: origin.y + scale * p.y,
    }));
  const feature = (pointLists: RigPoint[][]): RigPoint[] =>
    place(pointLists.flatMap((points) => points));

  const entries: FaceEntryData[] = [];
  const browLeft = browPrimitivesForSide(head.face.brows, head.face.eyes, head.radius, -1);
  if (browLeft.length > 0) {
    entries.push({
      name: 'face.browLeft',
      outline: feature(browLeft.map(drawPrimitivePoints)),
      fill,
    });
  }
  const browRight = browPrimitivesForSide(head.face.brows, head.face.eyes, head.radius, 1);
  if (browRight.length > 0) {
    entries.push({
      name: 'face.browRight',
      outline: feature(browRight.map(drawPrimitivePoints)),
      fill,
    });
  }
  entries.push({
    name: 'face.eyeLeft',
    outline: feature(eyePrimitives(head.face.eyes, head.radius, -1).map(eyePrimitivePoints)),
    fill,
  });
  entries.push({
    name: 'face.eyeRight',
    outline: feature(eyePrimitives(head.face.eyes, head.radius, 1).map(eyePrimitivePoints)),
    fill,
  });
  entries.push({
    name: 'face.mouth',
    outline: feature(mouthPrimitives(head.face.mouth, head.radius).map(drawPrimitivePoints)),
    fill,
  });
  return entries;
}

// ---------------------------------------------------------------------------
// Held prop entry (SPEC-HELD, Batch 26)
// ---------------------------------------------------------------------------

/**
 * How big a held prop draws relative to its scene placement: a
 * held kind is drawn at HELD_PROP_SCALE * the member's scale
 * (SPEC-HELD "Render"), so a book in the hand is smaller than the
 * same book standing on the ground at scale 1.
 */
export const HELD_PROP_SCALE = 0.55;

/**
 * One held prop, ready to draw: the entry the render list gains
 * immediately after the holding member's hand entries (SPEC-HELD).
 * `primitives` are the kind's registry primitives transformed
 * into the space of the rig buildHeldPropEntry was handed (see
 * the module header), in the registry's authored order, in the
 * placed-primitive shape (props/place PlacedPropPrimitive) every
 * prop serialiser already consumes.
 */
export interface HeldPropEntry {
  /** Entry name in the render list: 'held:<kind>'. */
  name: string;
  /** The held prop's registry kind id. */
  kind: PropKind;
  /** The kind's primitives, transformed into the rig's space. */
  primitives: PlacedPropPrimitive[];
}

/**
 * Build the held-prop entry for one assembled character holding
 * `kind` (SPEC-HELD "Render"). The transform, per local point
 * (lx, ly) of the kind's local box (origin bottom-centre, y UP):
 *
 *   stagePoint = (anchorX + facingSign * flipSign * lx * s,
 *                 anchorY - ly * s)
 *
 * with anchor = the rig's RIGHT hand anchor (joints.handAnchorR),
 * s = HELD_PROP_SCALE * memberScale, facingSign the member's
 * facing mirror (+1 right, -1 left), and flipSign the held-prop
 * flip (SPEC-REFINEMENTS): -1 when `flip` is true, +1 otherwise.
 * The flip mirrors the prop's local x BEFORE the facing mirror
 * is applied — the two signs simply multiply — so a flipped prop
 * held by a left-facing member lands in its unflipped
 * orientation, while its position law (bottom-centre at the
 * hand, mirror around the anchor) is unchanged apart from the
 * prop's own geometry. The prop's local bottom-centre sits at
 * the hand, the mirror flips it around the anchor for a
 * left-facing member, and the y term flips the local up-axis
 * into the rig's down-axis, exactly as scene prop placement
 * flips it (props/place). Member scale and mirror are recovered
 * from the rig by headPlacementOf: placement applies ONE
 * (scale, mirror) to every outline and joint, so the values
 * recovered off the head are the member's. Rects convert
 * bottom-left (local) to top-left (rig space) with their x span
 * mirrored as a span, so width stays positive under either
 * mirror; circles transform their centre and scale their radius
 * (a centre on the anchor's vertical line is unmoved by the
 * flip); polys transform vertex-for-vertex, order preserved.
 * Colours pass through untouched. With `flip` false or omitted
 * every output number is exactly the Batch-26 law's.
 *
 * Throws on a kind the registry does not know: hold values are
 * validated at the DSL / story layer, so an unknown kind here
 * means a broken caller — fail loud, never draw a guessed prop.
 */
export function buildHeldPropEntry(
  character: AssembledCharacter,
  spec: CharacterSpec,
  kind: string,
  flip = false,
): HeldPropEntry {
  if (!isPropKind(kind)) {
    throw new Error(
      `renderList: unknown held prop kind '${kind}' for character '${character.name}' — ` +
        `not a registry kind id`,
    );
  }
  const { mirror, scale } = headPlacementOf(character, spec);
  const s = HELD_PROP_SCALE * scale;
  const anchor = character.joints.handAnchorR;
  const flipSign = flip ? -1 : 1;
  const placeX = (lx: number): number => anchor.x + mirror * flipSign * lx * s;
  const placeY = (ly: number): number => anchor.y - ly * s;
  const primitives = getPropPrimitives(kind).map(
    (primitive: PropPrimitive): PlacedPropPrimitive => {
      switch (primitive.type) {
        case 'rect': {
          const xa = placeX(primitive.x);
          const xb = placeX(primitive.x + primitive.w);
          return {
            type: 'rect',
            x: Math.min(xa, xb),
            y: placeY(primitive.y + primitive.h),
            w: primitive.w * s,
            h: primitive.h * s,
            color: primitive.color,
          };
        }
        case 'circle':
          return {
            type: 'circle',
            cx: placeX(primitive.cx),
            cy: placeY(primitive.cy),
            r: primitive.r * s,
            color: primitive.color,
          };
        case 'poly':
          return {
            type: 'poly',
            points: primitive.points.map(
              ([lx, ly]): [number, number] => [placeX(lx), placeY(ly)],
            ),
            color: primitive.color,
          };
      }
    },
  );
  return { name: `held:${kind}`, kind, primitives };
}

/**
 * Flatten an assembled character into its ordered render list.
 *
 * Iterates `character.drawOrder` exactly — parts whose outline is
 * absent (a footless side listed by mistake) are skipped, so the list
 * stays total over whatever rig it is handed; `z` is renumbered over
 * the emitted parts so it always matches array position. Throws if a
 * part has an outline but no style source (foot outline without an
 * authored foot spec): rig and spec disagree, and rendering with a
 * guessed colour would silently break identity consistency.
 *
 * After the head entry, the character's face entries are appended
 * (see faceEntryData): they carry partId 'head', their feature
 * `name`, the face fill as both `fill` and `outlineColor`, and the
 * head spec's outlineWidth.
 */
export function buildRenderList(character: AssembledCharacter, spec: CharacterSpec): RenderList {
  const list: RenderPart[] = [];
  for (const partId of character.drawOrder) {
    const outline = outlineOf(character, partId);
    if (!outline) continue;
    const style = styleOf(spec, partId);
    if (!style) {
      throw new Error(
        `renderList: part '${partId}' of character '${character.name}' has an outline ` +
          `but no spec to take colours from — rig and spec disagree`,
      );
    }
    const side = sideOf(partId);
    list.push({
      partId,
      ...(side ? { side } : {}),
      outline,
      fill: style.fill,
      outlineColor: style.outline,
      outlineWidth: style.outlineWidth,
      z: list.length,
    });
    if (partId === 'head') {
      for (const face of faceEntryData(character, spec)) {
        list.push({
          partId: 'head',
          name: face.name,
          outline: face.outline,
          fill: face.fill,
          outlineColor: face.fill,
          outlineWidth: spec.head.outlineWidth,
          z: list.length,
        });
      }
    }
  }
  return list;
}

/**
 * Axis-aligned bounds over every outline in a render list, body
 * space. For a list built from a whole AssembledCharacter this equals
 * the rig's own `bbox`; it exists for consumers that receive only the
 * list (e.g. after a renderer culls parts). Returns null for a list
 * with no points at all.
 */
export function boundsOf(list: readonly RenderPart[]): CharacterBBox | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const part of list) {
    for (const p of part.outline) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  if (minX === Infinity) return null;
  return { minX, minY, maxX, maxY };
}
