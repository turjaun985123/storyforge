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
//   - scenes (SPEC-SCENES): the field is OPTIONAL and may be ABSENT
//     in single-scene stories (absent stays absent — serialisation
//     never invents it), but when present it must be an array of at
//     least two cuts (error — the field exists only for multi-scene
//     stories), and per cut:
//       * the cut must be an object (error);
//       * t a finite number (error), within 0..duration (error),
//         strictly increasing across cuts (error — two cuts at the
//         same t would fight over which scene is active), and the
//         FIRST cut must sit at t = 0 (error — the opening scene is
//         in effect from the story's first instant);
//       * the cut's scene must itself be valid: validateScene runs
//         on it and its issues are re-emitted under the
//         'scenes[<i>].scene.' field prefix;
//       * the FIRST cut's scene must deep-equal spec.scene (error —
//         the opening scene lives in both fields and the two copies
//         must never disagree).
//     Cast membership for tracks and dialogue is checked against the
//     UNION of every scene's cast (the base scene plus every cut
//     scene): tracks and lines are global across cuts, so a member
//     who appears in any one scene is a legal target;
//   - tracks must be an array (error); an empty track list is legal
//     (a static scene held for the duration) but almost certainly not
//     the intent (warning);
//   - per track:
//       * memberId present and non-empty (error), must name a member
//         of SOME scene's cast in the story (error — a track for a
//         character who is in no scene can never be sampled; the
//         union over all scenes, per SPEC-SCENES), and at most one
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
//   - dialogue (SPEC-DIALOGUE): the field may be ABSENT in documents
//     written before dialogue existed (storyFromJSON defaults it to
//     []), but when present it must be an array (error), and per line:
//       * memberId present and non-empty (error) and naming a member
//         of some scene's cast in the story (error — a line for a
//         character who is in no scene can never be captioned);
//       * text a string that is non-empty after trimming (error — an
//         empty caption is a broken line, not a pause);
//       * start a finite number >= 0 (error);
//       * duration a finite number > 0 (error);
//       * start + duration within the story duration, with 1e-9 of
//         slack for float dust (error — a line that runs past the
//         end of the story is never fully shown);
//       * two lines for the SAME member never overlap in time
//         (error — one member cannot say two things at once; lines
//         for DIFFERENT members may overlap, and touching lines,
//         where one ends exactly when the next starts, are legal).
//     The canonical (start, memberId) ordering of the array is the
//     compiler's output law, NOT a validation rule — validation
//     accepts any order.
//   - camera (SPEC-CAMERA): the field is OPTIONAL and may be ABSENT
//     in documents written before the camera existed (absent stays
//     absent — serialisation never invents it), but when present it
//     must be an array (error; an empty array is legal — the static
//     full stage), and per key:
//       * the key must be an object (error);
//       * t a finite number (error) and within 0..duration (error);
//       * keys sorted by t, strictly increasing (error — two keys
//         at the same t would make a zero-length segment whose
//         progress divides by zero, the same law as member tracks);
//       * x and y finite numbers (error — any stage coords are
//         allowed; the sample-time centre clamp handles edges);
//       * zoom a finite number within 0.5..4 (error);
//       * ease, when authored, 'linear' or 'smooth' (error).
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

/** Camera zoom bounds (SPEC-CAMERA): 1 shows the full stage. */
export const MIN_CAMERA_ZOOM = 0.5;
export const MAX_CAMERA_ZOOM = 4;

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/**
 * Structural deep equality over plain JSON data: arrays compare
 * element-wise in order, objects compare by key set (order-free,
 * keys whose value is `undefined` treated as absent — the JSON
 * semantics the rest of the builder uses), primitives by ===.
 * Used for the SPEC-SCENES opening-scene law: the first cut's scene
 * must equal StorySpec.scene.
 */
function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    return a.every((value, index) => deepEqual(value, b[index]));
  }
  if (isObject(a) && isObject(b)) {
    const aKeys = Object.keys(a).filter((k) => a[k] !== undefined);
    const bKeys = Object.keys(b).filter((k) => b[k] !== undefined);
    if (aKeys.length !== bKeys.length) {
      return false;
    }
    return aKeys.every((k) => deepEqual(a[k], b[k]));
  }
  return false;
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

    // --- Scenes (cuts) ------------------------------------------------------------
    // Checked right after the base scene (and BEFORE dialogue /
    // tracks): the cut scenes contribute their cast ids to the
    // union those sections check membership against. Absent scenes
    // is legal (single-scene stories — the field stays absent);
    // present-but-malformed is not.
    if (s.scenes !== undefined) {
      if (!Array.isArray(s.scenes)) {
        error('scenes.invalid', 'scenes', 'StorySpec.scenes must be an array of scene cuts (omit the field entirely for a single-scene story).');
      } else {
        if (s.scenes.length < 2) {
          error(
            'scenes.tooFew',
            'scenes',
            `StorySpec.scenes has ${s.scenes.length} cut${s.scenes.length === 1 ? '' : 's'} — the field is present only when a story has 2 or more scenes (SPEC-SCENES); a single-scene story omits it and just uses StorySpec.scene.`,
          );
        }
        let prevCutT: number | null = null;
        s.scenes.forEach((rawCut, cutIndex) => {
          const sBase = `scenes[${cutIndex}]`;
          if (!isObject(rawCut)) {
            error('scenes.cutInvalid', sBase, 'Scene cut is not an object.');
            return;
          }
          const cut = rawCut;

          // t: finite, in range, first cut pinned to 0, strictly
          // increasing (same law as camera keys).
          if (!isFiniteNumber(cut.t)) {
            error('scenes.tInvalid', `${sBase}.t`, 'Scene cut t must be a finite number (seconds).');
          } else {
            if (duration !== null && (cut.t < 0 || cut.t > duration)) {
              error(
                'scenes.tOutOfRange',
                `${sBase}.t`,
                `Scene cut t ${cut.t} is outside the story (0..${duration}) — a cut beyond the duration never takes effect.`,
              );
            }
            if (cutIndex === 0 && cut.t !== 0) {
              error(
                'scenes.firstCutNotZero',
                `${sBase}.t`,
                `The first scene cut must sit at t = 0, got t = ${cut.t} — the opening scene is in effect from the story's first instant.`,
              );
            }
            if (prevCutT !== null) {
              if (cut.t === prevCutT) {
                error(
                  'scenes.duplicateTime',
                  `${sBase}.t`,
                  `Two scene cuts at t = ${cut.t} — only one scene can take effect at an instant. Merge the cuts.`,
                );
              } else if (cut.t < prevCutT) {
                error(
                  'scenes.unsorted',
                  `${sBase}.t`,
                  `Scene cuts must be sorted by t: cut at t = ${cut.t} comes after a cut at t = ${prevCutT}.`,
                );
              }
            }
            prevCutT = cut.t;
          }

          // scene: must be present and itself valid; its cast joins
          // the membership union, and its issues are re-emitted
          // under the 'scenes[<i>].scene.' prefix.
          if (!isObject(cut.scene)) {
            error('scenes.sceneMissing', `${sBase}.scene`, 'Scene cut scene is missing or not an object.');
            return;
          }
          const cutScene = cut.scene as Record<string, unknown>;
          if (Array.isArray(cutScene.cast)) {
            castKnown = true;
            for (const rawMember of cutScene.cast) {
              if (isObject(rawMember) && typeof rawMember.id === 'string' && rawMember.id.trim().length > 0) {
                castIds.add(rawMember.id);
              }
            }
          }
          try {
            const cutIssues = validateScene(cut.scene as never);
            for (const issue of cutIssues) {
              issues.push({
                code: issue.code,
                severity: issue.severity,
                field: issue.field === 'spec' ? `${sBase}.scene` : `${sBase}.scene.${issue.field}`,
                message: issue.message,
              });
            }
          } catch {
            error('scenes.validatorFailed', `${sBase}.scene`, 'The scene validator threw unexpectedly on the cut SceneSpec.');
          }

          // Opening law: the first cut repeats StorySpec.scene —
          // the two copies of the opening scene must agree exactly.
          if (cutIndex === 0 && isObject(s.scene) && !deepEqual(cut.scene, s.scene)) {
            error(
              'scenes.openingMismatch',
              `${sBase}.scene`,
              'The first scene cut (t = 0) must carry the same scene as StorySpec.scene — the opening scene lives in both fields (SPEC-SCENES) and the two copies disagree. Make them identical.',
            );
          }
        });
      }
    }

    // --- Dialogue ---------------------------------------------------------------
    // Checked BEFORE the tracks section: that section returns early
    // when tracks are malformed, and dialogue findings must not be
    // lost with it. `duration` and the cast ids are already known
    // here. Absent dialogue is legal (pre-dialogue documents);
    // present-but-malformed is not.
    if (s.dialogue !== undefined) {
      if (!Array.isArray(s.dialogue)) {
        error('dialogue.invalid', 'dialogue', 'StorySpec.dialogue must be an array of dialogue lines (use [] when nobody speaks).');
      } else {
        const spansByMember = new Map<string, Array<{ start: number; end: number; index: number }>>();
        s.dialogue.forEach((rawLine, lineIndex) => {
          const dBase = `dialogue[${lineIndex}]`;
          if (!isObject(rawLine)) {
            error('dialogue.lineInvalid', dBase, 'Dialogue line is not an object.');
            return;
          }
          const line = rawLine;

          // memberId: present, non-empty, in the cast.
          let memberId: string | null = null;
          if (typeof line.memberId !== 'string' || line.memberId.trim().length === 0) {
            error('dialogue.memberIdEmpty', `${dBase}.memberId`, 'Dialogue line memberId is missing or empty — a line must name the cast member who speaks it.');
          } else {
            memberId = line.memberId;
            if (castKnown && !castIds.has(line.memberId)) {
              error(
                'dialogue.unknownMember',
                `${dBase}.memberId`,
                `Dialogue line memberId '${line.memberId}' does not match any cast member in any of the story's scenes (cast: ${[...castIds].join(', ') || '(empty)'}). A line for a character who is not in the story can never be captioned.`,
              );
            }
          }

          // text: a string, non-empty after trimming.
          if (typeof line.text !== 'string' || line.text.trim().length === 0) {
            error('dialogue.textEmpty', `${dBase}.text`, 'Dialogue line text must be a string that is non-empty after trimming — an empty caption is a broken line, not a pause.');
          }

          // start: finite, >= 0.
          let start: number | null = null;
          if (!isFiniteNumber(line.start) || line.start < 0) {
            error(
              'dialogue.startInvalid',
              `${dBase}.start`,
              `Dialogue line start must be a finite number >= 0 (seconds), got ${typeof line.start === 'number' ? line.start : typeof line.start}.`,
            );
          } else {
            start = line.start;
          }

          // duration: finite, > 0.
          let lineDuration: number | null = null;
          if (!isFiniteNumber(line.duration) || line.duration <= 0) {
            error(
              'dialogue.durationInvalid',
              `${dBase}.duration`,
              `Dialogue line duration must be a finite number greater than 0 (seconds), got ${typeof line.duration === 'number' ? line.duration : typeof line.duration}.`,
            );
          } else {
            lineDuration = line.duration;
          }

          // end bound: the line must finish within the story
          // (1e-9 of slack for floating-point dust, per SPEC-DIALOGUE).
          if (start !== null && lineDuration !== null && duration !== null && start + lineDuration > duration + 1e-9) {
            error(
              'dialogue.endOutOfRange',
              dBase,
              `Dialogue line for member '${memberId ?? '?'}' runs ${start}..${start + lineDuration}, past the story duration ${duration} — a line that outlives the story is never fully shown. Shorten it or start it earlier.`,
            );
          }

          // Collect the span for the same-member overlap check. A
          // line whose member is unknown to the cast is still checked
          // against its own memberId — overlapping errors stay
          // attributable even in a broken story.
          if (memberId !== null && start !== null && lineDuration !== null) {
            const spans = spansByMember.get(memberId) ?? [];
            spans.push({ start, end: start + lineDuration, index: lineIndex });
            spansByMember.set(memberId, spans);
          }
        });

        // Same-member overlap: with spans sorted by start, any
        // overlap shows up between neighbours. Touching spans
        // (next.start === prev.end) are legal — one line ends
        // exactly as the next begins.
        for (const [memberId, spans] of spansByMember) {
          const sorted = [...spans].sort((a, b) => a.start - b.start);
          for (let i = 1; i < sorted.length; i++) {
            const prev = sorted[i - 1];
            const cur = sorted[i];
            if (cur.start < prev.end) {
              error(
                'dialogue.overlap',
                `dialogue[${cur.index}]`,
                `Dialogue lines for member '${memberId}' overlap: the line at dialogue[${prev.index}] runs ${prev.start}..${prev.end} but the line at dialogue[${cur.index}] starts at ${cur.start} — one member cannot speak two lines at once. Move one line or shorten the earlier one.`,
              );
            }
          }
        }
      }
    }

    // --- Camera -------------------------------------------------------------------
    // Checked BEFORE the tracks section for the same reason as
    // dialogue: that section returns early when tracks are malformed,
    // and camera findings must not be lost with it. Absent camera is
    // legal (pre-camera documents — and the field stays absent);
    // present-but-malformed is not.
    if (s.camera !== undefined) {
      if (!Array.isArray(s.camera)) {
        error('camera.invalid', 'camera', 'StorySpec.camera must be an array of camera keys (omit the field entirely for a static full-stage camera).');
      } else {
        let prevT: number | null = null;
        s.camera.forEach((rawKey, keyIndex) => {
          const cBase = `camera[${keyIndex}]`;
          if (!isObject(rawKey)) {
            error('camera.keyInvalid', cBase, 'Camera key is not an object.');
            return;
          }
          const key = rawKey;

          // t: finite, within 0..duration, strictly increasing.
          if (!isFiniteNumber(key.t)) {
            error('camera.tInvalid', `${cBase}.t`, 'Camera key t must be a finite number (seconds).');
          } else {
            if (duration !== null && (key.t < 0 || key.t > duration)) {
              error(
                'camera.tOutOfRange',
                `${cBase}.t`,
                `Camera key t ${key.t} is outside the story (0..${duration}) — keys beyond the duration are never sampled.`,
              );
            }
            if (prevT !== null) {
              if (key.t === prevT) {
                error(
                  'camera.duplicateTime',
                  `${cBase}.t`,
                  `Two camera keys at t = ${key.t} — a zero-length segment has no progress to interpolate over (division by zero in the sampling law). Merge the keys.`,
                );
              } else if (key.t < prevT) {
                error(
                  'camera.unsorted',
                  `${cBase}.t`,
                  `Camera keys must be sorted by t: key at t = ${key.t} comes after a key at t = ${prevT}.`,
                );
              }
            }
            prevT = key.t;
          }

          // x / y: finite numbers. Any stage coords are allowed —
          // the sample-time centre clamp keeps the frame on stage.
          if (!isFiniteNumber(key.x)) {
            error('camera.xInvalid', `${cBase}.x`, 'Camera key x must be a finite number (the stage x of the frame centre).');
          }
          if (!isFiniteNumber(key.y)) {
            error('camera.yInvalid', `${cBase}.y`, 'Camera key y must be a finite number (the stage y of the frame centre).');
          }

          // zoom: finite and within the SPEC-CAMERA bounds.
          if (!isFiniteNumber(key.zoom) || key.zoom < MIN_CAMERA_ZOOM || key.zoom > MAX_CAMERA_ZOOM) {
            error(
              'camera.zoomOutOfRange',
              `${cBase}.zoom`,
              `Camera key zoom must be a finite number within ${MIN_CAMERA_ZOOM}..${MAX_CAMERA_ZOOM} (SPEC-CAMERA; 1 shows the full stage), got ${typeof key.zoom === 'number' ? key.zoom : typeof key.zoom}.`,
            );
          }

          // ease: when authored, one of the two sampler laws.
          if (key.ease !== undefined && (typeof key.ease !== 'string' || !EASE_VALUES.has(key.ease))) {
            error(
              'camera.easeInvalid',
              `${cBase}.ease`,
              `Camera key ease must be 'linear' or 'smooth' (the easing of the segment starting at this key), got ${typeof key.ease === 'string' ? `'${key.ease}'` : typeof key.ease}.`,
            );
          }
        });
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
            `Track memberId '${track.memberId}' does not match any cast member in any of the story's scenes (cast: ${[...castIds].join(', ') || '(empty)'}). A track for a character who is not in the story can never be sampled.`,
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
