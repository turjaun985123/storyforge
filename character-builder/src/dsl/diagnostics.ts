/**
 * storyforge / character-builder — DSL diagnostics.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-DSL.md, "Rules": errors are diagnostics with
 * line numbers, never stack traces; compilation collects ALL errors
 * (not fail-fast) and returns them; no partial StorySpec is produced
 * when any error diagnostic exists.
 *
 * This module owns the Diagnostic shape, its plain-text formatting
 * (one diagnostic per line, e.g.
 *   line 4: unknown pose 'wav' (known: rest, wave-right, step, sit-prep, think)
 * ) and the compiler's ready-made "unknown id" diagnostics, which list
 * the known ids from the REAL registries (pose library, example-scene
 * registry, and the cast of the scene being compiled) so an author —
 * human or agent — can fix a script without reading the source.
 */

import { listPoseIds } from '../character/poses';
import { listExampleSceneIds } from '../scene/exampleScenes';
import type { ValidationIssue } from '../scene/validate';

/** Severity of a diagnostic. Any 'error' fails the compilation. */
export type DiagnosticSeverity = 'error' | 'warning';

/**
 * One compiler finding, anchored to the source script.
 *
 * `line` is 1-based, matching how editors and the .story author count
 * lines. Line 0 means "not tied to a source line" (e.g. a validation
 * issue raised against the compiled StorySpec as a whole); the
 * formatter renders those without a line prefix.
 */
export interface Diagnostic {
  line: number;
  /** 1-based column of the offending token, when known. */
  column?: number;
  message: string;
  severity: DiagnosticSeverity;
}

/**
 * The verbs a member statement may use (SPEC-DSL.md for v0.1;
 * SPEC-DSL-V02.md adds 'hold' in v0.2; SPEC-DIALOGUE.md adds 'say'
 * in Batch 13; SPEC-POSES-PLUS.md adds 'jump' in Batch 19).
 * Batch 26 (SPEC-HELD) adds NO new verb token: `hold <prop-kind>`
 * and `hold none` reuse 'hold' (a word argument, vs the v0.2
 * form's numeric duration).
 * Batch 30 (SPEC-TRANSITIONS) adds 'dance' (`dance for <dur>`,
 * alternating dance-pose sugar) — and NO new verb token for its
 * other two features: face blends are a `blend <dur>` suffix on
 * the existing face forms, and the camera cut is a camera ACTION
 * (below), not a member verb.
 */
export const DSL_VERBS = [
  'pose',
  'move',
  'walk',
  'face',
  'scale',
  'place',
  'hold',
  'say',
  'jump',
  'dance',
] as const;

/**
 * The actions a camera statement may use (Batch 14, SPEC-CAMERA;
 * Batch 24, SPEC-CAMERA-FOLLOW adds 'follow'; Batch 30,
 * SPEC-TRANSITIONS adds 'cut'):
 * `at <t>: camera set|move|reset|follow|cut ...`. Camera statements have no
 * member — 'camera' in member position is the statement's subject.
 */
export const DSL_CAMERA_ACTIONS = ['set', 'move', 'reset', 'follow', 'cut'] as const;

/**
 * The camera subject word. It is a RESERVED word: a cast member named
 * 'camera' can never be addressed (the parser reads the word as the
 * camera subject), so scene/story validation must reject a cast
 * containing it. (Enforcement lives in the validators; this constant
 * is the diagnostics-side pin of the word.)
 */
export const DSL_CAMERA_SUBJECT = 'camera';

/**
 * The cut marker word (Batch 20, SPEC-SCENES): `at <t>: cut to
 * <scene-name>`. Like 'camera', it is a RESERVED word: a cast
 * member named 'cut' can never be addressed (the parser reads the
 * word as a scene cut), so scene/story validation must reject a
 * cast containing it.
 */
export const DSL_CUT_SUBJECT = 'cut';

/** Construct an error diagnostic. */
export function errorDiagnostic(
  line: number,
  message: string,
  column?: number,
): Diagnostic {
  return column === undefined
    ? { line, message, severity: 'error' }
    : { line, column, message, severity: 'error' };
}

/** Construct a warning diagnostic (never fails compilation). */
export function warningDiagnostic(
  line: number,
  message: string,
  column?: number,
): Diagnostic {
  return column === undefined
    ? { line, message, severity: 'warning' }
    : { line, column, message, severity: 'warning' };
}

/** True when the list contains at least one error. */
export function hasErrors(diags: readonly Diagnostic[]): boolean {
  return diags.some((d) => d.severity === 'error');
}

/** `(known: a, b, c)` suffix, or '' when there is nothing to list. */
function knownSuffix(known: readonly string[]): string {
  return known.length > 0 ? ` (known: ${known.join(', ')})` : '';
}

/**
 * Diagnostic for a pose id the pose library does not contain.
 * Known ids come from the pose library registry (listPoseIds).
 */
export function unknownPoseDiagnostic(
  line: number,
  id: string,
  column?: number,
): Diagnostic {
  return errorDiagnostic(
    line,
    `unknown pose '${id}'${knownSuffix(listPoseIds())}`,
    column,
  );
}

/**
 * Diagnostic for a scene id the example-scene registry does not
 * contain (DSL v0.1 names example scenes only). Known ids come from
 * the example-scene registry (listExampleSceneIds).
 */
export function unknownSceneDiagnostic(
  line: number,
  id: string,
  column?: number,
): Diagnostic {
  return errorDiagnostic(
    line,
    `unknown scene '${id}'${knownSuffix(listExampleSceneIds())}`,
    column,
  );
}

/**
 * Diagnostic for a member id that is not in the cast of the scene
 * being compiled. There is no global member registry — the known ids
 * are the compiled scene's cast member ids, passed in by the compiler
 * (scene.cast[].id, in authored order).
 */
export function unknownMemberDiagnostic(
  line: number,
  id: string,
  knownMembers: readonly string[],
  column?: number,
): Diagnostic {
  return errorDiagnostic(
    line,
    `unknown member '${id}'${knownSuffix(knownMembers)}`,
    column,
  );
}

/** Diagnostic for a statement verb outside the DSL grammar. */
export function unknownVerbDiagnostic(
  line: number,
  verb: string,
  column?: number,
): Diagnostic {
  return errorDiagnostic(
    line,
    `unknown verb '${verb}'${knownSuffix(DSL_VERBS)}`,
    column,
  );
}

/** Diagnostic for a camera action outside the DSL grammar (Batch 14). */
export function unknownCameraActionDiagnostic(
  line: number,
  action: string,
  column?: number,
): Diagnostic {
  return errorDiagnostic(
    line,
    `unknown camera action '${action}'${knownSuffix(DSL_CAMERA_ACTIONS)}`,
    column,
  );
}

/**
 * Convert a validateStory / validateScene ValidationIssue into a
 * Diagnostic (SPEC-DSL.md: validation errors become diagnostics, with
 * the statement line when known). The issue's field path is folded
 * into the message so the finding stays self-contained in text form;
 * pass `line` when the compiler knows which statement produced the
 * offending value, otherwise the diagnostic is line-less (line 0).
 */
export function fromValidationIssue(
  issue: ValidationIssue,
  line = 0,
): Diagnostic {
  const message =
    issue.field && issue.field !== ''
      ? `${issue.field}: ${issue.message}`
      : issue.message;
  return { line, message, severity: issue.severity };
}

/**
 * Render diagnostics as plain text: one per line, sorted by line
 * then column (line-less diagnostics first, stable within a line).
 * Errors render exactly as
 *   line 4: unknown pose 'wav' (known: rest, wave-right, step, sit-prep, think)
 * warnings carry a `warning: ` marker after the location, and a known
 * column renders as `line 4, column 9:`. Returns '' for an empty list.
 */
export function formatDiagnostics(diags: readonly Diagnostic[]): string {
  const sorted = [...diags].sort((a, b) => {
    if (a.line !== b.line) return a.line - b.line;
    return (a.column ?? 0) - (b.column ?? 0);
  });
  return sorted
    .map((d) => {
      let location = '';
      if (d.line >= 1) {
        location =
          d.column !== undefined
            ? `line ${d.line}, column ${d.column}: `
            : `line ${d.line}: `;
      }
      const marker = d.severity === 'warning' ? 'warning: ' : '';
      return `${location}${marker}${d.message}`;
    })
    .join('\n');
}
