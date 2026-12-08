// UNVERIFIED — CI pending
// storyforge / character-builder — foot spec validation.
//
// Validates a FootSpec against the ranges in SPEC-FEET.md and emits
// proportion / readability warnings (things that are legal but would make
// the foot read as a clown shoe on the leg it attaches to, vanish as a
// tiny nub, or contradict the type — a boot shaft on a kid-length foot, a
// sandal as tall as a shoe).
//
// Contract: this module RETURNS a list of issues and NEVER throws — bad
// input (including null / non-finite numbers from untyped callers) produces
// error issues, not exceptions. Follows src/parts/leg/validate.ts exactly.
//
// Height range note: SPEC-FEET.md states 7..20 with boot at 26 (shaft
// included). The validated range here is 7..30 so a boot's 26 is legal
// without a type-conditional range; type/height mismatches are warnings
// below, not range errors.

import type { FootSpec } from './types';

/** One validation finding. `severity: 'error'` = out of spec, must fix. */
export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  /** Dotted path of the offending field, e.g. 'length'. */
  field: string;
  message: string;
}

/** Alias matching the foot module's naming. */
export type FootValidationIssue = ValidationIssue;

/**
 * Optional context from neighbouring parts, used only for cross-part
 * proportion warnings. All fields optional; omit for a standalone check.
 */
export interface FootValidationContext {
  /** Shin length in rig units (LegSpec.shinLength), if a leg is attached. */
  shinLength?: number;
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
 * Validate a FootSpec.
 *
 * @param spec    The spec to check. Treated defensively: any shape of bad
 *                input yields error issues instead of an exception.
 * @param context Optional cross-part context. When `shinLength` is given,
 *                the foot length is checked against the shin it hangs
 *                below: a foot is naturally roughly a third of the shin,
 *                so a length beyond 0.45x the shin reads as a clown shoe
 *                and one below 0.22x reads as a tiny nub that disappears
 *                at the end of the leg.
 */
export function validateFootSpec(
  spec: FootSpec,
  context?: FootValidationContext,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const error = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'error', field, message });
  const warn = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'warning', field, message });

  try {
    if (!spec || typeof spec !== 'object') {
      error('spec.missing', 'spec', 'FootSpec is missing or not an object.');
      return issues;
    }

    // --- Identity / type -------------------------------------------------
    if (typeof spec.type !== 'string' || spec.type.length === 0) {
      error('type.empty', 'type', 'Foot type id must be a non-empty registry id.');
    }

    // --- Geometry ranges (SPEC-FEET.md, height widened for boot) ---------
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

    range('length', spec.length, 16, 40);
    range('height', spec.height, 7, 30);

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
    const shinLength =
      context && isFiniteNumber(context.shinLength) && context.shinLength > 0
        ? context.shinLength
        : null;
    if (
      context &&
      context.shinLength !== undefined &&
      shinLength === null
    ) {
      error(
        'value.notFinite',
        'context.shinLength',
        'context.shinLength, when provided, must be a finite number greater than 0.',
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
          'fill and outline are the same colour — the foot silhouette will be unreadable.',
        );
      } else if (channelDiff < 48) {
        warn(
          'identity.lowContrast',
          'outline',
          'fill and outline are very close in colour — the foot silhouette may be hard to read at small sizes.',
        );
      }
    }

    if (isFiniteNumber(spec.outlineWidth)) {
      if (spec.outlineWidth < 2) {
        warn(
          'identity.thinOutline',
          'outlineWidth',
          'outlineWidth below 2 rig units may vanish when the foot is rendered small.',
        );
      }
      if (
        isFiniteNumber(spec.height) &&
        spec.outlineWidth > spec.height
      ) {
        warn(
          'identity.thickOutline',
          'outlineWidth',
          'outlineWidth is more than the foot height — the outline will swallow the foot shape.',
        );
      }
    }

    // --- Type / height mismatch warnings -------------------------------------
    // The height range (7..30) is wide only to admit the boot's shaft (26).
    // A tall height on another type, a boot shaft on a kid-length foot, or
    // a sandal as tall as a shoe are all legal numbers that contradict the
    // type's silhouette.
    if (isFiniteNumber(spec.height)) {
      if (spec.type === 'sandal' && spec.height > 12) {
        warn(
          'type.sandalTooTall',
          'height',
          `sandal height is ${spec.height} (> 12) — a sandal is a flat, thin silhouette (canonical ryFactor 0.34); this height will read as a shoe, not a sandal.`,
        );
      }

      if (spec.type === 'boot' && spec.height < 20) {
        warn(
          'type.bootLowShaft',
          'height',
          `boot height is ${spec.height} (< 20) — a boot's shaft should rise well above the ankle (canonical height 26); this will read as a shoe, not a boot.`,
        );
      }

      if (spec.type !== 'boot' && spec.height > 20) {
        warn(
          'type.tallNonBoot',
          'height',
          `height is ${spec.height} (> 20) on type '${String(spec.type)}' — heights above 20 are the boot's shaft range; this will read as a boot shaft on a non-boot foot.`,
        );
      }

      // Boot height with a kid length: the shaft of a full boot (height in
      // the boot range, 20+) paired with a kid-sized length (the kid-shoe
      // registry default is 19; below 22 is kid territory). The proportions
      // contradict each other — a tall shaft on a tiny foot.
      if (
        isFiniteNumber(spec.length) &&
        spec.height >= 20 &&
        spec.length < 22
      ) {
        warn(
          'type.bootHeightKidLength',
          'length',
          `height is ${spec.height} (boot-shaft range) but length is ${spec.length} (< 22, kid-sized) — a full boot shaft on a kid-length foot; lengthen the foot or lower the height.`,
        );
      }

      if (
        spec.type === 'kid-shoe' &&
        spec.height >= 20
      ) {
        warn(
          'type.kidShoeBootHeight',
          'height',
          `kid-shoe height is ${spec.height} (>= 20, boot-shaft range) — a kid shoe is a low shoe (canonical height ~12); this will read as a boot, not a kid shoe.`,
        );
      }
    }

    // --- Proportion warnings ---------------------------------------------------
    // Foot length vs the shin it hangs below (only when shinLength is
    // known). A standing foot is roughly a third of the shin length, so
    // past 0.45x the foot dominates the lower leg and reads as a clown
    // shoe, and below 0.22x it shrinks to a nub at the ankle that
    // disappears at short sizes. (Thresholds sit clear of the stock
    // types: default foot 27 on a default shin ~80 is ~0.34; kid-shoe 19
    // on a kid shin ~55 is ~0.35, so registry defaults do not warn.)
    if (shinLength !== null && isFiniteNumber(spec.length)) {
      const ratio = spec.length / shinLength;
      if (ratio > 0.45) {
        warn(
          'proportion.clownShoe',
          'length',
          `Foot length ${spec.length} rig units is ${ratio.toFixed(2)}x the shin length ${shinLength} (> 0.45x) — the foot will read as a clown shoe on this leg.`,
        );
      }
      if (ratio < 0.22) {
        warn(
          'proportion.tinyFoot',
          'length',
          `Foot length ${spec.length} rig units is ${ratio.toFixed(2)}x the shin length ${shinLength} (< 0.22x) — the foot will read as a tiny nub at the ankle and may vanish at small sizes.`,
        );
      }
    }
  } catch {
    // Never throw: an unexpected shape of input is itself a validation error.
    error('spec.unreadable', 'spec', 'FootSpec could not be validated (unexpected structure).');
  }

  return issues;
}
