// UNVERIFIED — CI pending
// storyforge / character-builder — torso spec validation.
//
// Validates a TorsoSpec against the ranges in SPEC-TORSO.md and emits
// proportion / readability warnings (things that are legal but would make
// the stickman hard to read or badly proportioned against the head).
//
// Contract: this module RETURNS a list of issues and NEVER throws — bad
// input (including null / non-finite numbers from untyped callers) produces
// error issues, not exceptions. Follows src/parts/head/validate.ts exactly.

import type { TorsoSpec } from './types';

/** One validation finding. `severity: 'error'` = out of spec, must fix. */
export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  /** Dotted path of the offending field, e.g. 'widthTop'. */
  field: string;
  message: string;
}

/** Alias matching the torso module's naming. */
export type TorsoValidationIssue = ValidationIssue;

/**
 * Optional context from neighbouring parts, used only for cross-part
 * proportion warnings. All fields optional; omit for a standalone check.
 */
export interface TorsoValidationContext {
  /** Head radius in rig units (HeadSpec.radius), if a head is attached. */
  headRadius?: number;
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
 * Validate a TorsoSpec.
 *
 * @param spec    The spec to check. Treated defensively: any shape of bad
 *                input yields error issues instead of an exception.
 * @param context Optional cross-part context. When `headRadius` is given,
 *                shoulder width is checked against the head it must carry:
 *                a torso much narrower than the head diameter reads as a
 *                head balanced on a stick, not a body.
 */
export function validateTorsoSpec(
  spec: TorsoSpec,
  context?: TorsoValidationContext,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const error = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'error', field, message });
  const warn = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'warning', field, message });

  try {
    if (!spec || typeof spec !== 'object') {
      error('spec.missing', 'spec', 'TorsoSpec is missing or not an object.');
      return issues;
    }

    // --- Identity / type -------------------------------------------------
    if (typeof spec.type !== 'string' || spec.type.length === 0) {
      error('type.empty', 'type', 'Torso type id must be a non-empty registry id.');
    }

    // --- Geometry ranges (SPEC-TORSO.md) ---------------------------------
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

    range('length', spec.length, 80, 180);
    range('widthTop', spec.widthTop, 0.25, 0.65);
    range('widthBottom', spec.widthBottom, 0.2, 0.6);
    range('bend', spec.bend, -0.3, 0.6);
    range('lean', spec.lean, -0.3, 0.3);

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
    const headRadius =
      context && isFiniteNumber(context.headRadius) && context.headRadius > 0
        ? context.headRadius
        : null;
    if (
      context &&
      context.headRadius !== undefined &&
      headRadius === null
    ) {
      error(
        'value.notFinite',
        'context.headRadius',
        'context.headRadius, when provided, must be a finite number greater than 0.',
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
          'fill and outline are the same colour — the torso silhouette will be unreadable.',
        );
      } else if (channelDiff < 48) {
        warn(
          'identity.lowContrast',
          'outline',
          'fill and outline are very close in colour — the torso silhouette may be hard to read at small sizes.',
        );
      }
    }

    if (isFiniteNumber(spec.outlineWidth)) {
      if (spec.outlineWidth < 2) {
        warn(
          'identity.thinOutline',
          'outlineWidth',
          'outlineWidth below 2 rig units may vanish when the torso is rendered small.',
        );
      }
      if (
        isFiniteNumber(spec.length) &&
        isFiniteNumber(spec.widthTop) &&
        spec.outlineWidth > (spec.length * spec.widthTop) / 2
      ) {
        warn(
          'identity.thickOutline',
          'outlineWidth',
          'outlineWidth is more than half the shoulder width — the outline will swallow the torso shape.',
        );
      }
    }

    // Shoulder width vs the head it carries (only when headRadius is known).
    // Absolute shoulder width = widthTop * length; it should be in the same
    // neighbourhood as the head diameter, or the head reads as oversized
    // and the neck join looks unsupported.
    if (
      headRadius !== null &&
      isFiniteNumber(spec.length) &&
      isFiniteNumber(spec.widthTop)
    ) {
      const shoulderWidth = spec.widthTop * spec.length;
      const headDiameter = 2 * headRadius;
      if (shoulderWidth < headDiameter * 0.75) {
        warn(
          'proportion.shouldersTooNarrowForHead',
          'widthTop',
          `Shoulder width ${shoulderWidth.toFixed(1)} rig units is under 75% of the head diameter ${headDiameter.toFixed(1)} — the head will read as oversized and the neck join as unsupported.`,
        );
      }
      if (shoulderWidth > headDiameter * 2.2) {
        warn(
          'proportion.shouldersTooWideForHead',
          'widthTop',
          `Shoulder width ${shoulderWidth.toFixed(1)} rig units is over 2.2x the head diameter ${headDiameter.toFixed(1)} — the head will read as a pin head on a barrel torso.`,
        );
      }
    }

    // Combined posture extreme: a strong forward bend plus a strong sideways
    // lean is legal field-by-field, but together the spine curve tips the
    // silhouette past balance and the chest/waist anchors skew hard.
    if (isFiniteNumber(spec.bend) && isFiniteNumber(spec.lean)) {
      const combined = Math.abs(spec.bend) + Math.abs(spec.lean);
      if (combined > 0.65) {
        warn(
          'posture.bendLeanCombinedExtreme',
          'bend',
          `|bend| + |lean| is ${combined.toFixed(2)} (> 0.65) — the combined spine curve will read as falling over rather than a held posture.`,
        );
      }
    }

    // Kid proportions: a kid-length torso carrying adult widths reads as a
    // squashed adult, not a kid. Kid length band follows the spec default
    // (kid length 85, so <= 100 is kid-length); adult widths start where
    // broad/athletic profiles live (widthTop >= 0.55 or widthBottom >= 0.50).
    if (isFiniteNumber(spec.length)) {
      const isKidLength = spec.type === 'kid' || spec.length <= 100;
      const hasAdultWidths =
        (isFiniteNumber(spec.widthTop) && spec.widthTop >= 0.55) ||
        (isFiniteNumber(spec.widthBottom) && spec.widthBottom >= 0.5);
      if (isKidLength && hasAdultWidths) {
        warn(
          'proportion.kidLengthAdultWidths',
          'widthTop',
          'Kid-length torso with adult shoulder/hip widths — the character will read as a squashed adult, not a kid. Narrow the widths or lengthen the torso.',
        );
      }
      if (spec.type === 'kid' && spec.length > 120) {
        warn(
          'proportion.kidTypeAdultLength',
          'length',
          `Torso type is 'kid' but length is ${spec.length} (> 120) — a kid torso at adult length loses the kid proportion.`,
        );
      }
    }

    // Hips far wider than shoulders on a non-belly type reads as unstable /
    // upside-down; round-belly is exempt (its width peaks at the waist, and
    // its authored widthBottom stays near its widthTop by design).
    if (
      isFiniteNumber(spec.widthTop) &&
      isFiniteNumber(spec.widthBottom) &&
      spec.type !== 'round-belly' &&
      spec.widthBottom - spec.widthTop > 0.3
    ) {
      warn(
        'proportion.hipsFarWiderThanShoulders',
        'widthBottom',
        `widthBottom exceeds widthTop by ${(spec.widthBottom - spec.widthTop).toFixed(2)} (> 0.30) — the torso will read as bottom-heavy and unstable.`,
      );
    }
  } catch {
    // Never throw: an unexpected shape of input is itself a validation error.
    error('spec.unreadable', 'spec', 'TorsoSpec could not be validated (unexpected structure).');
  }

  return issues;
}
