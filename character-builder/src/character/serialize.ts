// UNVERIFIED — CI pending
// storyforge / character-builder — CharacterSpec JSON serialisation.
//
// A CharacterSpec is PLAIN JSON DATA ONLY: part specs, numbers, strings,
// no functions, no class instances, no cyclic references (SPEC-ASSEMBLY.md
// data model). That is what makes a character document portable between
// the story agent, the Three.js preview and the wgpu/Rust backend — the
// Rust side deserialises the same document with serde.
//
// ROUND-TRIP LAW: for every valid character c (in particular every
// preset),
//     characterFromJSON(characterToJSON(c))  deep-equals  c.
// The clone goes through JSON.stringify/parse on both sides, so the law
// holds by construction for plain-JSON values. (Keys whose value is
// `undefined` are dropped by JSON — they carry no information and deep
// equality treats them as absent.)
//
// LOAD VALIDATION: characterFromJSON runs validateCharacter on the
// reconstructed spec. If any ERROR-severity issue exists, it throws a
// CharacterLoadError whose message LISTS every error (code + field +
// message), so a broken character file fails loudly at load, never
// silently at render. Warnings do not block the load.

import type { CharacterSpec } from './types';
import { validateCharacter, type ValidationIssue } from './validate';

/** Error thrown when a character document fails validation on load. */
export class CharacterLoadError extends Error {
  /** The error-severity validation issues that blocked the load. */
  readonly issues: ValidationIssue[];

  constructor(issues: ValidationIssue[]) {
    super(
      `Character failed validation on load (${issues.length} error${issues.length === 1 ? '' : 's'}):\n` +
        issues.map((i) => `  - [${i.code}] ${i.field}: ${i.message}`).join('\n'),
    );
    this.name = 'CharacterLoadError';
    this.issues = issues;
  }
}

/** Deep clone through JSON — the value that comes back is plain JSON only. */
function jsonClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Serialise a CharacterSpec to a JSON string (2-space indent, so character
 * files stay diffable and hand-editable).
 */
export function characterToJSON(spec: CharacterSpec): string {
  return JSON.stringify(jsonClone(spec), null, 2);
}

/** Alias matching the module-pair naming used elsewhere in the builder. */
export const serializeCharacter = characterToJSON;

/**
 * Parse and validate a CharacterSpec from JSON.
 *
 * @param json A JSON string, or an already-parsed plain object.
 * @throws {SyntaxError}        If a string argument is not valid JSON.
 * @throws {CharacterLoadError} If the document fails validation — the
 *                              error message lists every error found.
 */
export function characterFromJSON(json: string | unknown): CharacterSpec {
  let parsed: unknown = json;
  if (typeof json === 'string') {
    parsed = JSON.parse(json) as unknown;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw new CharacterLoadError([
      {
        code: 'spec.missing',
        severity: 'error',
        field: 'spec',
        message: 'Character document is missing or not a JSON object.',
      },
    ]);
  }

  // Clone through JSON so the result is guaranteed plain data (and the
  // caller's object is never aliased/mutated by later assembly steps).
  const spec = jsonClone(parsed) as CharacterSpec;

  const errors = validateCharacter(spec).filter((i) => i.severity === 'error');
  if (errors.length > 0) {
    throw new CharacterLoadError(errors);
  }
  return spec;
}

/** Alias matching the module-pair naming used elsewhere in the builder. */
export const deserializeCharacter = characterFromJSON;
