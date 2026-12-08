// UNVERIFIED — CI pending
// storyforge / character-builder — StorySpec JSON serialisation.
//
// A StorySpec is PLAIN JSON DATA ONLY: a name, a duration, an embedded
// SceneSpec (itself plain JSON), per-member keyframe tracks whose
// poses are pose ids or inline CharacterPoses, and the dialogue lines
// (SPEC-DIALOGUE: memberId / text / start / duration, all plain
// values) — no functions, no class instances, no cyclic references
// (SPEC-STORY.md data model). That is what makes a story document
// portable between the story agent, the Three.js preview and the
// wgpu/Rust backend — the Rust side deserialises the same document
// with serde.
//
// ROUND-TRIP LAW: for every valid story s (in particular the example
// story 'the-wave'),
//     storyFromJSON(storyToJSON(s))  deep-equals  s.
// The clone goes through JSON.stringify/parse on both sides, so the
// law holds by construction for plain-JSON values. (Keys whose value
// is `undefined` are dropped by JSON — they carry no information and
// deep equality treats them as absent.) The dialogue array is part of
// the document and round-trips exactly, line for line.
//
// BACK-COMPAT (SPEC-DIALOGUE): story documents written before
// dialogue existed have no `dialogue` field. The data model requires
// the array, so a MISSING field loads as [] ("nobody speaks") in both
// directions — storyFromJSON defaults it, storyToJSON emits it. A
// field that is present but malformed (not an array, broken lines)
// is NOT repaired: validateStory flags it and the load throws.
//
// LOAD VALIDATION: storyFromJSON runs validateStory on the
// reconstructed spec. If any ERROR-severity issue exists, it throws a
// StoryLoadError whose message LISTS every error (code + field +
// message), so a broken story file fails loudly at load, never
// silently at sample time. Warnings do not block the load.

import type { StorySpec } from './types';
import { validateStory, type ValidationIssue } from './validate';

/** Error thrown when a story document fails validation on load. */
export class StoryLoadError extends Error {
  /** The error-severity validation issues that blocked the load. */
  readonly issues: ValidationIssue[];

  constructor(issues: ValidationIssue[]) {
    super(
      `Story failed validation on load (${issues.length} error${issues.length === 1 ? '' : 's'}):\n` +
        issues.map((i) => `  - [${i.code}] ${i.field}: ${i.message}`).join('\n'),
    );
    this.name = 'StoryLoadError';
    this.issues = issues;
  }
}

/** Deep clone through JSON — the value that comes back is plain JSON only. */
function jsonClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Serialise a StorySpec to a JSON string (2-space indent, so story
 * files stay diffable and hand-editable). A spec whose dialogue is
 * missing at runtime (an untyped caller) serialises with
 * `dialogue: []` — the field is required in the document.
 */
export function storyToJSON(spec: StorySpec): string {
  const clone = jsonClone(spec);
  if ((clone as { dialogue?: unknown }).dialogue === undefined) {
    clone.dialogue = [];
  }
  return JSON.stringify(clone, null, 2);
}

/** Alias matching the module-pair naming used elsewhere in the builder. */
export const serializeStory = storyToJSON;

/**
 * Parse and validate a StorySpec from JSON. A document without a
 * `dialogue` field (written before SPEC-DIALOGUE) loads with
 * `dialogue: []`.
 *
 * @param json A JSON string, or an already-parsed plain object.
 * @throws {SyntaxError}   If a string argument is not valid JSON.
 * @throws {StoryLoadError} If the document fails validation — the
 *                          error message lists every error found.
 */
export function storyFromJSON(json: string | unknown): StorySpec {
  let parsed: unknown = json;
  if (typeof json === 'string') {
    parsed = JSON.parse(json) as unknown;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw new StoryLoadError([
      {
        code: 'spec.missing',
        severity: 'error',
        field: 'spec',
        message: 'Story document is missing or not a JSON object.',
      },
    ]);
  }

  // Clone through JSON so the result is guaranteed plain data (and the
  // caller's object is never aliased/mutated by later sampling steps).
  const spec = jsonClone(parsed) as StorySpec;

  // Back-compat (SPEC-DIALOGUE): a document with no `dialogue` field
  // predates dialogue — default it to [] BEFORE validation, so the
  // loaded spec always satisfies the model's required field. Only a
  // missing field is defaulted; a present one is validated as-is.
  if ((spec as { dialogue?: unknown }).dialogue === undefined) {
    spec.dialogue = [];
  }

  const errors = validateStory(spec).filter((i) => i.severity === 'error');
  if (errors.length > 0) {
    throw new StoryLoadError(errors);
  }
  return spec;
}

/** Alias matching the module-pair naming used elsewhere in the builder. */
export const deserializeStory = storyFromJSON;
