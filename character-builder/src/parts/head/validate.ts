// UNVERIFIED — CI pending
// storyforge / character-builder — head spec validation.
//
// Validates a HeadSpec against the ranges in SPEC-HEAD.md, checks that the
// face features land inside the head outline, and emits identity-readability
// warnings (things that are legal but would make the stickman hard to read).
//
// Contract: this module RETURNS a list of issues and NEVER throws — bad
// input (including null / non-finite numbers from untyped callers) produces
// error issues, not exceptions.

import type { HeadSpec } from './types';

/** One validation finding. `severity: 'error'` = out of spec, must fix. */
export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  /** Dotted path of the offending field, e.g. 'face.eyes.gazeX'. */
  field: string;
  message: string;
}

/** Alias matching the head module's naming. */
export type HeadValidationIssue = ValidationIssue;

interface OutlinePoint {
  x: number;
  y: number;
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

/** Ray-casting point-in-polygon test. Boundary points count as outside. */
function pointInPolygon(
  px: number,
  py: number,
  polygon: readonly OutlinePoint[],
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const crosses =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

/**
 * Validate a HeadSpec.
 *
 * @param spec    The spec to check. Treated defensively: any shape of bad
 *                input yields error issues instead of an exception.
 * @param outline Optional sampled outline (from sampleOutline) for the
 *                face-inside-outline check, in rig units with the head
 *                centre at (0,0). When omitted, face placement is checked
 *                against the ellipse implied by radius/squashX/squashY,
 *                which is exact for ellipse-like types and approximate
 *                for the others.
 */
export function validateHeadSpec(
  spec: HeadSpec,
  outline?: readonly OutlinePoint[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const error = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'error', field, message });
  const warn = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'warning', field, message });

  try {
    if (!spec || typeof spec !== 'object') {
      error('spec.missing', 'spec', 'HeadSpec is missing or not an object.');
      return issues;
    }

    // --- Identity / type -------------------------------------------------
    if (typeof spec.type !== 'string' || spec.type.length === 0) {
      error('type.empty', 'type', 'Head type id must be a non-empty registry id.');
    }

    // --- Geometry ranges (SPEC-HEAD.md) ----------------------------------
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

    range('radius', spec.radius, 40, 80);
    range('squashY', spec.squashY, 0.65, 1.1);
    range('squashX', spec.squashX, 0.8, 1.25);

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

    // --- Face ranges -------------------------------------------------------
    const face = spec.face;
    if (!face || typeof face !== 'object') {
      error('face.missing', 'face', 'HeadSpec.face is missing.');
      return issues;
    }
    const eyes = face.eyes ?? ({} as HeadSpec['face']['eyes']);
    const mouth = face.mouth ?? ({} as HeadSpec['face']['mouth']);
    const brows = face.brows ?? ({} as HeadSpec['face']['brows']);

    if (typeof eyes.style !== 'string' || eyes.style.length === 0) {
      error('type.empty', 'face.eyes.style', 'Eye style id must be a non-empty registry id.');
    }
    if (typeof mouth.style !== 'string' || mouth.style.length === 0) {
      error('type.empty', 'face.mouth.style', 'Mouth style id must be a non-empty registry id.');
    }
    if (typeof brows.style !== 'string' || brows.style.length === 0) {
      error('type.empty', 'face.brows.style', 'Brow style id must be a non-empty registry id.');
    }

    range('face.eyes.openness', eyes.openness, 0, 1);
    range('face.eyes.gazeX', eyes.gazeX, -1, 1);
    range('face.eyes.gazeY', eyes.gazeY, -1, 1);
    range('face.eyes.spacing', eyes.spacing, 0, 1);
    range('face.eyes.y', eyes.y, -1, 1);
    range('face.mouth.openness', mouth.openness, 0, 1);
    range('face.mouth.width', mouth.width, 0, 1);
    range('face.mouth.y', mouth.y, -1, 1);
    range('face.brows.raise', brows.raise, -1, 1);
    range('face.brows.y', brows.y, -1, 1);

    // --- Computed anchors sanity (authored values are ignored by design) --
    if (spec.anchors && typeof spec.anchors === 'object') {
      for (const name of ['top', 'left', 'right', 'chin', 'neck', 'faceCentre'] as const) {
        const a = spec.anchors[name];
        if (a && (!isFiniteNumber(a.x) || !isFiniteNumber(a.y))) {
          error('value.notFinite', `anchors.${name}`, `anchors.${name} must have finite x/y.`);
        }
      }
    }

    // --- Face inside outline ----------------------------------------------
    // Feature anchor points, in radius fractions relative to head centre.
    // Eyes sit at ±spacing; the mouth spans ±width/2 around x=0; brows
    // mirror the eyes. Checking the extremes catches features that poke
    // outside the silhouette even when their centre is inside.
    const featurePoints: { field: string; fx: number; fy: number }[] = [];
    if (isFiniteNumber(eyes.spacing) && isFiniteNumber(eyes.y)) {
      featurePoints.push(
        { field: 'face.eyes', fx: -eyes.spacing, fy: eyes.y },
        { field: 'face.eyes', fx: eyes.spacing, fy: eyes.y },
      );
    }
    if (isFiniteNumber(brows.y) && isFiniteNumber(eyes.spacing)) {
      featurePoints.push(
        { field: 'face.brows', fx: -eyes.spacing, fy: brows.y },
        { field: 'face.brows', fx: eyes.spacing, fy: brows.y },
      );
    }
    if (isFiniteNumber(mouth.width) && isFiniteNumber(mouth.y)) {
      featurePoints.push(
        { field: 'face.mouth', fx: -mouth.width / 2, fy: mouth.y },
        { field: 'face.mouth', fx: 0, fy: mouth.y },
        { field: 'face.mouth', fx: mouth.width / 2, fy: mouth.y },
      );
    }

    const usableOutline = (outline ?? []).filter(
      (p) => p && isFiniteNumber(p.x) && isFiniteNumber(p.y),
    );
    const hasOutline = usableOutline.length >= 3;
    const radius = isFiniteNumber(spec.radius) ? spec.radius : 0;
    const squashX = isFiniteNumber(spec.squashX) ? spec.squashX : 1;
    const squashY = isFiniteNumber(spec.squashY) ? spec.squashY : 1;

    for (const fp of featurePoints) {
      let inside: boolean;
      if (hasOutline) {
        inside = pointInPolygon(fp.fx * radius, fp.fy * radius, usableOutline);
      } else if (radius > 0) {
        // Ellipse fallback: fractions are in radius units, squashed per axis.
        const nx = fp.fx / (squashX || 1);
        const ny = fp.fy / (squashY || 1);
        inside = nx * nx + ny * ny <= 1;
      } else {
        continue; // No geometry to test against; range errors already reported.
      }
      if (!inside) {
        error(
          'face.outsideOutline',
          fp.field,
          `${fp.field} at (${fp.fx}, ${fp.fy}) radius fractions falls outside the head outline.`,
        );
      }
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
          'fill and outline are the same colour — the head silhouette will be unreadable.',
        );
      } else if (channelDiff < 48) {
        warn(
          'identity.lowContrast',
          'outline',
          'fill and outline are very close in colour — the head silhouette may be hard to read at small sizes.',
        );
      }
    }

    if (isFiniteNumber(spec.outlineWidth)) {
      if (spec.outlineWidth < 2) {
        warn(
          'identity.thinOutline',
          'outlineWidth',
          'outlineWidth below 2 rig units may vanish when the head is rendered small.',
        );
      }
      if (isFiniteNumber(spec.radius) && spec.outlineWidth > spec.radius / 2) {
        warn(
          'identity.thickOutline',
          'outlineWidth',
          'outlineWidth is more than half the radius — the outline will swallow the face.',
        );
      }
    }

    if (isFiniteNumber(spec.squashX) && isFiniteNumber(spec.squashY)) {
      const aspect = spec.squashX / spec.squashY;
      if (aspect > 1.6 || aspect < 0.8) {
        warn(
          'identity.extremeSquash',
          'squashX',
          `squashX/squashY aspect of ${aspect.toFixed(2)} is extreme — the head may stop reading as a stickman head.`,
        );
      }
    }

    if (isFiniteNumber(eyes.spacing)) {
      if (eyes.spacing > 0 && eyes.spacing < 0.15) {
        warn(
          'identity.eyesTooClose',
          'face.eyes.spacing',
          'Eye spacing below 0.15 radius fractions makes the eyes merge into one blob.',
        );
      }
      if (eyes.spacing > 0.8) {
        warn(
          'identity.eyesTooWide',
          'face.eyes.spacing',
          'Eye spacing above 0.8 radius fractions pushes the eyes toward the silhouette edge.',
        );
      }
    }

    if (isFiniteNumber(eyes.openness) && eyes.openness < 0.05) {
      warn(
        'identity.eyesClosed',
        'face.eyes.openness',
        'Eye openness below 0.05 reads as closed/blind — fine for a blink frame, risky as a default face.',
      );
    }

    if (isFiniteNumber(mouth.width) && mouth.width > 0 && mouth.width < 0.1) {
      warn(
        'identity.mouthTooSmall',
        'face.mouth.width',
        'Mouth width below 0.1 radius fractions will be nearly invisible at render size.',
      );
    }
  } catch {
    // Never throw: an unexpected shape of input is itself a validation error.
    error('spec.unreadable', 'spec', 'HeadSpec could not be validated (unexpected structure).');
  }

  return issues;
}
