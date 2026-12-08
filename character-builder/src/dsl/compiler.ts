/**
 * storyforge / character-builder — dsl: the .story compiler.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-DSL.md (grammar + compilation law), with
 * tests/fixtures/story-golden.json as GROUND TRUTH wherever the spec
 * prose is ambiguous. The compiler's contract test is exact: the
 * canonical script (examples/the-wave.story) compiles to a StorySpec
 * that deep-equals the fixture's `story` — which is also, field for
 * field, the registry story in src/story/exampleStories.ts
 * (THE_WAVE). Pose ids stay ids in compiled keys exactly where the
 * fixture has ids; nothing is resolved or sampled here.
 *
 * compile(source) -> { story?, diagnostics }:
 *   - Parses via parse (./parser), resolves the scene by id
 *     from the example-scene registry (v0.1: example scenes only),
 *     builds one MemberTrack per animated cast member, and validates
 *     the result with validateStory (src/story/validate.ts).
 *   - Diagnostics are collected, NEVER thrown and never fail-fast:
 *     every error the compiler can find is reported with its source
 *     line, and if ANY error-severity diagnostic exists the result
 *     carries NO story (no partial StorySpec, per SPEC-DSL).
 *
 * PARSER CONTRACT (the landed ./parser API, aligned in the DSL CI
 * round — INTEGRATION-DSL seam 2): the compiler consumes
 *   parse(source: string): { ast: DslAst, diagnostics }
 * from ./parser and adapts its `kind`-discriminated statements to
 * the internal `verb`-discriminated shapes below in exactly one
 * place (adaptStatement). Parser diagnostics (which include the
 * lexer's) are mapped to compiler diagnostics with code
 * 'dsl.parse'. The parser's AST is canonical; the shapes below are
 * this module's internal working form only.
 *
 * COMPILATION RULES AS IMPLEMENTED (fixture-pinned where noted):
 *
 * R1. EASE — `smooth` writes ease:'smooth' onto the key the
 *     statement ITSELF creates; for `move`, onto the move's START
 *     key. This OVERRIDES the SPEC-DSL prose ("ease onto the
 *     previous key"): the fixture's adult track carries the eases
 *     on the t=0 and t=4.5 keys — the very keys the `... smooth`
 *     statements at t=0 and t=4.5 create — and SPEC-STORY's law
 *     reads a key's ease as governing the segment STARTING at that
 *     key, so the author's `smooth` naturally describes the motion
 *     that starts with the statement's own key.
 *
 * R2. FIRST-KEY X COMPLETION — the first key created for a member
 *     (in FILE order), if it carries no x, is completed with the
 *     member's tracked x at that moment (initially the scene
 *     member's authored x). Fixture evidence: the adult's t=0 key
 *     is { t:0, pose:'rest', x:340, ease:'smooth' } — x 340 is the
 *     adult's scene x, authored by NO statement. Later keys are
 *     never x-completed (carry-forward resolution owns them).
 *
 * R3. PLACE — `at <t>: <m> place <x> [facing <dir>]` creates a key
 *     { t, x, facing?, pose? } where pose is the member's SCENE pose
 *     when that pose is a plain id (the spec's pin: hold/place keys
 *     carry the member's scene pose id). Fixture evidence: the kid's
 *     scene pose is the id 'rest', and the compiled hold key is
 *     { t:0, pose:'rest', x:940, facing:'left' }. When the scene
 *     pose is an inline CharacterPose the place key omits pose —
 *     carry-forward resolution fills it from the scene member.
 *     The carried pose is a DEFAULT, not an authored field (the
 *     statement's text never names it): an explicit `pose` statement
 *     at the same t overrides it instead of conflicting (AGENT-TEST
 *     fix round — morning-shift's `place` + `pose rest` at t=0).
 *     Two explicitly authored poses at the same t still conflict
 *     under R6.
 *
 * R4. TRACKED STATE — per member, tracked x starts at the scene x
 *     and tracked facing at the scene facing (default 'right').
 *     Statements update them in FILE order (not time order):
 *     place sets both; face / pose-facing set facing; move and walk
 *     set x to their target when they complete. `walk` compiles via
 *     generateWalkKeys with fromX = tracked x and facing = tracked
 *     facing ONLY IF a facing was explicitly authored for that
 *     member earlier in the file (place / face / pose-facing);
 *     otherwise the walk keys carry no facing (the generator's own
 *     law: no default facing). The Wave's kid is placed facing
 *     'left' at t=0, so its walk keys all carry facing 'left' —
 *     exactly the fixture's expanded keys.
 *
 * R5. HOLD KEY — after all statements, a member whose earliest key
 *     is not at t=0 gains an inserted hold key at t=0. Plain
 *     { t:0 } normally; when the member's first statement (file
 *     order) is a walk starting after 0, the hold additionally
 *     carries the scene pose id (when a plain id), the walk's
 *     fromX, and the walk's facing when one was used — the member
 *     stands at the walk's start, in the scene pose, until the walk
 *     begins (the fixture's holdKeyLaw, generalised). Members with
 *     no statements get no track.
 *
 * R6. MERGE — keys are inserted per member; a key landing on an
 *     existing key's t MERGES when the two set disjoint fields, and
 *     is a `dsl.keyConflict` error (both lines named) when they set
 *     the same field to different values. Same field, same value
 *     merges silently. Tracks are finally sorted by t and emitted
 *     in SCENE CAST ORDER (the fixture's track order is adult, kid —
 *     the cast order — although the script's first statement is the
 *     kid's).
 *
 * R7. VALIDATION — the assembled StorySpec runs through
 *     validateStory; its error issues become diagnostics (line =
 *     the member's first statement line when the issue names a
 *     track, else the scene/story header line, else 0) and block
 *     the story; its warnings pass through as warning diagnostics
 *     and do not block.
 */

import { hasPose, listPoseIds } from '../character/poses';
import { getExampleScene, hasExampleScene, listExampleSceneIds } from '../scene/exampleScenes';
import type { CastMember, Facing, PoseRef, SceneSpec } from '../scene/types';
import type { Keyframe, MemberTrack, StorySpec } from '../story/types';
import { validateStory } from '../story/validate';
import { generateWalkKeys } from '../story/walk';
import { parse } from './parser';
import type { DslAst, DslStatement as ParsedStatement } from './parser';

// ---------------------------------------------------------------------------
// Diagnostics
// ---------------------------------------------------------------------------

/** One compilation finding. Line is 1-based; 0 = not tied to a line. */
export interface DslDiagnostic {
  line: number;
  severity: 'error' | 'warning';
  /** Stable machine-readable code, e.g. 'dsl.unknownMember'. */
  code: string;
  message: string;
}

/** The result of compile(): a story only when no error was found. */
export interface CompileResult {
  story?: StorySpec;
  diagnostics: DslDiagnostic[];
}

// ---------------------------------------------------------------------------
// Parser AST contract (see header — the compiler's one assumed seam)
// ---------------------------------------------------------------------------

/** Common shape of every `at <t>:` statement in the AST. */
export interface DslStatementBase {
  /** 1-based source line the statement was authored on. */
  line: number;
  /** Statement time in seconds (the `at <t>:` value). */
  t: number;
  /** Cast member id the statement animates. */
  member: string;
}

export type DslStatement =
  | (DslStatementBase & { verb: 'pose'; pose: string; smooth?: boolean; facing?: Facing })
  | (DslStatementBase & { verb: 'place'; x: number; facing?: Facing })
  | (DslStatementBase & { verb: 'move'; toX: number; duration: number; smooth?: boolean })
  | (DslStatementBase & { verb: 'walk'; toX: number; duration: number; cycles: number })
  | (DslStatementBase & { verb: 'face'; facing: Facing })
  | (DslStatementBase & { verb: 'scale'; scale: number });

/** A parsed .story script: the two headers plus the `at` statements. */
export interface DslScript {
  /** Story name from `story <name> duration <seconds>`; absent if unparsed. */
  name?: string;
  /** Duration in seconds from the story header. */
  duration?: number;
  /** Example-scene id from `scene <id>`; absent if unparsed. */
  sceneId?: string;
  /** 1-based line of the story header (for diagnostics). */
  headerLine?: number;
  /** 1-based line of the scene header (for diagnostics). */
  sceneLine?: number;
  /** The `at` statements, in file order. */
  statements: DslStatement[];
}

/**
 * Adapt one parsed statement (the parser's `kind`-discriminated
 * AST) to the compiler's internal `verb`-discriminated shape. This
 * is the single seam between the two modules (INTEGRATION-DSL
 * seam 2): field-for-field, only the discriminant is renamed.
 */
function adaptStatement(stmt: ParsedStatement): DslStatement {
  const base: DslStatementBase = { line: stmt.line, t: stmt.t, member: stmt.member };
  switch (stmt.kind) {
    case 'pose':
      return {
        ...base,
        verb: 'pose',
        pose: stmt.pose,
        ...(stmt.smooth ? { smooth: true } : {}),
        ...(stmt.facing !== undefined ? { facing: stmt.facing } : {}),
      };
    case 'place':
      return {
        ...base,
        verb: 'place',
        x: stmt.x,
        ...(stmt.facing !== undefined ? { facing: stmt.facing } : {}),
      };
    case 'move':
      return {
        ...base,
        verb: 'move',
        toX: stmt.toX,
        duration: stmt.duration,
        ...(stmt.smooth ? { smooth: true } : {}),
      };
    case 'walk':
      return { ...base, verb: 'walk', toX: stmt.toX, duration: stmt.duration, cycles: stmt.cycles };
    case 'face':
      return { ...base, verb: 'face', facing: stmt.facing };
    case 'scale':
      return { ...base, verb: 'scale', scale: stmt.scale };
  }
}

/** Build the compiler's script view from the parser's AST. */
function adaptAst(ast: DslAst): DslScript {
  return {
    ...(ast.story ? { name: ast.story.name, duration: ast.story.duration, headerLine: ast.story.line } : {}),
    ...(ast.scene ? { sceneId: ast.scene.sceneId, sceneLine: ast.scene.line } : {}),
    statements: ast.statements.map(adaptStatement),
  };
}

// ---------------------------------------------------------------------------
// Compiler internals
// ---------------------------------------------------------------------------

/** A key under construction, with the line that authored it. */
interface KeyDraft {
  key: Keyframe;
  line: number;
  /** True when the draft's pose was carried by the compiler (a
   * `place` key's scene pose, R3) rather than authored by a
   * statement — an explicit pose at the same t overrides it. */
  implicitPose: boolean;
}

/** Per-member compilation state (tracked values follow FILE order, R4). */
interface MemberState {
  member: CastMember;
  drafts: KeyDraft[];
  /** Tracked x: starts at the scene x; place/move/walk retarget it. */
  trackedX: number;
  /** Tracked facing: starts at the scene facing (default 'right'). */
  trackedFacing: Facing;
  /** True once any statement explicitly authored a facing (R4). */
  facingAuthored: boolean;
  /** True once the member's first key has been created (R2). */
  firstKeyCreated: boolean;
  /** Line of the member's first statement (validation diagnostics, R7). */
  firstLine: number;
  /** The member's first walk (file order), for the hold key (R5). */
  firstWalk?: { fromX: number; facing?: Facing; startT: number };
}

const KEY_FIELDS = ['pose', 'x', 'scale', 'facing', 'ease'] as const;

/** Field equality for the merge rule: poses may be inline objects. */
function fieldValuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'object' && a !== null && typeof b === 'object' && b !== null) {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}

/**
 * Insert a key into a member's drafts (R6): merge into an existing
 * key at the same t when fields are disjoint (or equal); report a
 * conflict diagnostic when a field is set to two different values.
 */
function insertKey(
  state: MemberState,
  key: Keyframe,
  line: number,
  diagnostics: DslDiagnostic[],
  opts?: { implicitPose?: boolean },
): void {
  const implicitPose = opts?.implicitPose === true && key.pose !== undefined;
  // R2: the member's first created key is completed with tracked x.
  if (!state.firstKeyCreated) {
    state.firstKeyCreated = true;
    if (key.x === undefined) {
      key = { ...key, x: state.trackedX };
    }
  }
  const existing = state.drafts.find((d) => d.key.t === key.t);
  if (!existing) {
    state.drafts.push({ key, line, implicitPose });
    return;
  }
  for (const field of KEY_FIELDS) {
    const value = key[field];
    if (value === undefined) continue;
    const current = existing.key[field];
    if (current === undefined) {
      (existing.key as unknown as Record<string, unknown>)[field] = value;
      if (field === 'pose') existing.implicitPose = implicitPose;
    } else if (!fieldValuesEqual(current, value)) {
      // R3 default: a compiler-carried pose yields to an explicit
      // pose statement at the same t (and vice versa) — no conflict.
      if (field === 'pose' && existing.implicitPose && !implicitPose) {
        (existing.key as unknown as Record<string, unknown>)[field] = value;
        existing.implicitPose = false;
        continue;
      }
      if (field === 'pose' && implicitPose && !existing.implicitPose) {
        continue;
      }
      if (field === 'pose' && existing.implicitPose && implicitPose) {
        (existing.key as unknown as Record<string, unknown>)[field] = value;
        continue;
      }
      diagnostics.push({
        line,
        severity: 'error',
        code: 'dsl.keyConflict',
        message:
          `conflicting key for member '${state.member.id}' at t=${key.t}: '${field}' is ` +
          `set to ${JSON.stringify(value)} here, but the key from line ${existing.line} ` +
          `already sets it to ${JSON.stringify(current)} — merge the two statements or move one`,
      });
    } else if (field === 'pose' && !implicitPose) {
      // Same value, explicitly restated: the pose is authored now.
      existing.implicitPose = false;
    }
  }
}

/** The member's scene pose id, when the scene authored it as a plain id (R3/R5). */
function scenePoseId(member: CastMember): PoseRef | undefined {
  return typeof member.pose === 'string' ? member.pose : undefined;
}

// ---------------------------------------------------------------------------
// compile()
// ---------------------------------------------------------------------------

/**
 * Compile .story source text to a StorySpec. Collects ALL
 * diagnostics (parse, compile, validation); returns a story only
 * when no error-severity diagnostic exists. See the module header
 * for the compilation rules R1–R7.
 */
/** Sort a result's diagnostics into ascending line order (stable). */
function finish(result: CompileResult): CompileResult {
  result.diagnostics.sort((a, b) => a.line - b.line);
  return result;
}

export function compile(source: string): CompileResult {
  const diagnostics: DslDiagnostic[] = [];

  // -- Parse ---------------------------------------------------------------
  let ast: DslAst;
  try {
    const parsed = parse(source);
    ast = parsed.ast;
    for (const d of parsed.diagnostics) {
      diagnostics.push({ line: d.line, severity: 'error', code: 'dsl.parse', message: d.message });
    }
  } catch (err) {
    // A parser must report diagnostics, not throw — but never leak a
    // stack trace to the author if one does (SPEC-DSL).
    return {
      diagnostics: [
        {
          line: 0,
          severity: 'error',
          code: 'dsl.parserFailure',
          message: `parser failed: ${err instanceof Error ? err.message : String(err)}`,
        },
      ],
    };
  }
  const script: DslScript = adaptAst(ast);

  // -- Headers ---------------------------------------------------------------
  const headerLine = script.headerLine ?? 0;
  if (script.name === undefined || script.name === '') {
    diagnostics.push({
      line: headerLine,
      severity: 'error',
      code: 'dsl.missingStoryHeader',
      message: "missing 'story <name> duration <seconds>' header",
    });
  }
  if (script.duration === undefined || !(script.duration > 0)) {
    diagnostics.push({
      line: headerLine,
      severity: 'error',
      code: 'dsl.badDuration',
      message: `story duration must be a positive number of seconds, got ${script.duration}`,
    });
  }
  if (script.sceneId === undefined || script.sceneId === '') {
    diagnostics.push({
      line: script.sceneLine ?? 0,
      severity: 'error',
      code: 'dsl.missingSceneHeader',
      message: "missing 'scene <example-scene-id>' header",
    });
    return finish({ diagnostics });
  }
  if (!hasExampleScene(script.sceneId)) {
    diagnostics.push({
      line: script.sceneLine ?? 0,
      severity: 'error',
      code: 'dsl.unknownScene',
      message:
        `unknown scene '${script.sceneId}' (v0.1 compiles example scenes only; ` +
        `known: ${listExampleSceneIds().join(', ')})`,
    });
    return finish({ diagnostics });
  }
  const scene: SceneSpec = getExampleScene(script.sceneId as Parameters<typeof getExampleScene>[0]);

  // -- Per-member state --------------------------------------------------------
  const states = new Map<string, MemberState>();
  for (const member of scene.cast) {
    states.set(member.id, {
      member,
      drafts: [],
      trackedX: member.x,
      trackedFacing: member.facing ?? 'right',
      facingAuthored: false,
      firstKeyCreated: false,
      firstLine: 0,
    });
  }

  // -- Statements (file order — tracked state depends on it, R4) ---------------
  for (const stmt of script.statements) {
    const state = states.get(stmt.member);
    if (!state) {
      diagnostics.push({
        line: stmt.line,
        severity: 'error',
        code: 'dsl.unknownMember',
        message:
          `unknown member '${stmt.member}' (not a cast member of scene '${scene.name}'; ` +
          `cast: ${scene.cast.map((m) => m.id).join(', ')})`,
      });
      continue;
    }
    if (state.firstLine === 0) state.firstLine = stmt.line;
    const { member } = state;

    switch (stmt.verb) {
      case 'pose': {
        if (!hasPose(stmt.pose)) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.unknownPose',
            message:
              `unknown pose '${stmt.pose}' for member '${member.id}' ` +
              `(known: ${listPoseIds().join(', ')})`,
          });
          break;
        }
        const key: Keyframe = { t: stmt.t, pose: stmt.pose };
        if (stmt.facing !== undefined) {
          key.facing = stmt.facing;
          state.trackedFacing = stmt.facing;
          state.facingAuthored = true;
        }
        if (stmt.smooth) key.ease = 'smooth'; // R1: ease on the created key
        insertKey(state, key, stmt.line, diagnostics);
        break;
      }
      case 'place': {
        const key: Keyframe = { t: stmt.t, x: stmt.x };
        const poseId = scenePoseId(member); // R3
        if (poseId !== undefined) key.pose = poseId;
        if (stmt.facing !== undefined) {
          key.facing = stmt.facing;
          state.trackedFacing = stmt.facing;
          state.facingAuthored = true;
        }
        // R3: the carried scene pose is a compiler default, not an
        // authored field — an explicit pose at the same t wins.
        insertKey(state, key, stmt.line, diagnostics, {
          implicitPose: poseId !== undefined,
        });
        state.trackedX = stmt.x;
        break;
      }
      case 'face': {
        insertKey(state, { t: stmt.t, facing: stmt.facing }, stmt.line, diagnostics);
        state.trackedFacing = stmt.facing;
        state.facingAuthored = true;
        break;
      }
      case 'scale': {
        insertKey(state, { t: stmt.t, scale: stmt.scale }, stmt.line, diagnostics);
        break;
      }
      case 'move': {
        const startKey: Keyframe = { t: stmt.t, x: state.trackedX };
        if (stmt.smooth) startKey.ease = 'smooth'; // R1: ease on the start key
        insertKey(state, startKey, stmt.line, diagnostics);
        insertKey(state, { t: stmt.t + stmt.duration, x: stmt.toX }, stmt.line, diagnostics);
        state.trackedX = stmt.toX;
        break;
      }
      case 'walk': {
        const fromX = state.trackedX;
        const facing = state.facingAuthored ? state.trackedFacing : undefined;
        if (state.firstWalk === undefined) {
          state.firstWalk = { fromX, facing, startT: stmt.t };
        }
        try {
          const keys = generateWalkKeys({
            fromX,
            toX: stmt.toX,
            startT: stmt.t,
            duration: stmt.duration,
            cycles: stmt.cycles,
            ...(facing !== undefined ? { facing } : {}),
          });
          for (const key of keys) insertKey(state, key, stmt.line, diagnostics);
        } catch (err) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.badWalk',
            message: err instanceof Error ? err.message : String(err),
          });
        }
        state.trackedX = stmt.toX;
        break;
      }
    }
  }

  // -- Hold keys, sorting, track assembly (R5, R6) -----------------------------
  const tracks: MemberTrack[] = [];
  for (const member of scene.cast) {
    const state = states.get(member.id);
    if (!state || state.drafts.length === 0) continue;

    const drafts = [...state.drafts].sort((a, b) => a.key.t - b.key.t);
    if (drafts[0].key.t !== 0) {
      const hold: Keyframe = { t: 0 };
      const walk = state.firstWalk;
      if (walk !== undefined && drafts[0].key.t === walk.startT) {
        const poseId = scenePoseId(member);
        if (poseId !== undefined) hold.pose = poseId;
        hold.x = walk.fromX;
        if (walk.facing !== undefined) hold.facing = walk.facing;
      }
      drafts.unshift({ key: hold, line: state.firstLine, implicitPose: false });
    }
    tracks.push({ memberId: member.id, keys: drafts.map((d) => d.key) });
  }

  if (script.name === undefined || script.duration === undefined) {
    return finish({ diagnostics });
  }
  const story: StorySpec = {
    name: script.name,
    scene,
    duration: script.duration,
    tracks,
  };

  // -- Validation (R7) -----------------------------------------------------------
  // Validation runs only when compilation so far is error-free: its
  // job is to catch stories that are well-formed as statements but
  // invalid as a StorySpec. When statement-level errors already
  // exist, the story is blocked anyway, and re-reporting the same
  // problems through the validator would duplicate diagnostics
  // (PARITY-DSL section 4 pins exact diagnostic sets for its error
  // cases — e.g. an unknown pose must be reported exactly once, by
  // the pose check above, not again by validateStory).
  const lineForMember = (memberId: string): number =>
    states.get(memberId)?.firstLine || headerLine;
  for (const issue of diagnostics.some((d) => d.severity === 'error') ? [] : validateStory(story)) {
    let line = headerLine;
    const trackMatch = /^tracks\[(\d+)\]/.exec(issue.field);
    if (trackMatch) {
      const track = tracks[Number(trackMatch[1])];
      if (track) line = lineForMember(track.memberId);
    } else if (issue.field.startsWith('scene')) {
      line = script.sceneLine ?? headerLine;
    }
    diagnostics.push({
      line,
      severity: issue.severity,
      code: issue.code,
      message: `${issue.field}: ${issue.message}`,
    });
  }

  if (diagnostics.some((d) => d.severity === 'error')) {
    return finish({ diagnostics });
  }
  return finish({ story, diagnostics });
}

/** Alias matching the module's subject: compile a .story script. */
export const compileScript = compile;
