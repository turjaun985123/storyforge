/**
 * storyforge / character-builder — story DSL: machine-readable grammar table.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-DSL.md (v0.1 grammar + compilation law),
 * SPEC-DSL-V02.md (v0.2 additive syntax), SPEC-DIALOGUE.md (Batch 13:
 * the `say` verb), SPEC-CAMERA.md (Batch 14: camera statements),
 * SPEC-PROPS.md (Batch 15: props + the custom-scene block),
 * SPEC-POSES-PLUS.md (Batch 19: the `jump` verb) and SPEC-SCENES.md
 * (Batch 20: multiple scene blocks + the `cut` statement),
 * with ONE pinned
 * resolution where the spec text and the canonical fixture disagree — see
 * "Ease semantics" below. This module is the SINGLE SOURCE for verb shapes:
 * the lexer/parser, the compiler, diagnostics and the agent-facing docs
 * (DSL.md) all read verb argument patterns from here instead of re-pinning
 * them, so a verb's shape can only drift in one place.
 *
 * The language (SPEC-DSL v0.1 + SPEC-DSL-V02 additive extensions +
 * SPEC-DIALOGUE `say` + SPEC-CAMERA camera statements): line-based; `#`
 * starts a comment; blank lines are
 * ignored; indentation is insignificant; tokens are separated by
 * whitespace. v0.2 changes are ADDITIVE only: every v0.1 pattern below is
 * unchanged, and v0.1 scripts compile to identical output.
 *
 *   story <name> duration <seconds>          exactly one, first statement
 *   scene <example-scene-id>                 one or more selections
 *   scene new <scene-name>                   (Batch 20), all of ONE form:
 *     ground <groundLineY>                     example headers OR custom-
 *     sky <#hex>                               scene BLOCKS (Batch 15,
 *     groundcolor <#hex>                       DSL_SCENE_BLOCK_LINES
 *     wall <#hex>                              below) — mixing forms is
 *     horizon <y>                              an error; the first
 *     sun <x> <y> <r> <#hex>                   selection opens the story
 *     weather <kind> [light|heavy]
 *     prop <kind> as <id> at <x> <y> [scale <s>] [front]
 *     cast <preset-id> as <member> at <x> [pose <pose-id>] [facing <dir>]
 *   at <t>: <member> pose <pose-id> [in <dur>] [smooth] [facing <dir>]
 *   at <t>: <member> move to <x> over <dur> [smooth]
 *   at <t>: <member> walk to <x> over <dur> cycles <n> [facing <dir>]
 *   at <t>: <member> face left|right
 *   at <t>: <member> face <expression-id> [blend <dur>]
 *   at <t>: <member> face eyes <style> [mouth <style>] [brows <style>] [blend <dur>]
 *                                                  forms of the face verb
 *                                                  (blend: Batch 30)
 *   at <t>: <member> scale <s>
 *   at <t>: <member> place <x> [facing <dir>]
 *   at <t>: <member> hold <dur>
 *   at <t>: <member> hold <prop-kind> [flip] | hold none
 *                                                 Batch 26 forms (flip: Batch 31)
 *   at <t>: <member> say "<text>" for <dur>
 *   at <t>: <member> jump for <dur> [height <n>]
 *   at <t>: <member> dance for <dur>                  Batch 30
 *   at <t>: camera set <x> <y> zoom <z>
 *   at <t>: camera move to <x> <y> zoom <z> over <dur> [smooth]
 *   at <t>: camera reset
 *   at <t>: camera follow <member> [zoom <z>] [smooth]
 *   at <t>: camera cut to <x> <y> zoom <z>             Batch 30
 *   at <t>: cut to <scene-name> [fade <dur>]
 *
 * Batch 26 addition (SPEC-HELD, additive): the `hold` verb gains a
 * second form — `hold <prop-kind>` / `hold none` — told apart from
 * the v0.2 `hold <dur>` sugar by the argument token (word = prop
 * form, number = duration). It writes the keyframe `hold` field
 * (a prop kind id, or null for `none`): a STEP value like facing,
 * drawn in the member's right hand (compilation law in compiler.ts
 * R19). An unknown kind is the compiler's `dsl.unknownPropKind` —
 * the same error family as a scene block's `prop` line. A "give"
 * is two statements at one t: the giver's `hold none` and the
 * receiver's `hold <kind>`. `hold <dur>` scripts are unchanged.
 *
 * Batch 15 additions (SPEC-PROPS, additive): a story selects its scene
 * EITHER with the v0.1 `scene <example-scene-id>` line OR with a
 * custom-scene BLOCK introduced by `scene new <scene-name>` and
 * continued by the scene-block lines in DSL_SCENE_BLOCK_LINES (ground /
 * sky / groundcolor / wall / horizon / sun / weather / prop / cast). The block ends at
 * the first `at` statement; a scene-block line after any `at` statement
 * is a parse error. `ground` is required exactly once (its absence
 * is the compiler's `dsl.missingGround`, not a parse diagnostic);
 * sky / groundcolor / wall /
 * horizon / sun / weather are at most one each; prop / cast lines repeat freely.
 * Colours are `#RRGGBB` COLOR tokens — the lexer's colour-vs-comment
 * rule is pinned in lexer.ts.
 *
 * Batch 20 additions (SPEC-SCENES, additive): a script may carry
 * SEVERAL scene selections before its statements — repeated `scene
 * <example-scene-id>` headers or repeated `scene new <name>` blocks —
 * and the first selection opens the story. All selections share ONE
 * form: mixing an example header with a scene block stays the
 * both-forms error (props-golden pins it; see DSL_HEADERS' scene
 * entry). Scene names are unique across a script. The story-level
 * statement `at <t>: cut to <scene-name>` (DSL_STORY_VERBS below —
 * no member; `cut` sits in the member position like `camera`, and
 * is likewise a reserved word) hard-cuts the story to a defined
 * scene: t must be > 0, the name must be defined, and two cuts may
 * not share a t (compiler law, compiler.ts R16). The compiled
 * StorySpec carries a `scenes` cut list only when a cut was
 * authored; single-scene scripts are byte-identical to before.
 *
 * Batch 19 additions (SPEC-POSES-PLUS, additive): the `jump` verb —
 * `jump for <dur> [height <n>]` is compiler sugar (compiler.ts R15)
 * writing three ordinary yOff keys: launch { yOff: 0, ease: 'smooth' }
 * at t, apex { yOff: -height, ease: 'smooth' } at t + dur/2, landing
 * { yOff: 0 } at t + dur. Height defaults to 90 stage pixels; duration
 * and height must both be positive (the authored values appear in the
 * error messages). yOff is the story model's vertical-offset field
 * (negative = up); it merges/conflicts like any other key field.
 *
 * Batch 24 additions (SPEC-CAMERA-FOLLOW, additive): a fourth camera
 * action, `camera follow <member> [zoom <z>] [smooth]` — the frame
 * centre tracks the named member (compilation law in compiler.ts R17;
 * the function-evaluation sampling law is SPEC-CAMERA-FOLLOW Part 1).
 * The followed name is a cast member id, NOT a subject: the statement
 * still has no acting member of its own. Follow ends when any other
 * camera statement lands (set / move / reset write static keys).
 *
 * Batch 25 additions (SPEC-WEATHER, additive): a scene-block scalar
 * line `weather <kind>` (at most one per block) sets the scene's
 * weather — the legal kinds are 'rain' and 'snow' (an unknown kind
 * is the compiler's `dsl.unknownWeather`, R18; the field is absent
 * = no weather, and the built-in example scenes stay weather-free
 * because the line exists only in scene blocks). And the cut
 * statement gains an optional `fade <dur>` suffix: the compiled
 * SceneCut carries `fade` and the drawn frame fades through black
 * around the cut instant (triangle alpha law in the story model);
 * 0 < fade <= 4, diagnosed by the parser with the authored value
 * and re-checked by the compiler (R18). Scripts without either
 * addition compile byte-identically.
 *
 * Batch 31 additions (SPEC-REFINEMENTS, additive): the scene-block
 * `weather` line gains an optional intensity word —
 * `weather <kind> [light|heavy]` — landing on the scene as
 * `weatherIntensity` (an unknown intensity is the compiler's
 * `dsl.unknownWeatherIntensity`, R24; no token = no field). And
 * the `hold` verb's prop form gains a `flip` keyword —
 * `hold <prop-kind> flip` — writing `holdFlip: true` beside
 * `hold` on the key (a plain hold writes false, `hold none`
 * clears both; R25). Scripts without either addition compile
 * byte-identically.
 *
 * Batch 27 additions (SPEC-INTERIORS, additive): a scene-block scalar
 * line `wall <#hex>` (at most one per block) switches the block's
 * background from 'horizon' to a 'room': the compiled background is
 * { kind: 'room', wall, floor, horizonY } — the wall colour as
 * authored, the floor from the block's `groundcolor` (default
 * #C89B6D indoors, NOT the horizon ground default), and horizonY as
 * for horizon (the `horizon` line, else the ground line). A room
 * never has a sun: a `sun` line in a block that also has `wall` is
 * the compiler's `dsl.sunIndoors` (compilation law in compiler.ts
 * R20, which amends R13's "always horizon" decision for wall blocks
 * only). Blocks without a `wall` line compile byte-identically.
 *
 * Batch 30 additions (SPEC-TRANSITIONS, additive): three forms.
 * (1) The face verb's expression and granular forms gain a trailing
 * `blend <dur>` suffix: the compiled face key carries
 * `faceBlend: <dur>` beside its face, and sampling blends the face
 * from the previously resolved face over [t, t + dur) (numeric
 * fields lerp; style ids switch at u = 0.5) — compilation law in
 * compiler.ts R21. The facing form takes no blend. (2) A new verb
 * `dance for <dur>`: sugar writing ordinary pose keys alternating
 * dance-a / dance-b every 1.0s while the key time is < t + dur
 * (compiler.ts R22). (3) A fifth camera action, `camera cut to
 * <x> <y> zoom <z>`: one camera key carrying `cut: true`; the
 * segment ENDING at it holds the starting key's state instead of
 * gliding (compiler.ts R23). Scripts without any of the three
 * compile byte-identically.
 *
 * Batch 14 additions (SPEC-CAMERA, additive): camera statements have NO
 * member — the literal word `camera` sits in the member position as the
 * statement's SUBJECT (see DSL_CAMERA_SUBJECT / DSL_CAMERA_VERBS below).
 * `camera` is therefore a RESERVED word: a cast member may not be named
 * 'camera' (scene/story validation must reject such a cast — a member
 * named 'camera' would be unreachable, since the parser always reads
 * the word as the camera subject). `reset` is parser sugar: it expands
 * at parse time to `set 540 960 zoom 1` and has no AST node of its own.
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
import { listPresetIds } from '../character/presets';
import { listExampleSceneIds } from '../scene/exampleScenes';
import { PROP_KIND_IDS } from '../props/registry';

/** Where a referenced id must come from. */
export type KnownIdSource =
  | 'pose-library'
  | 'example-scenes'
  | 'scene-cast'
  | 'prop-kinds'
  | 'character-presets';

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
 * - 'color'      a `#RRGGBB` hex colour literal (scene-block colours;
 *                a lexer COLOR token — the colour-vs-comment rule is
 *                lexer law in lexer.ts)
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
  | 'string'
  | 'color';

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
  occurrence: 'exactly-one-first' | 'exactly-one' | 'one-or-more';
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
    occurrence: 'one-or-more',
    syntax: 'scene <scene-id>',
    summary:
      'Selects a scene by example-scene id. Batch 15 alternative: ' +
      '`scene new <scene-name>` opens a custom-scene block ' +
      '(DSL_SCENE_BLOCK_LINES) instead. Batch 20: several selections ' +
      'may appear before the statements — the first opens the story ' +
      'and later ones are the targets of `cut` statements — but all ' +
      'selections in one script share ONE form (example headers or ' +
      'scene blocks, never mixed). Scene names must be unique.',
    args: [{ name: 'scene', kind: 'scene-id', source: 'example-scenes' }],
  },
];

/**
 * One line of a custom-scene block (Batch 15, SPEC-PROPS). The block
 * is opened by `scene new <scene-name>` (a variant of the `scene`
 * header, not a block line) and runs until the first `at` statement.
 */
export interface DslSceneLinePattern {
  keyword: string;
  args: DslArgPattern[];
  syntax: string;
  summary: string;
  /** Occurrence law within one scene block. */
  occurrence: 'exactly-one' | 'at-most-one' | 'any';
}

/**
 * The custom-scene block lines (Batch 15, SPEC-PROPS), in authored
 * order preference (the parser accepts them in any order within the
 * block). Compilation law — defaults (sky #BFE7FF, ground #8ED081,
 * horizon = the ground line), the 1080×1920 stage, id uniqueness and
 * known-id checks — lives in the compiler, not this table.
 */
export const DSL_SCENE_BLOCK_LINES: readonly DslSceneLinePattern[] = [
  {
    keyword: 'ground',
    occurrence: 'exactly-one',
    syntax: 'ground <groundLineY>',
    summary:
      "The scene's ground line in stage coordinates: every cast " +
      "member's ground rests exactly on it. REQUIRED in a custom " +
      "scene — its absence is the compiler's `dsl.missingGround`.",
    args: [{ name: 'y', kind: 'number' }],
  },
  {
    keyword: 'sky',
    occurrence: 'at-most-one',
    syntax: 'sky <#hex>',
    summary: "The horizon background's sky colour (default #BFE7FF).",
    args: [{ name: 'colour', kind: 'color' }],
  },
  {
    keyword: 'groundcolor',
    occurrence: 'at-most-one',
    syntax: 'groundcolor <#hex>',
    summary:
      "The horizon background's ground colour (default #8ED081). " +
      "In a block that also has a `wall` line it is instead the " +
      "room's floor colour (indoor default #C89B6D).",
    args: [{ name: 'colour', kind: 'color' }],
  },
  {
    keyword: 'wall',
    occurrence: 'at-most-one',
    syntax: 'wall <#hex>',
    summary:
      'Interiors (Batch 27, SPEC-INTERIORS): switches the scene ' +
      "background to a room — { kind: 'room', wall: <this colour>, " +
      "floor: the block's groundcolor (default #C89B6D), horizonY } " +
      '— rendered as wall/floor bands like the horizon bands, but ' +
      'a room never has a sun: a `sun` line in the same block is a ' +
      'compile error (`dsl.sunIndoors`, compiler.ts R20). Without ' +
      'this line the background stays a horizon.',
    args: [{ name: 'colour', kind: 'color' }],
  },
  {
    keyword: 'horizon',
    occurrence: 'at-most-one',
    syntax: 'horizon <y>',
    summary:
      'Where the backdrop changes from sky to ground, in stage ' +
      'coordinates (default: the ground line). Independent of ' +
      '`ground`: the horizon is paint, the ground line is footing.',
    args: [{ name: 'y', kind: 'number' }],
  },
  {
    keyword: 'sun',
    occurrence: 'at-most-one',
    syntax: 'sun <x> <y> <r> <#hex>',
    summary: 'An optional sun disc on the horizon background: centre (x, y), radius r, colour.',
    args: [
      { name: 'x', kind: 'number' },
      { name: 'y', kind: 'number' },
      { name: 'r', kind: 'number' },
      { name: 'colour', kind: 'color' },
    ],
  },
  {
    keyword: 'weather',
    occurrence: 'at-most-one',
    syntax: 'weather <kind> [light|heavy]',
    summary:
      "The scene's weather (Batch 25, SPEC-WEATHER): 'rain' or " +
      "'snow' — a deterministic screen-space particle field derived " +
      'from (kind, t), drawn over the world and under the captions. ' +
      'Absent = no weather. An unknown kind is a compile error ' +
      "(compiler.ts R18, `dsl.unknownWeather`). Batch 31 " +
      '(SPEC-REFINEMENTS §1): an optional intensity word — ' +
      "`weather rain heavy`, `weather snow light` — lands on the " +
      'scene as `weatherIntensity` and changes only the element ' +
      'count / fall speed; an unknown intensity is a compile error ' +
      '(compiler.ts R24, `dsl.unknownWeatherIntensity`), and no ' +
      'intensity token = no field (normal intensity). Custom ' +
      'scenes only: the example-scene form has no scene block to ' +
      'hold the line.',
    args: [
      { name: 'kind', kind: 'name' },
      { name: 'intensity', kind: 'name', optional: true },
    ],
  },
  {
    keyword: 'prop',
    occurrence: 'any',
    syntax: 'prop <kind> as <id> at <x> <y> [scale <s>] [front]',
    summary:
      "Places one prop: (x, y) is its ground contact point in stage " +
      'coordinates, scale defaults to 1 (range 0.25..4, validation ' +
      "law), and the layer defaults to 'back' — `front` draws it " +
      'after the cast instead of before.',
    args: [
      { name: 'kind', kind: 'name', source: 'prop-kinds' },
      { name: 'as', kind: 'keyword', literal: 'as' },
      { name: 'id', kind: 'name' },
      { name: 'at', kind: 'keyword', literal: 'at' },
      { name: 'x', kind: 'number' },
      { name: 'y', kind: 'number' },
      { name: 'scale', kind: 'keyword', literal: 'scale', optional: true },
      { name: 'factor', kind: 'number', optional: true },
      { name: 'front', kind: 'keyword', literal: 'front', optional: true },
    ],
  },
  {
    keyword: 'cast',
    occurrence: 'any',
    syntax: 'cast <preset-id> as <member> at <x> [pose <pose-id>] [facing <dir>]',
    summary:
      'Adds one cast member built from a character preset: x is the ' +
      "stage x of the member's ground point; pose defaults to rest " +
      "and facing to right. The member id 'camera' is reserved " +
      '(DSL_RESERVED_WORDS) and rejected by validation.',
    args: [
      { name: 'preset', kind: 'name', source: 'character-presets' },
      { name: 'as', kind: 'keyword', literal: 'as' },
      { name: 'member', kind: 'name' },
      { name: 'at', kind: 'keyword', literal: 'at' },
      { name: 'x', kind: 'number' },
      { name: 'pose', kind: 'keyword', literal: 'pose', optional: true },
      { name: 'poseId', kind: 'pose-id', source: 'pose-library', optional: true },
      ...FACING_SUFFIX,
    ],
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
    syntax:
      'face left|right | face <expression-id> [blend <dur>] | ' +
      'face eyes <style> [mouth <style>] [brows <style>] [blend <dur>]',
    summary:
      "Three forms, disambiguated by the token after 'face'. (1) " +
      "'face left|right' (v0.1): sets the member's facing key at t " +
      '(a step value, never blended). (2) Batch 18 (SPEC-EXPRESSIONS): ' +
      "'face <expression-id>' writes a key at t carrying the named " +
      "expression's COMPLETE FaceSpec from the expression registry " +
      '(neutral / happy / joyful / sad / surprised / angry / worried / ' +
      'sleepy / thinking), merged onto nothing. (3) Batch 18 granular: ' +
      "'face eyes <style> [mouth <style>] [brows <style>]' — any " +
      'non-empty subset of the aspects, in that fixed order — merges ' +
      "the named aspects' STYLE ids onto the member's tracked face " +
      '(seeded from the scene character\'s face, cumulative) and ' +
      'writes the merged full face. Face state is a STEP track like ' +
      'facing: the active face changes exactly at the key\'s t and ' +
      'never blends — with ONE exception (Batch 30, SPEC-TRANSITIONS): ' +
      'forms (2) and (3) may end with `blend <dur>` (dur > 0), which ' +
      'writes `faceBlend: <dur>` on the key; inside [t, t + dur) the ' +
      'sampled face blends from the previously resolved face (numeric ' +
      'fields lerp linearly, style ids switch at u = 0.5), and from ' +
      't + dur on the face is exactly the key\'s face. The blend rides ' +
      'with the face at a shared t: a statement carrying one sets it, ' +
      'one without leaves an existing blend standing, and two different ' +
      'blends at one t conflict. Same-time law: two face statements at ' +
      'one t merge on disjoint aspects; the same aspect twice (or any ' +
      'statement beside a named expression, which touches all three) ' +
      'is a conflict error. Unknown expression/style ids are errors ' +
      "listing the valid ids; a bare 'face' is an error.",
    args: [
      { name: 'direction', kind: 'facing', optional: true },
      { name: 'expression', kind: 'name', optional: true },
      { name: 'blend', kind: 'keyword', literal: 'blend', optional: true },
      { name: 'blendSeconds', kind: 'number', optional: true },
    ],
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
    syntax: 'hold <dur> | hold <prop-kind> [flip] | hold none',
    summary:
      'Two forms, told apart by the argument token (word = prop form, ' +
      'number = duration). (1) v0.2 hold sugar (P2): `hold <dur>` writes ' +
      "one key at t + dur carrying ONLY the member's tracked pose (the " +
      'pose id when it is a plain id, otherwise the inline pose), so the ' +
      'state at t holds unchanged until t + dur; x and facing carry ' +
      'forward naturally and are never overwritten. (2) Batch 26 ' +
      '(SPEC-HELD): `hold <prop-kind>` writes `hold: <kind>` on the key ' +
      "at t — from t on the member holds that prop in the right hand; " +
      '`hold none` writes `hold: null` (explicitly empty-handed; the ' +
      "string 'none' is never stored). Hold is a STEP field like facing: " +
      'it changes exactly at the key\'s t and carries forward until the ' +
      'next hold key. It merges/conflicts at a shared t as ONE field ' +
      'under the usual law (two different holds at one t conflict). An ' +
      'unknown kind is a compile error (`dsl.unknownPropKind`, the ' +
      'prop-kind error family). A "give" is two statements at the same ' +
      "t: the giver's `hold none` and the receiver's `hold <kind>`. " +
      'Batch 31 (SPEC-REFINEMENTS §2): `hold <prop-kind> flip` also ' +
      'writes `holdFlip: true` beside `hold` on the key (a plain hold ' +
      'writes `holdFlip: false`; `hold none` clears both) — the held ' +
      "prop's local x is mirrored before the facing mirror, so an " +
      'asymmetric prop (the watering-can) can pour forward. `flip` ' +
      'rides the hold field group: two different flips at one t are ' +
      'a key conflict (compiler.ts R25).',
    args: [
      { name: 'seconds', kind: 'number', optional: true },
      { name: 'kind', kind: 'name', source: 'prop-kinds', optional: true },
      { name: 'flip', kind: 'keyword', literal: 'flip', optional: true },
    ],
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
  {
    verb: 'jump',
    syntax: 'jump for <dur> [height <n>]',
    summary:
      'Vertical motion (Batch 19, SPEC-POSES-PLUS): sugar writing three ' +
      'ordinary yOff keys — launch { yOff: 0, ease: \'smooth\' } at t, ' +
      'apex { yOff: -height, ease: \'smooth\' } at t + dur/2, landing ' +
      '{ yOff: 0 } at t + dur (yOff is down-positive stage space, so ' +
      'the peak is negative). Height defaults to 90 stage pixels; ' +
      'duration and height must be positive, with the authored values ' +
      'in the error messages. The keys merge/conflict on yOff (and ' +
      'ease) exactly like any other key fields. Pairs with `pose jump` ' +
      'authored separately — the verb itself sets no pose.',
    args: [
      { name: 'for', kind: 'keyword', literal: 'for' },
      { name: 'seconds', kind: 'number' },
      { name: 'height', kind: 'keyword', literal: 'height', optional: true },
      { name: 'heightPx', kind: 'number', optional: true },
    ],
  },
  {
    verb: 'dance',
    syntax: 'dance for <dur>',
    summary:
      'Dance sugar (Batch 30, SPEC-TRANSITIONS): writes ordinary ' +
      'pose keys — dance-a at t, then alternating dance-b / dance-a ' +
      'every 1.0s while the key time is < t + dur (so `dance for ' +
      '3.5` at t=2 writes keys at 2, 3, 4, 5, and `dance for 5` ' +
      'writes 2..6). The keys are plain pose keys, NOT marked ' +
      'generated: they merge/conflict under the usual same-time law, ' +
      'and the tracked pose ends as the last written pose. Duration ' +
      'must be positive, with the authored value in the error ' +
      'message. The verb sets no x/facing/face — pair it with other ' +
      'statements for those.',
    args: [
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

/**
 * The camera subject word (Batch 14, SPEC-CAMERA). Camera statements
 * replace the <member> slot of DSL_AT_PREFIX with this literal:
 * `at <t>: camera <action> ...`. See DSL_AT_CAMERA_PREFIX.
 */
export const DSL_CAMERA_SUBJECT = 'camera';

/** The cut marker word (Batch 20, SPEC-SCENES): `at <t>: cut to <scene-name>`. */
export const DSL_CUT_SUBJECT = 'cut';

/**
 * Reserved words that may not be used as cast member ids: 'camera'
 * (Batch 14 — the parser reads it in member position as the camera
 * subject) and 'cut' (Batch 20 — it opens a scene cut in member
 * position). A member with either name could never be addressed.
 * Scene/story validation should reject a cast containing one of these
 * ids (enforcement lives in the validators, not this table).
 */
export const DSL_RESERVED_WORDS: readonly string[] = [DSL_CAMERA_SUBJECT, DSL_CUT_SUBJECT];

/** True when `word` is a reserved word (may not name a cast member). */
export function isReservedWord(word: string): boolean {
  return DSL_RESERVED_WORDS.includes(word);
}

/** The prefix of every camera statement: `at <t>: camera`. */
export const DSL_AT_CAMERA_PREFIX: readonly DslArgPattern[] = [
  { name: 'at', kind: 'keyword', literal: 'at' },
  { name: 't', kind: 'number' },
  { name: 'camera', kind: 'keyword', literal: 'camera' },
];

/**
 * The camera actions (Batch 14, SPEC-CAMERA): the verbs of a camera
 * statement, `at <t>: camera <action> ...`. Same pattern shape as
 * DSL_VERBS, but the subject is the camera, not a cast member, and the
 * patterns compile to CameraKey entries on the story's camera track —
 * they touch no member state and no dialogue. Zoom's legal range
 * (0.5..4) is validation law, not grammar; x/y are any finite stage
 * coordinates (the sample-time centre clamp handles edges).
 */
export const DSL_CAMERA_VERBS: readonly DslVerbPattern[] = [
  {
    verb: 'set',
    syntax: 'set <x> <y> zoom <z>',
    summary:
      'Writes one camera key at t: frame centre (x, y) in stage ' +
      'coordinates and zoom factor z (frame size = stage / z).',
    args: [
      { name: 'x', kind: 'number' },
      { name: 'y', kind: 'number' },
      { name: 'zoom', kind: 'keyword', literal: 'zoom' },
      { name: 'z', kind: 'number' },
    ],
  },
  {
    verb: 'move',
    syntax: 'move to <x> <y> zoom <z> over <dur> [smooth]',
    summary:
      "Writes a key at t carrying the camera's current state (tracked " +
      'in file order; initial { x: 540, y: 960, zoom: 1 }) and the ' +
      "target key at t + dur. 'smooth' eases the segment starting at " +
      'the t key. Same merge/conflict law as member keys.',
    args: [
      { name: 'to', kind: 'keyword', literal: 'to' },
      { name: 'x', kind: 'number' },
      { name: 'y', kind: 'number' },
      { name: 'zoom', kind: 'keyword', literal: 'zoom' },
      { name: 'z', kind: 'number' },
      { name: 'over', kind: 'keyword', literal: 'over' },
      { name: 'seconds', kind: 'number' },
      SMOOTH_SUFFIX,
    ],
  },
  {
    verb: 'reset',
    syntax: 'reset',
    summary:
      'Parser sugar for `set 540 960 zoom 1` (the static full-stage ' +
      'frame): expands at parse time, so the AST and the compiled ' +
      'camera track see only a set key.',
    args: [],
  },
  {
    verb: 'follow',
    syntax: 'follow <member> [zoom <z>] [smooth]',
    summary:
      'Camera follow (Batch 24, SPEC-CAMERA-FOLLOW): writes one ' +
      'camera key at t carrying `follow: <member>` — at sample time ' +
      "the frame centre tracks the member's ground point (member " +
      'x, active-scene ground line − 400) instead of a fixed centre. ' +
      'The key always carries an explicit zoom: the authored `zoom ' +
      '<z>` when given, else the tracked camera zoom. `smooth` ' +
      'eases the segment starting at the created key, like the ' +
      'other camera verbs. An unknown member is a compile error. ' +
      'Follow ends when any other camera statement lands.',
    args: [
      { name: 'member', kind: 'member-id', source: 'scene-cast' },
      { name: 'zoom', kind: 'keyword', literal: 'zoom', optional: true },
      { name: 'z', kind: 'number', optional: true },
      SMOOTH_SUFFIX,
    ],
  },
  {
    verb: 'cut',
    syntax: 'cut to <x> <y> zoom <z>',
    summary:
      'Camera cut (Batch 30, SPEC-TRANSITIONS): writes one camera ' +
      'key at t carrying the target centre/zoom plus `cut: true`. ' +
      'The segment ENDING at the key does not glide: sampling holds ' +
      "the starting key's resolved centre/zoom for the whole " +
      "segment, and the cut key's state applies as a step exactly " +
      'at t. The tracked camera state retargets to the target (and ' +
      'any follow ends), exactly as for `set`. Same merge/conflict ' +
      'law as the other camera verbs, with `cut` as one more key ' +
      'field. Cut takes explicit x/y/zoom only — no follow form. ' +
      'Not to be confused with the story-level `cut to ' +
      '<scene-name>` statement, which sits in member position.',
    args: [
      { name: 'to', kind: 'keyword', literal: 'to' },
      { name: 'x', kind: 'number' },
      { name: 'y', kind: 'number' },
      { name: 'zoom', kind: 'keyword', literal: 'zoom' },
      { name: 'z', kind: 'number' },
    ],
  },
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

/** Look up a scene-block line pattern by keyword; undefined otherwise. */
export function getSceneLinePattern(keyword: string): DslSceneLinePattern | undefined {
  return DSL_SCENE_BLOCK_LINES.find((l) => l.keyword === keyword);
}

/** All scene-block line keywords, in grammar order. */
export function listSceneLineKeywords(): string[] {
  return DSL_SCENE_BLOCK_LINES.map((l) => l.keyword);
}

/** True when `word` opens a custom-scene block line. */
export function isSceneLineKeyword(word: string): boolean {
  return getSceneLinePattern(word) !== undefined;
}

/** All verb tokens, in grammar order. */
export function listVerbs(): string[] {
  return DSL_VERBS.map((v) => v.verb);
}

/** True when `word` is a known verb token. */
export function isVerb(word: string): boolean {
  return getVerbPattern(word) !== undefined;
}

/** Look up a camera action pattern by token; undefined for unknown actions. */
export function getCameraVerbPattern(verb: string): DslVerbPattern | undefined {
  return DSL_CAMERA_VERBS.find((v) => v.verb === verb);
}

/** All camera action tokens, in grammar order. */
export function listCameraVerbs(): string[] {
  return DSL_CAMERA_VERBS.map((v) => v.verb);
}

/** True when `word` is a known camera action token. */
export function isCameraVerb(word: string): boolean {
  return getCameraVerbPattern(word) !== undefined;
}

/** The prefix of every cut statement: `at <t>: cut`. */
export const DSL_AT_CUT_PREFIX: readonly DslArgPattern[] = [
  { name: 'at', kind: 'keyword', literal: 'at' },
  { name: 't', kind: 'number' },
  { name: 'cut', kind: 'keyword', literal: 'cut' },
];

/**
 * The story-level statements (Batch 20, SPEC-SCENES): statements
 * whose member slot carries a marker word instead of a cast member
 * (like camera statements, but acting on the STORY, not the
 * camera). Currently just `cut`. Same pattern shape as DSL_VERBS;
 * the patterns compile to entries in the story's `scenes` cut list
 * and touch no member track, dialogue or camera state. The target
 * name resolves against the script's own scene selections (not a
 * global registry), so it carries no known-id source here.
 */
export const DSL_STORY_VERBS: readonly DslVerbPattern[] = [
  {
    verb: 'cut',
    syntax: 'cut to <scene-name> [fade <dur>]',
    summary:
      'Hard cut: at t the story switches to the named scene (one of ' +
      "the script's scene selections). t must be > 0 — the first " +
      'selection already opens the story at t=0; the name must be a ' +
      'defined scene; two cuts may not share a t. Cutting to the ' +
      'currently active scene is legal (a re-cut). Member tracks are ' +
      'global and absolute-time, so member state carries across the ' +
      'cut unchanged. Batch 25 (SPEC-WEATHER): the optional ' +
      '`fade <dur>` suffix writes `fade` onto the compiled SceneCut ' +
      '— the drawn frame then fades through black around the cut ' +
      'instant (fully black exactly at t, clear fade/2 either side), ' +
      'while the scene switch itself stays an instant step at t. ' +
      '0 < fade <= 4; without the suffix the cut is a plain hard cut ' +
      'and no `fade` field is emitted.',
    args: [
      { name: 'to', kind: 'keyword', literal: 'to' },
      { name: 'scene', kind: 'name' },
      { name: 'fade', kind: 'keyword', literal: 'fade', optional: true },
      { name: 'seconds', kind: 'number', optional: true },
    ],
  },
];

/** Look up a story-level verb pattern by token; undefined otherwise. */
export function getStoryVerbPattern(verb: string): DslVerbPattern | undefined {
  return DSL_STORY_VERBS.find((v) => v.verb === verb);
}

/** All story-level verb tokens, in grammar order. */
export function listStoryVerbs(): string[] {
  return DSL_STORY_VERBS.map((v) => v.verb);
}

/** True when `word` is a known story-level verb token. */
export function isStoryVerb(word: string): boolean {
  return getStoryVerbPattern(word) !== undefined;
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
    case 'prop-kinds':
      return [...PROP_KIND_IDS];
    case 'character-presets':
      return listPresetIds();
  }
}
