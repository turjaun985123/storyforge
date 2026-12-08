// UNVERIFIED — CI pending
// storyforge / character-builder — arm spec validation.
//
// Validates an ArmSpec against the ranges in SPEC-ARMS.md and emits
// proportion / readability warnings (things that are legal but would make
// the arm cross the body, dwarf the torso it hangs from, or read as a
// noodle instead of a stickman arm).
//
// Contract: this module RETURNS a list of issues and NEVER throws — bad
// input (including null / non-finite numbers from untyped callers) produces
// error issues, not exceptions. Follows src/parts/torso/validate.ts exactly.

import type { ArmSpec } from './types';

/** One validation finding. `severity: 'error'` = out of spec, must fix. */
export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  /** Dotted path of the offending field, e.g. 'elbowBend'. */
  field: string;
  message: string;
}

/** Alias matching the arm module's naming. */
export type ArmValidationIssue = ValidationIssue;

/**
 * Optional context from neighbouring parts, used only for cross-part
 * proportion warnings. All fields optional; omit for a standalone check.
 */
export interface ArmValidationContext {
  /** Torso length in rig units (TorsoSpec.length), if a torso is attached. */
  torsoLength?: number;
}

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
 * Validate an ArmSpec.
 *
 * @param spec    The spec to check. Treated defensively: any shape of bad
 *                input yields error issues instead of an exception.
 * @param context Optional cross-part context. When `torsoLength` is given,
 *                the total arm length (upper + fore) is checked against the
 *                torso it hangs from: an arm far longer than the torso
 *                drags past the hips, and one far shorter reads as a stub.
 */
export function validateArmSpec(
  spec: ArmSpec,
  context?: ArmValidationContext,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const error = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'error', field, message });
  const warn = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'warning', field, message });

  try {
    if (!spec || typeof spec !== 'object') {
      error('spec.missing', 'spec', 'ArmSpec is missing or not an object.');
      return issues;
    }

    // --- Identity / type -------------------------------------------------
    if (typeof spec.type !== 'string' || spec.type.length === 0) {
      error('type.empty', 'type', 'Arm type id must be a non-empty registry id.');
    }
    if (spec.side !== 'left' && spec.side !== 'right') {
      error(
        'side.invalid',
        'side',
        `side must be 'left' or 'right', got ${String(spec.side)}.`,
      );
    }

    // --- Geometry ranges (SPEC-ARMS.md) ----------------------------------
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

    range('upperLength', spec.upperLength, 45, 110);
    range('foreLength', spec.foreLength, 40, 100);
    range('thickness', spec.thickness, 5, 16);
    range('shoulderAngle', spec.shoulderAngle, -20, 170);
    range('elbowBend', spec.elbowBend, 0, 150);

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
    const torsoLength =
      context && isFiniteNumber(context.torsoLength) && context.torsoLength > 0
        ? context.torsoLength
        : null;
    if (
      context &&
      context.torsoLength !== undefined &&
      torsoLength === null
    ) {
      error(
        'value.notFinite',
        'context.torsoLength',
        'context.torsoLength, when provided, must be a finite number greater than 0.',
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
          'fill and outline are the same colour — the arm silhouette will be unreadable.',
        );
      } else if (channelDiff < 48) {
        warn(
          'identity.lowContrast',
          'outline',
          'fill and outline are very close in colour — the arm silhouette may be hard to read at small sizes.',
        );
      }
    }

    if (isFiniteNumber(spec.outlineWidth)) {
      if (spec.outlineWidth < 2) {
        warn(
          'identity.thinOutline',
          'outlineWidth',
          'outlineWidth below 2 rig units may vanish when the arm is rendered small.',
        );
      }
      if (
        isFiniteNumber(spec.thickness) &&
        spec.outlineWidth > spec.thickness
      ) {
        warn(
          'identity.thickOutline',
          'outlineWidth',
          'outlineWidth is more than the arm thickness (base half-width) — the outline will swallow the arm shape.',
        );
      }
    }

    // --- Pose warning --------------------------------------------------------
    // A bend past 120 degrees folds the forearm back across the upper arm /
    // chest line: legal (the range allows up to 150), but in the canonical
    // FK the forearm direction (shoulderAngle + elbowBend) points it back
    // toward — and usually across — the body, so the wrist lands on or past
    // the torso instead of out in readable space.
    if (isFiniteNumber(spec.elbowBend) && spec.elbowBend > 120) {
      warn(
        'pose.elbowBendCrossingBody',
        'elbowBend',
        `elbowBend is ${spec.elbowBend} (> 120) — the forearm will likely fold back across the body and the wrist will land on or past the torso.`,
      );
    }

    // --- Proportion warnings ---------------------------------------------------
    const hasLengths =
      isFiniteNumber(spec.upperLength) && isFiniteNumber(spec.foreLength);
    const totalLength = hasLengths ? spec.upperLength + spec.foreLength : null;

    // Total arm length vs the torso it hangs from (only when torsoLength is
    // known). A hanging arm's wrist naturally lands near hip level, so the
    // total length should be in the torso's neighbourhood: much longer and
    // the hand drags toward the knees, much shorter and it reads as a stub.
    if (torsoLength !== null && totalLength !== null) {
      if (totalLength > torsoLength * 1.6) {
        warn(
          'proportion.armTooLongForTorso',
          'upperLength',
          `Total arm length ${totalLength.toFixed(1)} rig units is over 1.6x the torso length ${torsoLength.toFixed(1)} — the wrist will hang far past the hips toward the knees.`,
        );
      }
      if (totalLength < torsoLength * 0.7) {
        warn(
          'proportion.armTooShortForTorso',
          'upperLength',
          `Total arm length ${totalLength.toFixed(1)} rig units is under 0.7x the torso length ${torsoLength.toFixed(1)} — the arm will read as a stub against this torso.`,
        );
      }
    }

    // Thickness vs total length: thickness is the base half-width at the
    // shoulder, so thickness / totalLength is the arm's stockiness ratio.
    // Below 0.05 the taper (down to 0.62x at the wrist) leaves a forearm
    // only a few rig units wide — a noodle that disappears at short sizes.
    if (isFiniteNumber(spec.thickness) && totalLength !== null && totalLength > 0) {
      const ratio = spec.thickness / totalLength;
      if (ratio < 0.05) {
        warn(
          'proportion.noodleArm',
          'thickness',
          `thickness / total arm length is ${ratio.toFixed(3)} (< 0.05) — the arm will read as a noodle and the tapered wrist may vanish at small sizes.`,
        );
      }
    }
  } catch {
    // Never throw: an unexpected shape of input is itself a validation error.
    error('spec.unreadable', 'spec', 'ArmSpec could not be validated (unexpected structure).');
  }

  return issues;
}
