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
 */

import type {
  AssembledCharacter,
  CharacterBBox,
  CharacterPartId,
  CharacterSpec,
  RigPoint,
} from './types';

/** Which side of the body a part belongs to; absent for centred parts (torso, head). */
export type CharacterSide = 'left' | 'right';

/**
 * One drawable part of an assembled character, in body space, ready
 * for either backend: fill `outline` as a closed polygon with `fill`,
 * then stroke it with `outlineColor` at `outlineWidth`. Drawn in
 * ascending `z` (array order IS z order).
 */
export interface RenderPart {
  /** Which part this is (SPEC-ASSEMBLY part id). */
  partId: CharacterPartId;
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
