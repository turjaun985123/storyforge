// UNVERIFIED — CI pending
// storyforge / character-builder — SceneSpec JSON serialisation.
//
// A SceneSpec is PLAIN JSON DATA ONLY: stage numbers, background fields,
// cast members whose character is a preset id or an inline CharacterSpec
// (itself plain JSON) and whose pose is a pose id or an inline
// CharacterPose, and — since SPEC-PROPS — optional prop placements
// (id / kind / x / y / scale / layer, all plain JSON) — no functions,
// no class instances, no cyclic references (SPEC-SCENE.md data model).
// That is what makes a scene document portable between the story
// agent, the Three.js preview and the wgpu/Rust backend — the Rust
// side deserialises the same document with serde.
//
// ROUND-TRIP LAW: for every valid scene s (in particular both example
// scenes),
//     sceneFromJSON(sceneToJSON(s))  deep-equals  s.
// This includes `props`: a scene WITH placements round-trips them
// exactly, and a scene WITHOUT the field stays without it (absence
// is preserved by the JSON clone — no default is invented on load).
// The clone goes through JSON.stringify/parse on both sides, so the law
// holds by construction for plain-JSON values. (Keys whose value is
// `undefined` are dropped by JSON — they carry no information and deep
// equality treats them as absent.)
//
// LOAD VALIDATION: sceneFromJSON runs validateScene on the reconstructed
// spec. If any ERROR-severity issue exists, it throws a SceneLoadError
// whose message LISTS every error (code + field + message), so a broken
// scene file fails loudly at load, never silently at render. Warnings do
// not block the load.

import type { SceneSpec } from './types';
import { validateScene, type ValidationIssue } from './validate';

/** Error thrown when a scene document fails validation on load. */
export class SceneLoadError extends Error {
  /** The error-severity validation issues that blocked the load. */
  readonly issues: ValidationIssue[];

  constructor(issues: ValidationIssue[]) {
    super(
      `Scene failed validation on load (${issues.length} error${issues.length === 1 ? '' : 's'}):\n` +
        issues.map((i) => `  - [${i.code}] ${i.field}: ${i.message}`).join('\n'),
    );
    this.name = 'SceneLoadError';
    this.issues = issues;
  }
}

/** Deep clone through JSON — the value that comes back is plain JSON only. */
function jsonClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Serialise a SceneSpec to a JSON string (2-space indent, so scene
 * files stay diffable and hand-editable).
 */
export function sceneToJSON(spec: SceneSpec): string {
  return JSON.stringify(jsonClone(spec), null, 2);
}

/** Alias matching the module-pair naming used elsewhere in the builder. */
export const serializeScene = sceneToJSON;

/**
 * Parse and validate a SceneSpec from JSON.
 *
 * @param json A JSON string, or an already-parsed plain object.
 * @throws {SyntaxError}   If a string argument is not valid JSON.
 * @throws {SceneLoadError} If the document fails validation — the error
 *                          message lists every error found.
 */
export function sceneFromJSON(json: string | unknown): SceneSpec {
  let parsed: unknown = json;
  if (typeof json === 'string') {
    parsed = JSON.parse(json) as unknown;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw new SceneLoadError([
      {
        code: 'spec.missing',
        severity: 'error',
        field: 'spec',
        message: 'Scene document is missing or not a JSON object.',
      },
    ]);
  }

  // Clone through JSON so the result is guaranteed plain data (and the
  // caller's object is never aliased/mutated by later assembly steps).
  const spec = jsonClone(parsed) as SceneSpec;

  const errors = validateScene(spec).filter((i) => i.severity === 'error');
  if (errors.length > 0) {
    throw new SceneLoadError(errors);
  }
  return spec;
}

/** Alias matching the module-pair naming used elsewhere in the builder. */
export const deserializeScene = sceneFromJSON;
