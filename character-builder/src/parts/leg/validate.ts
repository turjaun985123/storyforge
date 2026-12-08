// UNVERIFIED — CI pending
// storyforge / character-builder — leg spec validation.
//
// Validates a LegSpec against the ranges in SPEC-LEGS.md and emits
// proportion / readability warnings (things that are legal but would make
// the leg dwarf the torso it hangs under, read as a noodle instead of a
// stickman leg, or bend the knee the wrong way).
//
// Contract: this module RETURNS a list of issues and NEVER throws — bad
// input (including null / non-finite numbers from untyped callers) produces
// error issues, not exceptions. Follows src/parts/arm/validate.ts exactly.

import type { LegSpec } from './types';

/** One validation finding. `severity: 'error'` = out of spec, must fix. */
export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  /** Dotted path of the offending field, e.g. 'kneeBend'. */
  field: string;
  message: string;
}

/** Alias matching the leg module's naming. */
export type LegValidationIssue = ValidationIssue;

/**
 * Optional context from neighbouring parts, used only for cross-part
 * proportion warnings. All fields optional; omit for a standalone check.
 */
export interface LegValidationContext {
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
 * Validate a LegSpec.
 *
 * @param spec    The spec to check. Treated defensively: any shape of bad
 *                input yields error issues instead of an exception.
 * @param context Optional cross-part context. When `torsoLength` is given,
 *                the total leg length (thigh + shin) is checked against the
 *                torso it supports: legs are naturally the longer half of a
 *                standing figure, but a total far beyond the torso reads as
 *                stilts, and one at or below the torso length reads as a
 *                squashed, seated-looking figure.
 */
export function validateLegSpec(
  spec: LegSpec,
  context?: LegValidationContext,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const error = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'error', field, message });
  const warn = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'warning', field, message });

  try {
    if (!spec || typeof spec !== 'object') {
      error('spec.missing', 'spec', 'LegSpec is missing or not an object.');
      return issues;
    }

    // --- Identity / type -------------------------------------------------
    if (typeof spec.type !== 'string' || spec.type.length === 0) {
      error('type.empty', 'type', 'Leg type id must be a non-empty registry id.');
    }
    if (spec.side !== 'left' && spec.side !== 'right') {
      error(
        'side.invalid',
        'side',
        `side must be 'left' or 'right', got ${String(spec.side)}.`,
      );
    }

    // --- Geometry ranges (SPEC-LEGS.md) ----------------------------------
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

    range('thighLength', spec.thighLength, 50, 115);
    range('shinLength', spec.shinLength, 48, 110);
    range('thickness', spec.thickness, 6, 17);
    range('hipAngle', spec.hipAngle, -15, 60);

    // kneeBend gets a dedicated check instead of the generic range helper:
    // the spec range is -10..120, and a negative bend is a hyperextended
    // knee (the shin bending forward past straight, against the joint).
    // Within -10..0 it is legal but worth flagging; beyond -10 it is an
    // error with its own code so callers can tell a broken knee apart from
    // an ordinary out-of-range number.
    if (!isFiniteNumber(spec.kneeBend)) {
      error('value.notFinite', 'kneeBend', 'kneeBend must be a finite number.');
    } else if (spec.kneeBend < -10) {
      error(
        'pose.kneeHyperextension',
        'kneeBend',
        `kneeBend is ${spec.kneeBend} (< -10) — the knee is hyperextended: the shin bends forward past straight, against the joint. Range is -10..120.`,
      );
    } else if (spec.kneeBend > 120) {
      error(
        'value.outOfRange',
        'kneeBend',
        `kneeBend must be within -10..120, got ${spec.kneeBend}.`,
      );
    }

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
          'fill and outline are the same colour — the leg silhouette will be unreadable.',
        );
      } else if (channelDiff < 48) {
        warn(
          'identity.lowContrast',
          'outline',
          'fill and outline are very close in colour — the leg silhouette may be hard to read at small sizes.',
        );
      }
    }

    if (isFiniteNumber(spec.outlineWidth)) {
      if (spec.outlineWidth < 2) {
        warn(
          'identity.thinOutline',
          'outlineWidth',
          'outlineWidth below 2 rig units may vanish when the leg is rendered small.',
        );
      }
      if (
        isFiniteNumber(spec.thickness) &&
        spec.outlineWidth > spec.thickness
      ) {
        warn(
          'identity.thickOutline',
          'outlineWidth',
          'outlineWidth is more than the leg thickness (base half-width) — the outline will swallow the leg shape.',
        );
      }
    }

    // --- Pose warning --------------------------------------------------------
    // A kneeBend inside the legal negative band (-10..0) is a slightly
    // hyperextended knee: the shin tips forward of the thigh line instead of
    // straight or back. Standing poses in the fixtures use kneeBend 0 and
    // stepping uses +25, so any negative value is worth a second look even
    // though only beyond -10 is it an error (see the range check above).
    if (isFiniteNumber(spec.kneeBend) && spec.kneeBend < 0 && spec.kneeBend >= -10) {
      warn(
        'pose.kneeHyperextensionMild',
        'kneeBend',
        `kneeBend is ${spec.kneeBend} (< 0) — the knee is slightly hyperextended; the shin tips forward past the thigh line.`,
      );
    }

    // --- Proportion warnings ---------------------------------------------------
    const hasLengths =
      isFiniteNumber(spec.thighLength) && isFiniteNumber(spec.shinLength);
    const totalLength = hasLengths ? spec.thighLength + spec.shinLength : null;

    // Total leg length vs the torso it supports (only when torsoLength is
    // known). On a standing stickman the legs carry the torso, so the total
    // leg length normally sits comfortably above the torso length: past
    // 1.9x the figure reads as all legs on stilts, and at or below 1.0x the
    // legs are no longer than the body they hold up, which reads squashed.
    if (torsoLength !== null && totalLength !== null) {
      if (totalLength > torsoLength * 1.9) {
        warn(
          'proportion.legTooLongForTorso',
          'thighLength',
          `Total leg length ${totalLength.toFixed(1)} rig units is over 1.9x the torso length ${torsoLength.toFixed(1)} — the figure will read as stilts with a small body on top.`,
        );
      }
      if (totalLength < torsoLength * 1.0) {
        warn(
          'proportion.legTooShortForTorso',
          'thighLength',
          `Total leg length ${totalLength.toFixed(1)} rig units is under 1.0x the torso length ${torsoLength.toFixed(1)} — the legs are shorter than the torso they support and the figure will read as squashed.`,
        );
      }
    }

    // Thickness vs total length: thickness is the base half-width at the
    // hip, so thickness / totalLength is the leg's stockiness ratio. The
    // outline tapers to 0.60x at the ankle, so below 0.04 the ankle is left
    // only a couple of rig units wide — a noodle that disappears at short
    // sizes. (Threshold sits just under the thinnest stock type, elder-thin
    // at ~0.042, so registry types do not warn on their own defaults.)
    if (isFiniteNumber(spec.thickness) && totalLength !== null && totalLength > 0) {
      const ratio = spec.thickness / totalLength;
      if (ratio < 0.04) {
        warn(
          'proportion.noodleLeg',
          'thickness',
          `thickness / total leg length is ${ratio.toFixed(3)} (< 0.04) — the leg will read as a noodle and the tapered ankle may vanish at small sizes.`,
        );
      }
    }
  } catch {
    // Never throw: an unexpected shape of input is itself a validation error.
    error('spec.unreadable', 'spec', 'LegSpec could not be validated (unexpected structure).');
  }

  return issues;
}
