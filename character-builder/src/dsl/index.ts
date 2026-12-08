/**
 * storyforge / character-builder — story DSL: public barrel.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-DSL.md. This module is the ONLY public entry point
 * of the DSL: agents and tools import from here, never from the lexer /
 * parser / compiler modules directly.
 *
 * The pinned public surface:
 *
 * - `tokenize(source)`        — lexer: source text -> tokens (./lexer)
 * - `parse(source)`           — parser: source text -> AST + diagnostics
 *                               (./parser); parsing never throws, errors
 *                               are diagnostics with line numbers
 * - `compile(source)`         — compiler: source text -> StorySpec +
 *                               diagnostics (./compiler); collects ALL
 *                               errors (never fail-fast) and yields no
 *                               partial StorySpec when errors exist
 * - `formatDiagnostics(ds)`   — diagnostics -> human/agent-readable text
 *                               (./diagnostics)
 * - the grammar table         — verb/header argument patterns as data
 *                               (./grammar), the single source for verb
 *                               shapes shared by compiler, diagnostics
 *                               and docs
 *
 * Compilation target is the canonical StorySpec of SPEC-STORY: the
 * canonical example (examples/the-wave.story) compiles EXACTLY to the
 * story in tests/fixtures/story-golden.json.
 */

export { tokenize } from './lexer';
export type { LexToken as Token, LexTokenKind as TokenKind } from './lexer';

export { parse } from './parser';
export type {
  ParseResult,
  DslStatement as Statement,
  DslAst as StoryAst,
  CutStatement,
  SceneSelection,
} from './parser';

export { compile } from './compiler';
export type { CompileResult } from './compiler';

export { formatDiagnostics } from './diagnostics';
export type { Diagnostic, DiagnosticSeverity } from './diagnostics';

export {
  DSL_AT_CUT_PREFIX,
  DSL_AT_PREFIX,
  DSL_CUT_SUBJECT,
  DSL_FACINGS,
  DSL_HEADERS,
  DSL_RESERVED_WORDS,
  DSL_STORY_VERBS,
  DSL_VERBS,
  getHeaderPattern,
  getStoryVerbPattern,
  getVerbPattern,
  isReservedWord,
  isStoryVerb,
  isVerb,
  listKnownIds,
  listStoryVerbs,
  listVerbs,
} from './grammar';
export type {
  DslArgKind,
  DslArgPattern,
  DslHeaderPattern,
  DslVerbPattern,
  KnownIdSource,
} from './grammar';
