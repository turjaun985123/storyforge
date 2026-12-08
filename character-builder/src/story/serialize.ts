// UNVERIFIED — CI pending
// storyforge / character-builder — StorySpec JSON serialisation.
//
// A StorySpec is PLAIN JSON DATA ONLY: a name, a duration, an embedded
// SceneSpec (itself plain JSON), per-member keyframe tracks whose
// poses are pose ids or inline CharacterPoses, the dialogue lines
// (SPEC-DIALOGUE: memberId / text / start / duration, all plain
// values) and the camera keys (SPEC-CAMERA: t / x / y / zoom / ease,
// all plain values) — no functions, no class instances, no cyclic references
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
// the document and round-trips exactly, line for line. The camera
// array, when present, round-trips exactly too, key for key.
//
// BACK-COMPAT (SPEC-DIALOGUE): story documents written before
// dialogue existed have no `dialogue` field. The data model requires
// the array, so a MISSING field loads as [] ("nobody speaks") in both
// directions — storyFromJSON defaults it, storyToJSON emits it. A
// field that is present but malformed (not an array, broken lines)
// is NOT repaired: validateStory flags it and the load throws.
//
// CAMERA (SPEC-CAMERA): unlike dialogue, `camera` is OPTIONAL in the
// data model, so there is nothing to default: a document with no
// `camera` field loads WITHOUT the field (absent stays absent), and
// storyToJSON never invents one. Absent and [] mean the same thing
// at sample time — the static full stage.
//
// SCENES (SPEC-SCENES): `scenes` is OPTIONAL the same way — a
// single-scene document has no field and loads without one. When the
// field IS present, storyToJSON emits it immediately after `scene`
// (the canonical field position, SPEC-SCENES) by rebuilding the
// document's key order; every other field keeps its relative order.
// A document without `scenes` serialises exactly as before this
// batch — the rebuild happens only when the field is present.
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
 * `dialogue: []` — the field is required in the document. An absent
 * `camera` stays absent — the field is optional in the model and is
 * never invented here.
 */
export function storyToJSON(spec: StorySpec): string {
  const clone = jsonClone(spec);
  if ((clone as { dialogue?: unknown }).dialogue === undefined) {
    clone.dialogue = [];
  }
  if ((clone as { scenes?: unknown }).scenes === undefined) {
    return JSON.stringify(clone, null, 2);
  }
  // SPEC-SCENES canonical field order: `scenes` immediately after
  // `scene`. Rebuild the top-level key order — name, scene, scenes,
  // then every remaining field in its original relative order. Only
  // the top level is reordered; the cut scenes themselves are
  // emitted exactly as authored.
  const record = clone as unknown as Record<string, unknown>;
  const ordered: Record<string, unknown> = {};
  for (const key of ['name', 'scene', 'scenes']) {
    if (record[key] !== undefined) {
      ordered[key] = record[key];
    }
  }
  for (const key of Object.keys(record)) {
    if (!(key in ordered)) {
      ordered[key] = record[key];
    }
  }
  return JSON.stringify(ordered, null, 2);
}

/** Alias matching the module-pair naming used elsewhere in the builder. */
export const serializeStory = storyToJSON;

/**
 * Parse and validate a StorySpec from JSON. A document without a
 * `dialogue` field (written before SPEC-DIALOGUE) loads with
 * `dialogue: []`. A document without a `camera` field (written
 * before SPEC-CAMERA) loads without one — absent stays absent.
 * A document without a `scenes` field (written before SPEC-SCENES)
 * likewise loads without one: a single-scene story.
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

  // Camera (SPEC-CAMERA) is deliberately NOT defaulted here: the
  // field is optional in the model, so a pre-camera document loads
  // without it — absent stays absent, and validation treats a
  // present field as-is.

  const errors = validateStory(spec).filter((i) => i.severity === 'error');
  if (errors.length > 0) {
    throw new StoryLoadError(errors);
  }
  return spec;
}

/** Alias matching the module-pair naming used elsewhere in the builder. */
export const deserializeStory = storyFromJSON;
