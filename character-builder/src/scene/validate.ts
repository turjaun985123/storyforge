// UNVERIFIED — CI pending
// storyforge / character-builder — whole-scene validation.
//
// Checks a SceneSpec (SPEC-SCENE.md) at the level only a scene can know:
//
//   - scene name present and non-empty (error — scenes are referenced by
//     name in stories, like characters);
//   - stage width / height must be finite and positive (error);
//   - groundLineY must be finite and inside the stage (error) — every
//     cast member's ground snaps onto it exactly, so a line outside the
//     stage puts every character off-stage;
//   - background: kind must be 'flat', 'horizon' or 'room' (error);
//     colours must be hex (error); for horizon and room backgrounds
//     horizonY must be finite and inside the stage (error); a sun,
//     when present on a horizon, needs finite x / y and a positive
//     finite radius (error); a room background must NOT carry a sun
//     (error — SPEC-INTERIORS §1: no sun indoors);
//   - props, when present, must be an array (error); per placement
//     (SPEC-PROPS):
//       * id present, non-empty (error) and unique among the scene's
//         props (error — prop ids are their own namespace, separate
//         from cast ids);
//       * kind must name a known prop kind in the props registry
//         (error);
//       * x / y finite (error) — the prop's ground contact point;
//       * scale, when authored, finite and within 0.25..4 (error);
//       * layer, when authored, 'back' or 'front' (error);
//   - cast must be an array (error); an empty cast is legal but almost
//     certainly a mistake (warning);
//   - per cast member:
//       * id present, non-empty (error) and unique in the scene
//         (error — ids are how story beats address characters);
//       * id not a reserved DSL word (error — SPEC-CAMERA: 'camera'
//         is the DSL's camera subject, so a member with that id could
//         never be addressed by a story statement);
//       * x finite (error) and inside the stage horizontally (error);
//       * ESTIMATED stage-edge overflow (warning): a character's
//         half-width is estimated as scale x ESTIMATED_HALF_WIDTH
//         (350 rig units — a generous adult silhouette at scale 1);
//         if x ± that estimate crosses a stage edge the character MAY
//         be clipped. It is only a warning: the estimate is not the
//         assembled bbox, and deliberate partial off-stage staging is
//         a real technique;
//       * scale, when authored, finite and within 0.3..3 (error);
//       * facing, when authored, 'left' or 'right' (error);
//       * character: a string must name a known preset (error —
//         checked against the preset registry); an object is an inline
//         CharacterSpec and is validated with validateCharacter, its
//         issues re-emitted under the member's field path; anything
//         else is an error;
//       * pose: a string must name a known pose in the pose library
//         (error); an object is an inline CharacterPose and gets a
//         structural check (limb entries present, angles finite);
//         anything else is an error.
//
// Contract: this module RETURNS a list of issues and NEVER throws — bad
// input (including null / non-object scenes from untyped callers)
// produces error issues, not exceptions.

import type { SceneSpec } from './types';
import { validateCharacter } from '../character/validate';
import { listPresetIds } from '../character/presets';
import { hasPose } from '../character/poses';
import { isPropKind, PROP_KIND_IDS } from '../props/registry';

/** One validation finding. `severity: 'error'` = out of spec, must fix. */
export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  /** Path of the offending field, e.g. 'cast[0].character'. */
  field: string;
  message: string;
}

/** Alias matching the scene module's naming. */
export type SceneValidationIssue = ValidationIssue;

/** Hex colour: #RGB or #RRGGBB. */
const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** Scale bounds for a cast member (SPEC-SCENE.md data model). */
/**
 * Member ids a cast member may not use: each is a reserved word in
 * the story DSL (SPEC-CAMERA — `camera` is the camera subject in
 * `at <t>: camera ...` statements). Canonical list:
 * src/dsl/grammar.ts DSL_RESERVED_WORDS (mirrored, not imported —
 * the scene layer sits below the DSL layer).
 */
export const RESERVED_MEMBER_IDS: ReadonlySet<string> = new Set(['camera']);

export const MIN_SCALE = 0.3;
export const MAX_SCALE = 3;

/** Scale bounds for a prop placement (SPEC-PROPS placement model). */
export const MIN_PROP_SCALE = 0.25;
export const MAX_PROP_SCALE = 4;

/**
 * Estimated character half-width at scale 1, in rig units. Deliberately
 * generous (an adult rig's bbox half-width is ~80; a raised/waving arm
 * or a wide pose reaches further) — used ONLY for the stage-edge
 * overflow warning, never as an exact bound.
 */
export const ESTIMATED_HALF_WIDTH = 350;

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function isHexColour(v: unknown): v is string {
  return typeof v === 'string' && HEX_RE.test(v);
}

/**
 * Validate a whole SceneSpec.
 *
 * @param spec The scene to check. Treated defensively: any shape of
 *             bad input yields error issues instead of an exception.
 */
export function validateScene(spec: SceneSpec): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const error = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'error', field, message });
  const warn = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'warning', field, message });

  try {
    if (!isObject(spec)) {
      error('spec.missing', 'spec', 'SceneSpec is missing or not an object.');
      return issues;
    }
    const s = spec as unknown as Record<string, unknown>;

    // --- Name ---------------------------------------------------------------
    if (typeof s.name !== 'string' || s.name.trim().length === 0) {
      error(
        'name.empty',
        'name',
        'Scene name is missing or empty — stories reference scenes by name, so an unnamed scene cannot be addressed.',
      );
    }

    // --- Stage ---------------------------------------------------------------
    const stage = isObject(s.stage) ? s.stage : null;
    let stageWidth: number | null = null;
    let stageHeight: number | null = null;
    if (!stage) {
      error('stage.missing', 'stage', 'SceneSpec.stage is missing or not an object.');
    } else {
      if (!isFiniteNumber(stage.width) || stage.width <= 0) {
        error('stage.widthInvalid', 'stage.width', 'Stage width must be a finite number greater than 0.');
      } else {
        stageWidth = stage.width;
      }
      if (!isFiniteNumber(stage.height) || stage.height <= 0) {
        error('stage.heightInvalid', 'stage.height', 'Stage height must be a finite number greater than 0.');
      } else {
        stageHeight = stage.height;
      }
    }

    // --- Ground line -----------------------------------------------------------
    // Inside the stage means 0..stageHeight inclusive: a ground line ON the
    // bottom edge is legal (characters stand at the very bottom of frame).
    if (!isFiniteNumber(s.groundLineY)) {
      error('groundLineY.invalid', 'groundLineY', 'groundLineY must be a finite number.');
    } else if (stageHeight !== null && (s.groundLineY < 0 || s.groundLineY > stageHeight)) {
      error(
        'groundLineY.outsideStage',
        'groundLineY',
        `groundLineY ${s.groundLineY} is outside the stage (0..${stageHeight}) — every cast member's ground snaps onto it, so the whole cast would stand off-stage.`,
      );
    }

    // --- Background ------------------------------------------------------------
    const bg = isObject(s.background) ? s.background : null;
    if (!bg) {
      error('background.missing', 'background', 'SceneSpec.background is missing or not an object.');
    } else if (bg.kind === 'flat') {
      if (!isHexColour(bg.colour)) {
        error('background.colourInvalid', 'background.colour', 'Flat background colour must be a hex colour (#RGB or #RRGGBB).');
      }
    } else if (bg.kind === 'room') {
      if (!isHexColour(bg.wall)) {
        error('background.wallInvalid', 'background.wall', 'Room wall colour must be a hex colour (#RGB or #RRGGBB).');
      }
      if (!isHexColour(bg.floor)) {
        error('background.floorInvalid', 'background.floor', 'Room floor colour must be a hex colour (#RGB or #RRGGBB).');
      }
      if (!isFiniteNumber(bg.horizonY)) {
        error('background.horizonYInvalid', 'background.horizonY', 'horizonY must be a finite number.');
      } else if (stageHeight !== null && (bg.horizonY < 0 || bg.horizonY > stageHeight)) {
        error(
          'background.horizonYOutsideStage',
          'background.horizonY',
          `horizonY ${bg.horizonY} is outside the stage (0..${stageHeight}) — the wall/floor split would not be visible.`,
        );
      }
      // A room never has a sun (SPEC-INTERIORS §1): the room
      // variant carries no sun field, so a smuggled one is an
      // error, not a silently dropped extra.
      if (bg.sun !== undefined) {
        error('background.sunIndoors', 'background.sun', 'A room background has no sun — the sun belongs to horizon backgrounds.');
      }
    } else if (bg.kind === 'horizon') {
      if (!isHexColour(bg.sky)) {
        error('background.skyInvalid', 'background.sky', 'Horizon sky colour must be a hex colour (#RGB or #RRGGBB).');
      }
      if (!isHexColour(bg.ground)) {
        error('background.groundInvalid', 'background.ground', 'Horizon ground colour must be a hex colour (#RGB or #RRGGBB).');
      }
      if (!isFiniteNumber(bg.horizonY)) {
        error('background.horizonYInvalid', 'background.horizonY', 'horizonY must be a finite number.');
      } else if (stageHeight !== null && (bg.horizonY < 0 || bg.horizonY > stageHeight)) {
        error(
          'background.horizonYOutsideStage',
          'background.horizonY',
          `horizonY ${bg.horizonY} is outside the stage (0..${stageHeight}) — the sky/ground split would not be visible.`,
        );
      }
      if (bg.sun !== undefined) {
        const sun = isObject(bg.sun) ? bg.sun : null;
        if (!sun) {
          error('background.sunInvalid', 'background.sun', 'background.sun, when present, must be an object { x, y, r, colour }.');
        } else {
          if (!isFiniteNumber(sun.x)) {
            error('background.sunXInvalid', 'background.sun.x', 'Sun x must be a finite number.');
          }
          if (!isFiniteNumber(sun.y)) {
            error('background.sunYInvalid', 'background.sun.y', 'Sun y must be a finite number.');
          }
          if (!isFiniteNumber(sun.r) || sun.r <= 0) {
            error('background.sunRadiusInvalid', 'background.sun.r', 'Sun radius must be a finite number greater than 0.');
          }
          if (!isHexColour(sun.colour)) {
            error('background.sunColourInvalid', 'background.sun.colour', 'Sun colour must be a hex colour (#RGB or #RRGGBB).');
          }
        }
      }
    } else {
      error(
        'background.kindInvalid',
        'background.kind',
        `Background kind must be 'flat', 'horizon' or 'room', got ${typeof bg.kind === 'string' ? `'${bg.kind}'` : typeof bg.kind}.`,
      );
    }

    // --- Props (SPEC-PROPS) ------------------------------------------------------
    // Absent = no props (legal, the example scenes author none). When
    // present it must be an array of placements; prop ids live in
    // their OWN namespace — a prop may share an id string with a cast
    // member without colliding.
    if (s.props !== undefined) {
      if (!Array.isArray(s.props)) {
        error('props.missing', 'props', 'SceneSpec.props, when present, must be an array of prop placements.');
      } else {
        const seenPropIds = new Set<string>();
        s.props.forEach((rawProp, index) => {
          const base = `props[${index}]`;
          if (!isObject(rawProp)) {
            error('props.placementInvalid', base, 'Prop placement is not an object.');
            return;
          }
          const p = rawProp;

          // id: present, non-empty, unique among props.
          if (typeof p.id !== 'string' || p.id.trim().length === 0) {
            error('props.idEmpty', `${base}.id`, 'Prop placement id is missing or empty — placed primitives are addressed by id in the draw order.');
          } else if (seenPropIds.has(p.id)) {
            error(
              'props.idDuplicate',
              `${base}.id`,
              `Prop id '${p.id}' is already used in this scene — prop ids must be unique among props.`,
            );
          } else {
            seenPropIds.add(p.id);
          }

          // kind: must name a known prop kind in the registry.
          if (typeof p.kind !== 'string' || !isPropKind(p.kind)) {
            error(
              'props.unknownKind',
              `${base}.kind`,
              `'${typeof p.kind === 'string' ? p.kind : typeof p.kind}' is not a known prop kind (known: ${PROP_KIND_IDS.join(', ')}).`,
            );
          }

          // x / y: the ground contact point, both finite.
          if (!isFiniteNumber(p.x)) {
            error('props.xInvalid', `${base}.x`, 'Prop x must be a finite number (the stage x of the prop\'s ground contact point).');
          }
          if (!isFiniteNumber(p.y)) {
            error('props.yInvalid', `${base}.y`, 'Prop y must be a finite number (the stage y of the prop\'s ground contact point).');
          }

          // scale: default 1; when authored, finite and within range.
          if (
            p.scale !== undefined &&
            (!isFiniteNumber(p.scale) || p.scale < MIN_PROP_SCALE || p.scale > MAX_PROP_SCALE)
          ) {
            error(
              'props.scaleOutOfRange',
              `${base}.scale`,
              `Prop scale must be a finite number within ${MIN_PROP_SCALE}..${MAX_PROP_SCALE} (SPEC-PROPS), got ${typeof p.scale === 'number' ? p.scale : typeof p.scale}.`,
            );
          }

          // layer: default 'back'; when authored, 'back' or 'front'.
          if (p.layer !== undefined && p.layer !== 'back' && p.layer !== 'front') {
            error('props.layerInvalid', `${base}.layer`, `Prop layer must be 'back' or 'front', got ${typeof p.layer === 'string' ? `'${p.layer}'` : typeof p.layer}.`);
          }
        });
      }
    }

    // --- Cast ------------------------------------------------------------------
    if (!Array.isArray(s.cast)) {
      error('cast.missing', 'cast', 'SceneSpec.cast is missing or not an array.');
      return issues;
    }
    if (s.cast.length === 0) {
      warn('cast.empty', 'cast', 'The scene has no cast members — an empty stage is legal, but it is rarely the intent.');
    }

    const presetIds = new Set<string>(listPresetIds() as string[]);
    const seenIds = new Set<string>();

    s.cast.forEach((rawMember, index) => {
      const base = `cast[${index}]`;
      if (!isObject(rawMember)) {
        error('cast.memberInvalid', base, 'Cast member is not an object.');
        return;
      }
      const m = rawMember;

      // id: present, non-empty, unique.
      if (typeof m.id !== 'string' || m.id.trim().length === 0) {
        error('cast.idEmpty', `${base}.id`, 'Cast member id is missing or empty — story beats address characters by id.');
      } else if (seenIds.has(m.id)) {
        error(
          'cast.idDuplicate',
          `${base}.id`,
          `Cast member id '${m.id}' is already used in this scene — ids must be unique, or beats cannot address one character unambiguously.`,
        );
      } else if (RESERVED_MEMBER_IDS.has(m.id)) {
        // SPEC-CAMERA: in the story DSL the literal word `camera`
        // in member position is the camera SUBJECT (`at <t>: camera
        // set/move/reset`), so a cast member named 'camera' could
        // never be addressed by any statement. The canonical list
        // lives in src/dsl/grammar.ts (DSL_RESERVED_WORDS); it is
        // mirrored here because the scene layer sits BELOW the DSL
        // layer and must not import it.
        error(
          'cast.idReserved',
          `${base}.id`,
          `Cast member id '${m.id}' is a reserved word (SPEC-CAMERA: 'camera' is the DSL's camera subject) — rename the member, or no story statement can ever address it.`,
        );
      } else {
        seenIds.add(m.id);
      }

      // scale: default 1; when authored, finite and within range.
      let scale = 1;
      if (m.scale !== undefined) {
        if (!isFiniteNumber(m.scale) || m.scale < MIN_SCALE || m.scale > MAX_SCALE) {
          error(
            'cast.scaleOutOfRange',
            `${base}.scale`,
            `Cast member scale must be a finite number within ${MIN_SCALE}..${MAX_SCALE} (SPEC-SCENE), got ${typeof m.scale === 'number' ? m.scale : typeof m.scale}.`,
          );
        } else {
          scale = m.scale;
        }
      }

      // x: finite and inside the stage; estimated bbox overflow is a warning.
      if (!isFiniteNumber(m.x)) {
        error('cast.xInvalid', `${base}.x`, 'Cast member x must be a finite number (the stage x of the character\'s ground point).');
      } else if (stageWidth !== null) {
        if (m.x < 0 || m.x > stageWidth) {
          error(
            'cast.xOutsideStage',
            `${base}.x`,
            `Cast member x ${m.x} is outside the stage (0..${stageWidth}) — the character's ground point would be off-stage.`,
          );
        } else {
          const halfWidth = scale * ESTIMATED_HALF_WIDTH;
          if (m.x - halfWidth < 0 || m.x + halfWidth > stageWidth) {
            warn(
              'cast.mayOverflowStage',
              `${base}.x`,
              `Cast member at x ${m.x} with scale ${scale} may overflow a stage edge (estimated half-width ${halfWidth.toFixed(0)} rig units) — check the assembled silhouette, or ignore if partial off-stage staging is intended.`,
            );
          }
        }
      }

      // facing: when authored, 'left' or 'right'.
      if (m.facing !== undefined && m.facing !== 'left' && m.facing !== 'right') {
        error('cast.facingInvalid', `${base}.facing`, `Cast member facing must be 'left' or 'right', got ${typeof m.facing === 'string' ? `'${m.facing}'` : typeof m.facing}.`);
      }

      // character: preset id (string) or inline CharacterSpec (object).
      if (typeof m.character === 'string') {
        if (!presetIds.has(m.character)) {
          error(
            'cast.unknownPreset',
            `${base}.character`,
            `'${m.character}' is not a known character preset (known: ${[...presetIds].join(', ')}). Use a preset id or an inline CharacterSpec.`,
          );
        }
      } else if (isObject(m.character)) {
        try {
          const charIssues = validateCharacter(m.character as never);
          for (const issue of charIssues) {
            issues.push({
              code: issue.code,
              severity: issue.severity,
              field: issue.field === 'spec' ? `${base}.character` : `${base}.character.${issue.field}`,
              message: issue.message,
            });
          }
        } catch {
          error('cast.characterValidatorFailed', `${base}.character`, 'The character validator threw unexpectedly on the inline CharacterSpec.');
        }
      } else {
        error('cast.characterInvalid', `${base}.character`, 'Cast member character must be a preset id (string) or an inline CharacterSpec (object).');
      }

      // pose: pose id (string), inline CharacterPose (object), or absent.
      if (m.pose !== undefined) {
        if (typeof m.pose === 'string') {
          if (!hasPose(m.pose)) {
            error(
              'cast.unknownPose',
              `${base}.pose`,
              `'${m.pose}' is not a known pose id in the pose library. Use a pose id or an inline CharacterPose.`,
            );
          }
        } else if (isObject(m.pose)) {
          const limbChecks: Array<[string, string[]]> = [
            ['armLeft', ['shoulderAngle', 'elbowBend']],
            ['armRight', ['shoulderAngle', 'elbowBend']],
            ['legLeft', ['hipAngle', 'kneeBend']],
            ['legRight', ['hipAngle', 'kneeBend']],
          ];
          for (const [limb, fields] of limbChecks) {
            const limbPose = isObject(m.pose[limb]) ? (m.pose[limb] as Record<string, unknown>) : null;
            if (!limbPose) {
              error('cast.poseInvalid', `${base}.pose.${limb}`, `Inline pose is missing its ${limb} entry — a CharacterPose needs all four limbs plus torsoBend/torsoLean.`);
            } else {
              for (const field of fields) {
                if (!isFiniteNumber(limbPose[field])) {
                  error('cast.poseInvalid', `${base}.pose.${limb}.${field}`, `Inline pose ${limb}.${field} must be a finite number (degrees).`);
                }
              }
            }
          }
          for (const field of ['torsoBend', 'torsoLean'] as const) {
            if (!isFiniteNumber(m.pose[field])) {
              error('cast.poseInvalid', `${base}.pose.${field}`, `Inline pose ${field} must be a finite number.`);
            }
          }
        } else {
          error('cast.poseInvalid', `${base}.pose`, 'Cast member pose must be a pose id (string), an inline CharacterPose (object), or omitted.');
        }
      }
    });
  } catch {
    // Last-resort guard: validation must never throw, even on hostile input.
    error('spec.unreadable', 'spec', 'SceneSpec could not be read as an object.');
  }

  return issues;
}
