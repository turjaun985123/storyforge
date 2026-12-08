/**
 * storyforge / character-builder — story DSL: machine-readable grammar table.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-DSL.md (v0.1 grammar + compilation law),
 * SPEC-DSL-V02.md (v0.2 additive syntax) and SPEC-DIALOGUE.md (Batch 13:
 * the `say` verb), with ONE pinned
 * resolution where the spec text and the canonical fixture disagree — see
 * "Ease semantics" below. This module is the SINGLE SOURCE for verb shapes:
 * the lexer/parser, the compiler, diagnostics and the agent-facing docs
 * (DSL.md) all read verb argument patterns from here instead of re-pinning
 * them, so a verb's shape can only drift in one place.
 *
 * The language (SPEC-DSL v0.1 + SPEC-DSL-V02 additive extensions +
 * SPEC-DIALOGUE `say` — no camera): line-based; `#` starts a comment; blank lines are
 * ignored; indentation is insignificant; tokens are separated by
 * whitespace. v0.2 changes are ADDITIVE only: every v0.1 pattern below is
 * unchanged, and v0.1 scripts compile to identical output.
 *
 *   story <name> duration <seconds>          exactly one, first statement
 *   scene <example-scene-id>                 exactly one (v0.1: example
 *                                             scenes only)
 *   at <t>: <member> pose <pose-id> [in <dur>] [smooth] [facing <dir>]
 *   at <t>: <member> move to <x> over <dur> [smooth]
 *   at <t>: <member> walk to <x> over <dur> cycles <n> [facing <dir>]
 *   at <t>: <member> face left|right
 *   at <t>: <member> scale <s>
 *   at <t>: <member> place <x> [facing <dir>]
 *   at <t>: <member> hold <dur>
 *   at <t>: <member> say "<text>" for <dur>
 *
 * v0.2 additions (SPEC-DSL-V02, from AGENT-TEST-REPORT proposals):
 * - P1/P2 transition sugar: `pose ... in <dur>` ARRIVES at the pose at t;
 *   the transition starts at t - dur on a key carrying the previously
 *   tracked pose (see the 'pose' verb summary).
 * - P2 hold sugar: `hold <dur>` repeats the tracked pose in a key at
 *   t + dur so the state at t holds unchanged until then.
 * - P7 walk auto-facing: a `walk` first sets the tracked facing to the
 *   travel direction unless an explicit `facing <dir>` suffix overrides
 *   it; the generated keys carry that facing.
 *
 * Ease semantics (PINNED, fixture wins): `smooth` writes `ease: 'smooth'`
 * onto the key the statement CREATES — for `move`, onto the move's start
 * key (the segment the move spans). SPEC-DSL.md's compilation-law paragraph
 * phrases it as "the key that starts the segment ENDING at the new key",
 * which for the canonical example gives the same keys everywhere EXCEPT
 * the very first key: in story-golden.json the adult's t=0 key carries
 * `ease: 'smooth'` from `at 0: adult pose rest smooth`, and a segment
 * ending at t=0 does not exist. The fixture is canonical (STORY batch
 * ruling: fixtures win), so this table documents the created-key reading:
 * authoring model is "the motion STARTING at this key is smooth".
 *
 * Known-id sources: argument kinds that reference registries name their
 * source here ('pose-library' | 'example-scenes' | 'scene-cast') instead
 * of hard-coding id lists — `listKnownIds` resolves a source to the live
 * registry contents so diagnostics can say "unknown pose id 'x' (known:
 * ...)" from the same data the compiler checks against.
 */

import { listPoseIds } from '../character/poses';
import { listExampleSceneIds } from '../scene/exampleScenes';

/** Where a referenced id must come from. */
export type KnownIdSource = 'pose-library' | 'example-scenes' | 'scene-cast';

/**
 * The shape of one argument slot in a verb pattern.
 *
 * - 'name'       a bare word (story name, member id as authored)
 * - 'number'     any finite number (seconds, stage x, scale)
 * - 'integer'    a whole number >= 1 (walk cycles)
 * - 'keyword'    the exact literal in `literal` ('duration', 'to', 'over',
 *                'cycles', 'facing', 'in', 'for')
 * - 'pose-id'    an id from the pose library (known-id source)
 * - 'scene-id'   an id from the example-scene registry (known-id source)
 * - 'member-id'  a cast member id of the compiled scene (known-id source)
 * - 'facing'     the literal 'left' or 'right'
 * - 'ease'       the optional literal 'smooth' (ease suffix)
 * - 'string'     a double-quoted string literal (say text; the only
 *                escapes are `\"` and `\\` — lexer law in lexer.ts)
 */
export type DslArgKind =
  | 'name'
  | 'number'
  | 'integer'
  | 'keyword'
  | 'pose-id'
  | 'scene-id'
  | 'member-id'
  | 'facing'
  | 'ease'
  | 'string';

export interface DslArgPattern {
  /** Slot name, used in diagnostics ("expected <seconds> after 'duration'"). */
  name: string;
  kind: DslArgKind;
  /** For kind 'keyword': the exact literal token. */
  literal?: string;
  /** For id kinds: the registry the id must resolve against. */
  source?: KnownIdSource;
  /** True when the slot may be omitted (suffixes). */
  optional?: boolean;
}

/** One `at <t>: <member> <verb> ...` verb and its argument pattern. */
export interface DslVerbPattern {
  verb: string;
  /** Argument slots AFTER the verb token, in order. */
  args: DslArgPattern[];
  /** One-line shape for docs and error messages, e.g. "move to <x> over <dur> [smooth]". */
  syntax: string;
  /** What the verb compiles to, in one line. */
  summary: string;
}

/** A header statement (`story` / `scene`) — same pattern shape, no `at`. */
export interface DslHeaderPattern {
  keyword: string;
  args: DslArgPattern[];
  syntax: string;
  summary: string;
  /** Occurrence law, e.g. 'exactly-one-first'. */
  occurrence: 'exactly-one-first' | 'exactly-one';
}

const SMOOTH_SUFFIX: DslArgPattern = {
  name: 'smooth',
  kind: 'ease',
  literal: 'smooth',
  optional: true,
};

const FACING_SUFFIX: DslArgPattern[] = [
  { name: 'facing', kind: 'keyword', literal: 'facing', optional: true },
  { name: 'direction', kind: 'facing', optional: true },
];

/** Header statements, in required order. */
export const DSL_HEADERS: readonly DslHeaderPattern[] = [
  {
    keyword: 'story',
    occurrence: 'exactly-one-first',
    syntax: 'story <name> duration <seconds>',
    summary: 'Names the story and sets its duration in seconds.',
    args: [
      { name: 'name', kind: 'name' },
      { name: 'duration', kind: 'keyword', literal: 'duration' },
      { name: 'seconds', kind: 'number' },
    ],
  },
  {
    keyword: 'scene',
    occurrence: 'exactly-one',
    syntax: 'scene <scene-id>',
    summary: 'Selects the base scene by example-scene id (v0.1: example scenes only).',
    args: [{ name: 'scene', kind: 'scene-id', source: 'example-scenes' }],
  },
];

/**
 * The `at <t>: <member> <verb> ...` verbs. The `at <t>:` prefix and the
 * member slot are common to all of them and pinned in DSL_AT_PREFIX.
 */
export const DSL_VERBS: readonly DslVerbPattern[] = [
  {
    verb: 'pose',
    syntax: 'pose <pose-id> [in <dur>] [smooth] [facing <dir>]',
    summary:
      "Sets the member's pose key at t. 'smooth' eases the segment starting " +
      'at the created key; an optional facing suffix sets facing on the same key. ' +
      "v0.2 'in <dur>' transition sugar: the member ARRIVES at the pose at t — " +
      'a key at t - dur carries the previously tracked pose (or the scene pose) ' +
      "with this statement's ease, and the pose key at t carries no ease. " +
      'Without `in`, behaviour is exactly v0.1.',
    args: [
      { name: 'pose', kind: 'pose-id', source: 'pose-library' },
      { name: 'in', kind: 'keyword', literal: 'in', optional: true },
      { name: 'seconds', kind: 'number', optional: true },
      SMOOTH_SUFFIX,
      ...FACING_SUFFIX,
    ],
  },
  {
    verb: 'move',
    syntax: 'move to <x> over <dur> [smooth]',
    summary:
      'Writes an x key at t (the tracked current x) and at t+dur (the target ' +
      "x). 'smooth' eases the move's own segment (ease on the start key).",
    args: [
      { name: 'to', kind: 'keyword', literal: 'to' },
      { name: 'x', kind: 'number' },
      { name: 'over', kind: 'keyword', literal: 'over' },
      { name: 'seconds', kind: 'number' },
      SMOOTH_SUFFIX,
    ],
  },
  {
    verb: 'walk',
    syntax: 'walk to <x> over <dur> cycles <n> [facing <dir>]',
    summary:
      'Expands via generateWalkKeys: fromX is the tracked current x; ' +
      'quarter-cycle keys over the duration. v0.2 auto-facing (P7): the ' +
      'tracked facing is first set to the travel direction (toX > fromX ' +
      '→ right, < → left, = → unchanged) and the generated keys carry it, ' +
      'unless an explicit `facing <dir>` suffix overrides it.',
    args: [
      { name: 'to', kind: 'keyword', literal: 'to' },
      { name: 'x', kind: 'number' },
      { name: 'over', kind: 'keyword', literal: 'over' },
      { name: 'seconds', kind: 'number' },
      { name: 'cycles', kind: 'keyword', literal: 'cycles' },
      { name: 'count', kind: 'integer' },
      ...FACING_SUFFIX,
    ],
  },
  {
    verb: 'face',
    syntax: 'face left|right',
    summary: "Sets the member's facing key at t (a step value, never blended).",
    args: [{ name: 'direction', kind: 'facing' }],
  },
  {
    verb: 'scale',
    syntax: 'scale <s>',
    summary: "Sets the member's scale key at t (scene scale range 0.3..3).",
    args: [{ name: 'scale', kind: 'number' }],
  },
  {
    verb: 'place',
    syntax: 'place <x> [facing <dir>]',
    summary:
      'Instant placement: one key at t carrying x (and facing when given). ' +
      "The key also carries the member's scene pose id when it is a plain id " +
      '(SPEC-DSL pin for hold/place keys).',
    args: [{ name: 'x', kind: 'number' }, ...FACING_SUFFIX],
  },
  {
    verb: 'hold',
    syntax: 'hold <dur>',
    summary:
      'v0.2 hold sugar (P2): writes one key at t + dur carrying ONLY the ' +
      "member's tracked pose (the pose id when it is a plain id, otherwise " +
      'the inline pose), so the state at t holds unchanged until t + dur; ' +
      'x and facing carry forward naturally and are never overwritten.',
    args: [{ name: 'seconds', kind: 'number' }],
  },
  {
    verb: 'say',
    syntax: 'say "<text>" for <dur>',
    summary:
      'Dialogue (Batch 13, SPEC-DIALOGUE): appends a DialogueLine ' +
      '{ memberId, text, start: t, duration: dur } to the story; players ' +
      'caption it while it is active. Touches NO member track or tracked ' +
      'state. Same-member lines must not overlap and the line must end ' +
      'by the story duration (compiler law).',
    args: [
      { name: 'text', kind: 'string' },
      { name: 'for', kind: 'keyword', literal: 'for' },
      { name: 'seconds', kind: 'number' },
    ],
  },
];

/** The shared prefix of every verb statement: `at <t>: <member>`. */
export const DSL_AT_PREFIX: readonly DslArgPattern[] = [
  { name: 'at', kind: 'keyword', literal: 'at' },
  { name: 't', kind: 'number' },
  { name: 'member', kind: 'member-id', source: 'scene-cast' },
];

/** Legal facing literals, in authored order. */
export const DSL_FACINGS: readonly string[] = ['left', 'right'];

/** Look up a verb pattern by verb token; undefined for unknown verbs. */
export function getVerbPattern(verb: string): DslVerbPattern | undefined {
  return DSL_VERBS.find((v) => v.verb === verb);
}

/** Look up a header pattern by its keyword; undefined otherwise. */
export function getHeaderPattern(keyword: string): DslHeaderPattern | undefined {
  return DSL_HEADERS.find((h) => h.keyword === keyword);
}

/** All verb tokens, in grammar order. */
export function listVerbs(): string[] {
  return DSL_VERBS.map((v) => v.verb);
}

/** True when `word` is a known verb token. */
export function isVerb(word: string): boolean {
  return getVerbPattern(word) !== undefined;
}

/**
 * Resolve a known-id source to the live id list. 'scene-cast' is dynamic:
 * it needs the compiled scene's cast ids, supplied by the caller; without
 * them it resolves to an empty list (the compiler passes them in).
 */
export function listKnownIds(source: KnownIdSource, castMemberIds?: readonly string[]): string[] {
  switch (source) {
    case 'pose-library':
      return listPoseIds();
    case 'example-scenes':
      return listExampleSceneIds();
    case 'scene-cast':
      return castMemberIds ? [...castMemberIds] : [];
  }
}
