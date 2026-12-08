// UNVERIFIED — CI pending
// storyforge / character-builder — hand spec validation.
//
// Validates a HandSpec against the ranges in SPEC-HANDS.md and emits
// proportion / readability warnings (things that are legal but would make
// the hand fail to cover the wrist it grows from, or dwarf the forearm
// as a clown hand).
//
// Contract: this module RETURNS a list of issues and NEVER throws — bad
// input (including null / non-finite numbers from untyped callers) produces
// error issues, not exceptions. Follows src/parts/arm/validate.ts exactly.
//
// Mitten thumb: there is nothing to validate — the thumb is intrinsic
// geometry of the 'mitten' type (SPEC-HANDS.md), not an authored field on
// HandSpec, so this validator emits no thumb warning or note.

import type { HandSpec } from './types';

/** One validation finding. `severity: 'error'` = out of spec, must fix. */
export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  /** Dotted path of the offending field, e.g. 'size'. */
  field: string;
  message: string;
}

/** Alias matching the hand module's naming. */
export type HandValidationIssue = ValidationIssue;

/**
 * Optional context from neighbouring parts, used only for cross-part
 * proportion warnings. All fields optional; omit for a standalone check.
 */
export interface HandValidationContext {
  /**
   * Arm thickness in rig units (ArmSpec.thickness — the arm's base
   * half-width at the shoulder), if a hand is attached to an arm.
   * The arm tapers canonically to 0.62x at the wrist (SPEC-ARMS.md /
   * arm joints TAPER_AT_WRIST), so the half-width the hand must cover
   * at the wrist is armThickness * 0.62.
   */
  armThickness?: number;
}

/** Canonical arm taper factor at the wrist (arm joints TAPER_AT_WRIST). */
const TAPER_AT_WRIST = 0.62;

/** Hex colour: #RGB or #RRGGBB. */
const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Parse a validated hex colour to [r, g, b] in 0..255, or null. */
function parseHex(colour: string): [number, number, number] | null {
  if (!HEX_RE.test(colour)) return null;
  let hex = colour.slice(1);
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

/**
 * Validate a HandSpec.
 *
 * @param spec    The spec to check. Treated defensively: any shape of bad
 *                input yields error issues instead of an exception.
 * @param context Optional cross-part context. When `armThickness` is given,
 *                the hand size is checked against the arm's half-width at
 *                the wrist (armThickness * 0.62): a hand under 1.2x that
 *                half-width will not cover the wrist it grows from, and
 *                one over 3.5x reads as a clown hand on that forearm.
 */
export function validateHandSpec(
  spec: HandSpec,
  context?: HandValidationContext,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const error = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'error', field, message });
  const warn = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'warning', field, message });

  try {
    if (!spec || typeof spec !== 'object') {
      error('spec.missing', 'spec', 'HandSpec is missing or not an object.');
      return issues;
    }

    // --- Identity / type -------------------------------------------------
    if (typeof spec.type !== 'string' || spec.type.length === 0) {
      error('type.empty', 'type', 'Hand type id must be a non-empty registry id.');
    }

    // --- Geometry ranges (SPEC-HANDS.md) ---------------------------------
    const range = (
      field: string,
      value: unknown,
      min: number,
      max: number,
    ): boolean => {
      if (!isFiniteNumber(value)) {
        error('value.notFinite', field, `${field} must be a finite number.`);
        return false;
      }
      if (value < min || value > max) {
        error(
          'value.outOfRange',
          field,
          `${field} must be within ${min}..${max}, got ${value}.`,
        );
        return false;
      }
      return true;
    };

    range('size', spec.size, 8, 20);
    range('squashX', spec.squashX, 0.8, 1.25);
    range('squashY', spec.squashY, 0.8, 1.3);

    if (!isFiniteNumber(spec.outlineWidth)) {
      error('value.notFinite', 'outlineWidth', 'outlineWidth must be a finite number.');
    } else if (spec.outlineWidth <= 0) {
      error('value.outOfRange', 'outlineWidth', 'outlineWidth must be greater than 0.');
    }

    // --- Colours -----------------------------------------------------------
    const fillRgb = typeof spec.fill === 'string' ? parseHex(spec.fill) : null;
    const outlineRgb =
      typeof spec.outline === 'string' ? parseHex(spec.outline) : null;
    if (!fillRgb) {
      error('colour.invalid', 'fill', `fill must be a hex colour like '#FFFFFF', got ${String(spec.fill)}.`);
    }
    if (!outlineRgb) {
      error('colour.invalid', 'outline', `outline must be a hex colour like '#000000', got ${String(spec.outline)}.`);
    }

    // --- Context sanity ----------------------------------------------------
    const armThickness =
      context && isFiniteNumber(context.armThickness) && context.armThickness > 0
        ? context.armThickness
        : null;
    if (
      context &&
      context.armThickness !== undefined &&
      armThickness === null
    ) {
      error(
        'value.notFinite',
        'context.armThickness',
        'context.armThickness, when provided, must be a finite number greater than 0.',
      );
    }

    // --- Identity-readability warnings -------------------------------------
    // Legal per spec, but each of these makes the stickman harder to read.
    if (fillRgb && outlineRgb) {
      const channelDiff =
        Math.abs(fillRgb[0] - outlineRgb[0]) +
        Math.abs(fillRgb[1] - outlineRgb[1]) +
        Math.abs(fillRgb[2] - outlineRgb[2]);
      if (channelDiff === 0) {
        warn(
          'identity.sameColour',
          'outline',
          'fill and outline are the same colour — the hand silhouette will be unreadable.',
        );
      } else if (channelDiff < 48) {
        warn(
          'identity.lowContrast',
          'outline',
          'fill and outline are very close in colour — the hand silhouette may be hard to read at small sizes.',
        );
      }
    }

    if (isFiniteNumber(spec.outlineWidth)) {
      if (spec.outlineWidth < 2) {
        warn(
          'identity.thinOutline',
          'outlineWidth',
          'outlineWidth below 2 rig units may vanish when the hand is rendered small.',
        );
      }
      if (isFiniteNumber(spec.size) && spec.outlineWidth > spec.size) {
        warn(
          'identity.thickOutline',
          'outlineWidth',
          'outlineWidth is more than the hand size (radius) — the outline will swallow the hand shape.',
        );
      }
    }

    // --- Proportion warnings -------------------------------------------------
    // Hand size vs the wrist it grows from (only when armThickness is
    // known). The hand is grown along the forearm with its centre at
    // (0, size * 0.72) in hand-local space, overlapping the wrist so the
    // joint never gaps — but that overlap only hides the wrist if the
    // hand is meaningfully wider than the arm at the wrist. The arm's
    // half-width at the wrist is armThickness * 0.62 (canonical taper).
    if (armThickness !== null && isFiniteNumber(spec.size)) {
      const wristHalfWidth = armThickness * TAPER_AT_WRIST;
      if (wristHalfWidth > 0) {
        const ratio = spec.size / wristHalfWidth;
        if (ratio < 1.2) {
          warn(
            'proportion.handTooSmallForWrist',
            'size',
            `Hand size ${spec.size.toFixed(1)} rig units is under 1.2x the arm half-width at the wrist ${wristHalfWidth.toFixed(1)} (armThickness ${armThickness.toFixed(1)} * 0.62 taper) — the hand will not cover the wrist and the joint will show through.`,
          );
        }
        if (ratio > 3.5) {
          warn(
            'proportion.handTooBigForWrist',
            'size',
            `Hand size ${spec.size.toFixed(1)} rig units is over 3.5x the arm half-width at the wrist ${wristHalfWidth.toFixed(1)} (armThickness ${armThickness.toFixed(1)} * 0.62 taper) — the hand will read as a clown hand on this forearm.`,
          );
        }
      }
    }
  } catch {
    // Never throw: an unexpected shape of input is itself a validation error.
    error('spec.unreadable', 'spec', 'HandSpec could not be validated (unexpected structure).');
  }

  return issues;
}
