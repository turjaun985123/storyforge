/**
 * storyforge / character-builder — story/timeline: expression registry.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-EXPRESSIONS.md, "Expression presets". One
 * registry, both backends: the Rust mirror embeds this EXACT table
 * (the expressions fixture parity-gates it), and the DSL compiler
 * resolves `face <expression-id>` against it.
 *
 * An expression is a COMPLETE FaceSpec — styles plus every scalar the
 * styles consume (openness, gaze, raise) — because a keyframe's
 * `face` is always a full resolved face (see Keyframe in types.ts):
 * a named expression is merged onto NOTHING. The placement fields
 * (eyes.spacing, eyes.y, mouth.width, mouth.y, brows.y) are part of
 * that completeness; they are pinned to the head registry's BASE
 * placement hints — the same values `createDefaultHeadSpec` gives a
 * 'round' head (eyes spacing 0.38 / y -0.10, mouth width 0.42 /
 * y 0.38, brows y -0.38) — so an expression never moves a feature,
 * it only changes how the feature is drawn. What varies per combo is
 * exactly: the three style ids, eyes.openness, eyes.gazeX/gazeY,
 * mouth.openness, and brows.raise.
 *
 * Combo table (exact field values; unlisted scalar fields take the
 * placement pins above, gaze 0/0, and the per-combo values below):
 *
 *   id         eyes          eyes.open  gazeX/Y    mouth    mouth.open  brows    brows.raise
 *   neutral    dot           1          0 / 0      smile    0           neutral  0
 *   happy      happy-arc     1          0 / 0      grin     0.5         raised   0.5
 *   joyful     happy-arc     1          0 / 0      grin     1           raised   0.8
 *   sad        dot           1          0 / 0      sad      0           worried  0
 *   surprised  surprised-o   1          0 / 0      open-o   0.8         raised   1
 *   angry      dot           1          0 / 0      flat     0           angry    -0.5
 *   worried    dot           1          0 / 0      flat     0           worried  0.3
 *   sleepy     closed        0          0 / 0      flat     0           neutral  -0.3
 *   thinking   dot           1          0.6 / -0.4 flat     0           neutral  0
 *   bored      tired-half    1          0 / 0      flat     0           neutral  -0.2
 *
 * Notes on the less obvious values:
 * - neutral IS the head registry's default face (dot / smile /
 *   neutral, eyes openness 1, mouth openness 0, brows raise 0), so
 *   `face neutral` restores exactly the face a character starts with.
 * - joyful is included because the mouth openness field supports it
 *   cleanly: grinMouth's depth law is halfWidth * (0.55 + 0.45 *
 *   openness), so happy (0.5) vs joyful (1) is the same grin drawn
 *   deeper, plus a higher brow raise (0.5 vs 0.8). No new field or
 *   special case was needed.
 * - surprised mouth openness 0.8: openOMouth's height grows with
 *   openness (ry = rx * (0.7 + 0.9 * openness) + 1); 0.8 reads as a
 *   full "O" without maxing the field. Brows raise 1 = fully raised.
 * - angry brows raise -0.5: the 'angry' style already slants the
 *   inner ends down; the negative raise lowers the whole brow on top
 *   of that slant (raise -1..1, negative = lowered).
 * - sleepy eyes openness 0 is pinned for meaning even though the
 *   'closed' style ignores openness (it is shut by definition);
 *   brows raise -0.3 gives the droop.
 * - thinking is the one gaze combo: gazeX 0.6 / gazeY -0.4 looks up
 *   and to the character's right (+y is DOWN, so negative gazeY is
 *   up); only pupil/dot styles consume gaze, and 'dot' shifts its
 *   disc by it.
 * - bored (Batch 23, SPEC-PROPS-PLUS §3) pairs the 'tired-half'
 *   half-lidded eye style with a flat mouth and neutral brows
 *   lowered slightly (raise -0.2) — the unimpressed, waiting-around
 *   read, distinct from sleepy's fully closed eyes and deeper
 *   droop (-0.3).
 */

import type { FaceSpec } from '../parts/head/types';

/** Named expression ids an author can write in the DSL (`face <id>`). */
export type ExpressionId =
  | 'neutral'
  | 'happy'
  | 'joyful'
  | 'sad'
  | 'surprised'
  | 'angry'
  | 'worried'
  | 'sleepy'
  | 'thinking'
  | 'bored';

/**
 * The base placement pins shared by every combo (see the header):
 * the head registry's base face hints, so expressions change how
 * features are drawn, never where they sit.
 */
const PLACEMENT = {
  eyes: { spacing: 0.38, y: -0.1 },
  mouth: { width: 0.42, y: 0.38 },
  brows: { y: -0.38 },
} as const;

/** Build one complete FaceSpec from a combo's expressive fields. */
function combo(
  eyes: Pick<FaceSpec['eyes'], 'style' | 'openness' | 'gazeX' | 'gazeY'>,
  mouth: Pick<FaceSpec['mouth'], 'style' | 'openness'>,
  brows: Pick<FaceSpec['brows'], 'style' | 'raise'>,
): FaceSpec {
  return {
    eyes: { ...eyes, spacing: PLACEMENT.eyes.spacing, y: PLACEMENT.eyes.y },
    mouth: { ...mouth, width: PLACEMENT.mouth.width, y: PLACEMENT.mouth.y },
    brows: { ...brows, y: PLACEMENT.brows.y },
  };
}

const BUILT_IN_EXPRESSIONS: Readonly<Record<ExpressionId, FaceSpec>> = {
  neutral: combo(
    { style: 'dot', openness: 1, gazeX: 0, gazeY: 0 },
    { style: 'smile', openness: 0 },
    { style: 'neutral', raise: 0 },
  ),
  happy: combo(
    { style: 'happy-arc', openness: 1, gazeX: 0, gazeY: 0 },
    { style: 'grin', openness: 0.5 },
    { style: 'raised', raise: 0.5 },
  ),
  joyful: combo(
    { style: 'happy-arc', openness: 1, gazeX: 0, gazeY: 0 },
    { style: 'grin', openness: 1 },
    { style: 'raised', raise: 0.8 },
  ),
  sad: combo(
    { style: 'dot', openness: 1, gazeX: 0, gazeY: 0 },
    { style: 'sad', openness: 0 },
    { style: 'worried', raise: 0 },
  ),
  surprised: combo(
    { style: 'surprised-o', openness: 1, gazeX: 0, gazeY: 0 },
    { style: 'open-o', openness: 0.8 },
    { style: 'raised', raise: 1 },
  ),
  angry: combo(
    { style: 'dot', openness: 1, gazeX: 0, gazeY: 0 },
    { style: 'flat', openness: 0 },
    { style: 'angry', raise: -0.5 },
  ),
  worried: combo(
    { style: 'dot', openness: 1, gazeX: 0, gazeY: 0 },
    { style: 'flat', openness: 0 },
    { style: 'worried', raise: 0.3 },
  ),
  sleepy: combo(
    { style: 'closed', openness: 0, gazeX: 0, gazeY: 0 },
    { style: 'flat', openness: 0 },
    { style: 'neutral', raise: -0.3 },
  ),
  thinking: combo(
    { style: 'dot', openness: 1, gazeX: 0.6, gazeY: -0.4 },
    { style: 'flat', openness: 0 },
    { style: 'neutral', raise: 0 },
  ),
  bored: combo(
    { style: 'tired-half', openness: 1, gazeX: 0, gazeY: 0 },
    { style: 'flat', openness: 0 },
    { style: 'neutral', raise: -0.2 },
  ),
};

const registry = new Map<ExpressionId, FaceSpec>(
  Object.entries(BUILT_IN_EXPRESSIONS) as [ExpressionId, FaceSpec][],
);

/** The live registry map: expression id -> complete FaceSpec. */
export const EXPRESSION_REGISTRY: ReadonlyMap<ExpressionId, FaceSpec> =
  registry;

/** All registered expression ids, in registration order. */
export function listExpressionIds(): ExpressionId[] {
  return [...registry.keys()];
}

/** True when an expression is registered under the given id. */
export function hasExpression(id: string): id is ExpressionId {
  return registry.has(id as ExpressionId);
}

/**
 * The complete FaceSpec for an expression id, as a FRESH deep copy:
 * keyframes own their faces, so callers may store or merge the result
 * without aliasing the registry's canonical entry. Throws on an
 * unknown id — an unregistered expression is an authoring error and
 * must fail before render, not silently fall back to neutral.
 */
export function getExpression(id: ExpressionId): FaceSpec {
  const face = registry.get(id);
  if (face === undefined) {
    throw new Error(`Unknown expression: ${id}`);
  }
  return {
    eyes: { ...face.eyes },
    mouth: { ...face.mouth },
    brows: { ...face.brows },
  };
}
