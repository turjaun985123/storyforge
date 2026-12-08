// UNVERIFIED — CI pending
// storyforge / character-builder — whole-story validation.
//
// Checks a StorySpec (SPEC-STORY.md) at the level only a story can know:
//
//   - story name present and non-empty (error — stories are referenced
//     by name, like scenes and characters);
//   - duration must be a finite number greater than 0 (error — keyframe
//     times and the sampling clamp are meaningless without it);
//   - the embedded scene must itself be valid: validateScene runs on
//     spec.scene and its issues are re-emitted under the 'scene.'
//     field prefix, codes and severities unchanged;
//   - tracks must be an array (error); an empty track list is legal
//     (a static scene held for the duration) but almost certainly not
//     the intent (warning);
//   - per track:
//       * memberId present and non-empty (error), must name a member
//         of the scene's cast (error — a track for a character who is
//         not in the scene can never be sampled), and at most one
//         track per member (error — two tracks for one member would
//         fight over the same pose/position);
//       * keys must be a non-empty array (error);
//       * the FIRST key must sit at t = 0 (error — the sampling law
//         resolves every key by carrying values forward, so the state
//         at t = 0 must be authored, never extrapolated backwards);
//       * keys must be sorted by t, strictly increasing (error — an
//         out-of-order key breaks segment lookup, and two keys at the
//         same t would make a zero-length segment whose progress
//         divides by zero);
//       * every key t must be finite (error) and within 0..duration
//         (error);
//   - per key:
//       * pose: a string must name a known pose in the pose library
//         (error); an object is an inline CharacterPose and gets a
//         structural check (limb entries present, angles finite);
//         anything else is an error;
//       * x, when authored, must be a finite number (error);
//       * scale, when authored, finite and within 0.3..3 (error — the
//         same bounds as a cast member's authored scale);
//       * facing, when authored, 'left' or 'right' (error);
//       * ease, when authored, 'linear' or 'smooth' (error — those
//         are the only two easing laws the sampler implements).
//
// Contract: this module RETURNS a list of issues and NEVER throws —
// bad input (including null / non-object stories from untyped
// callers) produces error issues, not exceptions.

import type { StorySpec } from './types';
import {
  validateScene,
  MIN_SCALE,
  MAX_SCALE,
  type ValidationIssue,
} from '../scene/validate';
import { hasPose } from '../character/poses';

export type { ValidationIssue };

/** Alias matching the story module's naming. */
export type StoryValidationIssue = ValidationIssue;

/** The only easing laws the sampler implements (SPEC-STORY.md). */
const EASE_VALUES = new Set(['linear', 'smooth']);

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/**
 * Structural check of an inline CharacterPose, mirroring the scene
 * validator's inline-pose check: all four limb entries present with
 * finite angle fields, plus finite torsoBend / torsoLean. Findings
 * are pushed through `error` under the given field base.
 */
function checkInlinePose(
  pose: Record<string, unknown>,
  base: string,
  error: (code: string, field: string, message: string) => void,
): void {
  const limbChecks: Array<[string, string[]]> = [
    ['armLeft', ['shoulderAngle', 'elbowBend']],
    ['armRight', ['shoulderAngle', 'elbowBend']],
    ['legLeft', ['hipAngle', 'kneeBend']],
    ['legRight', ['hipAngle', 'kneeBend']],
  ];
  for (const [limb, fields] of limbChecks) {
    const limbPose = isObject(pose[limb]) ? (pose[limb] as Record<string, unknown>) : null;
    if (!limbPose) {
      error('key.poseInvalid', `${base}.${limb}`, `Inline pose is missing its ${limb} entry — a CharacterPose needs all four limbs plus torsoBend/torsoLean.`);
    } else {
      for (const field of fields) {
        if (!isFiniteNumber(limbPose[field])) {
          error('key.poseInvalid', `${base}.${limb}.${field}`, `Inline pose ${limb}.${field} must be a finite number (degrees).`);
        }
      }
    }
  }
  for (const field of ['torsoBend', 'torsoLean'] as const) {
    if (!isFiniteNumber(pose[field])) {
      error('key.poseInvalid', `${base}.${field}`, `Inline pose ${field} must be a finite number.`);
    }
  }
}

/**
 * Validate a whole StorySpec.
 *
 * @param spec The story to check. Treated defensively: any shape of
 *             bad input yields error issues instead of an exception.
 */
export function validateStory(spec: StorySpec): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const error = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'error', field, message });
  const warn = (code: string, field: string, message: string) =>
    issues.push({ code, severity: 'warning', field, message });

  try {
    if (!isObject(spec)) {
      error('spec.missing', 'spec', 'StorySpec is missing or not an object.');
      return issues;
    }
    const s = spec as unknown as Record<string, unknown>;

    // --- Name ---------------------------------------------------------------
    if (typeof s.name !== 'string' || s.name.trim().length === 0) {
      error(
        'name.empty',
        'name',
        'Story name is missing or empty — stories are referenced by name, so an unnamed story cannot be addressed.',
      );
    }

    // --- Duration -------------------------------------------------------------
    let duration: number | null = null;
    if (!isFiniteNumber(s.duration) || s.duration <= 0) {
      error(
        'duration.invalid',
        'duration',
        `Story duration must be a finite number greater than 0 (seconds), got ${typeof s.duration === 'number' ? s.duration : typeof s.duration}.`,
      );
    } else {
      duration = s.duration;
    }

    // --- Scene ------------------------------------------------------------------
    // The scene is validated by the scene validator; its issues are
    // re-emitted under the 'scene.' prefix. Cast member ids are also
    // collected here (defensively — even a scene with other problems
    // still tells us who is on stage) for the track membership checks.
    const castIds = new Set<string>();
    let castKnown = false;
    if (!isObject(s.scene)) {
      error('scene.missing', 'scene', 'StorySpec.scene is missing or not an object.');
    } else {
      const scene = s.scene as Record<string, unknown>;
      if (Array.isArray(scene.cast)) {
        castKnown = true;
        for (const rawMember of scene.cast) {
          if (isObject(rawMember) && typeof rawMember.id === 'string' && rawMember.id.trim().length > 0) {
            castIds.add(rawMember.id);
          }
        }
      }
      try {
        const sceneIssues = validateScene(s.scene as never);
        for (const issue of sceneIssues) {
          issues.push({
            code: issue.code,
            severity: issue.severity,
            field: issue.field === 'spec' ? 'scene' : `scene.${issue.field}`,
            message: issue.message,
          });
        }
      } catch {
        error('scene.validatorFailed', 'scene', 'The scene validator threw unexpectedly on the embedded SceneSpec.');
      }
    }

    // --- Tracks -----------------------------------------------------------------
    if (!Array.isArray(s.tracks)) {
      error('tracks.missing', 'tracks', 'StorySpec.tracks is missing or not an array.');
      return issues;
    }
    if (s.tracks.length === 0) {
      warn('tracks.empty', 'tracks', 'The story has no tracks — every cast member holds its scene state for the whole duration. Legal, but rarely the intent for a story.');
    }

    const seenMembers = new Set<string>();

    s.tracks.forEach((rawTrack, trackIndex) => {
      const tBase = `tracks[${trackIndex}]`;
      if (!isObject(rawTrack)) {
        error('tracks.trackInvalid', tBase, 'Member track is not an object.');
        return;
      }
      const track = rawTrack;

      // memberId: present, non-empty, in the cast, one track per member.
      if (typeof track.memberId !== 'string' || track.memberId.trim().length === 0) {
        error('tracks.memberIdEmpty', `${tBase}.memberId`, 'Track memberId is missing or empty — a track must name the cast member it animates.');
      } else {
        if (castKnown && !castIds.has(track.memberId)) {
          error(
            'tracks.unknownMember',
            `${tBase}.memberId`,
            `Track memberId '${track.memberId}' does not match any cast member in the scene (cast: ${[...castIds].join(', ') || '(empty)'}). A track for a character who is not in the scene can never be sampled.`,
          );
        }
        if (seenMembers.has(track.memberId)) {
          error(
            'tracks.memberDuplicate',
            `${tBase}.memberId`,
            `There is already a track for member '${track.memberId}' — at most one track per cast member, or the two tracks would fight over the same pose and position.`,
          );
        } else {
          seenMembers.add(track.memberId);
        }
      }

      // keys: non-empty array, first key at t = 0, strictly increasing,
      // every t finite and within 0..duration.
      if (!Array.isArray(track.keys)) {
        error('tracks.keysMissing', `${tBase}.keys`, 'Track keys are missing or not an array.');
        return;
      }
      const keys = track.keys;
      if (keys.length === 0) {
        error('tracks.keysEmpty', `${tBase}.keys`, 'Track has no keys — a track needs at least its first key at t = 0.');
        return;
      }

      let prevT: number | null = null;
      keys.forEach((rawKey, keyIndex) => {
        const kBase = `${tBase}.keys[${keyIndex}]`;
        if (!isObject(rawKey)) {
          error('key.invalid', kBase, 'Keyframe is not an object.');
          return;
        }
        const key = rawKey;

        // t: finite, in range, ordered, first key pinned to 0.
        if (!isFiniteNumber(key.t)) {
          error('key.tInvalid', `${kBase}.t`, 'Keyframe t must be a finite number (seconds).');
        } else {
          if (duration !== null && (key.t < 0 || key.t > duration)) {
            error(
              'key.tOutOfRange',
              `${kBase}.t`,
              `Keyframe t ${key.t} is outside the story (0..${duration}) — keys beyond the duration are never sampled.`,
            );
          }
          if (keyIndex === 0 && key.t !== 0) {
            error(
              'keys.firstKeyNotZero',
              `${kBase}.t`,
              `The first key of a track must sit at t = 0, got t = ${key.t} — the sampling law carries values forward from the first key, so the state at t = 0 must be authored, never extrapolated backwards.`,
            );
          }
          if (prevT !== null) {
            if (key.t === prevT) {
              error(
                'keys.duplicateTime',
                `${kBase}.t`,
                `Two keys at t = ${key.t} — a zero-length segment has no progress to interpolate over (division by zero in the sampling law). Merge the keys.`,
              );
            } else if (key.t < prevT) {
              error(
                'keys.unsorted',
                `${kBase}.t`,
                `Keys must be sorted by t: key at t = ${key.t} comes after a key at t = ${prevT}.`,
              );
            }
          }
          prevT = key.t;
        }

        // pose: pose id (string), inline CharacterPose (object), or absent
        // (absent = carry the previous key's pose forward, per the
        // sampling law — legal).
        if (key.pose !== undefined) {
          if (typeof key.pose === 'string') {
            if (!hasPose(key.pose)) {
              error(
                'key.unknownPose',
                `${kBase}.pose`,
                `'${key.pose}' is not a known pose id in the pose library. Use a pose id or an inline CharacterPose.`,
              );
            }
          } else if (isObject(key.pose)) {
            checkInlinePose(key.pose, `${kBase}.pose`, error);
          } else {
            error('key.poseInvalid', `${kBase}.pose`, 'Keyframe pose must be a pose id (string), an inline CharacterPose (object), or omitted.');
          }
        }

        // x: when authored, finite (stage bounds are the scene's
        // business — a key may deliberately move a character partly
        // off-stage, e.g. walking in from the wings).
        if (key.x !== undefined && !isFiniteNumber(key.x)) {
          error('key.xInvalid', `${kBase}.x`, 'Keyframe x must be a finite number (the stage x of the character\'s ground point).');
        }

        // scale: when authored, finite and within the cast bounds.
        if (key.scale !== undefined) {
          if (!isFiniteNumber(key.scale) || key.scale < MIN_SCALE || key.scale > MAX_SCALE) {
            error(
              'key.scaleOutOfRange',
              `${kBase}.scale`,
              `Keyframe scale must be a finite number within ${MIN_SCALE}..${MAX_SCALE} (SPEC-STORY), got ${typeof key.scale === 'number' ? key.scale : typeof key.scale}.`,
            );
          }
        }

        // facing: when authored, 'left' or 'right'.
        if (key.facing !== undefined && key.facing !== 'left' && key.facing !== 'right') {
          error('key.facingInvalid', `${kBase}.facing`, `Keyframe facing must be 'left' or 'right', got ${typeof key.facing === 'string' ? `'${key.facing}'` : typeof key.facing}.`);
        }

        // ease: when authored, one of the two sampler laws.
        if (key.ease !== undefined && (typeof key.ease !== 'string' || !EASE_VALUES.has(key.ease))) {
          error(
            'key.easeInvalid',
            `${kBase}.ease`,
            `Keyframe ease must be 'linear' or 'smooth' (the easing of the segment starting at this key), got ${typeof key.ease === 'string' ? `'${key.ease}'` : typeof key.ease}.`,
          );
        }
      });
    });
  } catch {
    // Last-resort guard: validation must never throw, even on hostile input.
    error('spec.unreadable', 'spec', 'StorySpec could not be read as an object.');
  }

  return issues;
}
