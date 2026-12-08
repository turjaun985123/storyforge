/**
 * storyforge / character-builder — story DSL: parser (text -> AST).
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-DSL.md, "Grammar" + the canonical example.
 * This module is the SECOND stage of the DSL pipeline:
 *
 *   script text --lexer.ts--> Token[] --parser.ts (this file)--> DslAst
 *   DslAst --compiler.ts--> StorySpec
 *
 * The parser is purely SYNTACTIC. It knows the grammar (headers, the
 * `at <t>:` statement forms, the verbs pose / move / walk / face /
 * scale / place / hold / say / jump, and the `smooth` / `facing <dir>` suffixes) but
 * nothing about scenes, members, poses, or key compilation — name
 * resolution and all compilation law live in compiler.ts, semantic range
 * checks in validateStory. A script that parses clean can still fail
 * compilation.
 *
 * DSL v0.2 additions (SPEC-DSL-V02, additive — every v0.1 script parses
 * exactly as before):
 * - `pose <id> in <dur> [smooth] [facing <dir>]`: the optional `in <dur>`
 *   transition duration is recorded on PoseStatement.transitionDur.
 * - `hold <dur>`: a new HoldStatement (kind 'hold').
 * - `walk ... cycles <n> [facing <dir>]`: the optional facing suffix is
 *   recorded on WalkStatement.facing.
 * What these MEAN (arrival keys, hold keys, walk auto-facing) is
 * compilation law in compiler.ts, not the parser's business.
 *
 * Batch 13 addition (SPEC-DIALOGUE, additive):
 * - `say "<text>" for <dur>`: a new SayStatement (kind 'say') carrying
 *   the DECODED string text and the duration. What a say compiles to
 *   (a DialogueLine; same-member overlap and story-end checks) is
 *   compilation/validation law, not the parser's business.
 *
 * Batch 15 addition (SPEC-PROPS, additive):
 * - A story selects its scene EITHER with the v0.1 `scene
 *   <example-scene-id>` header OR with a custom-scene BLOCK:
 *   `scene new <scene-name>` followed by scene-block lines — `ground
 *   <y>`, `sky <#hex>`, `groundcolor <#hex>`, `horizon <y>`, `sun
 *   <x> <y> <r> <#hex>`, `prop <kind> as <id> at <x> <y> [scale <s>]
 *   [front]`, `cast <preset-id> as <member> at <x> [pose <pose-id>]
 *   [facing <dir>]` — until the first `at` statement. The block lands
 *   in DslAst.sceneBlock (a SceneBlock); the example form keeps
 *   landing in DslAst.scene, and the two forms are mutually
 *   exclusive (mixing the forms in one script is diagnosed as such;
 *   the parser never lets both forms into the AST, so the
 *   compiler's own both-forms check stays silent). Batch 27 note:
 *   the block also accepts a `wall <#hex>` line (see the Batch 27
 *   paragraph below). Batch 20 note:
 *   a second `scene` line of the SAME form is no longer an error —
 *   it opens a further scene selection (see the Batch 20 paragraph
 *   above); only mixing forms stays an error. A scene-block line after the first `at`
 *   statement, or outside a block, is a diagnostic. `ground` is
 *   REQUIRED by the spec, but its absence is diagnosed by the
 *   COMPILER (`dsl.missingGround`, R13), not here: the compiler
 *   folds parse diagnostics in and keeps compiling, so a
 *   parser-side diagnostic would duplicate it. Scalar block lines
 *   (ground / sky / groundcolor / wall /
 *   horizon / sun / weather) are at most one each; a duplicate is a diagnostic
 *   and the FIRST value stands. Everything semantic — defaults,
 *   known kind/preset/pose ids, duplicate prop/member ids, scale
 *   range — is compilation law, not the parser's business. Colours
 *   arrive as lexer 'color' tokens (see lexer.ts for the pinned
 *   colour-vs-comment rule); a malformed colour (`#FFF`, `#GGGGGG`)
 *   lexes as a comment, so the line simply ends early and the colour
 *   expectation reports end-of-line.
 *
 * Batch 20 addition (SPEC-SCENES, additive):
 * - MULTIPLE scene selections: a script may carry several scene
 *   blocks before its statements — each is either a `scene
 *   <example-scene-id>` header or a `scene new <name>` block — and
 *   the FIRST selection is the opening scene. All selections in one
 *   script share ONE form: mixing an example header with a `scene
 *   new` block stays the both-forms diagnostic (the props-golden
 *   both-scene-forms case pins it — fixture wins over the spec's
 *   looser prose), and the rejected block's lines are consumed
 *   silently exactly as before. Each `scene new` block owns its
 *   scalar-line set (a second block may author its own `ground`).
 *   The selections land in DslAst.scenes in file order; the legacy
 *   DslAst.scene / DslAst.sceneBlock fields keep carrying the FIRST
 *   selection of their form for older consumers.
 * - `at <t>: cut to <scene-name>`: a new CutStatement (kind 'cut')
 *   — a story-level statement with NO member; the word `cut` sits
 *   in the member position like `camera` does, so `cut` is likewise
 *   a reserved word (a cast member named 'cut' can never be
 *   addressed). The parser records t + target name verbatim; what a
 *   cut compiles to (the StorySpec.scenes cut list, the t > 0 /
 *   unknown-name / same-t-conflict law) is compilation law in
 *   compiler.ts (R16), not the parser's business.
 *
 * Batch 19 addition (SPEC-POSES-PLUS, additive):
 * - `jump for <dur> [height <n>]`: a new JumpStatement (kind 'jump')
 *   carrying the duration and the optional height (absent = the
 *   compiler's default 90 stage pixels). What a jump compiles to
 *   (three yOff keys — launch / apex / landing) is compilation law
 *   in compiler.ts (R15), not the parser's business. Non-positive
 *   duration / height are diagnosed HERE, with the authored values
 *   in the message — the same parser-side treatment as `hold` /
 *   `say` durations — and the compiler re-checks them (R15) for
 *   ASTs that did not come through this parser.
 *
 * Batch 18 addition (SPEC-EXPRESSIONS, additive):
 * - The `face` verb gains two forms beside the v0.1 facing form
 *   (`face left|right`, unchanged): `face <expression-id>`
 *   (ExpressionStatement, kind 'expression') and `face eyes <style>
 *   [mouth <style>] [brows <style>]` (FaceStylesStatement, kind
 *   'face-styles') — any non-empty subset of the three aspects, in
 *   that fixed order, each at most once; an out-of-order or repeated
 *   aspect is a diagnostic. Disambiguation is by the token after
 *   `face`: 'left' / 'right' = the facing verb, 'eyes' / 'mouth' /
 *   'brows' = the granular form, any other word = an expression id;
 *   nothing after `face` is a diagnostic (an empty face statement).
 *   The parser records ids verbatim — whether an expression or
 *   style id EXISTS is compilation law (compiler.ts R14), exactly
 *   like pose ids.
 *
 * Batch 24 addition (SPEC-CAMERA-FOLLOW, additive):
 * - A fourth camera action: `camera follow <member> [zoom <z>]
 *   [smooth]` (CameraFollowStatement, kind 'camera-follow'). The
 *   parser records the member name verbatim, the optional zoom and
 *   the smooth flag; whether the member EXISTS, the tracked-zoom
 *   inheritance, the nominal x/y written on the key and the
 *   glide-off behaviour of a later `move` are compilation law
 *   (compiler.ts R17), not the parser's business. Unlike `reset`,
 *   `follow` has its own AST node — it does not expand at parse
 *   time, because the key it compiles to depends on tracked state.
 *
 * Batch 26 addition (SPEC-HELD, additive):
 * - The `hold` verb gains a second form beside the v0.2 duration
 *   sugar: `hold <prop-kind>` and `hold none` (HoldPropStatement,
 *   kind 'hold-prop'). The two forms are told apart by the token
 *   after `hold`: a NUMBER is the v0.2 duration, a WORD is a prop
 *   kind id — or the word 'none', which the parser maps to
 *   propKind null (explicitly empty-handed; the string 'none' is
 *   never stored). The kind word is recorded verbatim otherwise —
 *   whether it names a real registry kind is compilation law
 *   (compiler.ts R19, `dsl.unknownPropKind`), exactly like prop
 *   kinds in scene blocks. `hold <dur>` scripts parse exactly as
 *   before.
 *
 * Batch 30 additions (SPEC-TRANSITIONS, additive):
 * - `face <expression-id> blend <dur>` and the granular form with
 *   a trailing `blend <dur>`: ExpressionStatement and
 *   FaceStylesStatement gain an optional `blend` (blend seconds,
 *   > 0). The suffix is told apart from the expression/style ids
 *   because it comes AFTER them, as the line's last two tokens.
 *   What a blend compiles to (Keyframe.faceBlend — the face key
 *   blends from the previously resolved face over the window) is
 *   compilation law (compiler.ts R21) and sampling law
 *   (SPEC-TRANSITIONS §1), not the parser's business. A
 *   non-positive blend is diagnosed HERE with the authored value,
 *   like the jump/hold/say durations, and re-checked by the
 *   compiler (R21). The v0.1 `face left|right` form takes NO blend
 *   (facing never blends).
 * - `dance for <dur>`: a new DanceStatement (kind 'dance')
 *   carrying the duration. What it compiles to (ordinary pose
 *   keys alternating dance-a / dance-b every 1.0s) is
 *   compilation law (compiler.ts R22), not the parser's
 *   business. A non-positive duration is diagnosed HERE, like
 *   jump's, and re-checked by the compiler (R22).
 * - A fifth camera action: `camera cut to <x> <y> zoom <z>`
 *   (CameraCutStatement, kind 'camera-cut'). The parser records
 *   the target centre/zoom verbatim; that the key it compiles to
 *   carries `cut: true` — and that the segment ENDING at it holds
 *   the previous camera state instead of gliding — is
 *   compilation law (compiler.ts R23) and sampling law
 *   (SPEC-TRANSITIONS §3). Unlike `reset`, `cut` keeps its own
 *   AST node — it does not expand at parse time. `cut` in CAMERA
 *   position is an action word only: the story-level
 *   `at <t>: cut to <scene-name>` statement (Batch 20) sits in
 *   MEMBER position and is untouched.
 *
 * Batch 31 additions (SPEC-REFINEMENTS, additive):
 * - The scene-block `weather` line gains an optional intensity
 *   word: `weather <kind> [light|heavy]`. The word is recorded
 *   VERBATIM on SceneBlock.weatherIntensity beside the kind —
 *   whether it names a legal intensity ('light' / 'heavy') is
 *   compilation law (compiler.ts R24), exactly like the kind
 *   itself (R18). No intensity token = no field, and the block
 *   parses exactly as in Batch 25.
 * - The held-prop form gains a `flip` keyword: `hold <kind> flip`
 *   (HoldPropStatement.flip, recorded only when authored). It
 *   rides AFTER the kind id and is never accepted after 'none'
 *   (an empty hand has nothing to flip — a `flip` there is left
 *   for endOfLine to reject). What it compiles to
 *   (Keyframe.holdFlip) is compilation law (compiler.ts R25).
 *
 * Batch 27 addition (SPEC-INTERIORS, additive):
 * - A scene-block scalar line `wall <#hex>` (at most one per
 *   block, like the other scalars; the FIRST value stands on a
 *   duplicate). The colour is recorded verbatim on
 *   SceneBlock.wallColor — that the line switches the scene's
 *   background to a room, where its floor comes from, and that a
 *   `sun` line in the same block is an error are compilation law
 *   (compiler.ts R20), not the parser's business. Blocks without
 *   a wall line parse exactly as before.
 *
 * Batch 25 additions (SPEC-WEATHER, additive):
 * - A scene-block scalar line `weather <kind>` (at most one per
 *   block, like the other scalars; the FIRST value stands on a
 *   duplicate). The kind word is recorded VERBATIM on
 *   SceneBlock.weather — whether it names a real kind ('rain' /
 *   'snow') is compilation law (compiler.ts R18,
 *   `dsl.unknownWeather`), exactly like prop kinds. Blocks are the
 *   only place the line can appear: the example-scene form has no
 *   block, so there is no weather syntax for it.
 * - `cut to <scene-name> fade <dur>`: the CutStatement gains an
 *   optional `fade` (fade-through-black duration in seconds). The
 *   range law (0 < fade <= 4) is diagnosed HERE with the authored
 *   value, like the jump/hold/say durations, and re-checked by the
 *   compiler (R18) for ASTs that did not come through this parser.
 *   What a fade compiles to (SceneCut.fade) is compilation law.
 *
 * Batch 14 addition (SPEC-CAMERA, additive):
 * - Camera statements have NO member: the literal word `camera` sits
 *   in the member position as the statement's SUBJECT, so `camera` is
 *   a reserved word — a cast member named 'camera' can never be
 *   addressed and scene/story validation must reject such a cast.
 *   Three actions: `camera set <x> <y> zoom <z>` (CameraSetStatement,
 *   kind 'camera-set'), `camera move to <x> <y> zoom <z> over <dur>
 *   [smooth]` (CameraMoveStatement, kind 'camera-move'), and
 *   `camera reset`. DESIGN DECISION: `reset` expands AT PARSE TIME to
 *   a CameraSetStatement { x: 540, y: 960, zoom: 1 } (the static
 *   full-stage frame) — the AST has no reset node, so the compiler
 *   only ever sees set/move. What camera statements compile to
 *   (CameraKey entries, tracked current state for `move`, the
 *   merge/conflict law, zoom range) is compilation/validation law,
 *   not the parser's business.
 *
 * Error law (SPEC-DSL): errors are diagnostics with line numbers, never
 * stack traces. parse() collects ALL errors — it never throws and never
 * fails fast. Each malformed line yields one or more diagnostics and is
 * dropped from the AST (no partial statements); parsing resumes at the
 * next line. Callers MUST treat any non-empty diagnostics list as "no
 * AST worth compiling" (the compiler refuses on diagnostics, so no
 * partial StorySpec can escape).
 *
 * LEXER CONTRACT (the landed lexer.ts API, aligned in the DSL CI
 * round — INTEGRATION-DSL seam 1):
 *
 *   tokenize(source: string): LexResult
 *   LexResult = { lines: LexedLine[], diagnostics: LexDiagnostic[] }
 *   LexedLine = { line: number, source: string, tokens: LexToken[] }
 *   LexToken = {
 *     kind: 'word' | 'number' | 'colon' | 'string' | 'color' | 'invalid',
 *     text: string,        // raw source text of the token
 *     line: number,        // 1-based
 *     column: number,      // 1-based, first character of the token
 *     value?: number,      // present on 'number' tokens
 *     stringValue?: string // present on 'string' tokens: the DECODED
 *                          // text (escapes \" and \\ resolved)
 *   }
 *
 * - 'color' is a `#RRGGBB` hex literal (Batch 15): `#` followed by
 *   exactly six hex digits and a non-word boundary. Any other `#`
 *   starts a comment — the full rule is pinned in lexer.ts.
 *
 * - '#' comments and blank lines produce no LexedLine, but line
 *   numbers always refer to the original script.
 * - 'word' covers identifiers AND keywords: pose ids like
 *   `wave-right` and member names are single word tokens. Keywords
 *   are recognised by the parser from word text, not by the lexer.
 * - 'number' is a well-formed numeric literal; a malformed numeral
 *   (e.g. `1.2.3`) arrives as an 'invalid' token plus a lexer
 *   diagnostic, and the parser reports "expected a number" where one
 *   is required.
 * - 'string' is a well-formed double-quoted literal (Batch 13); its
 *   decoded text rides on `stringValue`. An unterminated string or a
 *   bad escape arrives as an 'invalid' token plus a lexer diagnostic,
 *   and the parser reports "expected a quoted string" where one is
 *   required.
 * - The ':' after `at <t>` is its own 'colon' token, never glued to
 *   the number.
 * - Lexer diagnostics are folded into the parse diagnostics, so a
 *   caller sees every problem in one list.
 */

import type { Facing } from '../scene/types';
import { tokenize } from './lexer';
import type { LexToken } from './lexer';

/** The parser's token type: the lexer's LexToken, verbatim. */
type Token = LexToken;

export type { Facing } from '../scene/types';

// ---------------------------------------------------------------------------
// Diagnostics
// ---------------------------------------------------------------------------

/**
 * One parse problem. `line` is 1-based (the source line that caused it);
 * `column` is 1-based when a specific token is at fault, absent for
 * whole-script problems (e.g. a missing header).
 */
export interface DslDiagnostic {
  line: number;
  message: string;
  column?: number;
}

// ---------------------------------------------------------------------------
// AST
// ---------------------------------------------------------------------------

/** `story <name> duration <seconds>` — exactly one, first statement. */
export interface StoryHeader {
  kind: 'story';
  name: string;
  /** Story length in seconds, as authored (semantic range: compiler/validator). */
  duration: number;
  line: number;
}

/**
 * `scene <example-scene-id>` — one scene selection (v0.1: exactly
 * one, example scenes only; Batch 20: one of possibly several
 * selections, all of the same form — see SceneSelection).
 */
export interface SceneHeader {
  kind: 'scene';
  sceneId: string;
  line: number;
}

/**
 * One scene selection of a script (Batch 20, SPEC-SCENES): either
 * an example-scene header or a custom-scene block. A script's
 * selections all share one form (mixing forms is the both-forms
 * diagnostic); the FIRST selection is the opening scene.
 */
export type SceneSelection =
  | { form: 'example'; sceneId: string; line: number }
  | { form: 'block'; block: SceneBlock };

/**
 * `sun <x> <y> <r> <#hex>` — the sun disc of a custom scene's horizon
 * background (Batch 15, SPEC-PROPS). `color` is the `#RRGGBB` literal
 * exactly as authored (case preserved); mapping it onto the scene
 * model's background (and any case normalisation) is compilation law.
 */
export interface SceneSunLine {
  x: number;
  y: number;
  r: number;
  color: string;
  line: number;
}

/**
 * `prop <kind> as <id> at <x> <y> [scale <s>] [front]` — one prop
 * placement in a custom scene (Batch 15, SPEC-PROPS). (x, y) is the
 * prop's ground contact point in stage coordinates. `scale` is
 * absent when unauthored (the model default 1 is compilation law);
 * `front` is false unless the `front` suffix is authored (the layer
 * default 'back' likewise). Whether `kind` exists, ids are unique
 * and scale is in range is compilation/validation law.
 */
export interface PropLine {
  kind: string;
  id: string;
  x: number;
  y: number;
  scale?: number;
  front: boolean;
  line: number;
}

/**
 * `cast <preset-id> as <member> at <x> [pose <pose-id>] [facing
 * <dir>]` — one cast member of a custom scene (Batch 15, SPEC-PROPS).
 * `pose` / `facing` are absent when unauthored (defaults rest /
 * right are compilation law). Whether the preset and pose ids exist,
 * member ids are unique, and the member is not the reserved word
 * 'camera' is compilation/validation law.
 */
export interface CastLine {
  preset: string;
  member: string;
  x: number;
  pose?: string;
  facing?: Facing;
  line: number;
}

/**
 * A custom-scene block (Batch 15, SPEC-PROPS): the `scene new
 * <scene-name>` header plus its scene-block lines, in authored
 * order within `props` / `cast`. Scalar entries are absent when
 * unauthored — defaults (sky #BFE7FF, ground #8ED081, horizon = the
 * ground line) are compilation law. `groundLineY` is REQUIRED by the
 * spec; the field stays optional here so a ground-less block still
 * has an AST shape, and its absence is diagnosed by the compiler
 * (`dsl.missingGround`), not the parser. `groundLine` is the source line of the
 * `ground` entry when authored (absent otherwise), kept so later
 * diagnostics can point at it.
 */
export interface SceneBlock {
  kind: 'scene-block';
  name: string;
  /** 1-based source line of the `scene new` header. */
  line: number;
  groundLineY?: number;
  groundLine?: number;
  skyColor?: string;
  groundColor?: string;
  /**
   * `wall <#hex>` (Batch 27, SPEC-INTERIORS): the wall colour of
   * a room background, exactly as authored (case preserved). Its
   * presence switches the built scene's background to a room —
   * compilation law (compiler.ts R20), not the parser's business.
   */
  wallColor?: string;
  horizonY?: number;
  sun?: SceneSunLine;
  /**
   * `weather <kind>` (Batch 25, SPEC-WEATHER): the kind word
   * exactly as authored ('rain' / 'snow' are the legal kinds).
   * Recorded verbatim — its validity is compilation law
   * (compiler.ts R18), like prop kinds.
   */
  weather?: string;
  /**
   * The optional intensity word of `weather <kind> [light|heavy]`
   * (Batch 31, SPEC-REFINEMENTS §1), exactly as authored.
   * Recorded verbatim — its validity is compilation law
   * (compiler.ts R24), like the kind. Absent = no intensity
   * authored (the compiled scene carries no intensity field).
   */
  weatherIntensity?: string;
  props: PropLine[];
  cast: CastLine[];
}

/** Common head of every `at <t>: <member> <verb> ...` statement. */
export interface StatementBase {
  /** Absolute time in seconds of the key this statement creates. */
  t: number;
  /** Cast member id the statement acts on (resolved by the compiler). */
  member: string;
  /** 1-based source line, kept so compilation diagnostics can point back. */
  line: number;
}

/**
 * `at <t>: <member> pose <pose-id> [in <dur>] [smooth] [facing <dir>]`
 * The `smooth` / `facing` suffixes may appear in either order, each at
 * most once. `smooth` is recorded as authored; WHERE the ease lands is
 * compilation law (SPEC-DSL), not the parser's business.
 *
 * v0.2: `in <dur>` (SPEC-DSL-V02 §1) is authored directly after the
 * pose id, before the other suffixes (the parser accepts it in any
 * suffix position, at most once); it is recorded as `transitionDur`
 * (absent = the v0.1 instant pose key). That the member ARRIVES at the
 * pose at t with the transition starting at t - transitionDur is
 * compilation law, not the parser's business.
 */
export interface PoseStatement extends StatementBase {
  kind: 'pose';
  pose: string;
  smooth: boolean;
  facing?: Facing;
  /** v0.2 `in <dur>` transition duration in seconds, when authored. */
  transitionDur?: number;
}

/**
 * `at <t>: <member> move to <x> over <dur> [smooth]`
 * An x move starting at t: keys at t (current x) and t + duration.
 */
export interface MoveStatement extends StatementBase {
  kind: 'move';
  toX: number;
  duration: number;
  smooth: boolean;
}

/**
 * `at <t>: <member> walk to <x> over <dur> cycles <n> [facing <dir>]`
 * Compiles via generateWalkKeys (compiler's job); `cycles` is a
 * positive integer count of full walk cycles.
 *
 * v0.2: the optional `facing <dir>` suffix (SPEC-DSL-V02 §3) is recorded
 * as `facing` (absent = no explicit facing). Whether the walk instead
 * auto-faces its travel direction is compilation law.
 */
export interface WalkStatement extends StatementBase {
  kind: 'walk';
  toX: number;
  duration: number;
  cycles: number;
  /** v0.2 explicit `facing <dir>` suffix, when authored. */
  facing?: Facing;
}

/**
 * `at <t>: <member> hold <dur>` (v0.2, SPEC-DSL-V02 §2)
 * Hold sugar: the member's tracked state at t is repeated in a key at
 * t + duration. What state that is — and the error cases (nothing
 * tracked yet, t + duration past the story end) — is compilation law;
 * the parser records only the duration.
 */
export interface HoldStatement extends StatementBase {
  kind: 'hold';
  duration: number;
}

/**
 * `at <t>: <member> hold <prop-kind>` / `hold none` (Batch 26,
 * SPEC-HELD)
 * Held prop: from t on, the member holds the named prop kind in
 * the right hand (a STEP value, like facing). `propKind` is the
 * registry kind id exactly as authored — its existence is
 * compilation law (compiler.ts R19) — or null for `hold none`
 * (explicitly empty-handed; the parser maps the word 'none' to
 * null, and the string 'none' is never stored). The form is told
 * apart from the v0.2 `hold <dur>` sugar by the token after
 * `hold`: word = this form, number = HoldStatement.
 */
export interface HoldPropStatement extends StatementBase {
  kind: 'hold-prop';
  /** Held prop kind id as authored, or null for `hold none`. */
  propKind: string | null;
  /**
   * Batch 31 (SPEC-REFINEMENTS §2): the `flip` keyword of
   * `hold <kind> flip`, recorded only when authored (never on
   * `hold none` — the parser does not accept it there). What it
   * compiles to (Keyframe.holdFlip, written beside `hold` on the
   * same key) is compilation law (compiler.ts R25); absent =
   * unflipped.
   */
  flip?: boolean;
}

/**
 * `at <t>: <member> say "<text>" for <dur>` (Batch 13, SPEC-DIALOGUE)
 * A dialogue line spoken by the member from t for `duration` seconds.
 * `text` is the DECODED string (the lexer resolved the only escapes,
 * `\"` and `\\`). The parser records it verbatim — the non-empty-text
 * check, the same-member overlap check and the story-end check are
 * validation/compilation law, not syntax.
 */
export interface SayStatement extends StatementBase {
  kind: 'say';
  text: string;
  duration: number;
}

/**
 * `at <t>: <member> jump for <dur> [height <n>]` (Batch 19,
 * SPEC-POSES-PLUS)
 * Jump sugar: the member leaves the ground at t, peaks at
 * t + duration / 2 and lands at t + duration. `height` is the peak
 * height in stage pixels (positive = up, against the down-positive
 * stage y); absent = the default 90, applied by the compiler. The
 * three yOff keys this compiles to are compilation law (compiler.ts
 * R15); the parser records only duration and height.
 */
export interface JumpStatement extends StatementBase {
  kind: 'jump';
  duration: number;
  /** Peak height in stage pixels, when authored (default 90). */
  height?: number;
}

/**
 * `at <t>: <member> dance for <dur>` (Batch 30, SPEC-TRANSITIONS)
 * Dance sugar: ordinary pose keys alternating dance-a / dance-b
 * every 1.0s from t while the key time is < t + duration. The
 * expansion is compilation law (compiler.ts R22); the parser
 * records only the duration (positive — diagnosed here, like
 * jump's, and re-checked by the compiler).
 */
export interface DanceStatement extends StatementBase {
  kind: 'dance';
  duration: number;
}

/** `at <t>: <member> face left|right` — a facing key at t. */
export interface FaceStatement extends StatementBase {
  kind: 'face';
  facing: Facing;
}

/**
 * `at <t>: <member> face <expression-id>` (Batch 18, SPEC-EXPRESSIONS)
 * A face key at t carrying the named expression's complete FaceSpec.
 * The id is recorded verbatim; whether it exists is compilation law.
 */
export interface ExpressionStatement extends StatementBase {
  kind: 'expression';
  expression: string;
  /**
   * Batch 30 (SPEC-TRANSITIONS): the optional `blend <dur>`
   * suffix — blend seconds (> 0) written onto the compiled face
   * key as `faceBlend`; absent = the Batch-18 step law.
   */
  blend?: number;
}

/**
 * `at <t>: <member> face eyes <style> [mouth <style>] [brows <style>]`
 * (Batch 18, SPEC-EXPRESSIONS)
 * A face key at t overriding the STYLE of the named aspects of the
 * member's tracked face. Any non-empty subset of the aspects, in the
 * fixed order eyes, mouth, brows, each at most once (the parser
 * enforces the order). Style ids are recorded verbatim; whether a
 * style exists for its aspect is compilation law.
 */
export interface FaceStylesStatement extends StatementBase {
  kind: 'face-styles';
  eyes?: string;
  mouth?: string;
  brows?: string;
  /**
   * Batch 30 (SPEC-TRANSITIONS): the optional trailing
   * `blend <dur>` suffix — blend seconds (> 0) written onto the
   * compiled face key as `faceBlend`; absent = the step law.
   */
  blend?: number;
}

/** `at <t>: <member> scale <s>` — a scale key at t. */
export interface ScaleStatement extends StatementBase {
  kind: 'scale';
  scale: number;
}

/**
 * `at <t>: <member> place <x> [facing <dir>]`
 * An instant x (+ optional facing) key at t — teleport/placement, no
 * motion segment of its own.
 */
export interface PlaceStatement extends StatementBase {
  kind: 'place';
  x: number;
  facing?: Facing;
}

/**
 * Common head of every `at <t>: camera <action> ...` statement
 * (Batch 14, SPEC-CAMERA). Camera statements have no member — the
 * subject is the camera itself, pinned here as the literal 'camera'
 * so a camera statement can never be mistaken for a member statement
 * (and vice versa) downstream.
 */
export interface CameraStatementBase {
  /** Absolute time in seconds of the key this statement creates. */
  t: number;
  /** The statement subject: always the literal word 'camera'. */
  subject: 'camera';
  /** 1-based source line, kept so compilation diagnostics can point back. */
  line: number;
}

/**
 * `at <t>: camera set <x> <y> zoom <z>` (Batch 14, SPEC-CAMERA)
 * One camera key at t: frame centre (x, y) in stage coordinates and
 * zoom factor `zoom`. `camera reset` also parses to this shape, with
 * { x: 540, y: 960, zoom: 1 } (parse-time expansion — see header).
 */
export interface CameraSetStatement extends CameraStatementBase {
  kind: 'camera-set';
  x: number;
  y: number;
  zoom: number;
}

/**
 * `at <t>: camera move to <x> <y> zoom <z> over <dur> [smooth]`
 * (Batch 14, SPEC-CAMERA)
 * A camera move starting at t: a key at t carrying the camera's
 * current state and the target key at t + duration (compilation law).
 * `smooth` is recorded as authored; where the ease lands is
 * compilation law, not the parser's business.
 */
export interface CameraMoveStatement extends CameraStatementBase {
  kind: 'camera-move';
  x: number;
  y: number;
  zoom: number;
  duration: number;
  smooth: boolean;
}

/**
 * `at <t>: camera follow <member> [zoom <z>] [smooth]`
 * (Batch 24, SPEC-CAMERA-FOLLOW)
 * A camera key at t whose centre tracks the named cast member.
 * `member` is the FOLLOWED member's id (recorded verbatim — its
 * existence is compilation law, compiler.ts R17); `zoom` is absent
 * when unauthored (the compiler resolves the tracked zoom);
 * `smooth` is recorded as authored — where the ease lands is
 * compilation law, not the parser's business.
 */
export interface CameraFollowStatement extends CameraStatementBase {
  kind: 'camera-follow';
  member: string;
  zoom?: number;
  smooth: boolean;
}

/**
 * `at <t>: camera cut to <x> <y> zoom <z>` (Batch 30,
 * SPEC-TRANSITIONS)
 * One camera key at t carrying `cut: true`: the segment ENDING at
 * the key holds the previous camera state instead of gliding, and
 * this key's centre/zoom apply as a step at t. The parser records
 * the target verbatim; the cut flag and the sampling law are
 * compilation/sampling law (compiler.ts R23, SPEC-TRANSITIONS §3).
 * Cut takes explicit x/y/zoom only — no follow form this batch.
 */
export interface CameraCutStatement extends CameraStatementBase {
  kind: 'camera-cut';
  x: number;
  y: number;
  zoom: number;
}

/**
 * `at <t>: cut to <scene-name>` (Batch 20, SPEC-SCENES)
 * A story-level statement: at time t the story hard-cuts to the
 * named scene (one of the script's scene selections). There is NO
 * member — the word `cut` sits in the member position as the
 * statement's marker, so `cut` is a reserved word like `camera`.
 * The parser records the target name verbatim; whether the name is
 * defined, t is legal (> 0) and no other cut shares the t is
 * compilation law (compiler.ts R16).
 */
export interface CutStatement {
  kind: 'cut';
  /** Absolute time in seconds of the cut. */
  t: number;
  /** Name of the scene to cut to, as authored. */
  sceneName: string;
  /**
   * `fade <dur>` (Batch 25, SPEC-WEATHER): fade-through-black
   * duration in seconds, when authored (absent = a hard cut). The
   * parser range-checks it (0 < fade <= 4, authored value in the
   * message); the compiler re-checks (R18) and writes it onto the
   * compiled SceneCut.
   */
  fade?: number;
  /** 1-based source line, kept so compilation diagnostics can point back. */
  line: number;
}

export type DslStatement =
  | PoseStatement
  | MoveStatement
  | WalkStatement
  | FaceStatement
  | ExpressionStatement
  | FaceStylesStatement
  | ScaleStatement
  | PlaceStatement
  | HoldStatement
  | HoldPropStatement
  | SayStatement
  | JumpStatement
  | DanceStatement
  | CameraSetStatement
  | CameraMoveStatement
  | CameraFollowStatement
  | CameraCutStatement
  | CutStatement;

/**
 * The parsed script. `story` / `scene` are null when the header is
 * missing or too malformed to recover (a diagnostic always accompanies
 * a null). `sceneBlock` is the Batch-15 custom-scene alternative to
 * `scene`: in a single-scene script exactly one of the two is
 * non-null. Batch 20: `scenes` carries ALL scene selections in file
 * order (the first is the opening scene); `scene` / `sceneBlock`
 * keep carrying the first selection of their form for older
 * consumers. `statements` preserves FILE order — sorting keys by
 * time is compilation law, not parse order.
 */
export interface DslAst {
  story: StoryHeader | null;
  scene: SceneHeader | null;
  sceneBlock: SceneBlock | null;
  scenes: SceneSelection[];
  statements: DslStatement[];
}

export interface ParseResult {
  ast: DslAst;
  diagnostics: DslDiagnostic[];
}

// ---------------------------------------------------------------------------
// Per-line cursor
// ---------------------------------------------------------------------------

const VERBS = ['pose', 'move', 'walk', 'face', 'scale', 'place', 'hold', 'say', 'jump', 'dance'] as const;

/** The actions of a camera statement: `at <t>: camera <action> ...`. */
const CAMERA_ACTIONS = ['set', 'move', 'reset', 'follow', 'cut'] as const;

/** The camera subject word: reserved — never a cast member id. */
const CAMERA_SUBJECT = 'camera';

/** The cut marker word (Batch 20): reserved — never a cast member id. */
const CUT_SUBJECT = 'cut';

/** `camera reset` expansion: the static full-stage frame (SPEC-CAMERA). */
const CAMERA_RESET = { x: 540, y: 960, zoom: 1 } as const;

/**
 * A cursor over the tokens of ONE source line. Every failed expectation
 * records a diagnostic and poisons the line (`ok` -> false); the line's
 * statement is then dropped, but the cursor keeps consuming so a single
 * line can report more than one problem where that is unambiguous.
 */
class LineCursor {
  private pos = 0;
  ok = true;

  constructor(
    private readonly tokens: Token[],
    private readonly diagnostics: DslDiagnostic[],
  ) {}

  get done(): boolean {
    return this.pos >= this.tokens.length;
  }

  peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  /** The line number shared by this line's tokens (1 for an empty stream). */
  get line(): number {
    return this.tokens.length > 0 ? this.tokens[0].line : 1;
  }

  fail(message: string, token?: Token): void {
    this.ok = false;
    const at = token ?? this.peek();
    if (at) {
      // An 'invalid' token was already diagnosed by the lexer
      // (unterminated string, bad escape, malformed number): the
      // line is poisoned, but the expectation that tripped over
      // the token does not report it a second time. One problem,
      // one diagnostic — the lexer's. (DIALOGUE batch: this is
      // what makes an unterminated `say` string yield exactly the
      // lexer's diagnostic, matching the Rust compiler, whose
      // tokenizer drops the line with its single diagnostic.)
      if (at.kind === 'invalid') return;
      this.diagnostics.push({ line: at.line, column: at.column, message });
    } else {
      this.diagnostics.push({ line: this.line, message });
    }
  }

  /** Consume the next token if it is exactly this keyword, else fail. */
  keyword(word: string, what: string): boolean {
    const tok = this.peek();
    if (tok && tok.kind === 'word' && tok.text === word) {
      this.pos++;
      return true;
    }
    this.fail(`expected ${what} but found ${describe(tok)}`, tok);
    return false;
  }

  /** Consume any word token (identifier / id) as `what`, else fail. */
  word(what: string): string | null {
    const tok = this.peek();
    if (tok && tok.kind === 'word') {
      this.pos++;
      return tok.text;
    }
    this.fail(`expected ${what} but found ${describe(tok)}`, tok);
    return null;
  }

  /** Consume a number token as `what`, else fail (bad / missing number). */
  number(what: string): number | null {
    const tok = this.peek();
    if (tok && tok.kind === 'number') {
      const value = tok.value ?? Number(tok.text);
      if (Number.isFinite(value)) {
        this.pos++;
        return value;
      }
    }
    this.fail(`expected ${what} (a number) but found ${describe(tok)}`, tok);
    return null;
  }

  /**
   * Consume a string token as `what` and return its DECODED text,
   * else fail. An unterminated / bad-escape literal arrives as an
   * 'invalid' token (the lexer already diagnosed it) and fails here
   * like any other wrong token.
   */
  string(what: string): string | null {
    const tok = this.peek();
    if (tok && tok.kind === 'string' && tok.stringValue !== undefined) {
      this.pos++;
      return tok.stringValue;
    }
    this.fail(`expected ${what} (a quoted string) but found ${describe(tok)}`, tok);
    return null;
  }

  /**
   * Consume a 'color' token (`#RRGGBB`) as `what` and return its raw
   * text, case preserved, else fail. A malformed colour never
   * reaches here as a token: the lexer reads any `#` that is not a
   * strict colour as a comment, so the line has usually just ended
   * and the failure reports end-of-line.
   */
  color(what: string): string | null {
    const tok = this.peek();
    if (tok && tok.kind === 'color') {
      this.pos++;
      return tok.text;
    }
    this.fail(`expected ${what} (a #RRGGBB colour) but found ${describe(tok)}`, tok);
    return null;
  }

  /** Consume the ':' token, else fail. */
  colon(what: string): boolean {
    const tok = this.peek();
    if (tok && tok.kind === 'colon') {
      this.pos++;
      return true;
    }
    this.fail(`expected ${what} but found ${describe(tok)}`, tok);
    return false;
  }

  /** Consume `left` or `right` as a facing value, else fail. */
  facing(what: string): Facing | null {
    const tok = this.peek();
    if (tok && tok.kind === 'word' && (tok.text === 'left' || tok.text === 'right')) {
      this.pos++;
      return tok.text;
    }
    this.fail(`expected ${what} ('left' or 'right') but found ${describe(tok)}`, tok);
    return null;
  }

  /** Fail if anything is left on the line (trailing junk). */
  endOfLine(context: string): void {
    const tok = this.peek();
    if (tok) {
      this.fail(`unexpected ${describe(tok)} after ${context}`, tok);
    }
  }
}

function describe(tok: Token | undefined): string {
  if (!tok) return 'end of line';
  if (tok.kind === 'colon') return `':'`;
  return `'${tok.text}'`;
}

// ---------------------------------------------------------------------------
// Line splitting
// ---------------------------------------------------------------------------

// The lexer is line-based: each LexedLine already carries exactly one
// source line's tokens, so there is nothing to split — parse() maps
// LexedLine[] to token lists directly.

// ---------------------------------------------------------------------------
// Headers
// ---------------------------------------------------------------------------

function parseStoryHeader(cur: LineCursor): StoryHeader | null {
  const line = cur.line;
  cur.keyword('story', `'story'`);
  const name = cur.word('a story name');
  cur.keyword('duration', `'duration'`);
  const duration = cur.number('a story duration in seconds');
  cur.endOfLine('the story header');
  if (!cur.ok || name === null || duration === null) return null;
  return { kind: 'story', name, duration, line };
}

function parseSceneHeader(cur: LineCursor): SceneHeader | null {
  const line = cur.line;
  cur.keyword('scene', `'scene'`);
  const sceneId = cur.word('a scene id');
  cur.endOfLine('the scene header');
  if (!cur.ok || sceneId === null) return null;
  return { kind: 'scene', sceneId, line };
}

// ---------------------------------------------------------------------------
// Scene block (Batch 15, SPEC-PROPS)
// ---------------------------------------------------------------------------

/** The keywords that open a custom-scene block line. */
const SCENE_BLOCK_KEYWORDS = [
  'ground',
  'sky',
  'groundcolor',
  'wall',
  'horizon',
  'sun',
  'weather',
  'prop',
  'cast',
] as const;

/**
 * Parse `scene new <scene-name>` — the header that opens a
 * custom-scene block. Returns the fresh (empty) block; the block
 * lines that follow fill it via parseSceneBlockLine.
 */
function parseSceneNewHeader(cur: LineCursor): SceneBlock | null {
  const line = cur.line;
  cur.keyword('scene', `'scene'`);
  cur.keyword('new', `'new'`);
  const name = cur.word('a scene name');
  cur.endOfLine('the scene header');
  if (!cur.ok || name === null) return null;
  return { kind: 'scene-block', name, line, props: [], cast: [] };
}

/**
 * Parse ONE scene-block line into `block`. `seenScalars` tracks the
 * at-most-one scalar keywords (ground / sky / groundcolor / wall /
 * horizon / sun / weather) across the block: a repeat is a diagnostic and
 * the FIRST value stands. prop / cast lines append in authored
 * order. All semantic checks (known ids, duplicate ids, ranges,
 * defaults) are compilation law and deliberately absent here.
 */
function parseSceneBlockLine(
  cur: LineCursor,
  block: SceneBlock,
  seenScalars: Set<string>,
): void {
  const line = cur.line;
  const kwTok = cur.peek();
  const kw = cur.word('a scene-block keyword');

  const duplicateScalar = (keyword: string): boolean => {
    if (!seenScalars.has(keyword)) return false;
    cur.fail(
      `duplicate '${keyword}' line in the scene block (at most one is allowed)`,
      kwTok,
    );
    return true;
  };

  switch (kw) {
    case 'ground': {
      const y = cur.number('a ground line y');
      cur.endOfLine('the ground line');
      if (!cur.ok || y === null || duplicateScalar('ground')) return;
      seenScalars.add('ground');
      block.groundLineY = y;
      block.groundLine = line;
      return;
    }
    case 'sky': {
      const color = cur.color('a sky colour');
      cur.endOfLine('the sky line');
      if (!cur.ok || color === null || duplicateScalar('sky')) return;
      seenScalars.add('sky');
      block.skyColor = color;
      return;
    }
    case 'groundcolor': {
      const color = cur.color('a ground colour');
      cur.endOfLine('the groundcolor line');
      if (!cur.ok || color === null || duplicateScalar('groundcolor')) return;
      seenScalars.add('groundcolor');
      block.groundColor = color;
      return;
    }
    case 'wall': {
      // Batch 27 (SPEC-INTERIORS): the colour is recorded
      // verbatim; that its presence makes the scene a room, and
      // that a `sun` line in the same block then errors, is
      // compilation law (compiler.ts R20).
      const color = cur.color('a wall colour');
      cur.endOfLine('the wall line');
      if (!cur.ok || color === null || duplicateScalar('wall')) return;
      seenScalars.add('wall');
      block.wallColor = color;
      return;
    }
    case 'horizon': {
      const y = cur.number('a horizon y');
      cur.endOfLine('the horizon line');
      if (!cur.ok || y === null || duplicateScalar('horizon')) return;
      seenScalars.add('horizon');
      block.horizonY = y;
      return;
    }
    case 'sun': {
      const x = cur.number('a sun x');
      const y = cur.number('a sun y');
      const r = cur.number('a sun radius');
      const color = cur.color('a sun colour');
      cur.endOfLine('the sun line');
      if (!cur.ok || x === null || y === null || r === null || color === null) return;
      if (duplicateScalar('sun')) return;
      seenScalars.add('sun');
      block.sun = { x, y, r, color, line };
      return;
    }
    case 'weather': {
      // Batch 25 (SPEC-WEATHER): the kind word is recorded
      // verbatim; 'rain' / 'snow' validity is compilation law
      // (compiler.ts R18), exactly like a prop kind. Batch 31
      // (SPEC-REFINEMENTS §1): an optional intensity WORD after
      // the kind is recorded verbatim beside it — its validity
      // ('light' / 'heavy') is compilation law too (compiler.ts
      // R24). No intensity token = no field recorded.
      const kind = cur.word('a weather kind');
      let intensity: string | undefined;
      if (cur.ok && !cur.done) {
        const tok = cur.peek();
        if (tok && tok.kind === 'word') {
          intensity = cur.word('a weather intensity') ?? undefined;
        }
      }
      cur.endOfLine('the weather line');
      if (!cur.ok || kind === null || duplicateScalar('weather')) return;
      seenScalars.add('weather');
      block.weather = kind;
      if (intensity !== undefined) block.weatherIntensity = intensity;
      return;
    }
    case 'prop': {
      const kind = cur.word('a prop kind');
      cur.keyword('as', `'as'`);
      const id = cur.word('a prop id');
      cur.keyword('at', `'at'`);
      const x = cur.number('a prop x');
      const y = cur.number('a prop y');
      // Suffixes: [scale <s>] [front], either order, each at most once.
      let scale: number | undefined;
      let front = false;
      while (!cur.done) {
        const tok = cur.peek();
        if (tok && tok.kind === 'word' && tok.text === 'scale' && scale === undefined) {
          cur.keyword('scale', `'scale'`);
          const s = cur.number('a prop scale');
          if (s === null) return;
          scale = s;
        } else if (tok && tok.kind === 'word' && tok.text === 'front' && !front) {
          cur.keyword('front', `'front'`);
          front = true;
        } else {
          break;
        }
      }
      cur.endOfLine('the prop line');
      if (!cur.ok || kind === null || id === null || x === null || y === null) return;
      const propLine: PropLine = { kind, id, x, y, front, line };
      if (scale !== undefined) propLine.scale = scale;
      block.props.push(propLine);
      return;
    }
    case 'cast': {
      const preset = cur.word('a character preset id');
      cur.keyword('as', `'as'`);
      const member = cur.word('a cast member name');
      cur.keyword('at', `'at'`);
      const x = cur.number('a member x');
      // Suffixes: [pose <pose-id>] [facing <dir>], either order,
      // each at most once.
      let pose: string | undefined;
      let facing: Facing | undefined;
      while (!cur.done) {
        const tok = cur.peek();
        if (tok && tok.kind === 'word' && tok.text === 'pose' && pose === undefined) {
          cur.keyword('pose', `'pose'`);
          const p = cur.word('a pose id');
          if (p === null) return;
          pose = p;
        } else if (
          tok &&
          tok.kind === 'word' &&
          tok.text === 'facing' &&
          facing === undefined
        ) {
          cur.keyword('facing', `'facing'`);
          const dir = cur.facing('a facing direction');
          if (dir === null) return;
          facing = dir;
        } else {
          break;
        }
      }
      cur.endOfLine('the cast line');
      if (!cur.ok || preset === null || member === null || x === null) return;
      const castLine: CastLine = { preset, member, x, line };
      if (pose !== undefined) castLine.pose = pose;
      if (facing !== undefined) castLine.facing = facing;
      block.cast.push(castLine);
      return;
    }
    default: {
      // Unreachable: parse() dispatches only SCENE_BLOCK_KEYWORDS.
      cur.fail(`unknown scene-block line '${kw ?? ''}'`, kwTok);
      return;
    }
  }
}

// ---------------------------------------------------------------------------
// Statements
// ---------------------------------------------------------------------------

/**
 * Parse the suffixes of a `pose` statement: `[in <dur>] [smooth]
 * [facing <dir>]` — the v0.1 suffixes in either order, each at most
 * once, plus the v0.2 `in <dur>` transition duration (SPEC-DSL-V02 §1),
 * accepted in any position among the suffixes and also at most once.
 * Returns null on error.
 */
function parsePoseSuffixes(
  cur: LineCursor,
): { smooth: boolean; facing?: Facing; transitionDur?: number } | null {
  let smooth = false;
  let facing: Facing | undefined;
  let transitionDur: number | undefined;
  while (!cur.done) {
    const tok = cur.peek();
    if (tok && tok.kind === 'word' && tok.text === 'smooth' && !smooth) {
      cur.keyword('smooth', `'smooth'`);
      smooth = true;
    } else if (tok && tok.kind === 'word' && tok.text === 'facing' && facing === undefined) {
      cur.keyword('facing', `'facing'`);
      const dir = cur.facing('a facing direction');
      if (dir === null) return null;
      facing = dir;
    } else if (tok && tok.kind === 'word' && tok.text === 'in' && transitionDur === undefined) {
      cur.keyword('in', `'in'`);
      const durTok = cur.peek();
      const dur = cur.number('a transition duration in seconds');
      if (dur === null) return null;
      if (dur <= 0) {
        cur.fail(
          `transition duration must be positive (got ${durTok?.text ?? '?'})`,
          durTok,
        );
        return null;
      }
      transitionDur = dur;
    } else {
      break;
    }
  }
  cur.endOfLine('the pose statement');
  if (!cur.ok) return null;
  const out: { smooth: boolean; facing?: Facing; transitionDur?: number } = { smooth };
  if (facing !== undefined) out.facing = facing;
  if (transitionDur !== undefined) out.transitionDur = transitionDur;
  return out;
}

/**
 * Parse the body of a camera statement after `at <t>: camera` has
 * been consumed: `set <x> <y> zoom <z>`, `move to <x> <y> zoom <z>
 * over <dur> [smooth]`, `reset` (Batch 14, SPEC-CAMERA),
 * `follow <member> [zoom <z>] [smooth]` (Batch 24,
 * SPEC-CAMERA-FOLLOW), or `cut to <x> <y> zoom <z>` (Batch 30,
 * SPEC-TRANSITIONS). `reset` expands here, at parse time, to a
 * CameraSetStatement for the static full-stage frame
 * { x: 540, y: 960, zoom: 1 }; `follow` and `cut` keep their own
 * AST nodes.
 */
function parseCameraStatement(
  cur: LineCursor,
  t: number | null,
  line: number,
): DslStatement | null {
  const base: CameraStatementBase = { t: t as number, subject: 'camera', line };
  const actionTok = cur.peek();
  const action = cur.word('a camera action (set, move, reset, follow, cut)');

  if (action === null || t === null) return null;

  switch (action) {
    case 'set': {
      const x = cur.number('a frame centre x');
      const y = cur.number('a frame centre y');
      cur.keyword('zoom', `'zoom'`);
      const zoom = cur.number('a zoom factor');
      cur.endOfLine('the camera set statement');
      if (!cur.ok || x === null || y === null || zoom === null) return null;
      return { ...base, kind: 'camera-set', x, y, zoom };
    }
    case 'move': {
      cur.keyword('to', `'to'`);
      const x = cur.number('a frame centre x');
      const y = cur.number('a frame centre y');
      cur.keyword('zoom', `'zoom'`);
      const zoom = cur.number('a zoom factor');
      cur.keyword('over', `'over'`);
      const duration = cur.number('a move duration in seconds');
      let smooth = false;
      if (!cur.done) {
        if (cur.peek()?.text === 'smooth') {
          cur.keyword('smooth', `'smooth'`);
          smooth = true;
        }
      }
      cur.endOfLine('the camera move statement');
      if (!cur.ok || x === null || y === null || zoom === null || duration === null) {
        return null;
      }
      return { ...base, kind: 'camera-move', x, y, zoom, duration, smooth };
    }
    case 'reset': {
      cur.endOfLine('the camera reset statement');
      if (!cur.ok) return null;
      return { ...base, kind: 'camera-set', ...CAMERA_RESET };
    }
    case 'cut': {
      // Batch 30 (SPEC-TRANSITIONS): `camera cut to <x> <y> zoom
      // <z>` — a set-shaped target, but the compiled key carries
      // `cut: true`, so it keeps its own AST node (like follow).
      cur.keyword('to', `'to'`);
      const x = cur.number('a frame centre x');
      const y = cur.number('a frame centre y');
      cur.keyword('zoom', `'zoom'`);
      const zoom = cur.number('a zoom factor');
      cur.endOfLine('the camera cut statement');
      if (!cur.ok || x === null || y === null || zoom === null) return null;
      return { ...base, kind: 'camera-cut', x, y, zoom };
    }
    case 'follow': {
      const member = cur.word('a cast member name');
      // Suffixes: [zoom <z>] [smooth], either order, each at most once.
      let zoom: number | undefined;
      let smooth = false;
      while (!cur.done) {
        const tok = cur.peek();
        if (tok && tok.kind === 'word' && tok.text === 'zoom' && zoom === undefined) {
          cur.keyword('zoom', `'zoom'`);
          const z = cur.number('a zoom factor');
          if (z === null) return null;
          zoom = z;
        } else if (tok && tok.kind === 'word' && tok.text === 'smooth' && !smooth) {
          cur.keyword('smooth', `'smooth'`);
          smooth = true;
        } else {
          break;
        }
      }
      cur.endOfLine('the camera follow statement');
      if (!cur.ok || member === null) return null;
      const stmt: CameraFollowStatement = { ...base, kind: 'camera-follow', member, smooth };
      if (zoom !== undefined) stmt.zoom = zoom;
      return stmt;
    }
    default: {
      cur.fail(
        `unknown camera action '${action}' (expected one of: ${CAMERA_ACTIONS.join(', ')})`,
        actionTok,
      );
      return null;
    }
  }
}

/** The granular face aspects, in their fixed authored order (Batch 18). */
const FACE_ASPECTS = ['eyes', 'mouth', 'brows'] as const;

/**
 * Parse the optional trailing `blend <dur>` suffix of a face
 * statement (Batch 30, SPEC-TRANSITIONS): when the next token is
 * the word 'blend', consume it and a positive duration in seconds;
 * otherwise return undefined (no suffix). A non-positive duration
 * is diagnosed HERE with the authored value — the same parser-side
 * treatment as the jump / hold / say durations — and re-checked by
 * the compiler (R21) for ASTs that did not come through this
 * parser. Returns null when the suffix was authored but malformed
 * (a diagnostic accompanies it).
 */
function parseBlendSuffix(cur: LineCursor): number | null | undefined {
  if (cur.done || cur.peek()?.text !== 'blend') return undefined;
  cur.keyword('blend', `'blend'`);
  const blendTok = cur.peek();
  const blend = cur.number('a blend duration in seconds');
  if (blend !== null && blend <= 0) {
    cur.fail(`blend duration must be positive (got ${blendTok?.text ?? '?'})`, blendTok);
  }
  if (!cur.ok || blend === null) return null;
  return blend;
}

/**
 * Parse a `face` statement's body after `at <t>: <member> face` has
 * been consumed (Batch 18, SPEC-EXPRESSIONS). Three forms, told apart
 * by the next token:
 * - `left` / `right` — the v0.1 facing verb (FaceStatement);
 * - `eyes` / `mouth` / `brows` — the granular form: aspect/style
 *   pairs in the fixed order eyes, mouth, brows, each at most once
 *   (FaceStylesStatement);
 * - any other word — a named expression (ExpressionStatement).
 * Batch 30 (SPEC-TRANSITIONS): the expression and granular forms —
 * never the facing form — may end with `blend <dur>` (blend
 * seconds, recorded as the statement's `blend`).
 * Nothing after `face` is a diagnostic (an empty face statement).
 * Ids are recorded verbatim; their existence is compilation law.
 */
function parseFaceStatement(cur: LineCursor, base: StatementBase): DslStatement | null {
  const first = cur.peek();
  if (first === undefined) {
    cur.fail(
      `expected a facing direction ('left' or 'right'), an expression id, or a face ` +
        `aspect ('eyes', 'mouth', 'brows') after 'face' but found end of line`,
    );
    return null;
  }
  if (first.kind === 'word' && (first.text === 'left' || first.text === 'right')) {
    const facing = cur.facing('a facing direction');
    cur.endOfLine('the face statement');
    if (!cur.ok || facing === null) return null;
    return { ...base, kind: 'face', facing };
  }
  if (first.kind === 'word' && (FACE_ASPECTS as readonly string[]).includes(first.text)) {
    const styles: { eyes?: string; mouth?: string; brows?: string } = {};
    let nextAspect = 0;
    while (!cur.done) {
      const tok = cur.peek();
      if (
        !tok ||
        tok.kind !== 'word' ||
        !(FACE_ASPECTS as readonly string[]).includes(tok.text)
      ) {
        break;
      }
      const aspect = tok.text as (typeof FACE_ASPECTS)[number];
      const idx = FACE_ASPECTS.indexOf(aspect);
      if (idx < nextAspect) {
        cur.fail(
          `face aspects must appear in the order eyes, mouth, brows, each at most ` +
            `once ('${aspect}' is repeated or out of order here)`,
          tok,
        );
        return null;
      }
      cur.word(`the '${aspect}' aspect`);
      const style = cur.word(`an ${aspect} style id`);
      if (style === null) return null;
      styles[aspect] = style;
      nextAspect = idx + 1;
    }
    // Batch 30: the granular form may end with `blend <dur>`.
    const blend = parseBlendSuffix(cur);
    if (blend === null) return null;
    cur.endOfLine('the face statement');
    if (!cur.ok) return null;
    return blend === undefined
      ? { ...base, kind: 'face-styles', ...styles }
      : { ...base, kind: 'face-styles', ...styles, blend };
  }
  if (first.kind === 'word') {
    const expression = cur.word('an expression id');
    if (expression === null) return null;
    // Batch 30: the expression form may end with `blend <dur>`.
    const blend = parseBlendSuffix(cur);
    if (blend === null) return null;
    cur.endOfLine('the face statement');
    if (!cur.ok) return null;
    return blend === undefined
      ? { ...base, kind: 'expression', expression }
      : { ...base, kind: 'expression', expression, blend };
  }
  cur.fail(
    `expected a facing direction ('left' or 'right'), an expression id, or a face ` +
      `aspect ('eyes', 'mouth', 'brows') after 'face' but found ${describe(first)}`,
    first,
  );
  return null;
}

/**
 * Parse a cut statement after `at <t>: cut` has been consumed
 * (Batch 20, SPEC-SCENES): `to <scene-name> [fade <dur>]`. The
 * t > 0 / known-name / same-t-conflict law is compilation law
 * (compiler.ts R16); the parser records the target name and the
 * optional Batch-25 fade. The fade range (0 < fade <= 4,
 * SPEC-WEATHER) is diagnosed HERE with the authored value — the
 * same parser-side treatment as the jump / hold / say durations —
 * and re-checked by the compiler (R18) for ASTs that did not come
 * through this parser.
 */
function parseCutStatement(
  cur: LineCursor,
  t: number | null,
  line: number,
): DslStatement | null {
  cur.keyword('to', `'to'`);
  const sceneName = cur.word('a scene name');
  // Optional suffix: `fade <dur>` (Batch 25), at most once.
  let fade: number | undefined;
  if (!cur.done && cur.peek()?.text === 'fade') {
    cur.keyword('fade', `'fade'`);
    const fadeTok = cur.peek();
    const f = cur.number('a fade duration in seconds');
    if (f !== null && !(f > 0 && f <= 4)) {
      cur.fail(
        `cut fade duration must be more than 0 and at most 4 seconds ` +
          `(got ${fadeTok?.text ?? '?'})`,
        fadeTok,
      );
    }
    if (f !== null) fade = f;
  }
  cur.endOfLine('the cut statement');
  if (!cur.ok || t === null || sceneName === null) return null;
  const stmt: CutStatement = { kind: 'cut', t, sceneName, line };
  if (fade !== undefined) stmt.fade = fade;
  return stmt;
}

function parseStatement(cur: LineCursor): DslStatement | null {
  const line = cur.line;
  cur.keyword('at', `'at'`);
  const t = cur.number('a time in seconds');
  if (t !== null && t < 0) {
    cur.fail(`time must not be negative (got ${t})`);
  }
  cur.colon(`':' after the time`);
  const member = cur.word('a cast member name');
  // Batch 14: the literal word 'camera' in member position is the
  // camera SUBJECT, not a member (reserved word — a cast member named
  // 'camera' is unaddressable and must be rejected by validation).
  if (member === CAMERA_SUBJECT) {
    return parseCameraStatement(cur, t, line);
  }
  // Batch 20: the literal word 'cut' in member position opens a
  // story-level cut statement, not a member statement (reserved
  // word — a cast member named 'cut' is unaddressable).
  if (member === CUT_SUBJECT) {
    return parseCutStatement(cur, t, line);
  }
  const verbTok = cur.peek();
  const verb = cur.word('a verb (pose, move, walk, face, scale, place, hold, say, jump, dance)');

  if (verb === null || t === null || member === null) return null;
  const base: StatementBase = { t, member, line };

  switch (verb) {
    case 'pose': {
      const pose = cur.word('a pose id');
      const suffix = parsePoseSuffixes(cur);
      if (!cur.ok || pose === null || suffix === null) return null;
      return { ...base, kind: 'pose', pose, ...suffix };
    }
    case 'move': {
      cur.keyword('to', `'to'`);
      const toX = cur.number('a target x');
      cur.keyword('over', `'over'`);
      const duration = cur.number('a move duration in seconds');
      let smooth = false;
      if (!cur.done) {
        if (cur.peek()?.text === 'smooth') {
          cur.keyword('smooth', `'smooth'`);
          smooth = true;
        }
      }
      cur.endOfLine('the move statement');
      if (!cur.ok || toX === null || duration === null) return null;
      return { ...base, kind: 'move', toX, duration, smooth };
    }
    case 'walk': {
      cur.keyword('to', `'to'`);
      const toX = cur.number('a target x');
      cur.keyword('over', `'over'`);
      const duration = cur.number('a walk duration in seconds');
      cur.keyword('cycles', `'cycles'`);
      const cyclesTok = cur.peek();
      const cycles = cur.number('a cycle count');
      if (cycles !== null && (!Number.isInteger(cycles) || cycles <= 0)) {
        cur.fail(`cycles must be a positive integer (got ${cyclesTok?.text ?? '?'})`, cyclesTok);
      }
      // v0.2: optional `facing <dir>` suffix (SPEC-DSL-V02 §3).
      let facing: Facing | undefined;
      if (!cur.done && cur.peek()?.text === 'facing') {
        cur.keyword('facing', `'facing'`);
        const dir = cur.facing('a facing direction');
        if (dir === null) return null;
        facing = dir;
      }
      cur.endOfLine('the walk statement');
      if (!cur.ok || toX === null || duration === null || cycles === null) return null;
      return facing === undefined
        ? { ...base, kind: 'walk', toX, duration, cycles }
        : { ...base, kind: 'walk', toX, duration, cycles, facing };
    }
    case 'hold': {
      // Two forms share the verb (see the header): a WORD after
      // `hold` is the Batch-26 held-prop form (`hold <prop-kind>`
      // / `hold none`); a NUMBER is the v0.2 duration sugar.
      const next = cur.peek();
      if (next && next.kind === 'word') {
        const kindWord = cur.word(`a prop kind id (or 'none')`);
        // Batch 31 (SPEC-REFINEMENTS §2): `hold <kind> flip` —
        // the optional `flip` keyword after a kind id. It is
        // never consumed after 'none' (an empty hand has nothing
        // to flip), so a `flip` there falls to endOfLine and is
        // rejected as a trailing token.
        let flip = false;
        if (
          kindWord !== null &&
          kindWord !== 'none' &&
          !cur.done &&
          cur.peek()?.text === 'flip'
        ) {
          cur.keyword('flip', `'flip'`);
          flip = true;
        }
        cur.endOfLine('the hold statement');
        if (!cur.ok || kindWord === null) return null;
        return {
          ...base,
          kind: 'hold-prop',
          propKind: kindWord === 'none' ? null : kindWord,
          ...(flip ? { flip: true } : {}),
        };
      }
      if (next === undefined) {
        cur.fail(
          `expected a hold duration in seconds or a prop kind id (or 'none') after 'hold' ` +
            `but found end of line`,
        );
        return null;
      }
      const durTok = cur.peek();
      const duration = cur.number('a hold duration in seconds');
      if (duration !== null && duration <= 0) {
        cur.fail(`hold duration must be positive (got ${durTok?.text ?? '?'})`, durTok);
      }
      cur.endOfLine('the hold statement');
      if (!cur.ok || duration === null) return null;
      return { ...base, kind: 'hold', duration };
    }
    case 'say': {
      const text = cur.string('a dialogue text');
      cur.keyword('for', `'for'`);
      const durTok = cur.peek();
      const duration = cur.number('a say duration in seconds');
      if (duration !== null && duration <= 0) {
        cur.fail(`say duration must be positive (got ${durTok?.text ?? '?'})`, durTok);
      }
      cur.endOfLine('the say statement');
      if (!cur.ok || text === null || duration === null) return null;
      return { ...base, kind: 'say', text, duration };
    }
    case 'jump': {
      cur.keyword('for', `'for'`);
      const durTok = cur.peek();
      const duration = cur.number('a jump duration in seconds');
      if (duration !== null && duration <= 0) {
        cur.fail(`jump duration must be positive (got ${durTok?.text ?? '?'})`, durTok);
      }
      // Optional suffix: `height <n>` (peak height in stage pixels).
      let height: number | undefined;
      if (!cur.done && cur.peek()?.text === 'height') {
        cur.keyword('height', `'height'`);
        const heightTok = cur.peek();
        const h = cur.number('a jump height in stage pixels');
        if (h !== null && h <= 0) {
          cur.fail(`jump height must be positive (got ${heightTok?.text ?? '?'})`, heightTok);
        }
        if (h !== null) height = h;
      }
      cur.endOfLine('the jump statement');
      if (!cur.ok || duration === null) return null;
      return height === undefined
        ? { ...base, kind: 'jump', duration }
        : { ...base, kind: 'jump', duration, height };
    }
    case 'dance': {
      // Batch 30 (SPEC-TRANSITIONS): `dance for <dur>` — the
      // duration diagnosis mirrors jump's (parser-side, authored
      // value in the message; the compiler re-checks, R22).
      cur.keyword('for', `'for'`);
      const durTok = cur.peek();
      const duration = cur.number('a dance duration in seconds');
      if (duration !== null && duration <= 0) {
        cur.fail(`dance duration must be positive (got ${durTok?.text ?? '?'})`, durTok);
      }
      cur.endOfLine('the dance statement');
      if (!cur.ok || duration === null) return null;
      return { ...base, kind: 'dance', duration };
    }
    case 'face': {
      // v0.1 facing, Batch-18 expression, or Batch-18 granular —
      // told apart by the token after `face` (parseFaceStatement).
      return parseFaceStatement(cur, base);
    }
    case 'scale': {
      const scale = cur.number('a scale factor');
      cur.endOfLine('the scale statement');
      if (!cur.ok || scale === null) return null;
      return { ...base, kind: 'scale', scale };
    }
    case 'place': {
      const x = cur.number('an x position');
      let facing: Facing | undefined;
      if (!cur.done) {
        if (cur.peek()?.text === 'facing') {
          cur.keyword('facing', `'facing'`);
          const dir = cur.facing('a facing direction');
          if (dir === null) return null;
          facing = dir;
        }
      }
      cur.endOfLine('the place statement');
      if (!cur.ok || x === null) return null;
      return facing === undefined
        ? { ...base, kind: 'place', x }
        : { ...base, kind: 'place', x, facing };
    }
    default: {
      cur.fail(
        `unknown verb '${verb}' (expected one of: ${VERBS.join(', ')})`,
        verbTok,
      );
      return null;
    }
  }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

/**
 * Parse a DSL script into an AST plus all diagnostics found.
 *
 * Header law enforced here (structure only, per SPEC-DSL):
 * - exactly one `story` header, and it must be the first statement;
 * - one or more scene selections, after the story header and before
 *   all statements (Batch 20): each is EITHER a `scene
 *   <example-scene-id>` header OR a `scene new <name>` block, and
 *   all selections in one script share ONE form — mixing forms is
 *   the both-forms diagnostic (Batch 15, pinned by props-golden);
 * - scene-block lines are valid only inside an open block, and a
 *   block closes at the first `at` statement (or the next `scene`
 *   line): a scene-block line after any `at` statement is a
 *   diagnostic;
 * - no `at` statement before both headers have appeared.
 * (A block with no `ground` line is NOT diagnosed here — that is
 * the compiler's `dsl.missingGround`; see the Batch 15 note above.)
 * Violations are diagnostics; well-formed statements are still parsed
 * and returned so the caller sees the full picture, but any diagnostic
 * means the AST must not be compiled.
 */
export function parse(script: string): ParseResult {
  const diagnostics: DslDiagnostic[] = [];
  const ast: DslAst = { story: null, scene: null, sceneBlock: null, scenes: [], statements: [] };

  const lexed = tokenize(script);
  for (const d of lexed.diagnostics) {
    diagnostics.push({ line: d.line, column: d.column, message: d.message });
  }
  const lines: Token[][] = lexed.lines.map((l) => l.tokens);
  let seenStory = false;
  let seenSceneLine = false;
  // The form fixed by the script's FIRST scene selection (Batch 20):
  // every later selection must share it — a selection of the other
  // form is the both-forms diagnostic.
  let seenSceneForm: 'example' | 'block' | null = null;
  // The currently open scene block (the latest `scene new` selection)
  // and ITS scalar-line set: block lines land in this block only,
  // and each block may author its own ground/sky/... lines.
  let currentBlock: SceneBlock | null = null;
  let currentScalars = new Set<string>();
  // A `scene new` line rejected as the second scene form (both-forms
  // error): its block lines are consumed silently below — the one
  // diagnostic on the `scene new` line is the whole report for the
  // rejected block (props-golden both-scene-forms case pins exactly
  // one diagnostic).
  let rejectedSceneBlock = false;
  let seenAt = false;

  /**
   * Close the open scene block (at the first `at` statement or at
   * end of script). A missing `ground` is NOT diagnosed here: the
   * compiler folds parse diagnostics in and keeps compiling, so a
   * parser-side missing-ground diagnostic would duplicate the
   * compiler's own `dsl.missingGround` (R13) for the same error.
   * The parser leaves `groundLineY` absent and the compiler owns it.
   */
  const closeSceneBlock = (): void => {
    currentBlock = null;
  };

  for (const lineTokens of lines) {
    const first = lineTokens[0];
    const cur = new LineCursor(lineTokens, diagnostics);

    if (first.kind === 'word' && first.text === 'story') {
      if (seenStory) {
        cur.fail(`duplicate 'story' header (exactly one is allowed)`, first);
        continue;
      }
      if (seenSceneLine || ast.statements.length > 0) {
        cur.fail(`'story' header must be the first statement in the script`, first);
      }
      seenStory = true;
      const header = parseStoryHeader(cur);
      if (header && !ast.story) ast.story = header;
      continue;
    }

    if (first.kind === 'word' && first.text === 'scene') {
      const second = lineTokens[1];
      const isNewForm = second !== undefined && second.kind === 'word' && second.text === 'new';
      if (!seenStory) {
        cur.fail(`'scene' header appears before the 'story' header`, first);
      }
      if (ast.statements.length > 0) {
        cur.fail(`'scene' header must come before all statements`, first);
      }
      seenSceneLine = true;
      // Batch 20: a further selection of the OTHER form is the
      // both-forms diagnostic (the script's form was fixed by its
      // first selection); a selection of the SAME form opens a
      // further scene. A rejected block's lines are consumed
      // silently (see rejectedSceneBlock above).
      const form: 'example' | 'block' = isNewForm ? 'block' : 'example';
      if (seenSceneForm !== null && form !== seenSceneForm) {
        cur.fail(
          `script uses both scene forms: a 'scene <example-scene-id>' header and a ` +
            `'scene new' block — use exactly one`,
          first,
        );
        if (isNewForm) {
          rejectedSceneBlock = true;
          currentBlock = null;
        }
        continue;
      }
      seenSceneForm = form;
      rejectedSceneBlock = false;
      if (isNewForm) {
        const block = parseSceneNewHeader(cur);
        currentBlock = null;
        if (block) {
          ast.scenes.push({ form: 'block', block });
          if (!ast.sceneBlock) ast.sceneBlock = block;
          currentBlock = block;
          currentScalars = new Set<string>();
        }
      } else {
        currentBlock = null;
        const header = parseSceneHeader(cur);
        if (header) {
          ast.scenes.push({ form: 'example', sceneId: header.sceneId, line: header.line });
          if (!ast.scene) ast.scene = header;
        }
      }
      continue;
    }

    if (
      first.kind === 'word' &&
      (SCENE_BLOCK_KEYWORDS as readonly string[]).includes(first.text)
    ) {
      if (seenAt) {
        cur.fail(
          `scene-block line '${first.text}' after the first 'at' statement ` +
            `(the scene block must come before all statements)`,
          first,
        );
      } else if (!currentBlock) {
        // Lines of a both-forms-rejected block are consumed silently:
        // the `scene new` line already carries the one diagnostic.
        if (!rejectedSceneBlock) {
          cur.fail(
            `'${first.text}' line outside a scene block ` +
              `(scene-block lines are only valid after 'scene new <name>')`,
            first,
          );
        }
      } else {
        parseSceneBlockLine(cur, currentBlock, currentScalars);
      }
      continue;
    }

    if (first.kind === 'word' && first.text === 'at') {
      closeSceneBlock();
      seenAt = true;
      if (!seenStory) {
        cur.fail(`statement before the 'story' header`, first);
      } else if (!seenSceneLine) {
        cur.fail(`statement before the 'scene' header`, first);
      }
      const statement = parseStatement(cur);
      if (statement) ast.statements.push(statement);
      continue;
    }

    cur.fail(
      `unrecognised line starting with ${describe(first)} ` +
        `(expected 'story', 'scene', or 'at')`,
      first,
    );
  }

  closeSceneBlock();

  if (!seenStory) {
    diagnostics.push({ line: 1, message: `missing 'story' header` });
  }
  if (!seenSceneLine) {
    diagnostics.push({ line: 1, message: `missing 'scene' header` });
  }

  return { ast, diagnostics };
}
