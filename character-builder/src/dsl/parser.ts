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
 * `at <t>:` statement forms, the eight verbs pose / move / walk / face /
 * scale / place / hold / say, and the `smooth` / `facing <dir>` suffixes) but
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
 *     kind: 'word' | 'number' | 'colon' | 'string' | 'invalid',
 *     text: string,        // raw source text of the token
 *     line: number,        // 1-based
 *     column: number,      // 1-based, first character of the token
 *     value?: number,      // present on 'number' tokens
 *     stringValue?: string // present on 'string' tokens: the DECODED
 *                          // text (escapes \" and \\ resolved)
 *   }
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

/** `scene <example-scene-id>` — exactly one (v0.1: example scenes only). */
export interface SceneHeader {
  kind: 'scene';
  sceneId: string;
  line: number;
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

/** `at <t>: <member> face left|right` — a facing key at t. */
export interface FaceStatement extends StatementBase {
  kind: 'face';
  facing: Facing;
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

export type DslStatement =
  | PoseStatement
  | MoveStatement
  | WalkStatement
  | FaceStatement
  | ScaleStatement
  | PlaceStatement
  | HoldStatement
  | SayStatement
  | CameraSetStatement
  | CameraMoveStatement;

/**
 * The parsed script. `story` / `scene` are null when the header is
 * missing or too malformed to recover (a diagnostic always accompanies
 * a null). `statements` preserves FILE order — sorting keys by time is
 * compilation law, not parse order.
 */
export interface DslAst {
  story: StoryHeader | null;
  scene: SceneHeader | null;
  statements: DslStatement[];
}

export interface ParseResult {
  ast: DslAst;
  diagnostics: DslDiagnostic[];
}

// ---------------------------------------------------------------------------
// Per-line cursor
// ---------------------------------------------------------------------------

const VERBS = ['pose', 'move', 'walk', 'face', 'scale', 'place', 'hold', 'say'] as const;

/** The actions of a camera statement: `at <t>: camera <action> ...`. */
const CAMERA_ACTIONS = ['set', 'move', 'reset'] as const;

/** The camera subject word: reserved — never a cast member id. */
const CAMERA_SUBJECT = 'camera';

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
 * over <dur> [smooth]`, or `reset` (Batch 14, SPEC-CAMERA). `reset`
 * expands here, at parse time, to a CameraSetStatement for the static
 * full-stage frame { x: 540, y: 960, zoom: 1 }.
 */
function parseCameraStatement(
  cur: LineCursor,
  t: number | null,
  line: number,
): DslStatement | null {
  const base: CameraStatementBase = { t: t as number, subject: 'camera', line };
  const actionTok = cur.peek();
  const action = cur.word('a camera action (set, move, reset)');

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
    default: {
      cur.fail(
        `unknown camera action '${action}' (expected one of: ${CAMERA_ACTIONS.join(', ')})`,
        actionTok,
      );
      return null;
    }
  }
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
  const verbTok = cur.peek();
  const verb = cur.word('a verb (pose, move, walk, face, scale, place, hold, say)');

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
    case 'face': {
      const facing = cur.facing('a facing direction');
      cur.endOfLine('the face statement');
      if (!cur.ok || facing === null) return null;
      return { ...base, kind: 'face', facing };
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
 * - exactly one `scene` header, after the story header;
 * - no `at` statement before both headers have appeared.
 * Violations are diagnostics; well-formed statements are still parsed
 * and returned so the caller sees the full picture, but any diagnostic
 * means the AST must not be compiled.
 */
export function parse(script: string): ParseResult {
  const diagnostics: DslDiagnostic[] = [];
  const ast: DslAst = { story: null, scene: null, statements: [] };

  const lexed = tokenize(script);
  for (const d of lexed.diagnostics) {
    diagnostics.push({ line: d.line, column: d.column, message: d.message });
  }
  const lines: Token[][] = lexed.lines.map((l) => l.tokens);
  let seenStory = false;
  let seenScene = false;

  for (const lineTokens of lines) {
    const first = lineTokens[0];
    const cur = new LineCursor(lineTokens, diagnostics);

    if (first.kind === 'word' && first.text === 'story') {
      if (seenStory) {
        cur.fail(`duplicate 'story' header (exactly one is allowed)`, first);
        continue;
      }
      if (seenScene || ast.statements.length > 0) {
        cur.fail(`'story' header must be the first statement in the script`, first);
      }
      seenStory = true;
      const header = parseStoryHeader(cur);
      if (header && !ast.story) ast.story = header;
      continue;
    }

    if (first.kind === 'word' && first.text === 'scene') {
      if (seenScene) {
        cur.fail(`duplicate 'scene' header (exactly one is allowed)`, first);
        continue;
      }
      if (!seenStory) {
        cur.fail(`'scene' header appears before the 'story' header`, first);
      }
      if (ast.statements.length > 0) {
        cur.fail(`'scene' header must come before all statements`, first);
      }
      seenScene = true;
      const header = parseSceneHeader(cur);
      if (header && !ast.scene) ast.scene = header;
      continue;
    }

    if (first.kind === 'word' && first.text === 'at') {
      if (!seenStory) {
        cur.fail(`statement before the 'story' header`, first);
      } else if (!seenScene) {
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

  if (!seenStory) {
    diagnostics.push({ line: 1, message: `missing 'story' header` });
  }
  if (!seenScene) {
    diagnostics.push({ line: 1, message: `missing 'scene' header` });
  }

  return { ast, diagnostics };
}
