// UNVERIFIED — CI pending
// storyforge / character-builder — whole-character validation.
//
// Runs every present part's own validator (SPEC-ASSEMBLY.md batch) with the
// cross-part context each part validator accepts, then adds the checks that
// only make sense at character level:
//
//   - name must be present and non-empty (error — a character IS its name;
//     identity consistency is the assembly charter);
//   - required parts must be present (error per missing part);
//   - BIG-HEAD warning: head radius > 0.55 x torso length reads as a
//     mascot, not a stickman — UNLESS the torso type is 'kid', where a
//     large head is the intended proportion;
//   - arm total length vs torso and leg total length vs torso are checked
//     by the arm / leg validators themselves, fed with
//     `context.torsoLength` from this character's torso (their canonical
//     thresholds: arm > 1.6x or < 0.7x torso; leg per SPEC-LEGS context);
//   - hands are checked against their own arm's thickness, feet against
//     their own leg's shin length (the part validators' contexts);
//   - FEET ASYMMETRY warning: a foot on exactly one side — characters are
//     footless by default or shod on both feet; one shoe is a typo, not a
//     style. (Hands do NOT get this warning: absent hands fall back to the
//     spec default, feet have no fallback.)
//   - side-field sanity: armLeft.side should be 'left', etc. (warning —
//     assembly mirrors by the CharacterSpec field, but a contradicting
//     side field is a bug waiting to happen).
//
// Part issues are re-emitted with their field prefixed by the part's
// CharacterSpec field name (e.g. 'head.face.eyes.gazeX'), so a reader can
// find the offending value in the character document. Codes, severities
// and messages pass through unchanged.
//
// Contract: this module RETURNS a list of issues and NEVER throws — bad
// input (including null / non-object parts from untyped callers) produces
// error issues, not exceptions.

import type { CharacterSpec } from './types';
import { validateHeadSpec } from '../parts/head/validate';
import { validateTorsoSpec } from '../parts/torso/validate';
import { validateArmSpec } from '../parts/arm/validate';
import { validateHandSpec } from '../parts/hand/validate';
import { validateLegSpec } from '../parts/leg/validate';
import { validateFootSpec } from '../parts/foot/validate';

/** One validation finding. `severity: 'error'` = out of spec, must fix. */
export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  /** Dotted path of the offending field, e.g. 'armLeft.upperLength'. */
  field: string;
  message: string;
}

/** Alias matching the character module's naming. */
export type CharacterValidationIssue = ValidationIssue;

/** Hex colour: #RGB or #RRGGBB. */
const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** Big-head threshold: head radius as a fraction of torso length. */
export const BIG_HEAD_RADIUS_FRACTION = 0.55;

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/**
 * Validate a whole CharacterSpec.
 *
 * @param spec The character to check. Treated defensively: any shape of
 *             bad input yields error issues instead of an exception.
 */
export function validateCharacter(spec: CharacterSpec): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const error = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'error', field, message });
  const warn = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'warning', field, message });

  try {
    if (!isObject(spec)) {
      error('spec.missing', 'spec', 'CharacterSpec is missing or not an object.');
      return issues;
    }
    const c = spec as unknown as Record<string, unknown>;

    // --- Name (identity) ---------------------------------------------------
    if (typeof c.name !== 'string' || c.name.trim().length === 0) {
      error(
        'name.empty',
        'name',
        'Character name is missing or empty — a preset IS a character, and an unnamed character cannot keep its identity across scenes.',
      );
    }

    // --- Required parts present --------------------------------------------
    const requiredParts = ['head', 'torso', 'armLeft', 'armRight', 'legLeft', 'legRight'] as const;
    for (const part of requiredParts) {
      if (!isObject(c[part])) {
        error('part.missing', part, `CharacterSpec.${part} is missing or not an object.`);
      }
    }

    // Cross-part source values (only when finite — the owning part's own
    // validator reports the bad value itself).
    const head = isObject(c.head) ? c.head : null;
    const torso = isObject(c.torso) ? c.torso : null;
    const headRadius = head && isFiniteNumber(head.radius) ? head.radius : null;
    const torsoLength = torso && isFiniteNumber(torso.length) ? torso.length : null;
    const torsoType = torso && typeof torso.type === 'string' ? torso.type : null;

    // --- Run each present part's validator, with cross-part context --------
    const runPart = (
      partField: string,
      partSpec: unknown,
      validate: (s: never, ctx?: never) => ValidationIssue[],
      context?: unknown,
    ) => {
      if (!isObject(partSpec)) return; // already reported as part.missing
      try {
        const partIssues = validate(partSpec as never, context as never);
        for (const issue of partIssues) {
          issues.push({
            code: issue.code,
            severity: issue.severity,
            field: issue.field === 'spec' ? partField : `${partField}.${issue.field}`,
            message: issue.message,
          });
        }
      } catch {
        error('part.validatorFailed', partField, `The validator for ${partField} threw unexpectedly.`);
      }
    };

    if (head) runPart('head', c.head, validateHeadSpec);
    if (torso) {
      runPart('torso', c.torso, validateTorsoSpec,
        headRadius !== null ? { headRadius } : undefined);
    }

    const armContext = torsoLength !== null ? { torsoLength } : undefined;
    if (isObject(c.armLeft)) runPart('armLeft', c.armLeft, validateArmSpec, armContext);
    if (isObject(c.armRight)) runPart('armRight', c.armRight, validateArmSpec, armContext);

    const handContextFor = (arm: unknown) =>
      isObject(arm) && isFiniteNumber(arm.thickness)
        ? { armThickness: arm.thickness }
        : undefined;
    if (isObject(c.handLeft)) {
      runPart('handLeft', c.handLeft, validateHandSpec, handContextFor(c.armLeft));
    }
    if (isObject(c.handRight)) {
      runPart('handRight', c.handRight, validateHandSpec, handContextFor(c.armRight));
    }

    const legContext = torsoLength !== null ? { torsoLength } : undefined;
    if (isObject(c.legLeft)) runPart('legLeft', c.legLeft, validateLegSpec, legContext);
    if (isObject(c.legRight)) runPart('legRight', c.legRight, validateLegSpec, legContext);

    const footContextFor = (leg: unknown) =>
      isObject(leg) && isFiniteNumber(leg.shinLength)
        ? { shinLength: leg.shinLength }
        : undefined;
    if (isObject(c.footLeft)) {
      runPart('footLeft', c.footLeft, validateFootSpec, footContextFor(c.legLeft));
    }
    if (isObject(c.footRight)) {
      runPart('footRight', c.footRight, validateFootSpec, footContextFor(c.legRight));
    }

    // --- Big head (character-level proportion) -----------------------------
    // The torso validator already checks shoulder width against the head;
    // this is the readability check: a head whose radius exceeds 0.55x the
    // torso length dominates the silhouette. Kid torsos are exempt — the
    // big head IS the kid proportion.
    if (headRadius !== null && torsoLength !== null && torsoLength > 0) {
      if (headRadius > BIG_HEAD_RADIUS_FRACTION * torsoLength && torsoType !== 'kid') {
        warn(
          'proportion.bigHead',
          'head.radius',
          `Head radius ${headRadius.toFixed(1)} is over ${BIG_HEAD_RADIUS_FRACTION}x the torso length ${torsoLength.toFixed(1)} — the character will read as a mascot head on a stick body. Shrink the head or lengthen the torso (kid torsos are exempt: the big head is their proportion).`,
        );
      }
    }

    // --- Side-field sanity ---------------------------------------------------
    const sideChecks: Array<[string, unknown, string]> = [
      ['armLeft', c.armLeft, 'left'],
      ['armRight', c.armRight, 'right'],
      ['legLeft', c.legLeft, 'left'],
      ['legRight', c.legRight, 'right'],
    ];
    for (const [partField, partSpec, expected] of sideChecks) {
      if (isObject(partSpec) && typeof partSpec.side === 'string' && partSpec.side !== expected) {
        warn(
          'side.mismatch',
          `${partField}.side`,
          `${partField}.side is '${partSpec.side}' but the part sits in the '${expected}' slot of the character — assembly mirrors by slot, so fix the side field before it confuses a renderer.`,
        );
      }
    }

    // --- Feet asymmetry ------------------------------------------------------
    const hasFootLeft = isObject(c.footLeft);
    const hasFootRight = isObject(c.footRight);
    if (hasFootLeft !== hasFootRight) {
      const missing = hasFootLeft ? 'footRight' : 'footLeft';
      const present = hasFootLeft ? 'footLeft' : 'footRight';
      warn(
        'feet.asymmetric',
        missing,
        `Only ${present} is present — characters are footless by default or wear both feet; a single foot reads as a mistake, not a style. Add ${missing} or remove ${present}.`,
      );
    }

    // --- Palette (reserved field, checked only when authored) ----------------
    if (c.palette !== undefined) {
      if (!isObject(c.palette)) {
        error('palette.invalid', 'palette', 'palette, when present, must be an object like { skin: "#FFCC99" }.');
      } else if (c.palette.skin !== undefined) {
        if (typeof c.palette.skin !== 'string' || !HEX_RE.test(c.palette.skin)) {
          error('palette.skinInvalid', 'palette.skin', 'palette.skin must be a hex colour (#RGB or #RRGGBB).');
        }
      }
    }
  } catch {
    // Last-resort guard: validation must never throw, even on hostile input.
    error('spec.unreadable', 'spec', 'CharacterSpec could not be read as an object.');
  }

  return issues;
}
