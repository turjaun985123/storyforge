// UNVERIFIED — CI pending
// storyforge / character-builder — STORY batch, the sampler:
// sampleStory(story, t) -> the SceneRig of one frame at time t.
//
// DIALOGUE batch addition (SPEC-DIALOGUE): the returned frame also
// carries `dialogue` — the DialogueLines ACTIVE at the (clamped)
// sample time, in story order. A line is active iff
// start <= t < start + duration. The filter is story-level
// bookkeeping, so it lives here with the clamping, NOT in
// story/interpolate.ts (which owns per-track resolution /
// interpolation only). Pure addition: every pre-existing field of
// the returned rig is exactly as before.
//
// CAMERA batch addition (SPEC-CAMERA): the returned frame also
// carries `camera` — the sampled, centre-clamped CameraState at the
// (clamped) sample time, from story/camera.ts (sampleCamera). The
// camera is a VIEW over the frame: it changes no rig field, no
// joint, no dialogue — players use it only for the stage → screen
// transform, and captions stay screen-space. Pure addition again.
//
// A story is a scene + time (SPEC-STORY): per cast member, a track
// of keyframes animates pose / x / scale / facing over the story's
// duration. Sampling is DETERMINISTIC and pure: the same (story, t)
// yields the same frame in TS and in the Rust mirror (wgpu/story.rs),
// and sampling NEVER mutates the story — the frame is built by
// applying the sampled member states over a COPY of the base scene
// and running the ordinary scene assembly on it. This module derives
// no geometry of its own; every outline and joint in the returned rig
// comes from scene/assembleScene, exactly as a still scene's do.
//
// Sampling law (canonical, SPEC-STORY "Sampling law"):
//   - t is clamped into [0, duration].
//   - Each key is first resolved to a FULL state: a field a key omits
//     carries forward from the previous key; the first key falls back
//     to the scene member's authored state.
//   - The segment [k_i, k_{i+1}] containing t gives the raw progress
//     u = (t - k_i.t) / (k_{i+1}.t - k_i.t); the eased progress u' is
//     u for ease 'linear' and u*u*(3 - 2u) for ease 'smooth'. The ease
//     is the STARTING key's (default 'linear').
//   - Pose: every numeric field of the two resolved CharacterPoses
//     lerps with the same u' — angles in degrees, plain lerp, no
//     shortest-path wrapping. x and scale lerp with u' too.
//   - facing is a STEP function: the starting key's resolved facing
//     holds for the whole segment.
//   - After the last key, the member holds the last key's state.
//     Members with no track hold their scene state for the whole
//     story.
//
// Module boundaries (INTEGRATION-STORY ruling 4): the resolution +
// interpolation internals live in story/interpolate.ts — the shared
// home of the law — and this module DELEGATES to it
// (resolveTrack / sampleTrack). This module owns only the story
// level: clamping, track/member bookkeeping, applying the sampled
// states over a scene copy, and assembling the frame. The numbers
// must not move between the two homes.

import { assembleScene } from '../scene/assembleScene';
import type { CastMember, SceneRig, SceneSpec } from '../scene/types';
import type { CharacterPose } from '../character/types';
import { sampleCamera } from './camera';
import type { CameraState } from './camera';
import { resolveTrack, sampleTrack } from './interpolate';
import type { DialogueLine, StorySpec } from './types';

/** A member's fully sampled state at one instant. */
export interface SampledMemberState {
  pose: CharacterPose;
  x: number;
  scale: number;
  facing: 'left' | 'right';
}

/**
 * One sampled story frame: the frame's SceneRig plus the dialogue
 * lines active at the sampled time (SPEC-DIALOGUE) plus the sampled
 * camera state (SPEC-CAMERA). Structurally a SceneRig — every rig
 * field is present and unchanged — with the two added fields
 * `dialogue` and `camera`.
 */
export interface StoryFrame extends SceneRig {
  /**
   * Dialogue lines active at the sampled time, in story order
   * (the order of StorySpec.dialogue, which is sorted by
   * (start, memberId)). A line is active iff
   * start <= t < start + duration, with t the CLAMPED sample time.
   * Empty when no line is active. Entries are fresh copies, so a
   * caller can never mutate the authored story through a frame.
   */
  dialogue: DialogueLine[];
  /**
   * The camera state at the sampled time (SPEC-CAMERA): frame
   * centre in stage coordinates and zoom, sampled from the story's
   * camera keys by story/camera.ts sampleCamera at the CLAMPED
   * sample time and centre-clamped at sample time. A story with no
   * camera keys yields the static full-stage camera
   * { x: 540, y: 960, zoom: 1 }. This is a view over the frame —
   * players feed it to stageToScreen; it alters no rig field.
   */
  camera: CameraState;
}

/** Alias for StoryFrame — one sampled frame of a story. */
export type SampledStoryFrame = StoryFrame;

/** The story's duration in seconds — the clamp bound for sampling. */
export function storyDuration(story: StorySpec): number {
  return story.duration;
}

/** Clamp a sample time into the story's [0, duration] range. */
export function clampStoryTime(story: StorySpec, t: number): number {
  return Math.min(Math.max(t, 0), story.duration);
}

/**
 * The dialogue lines active at time t in the story, in story
 * order (SPEC-DIALOGUE): a line is active iff
 * start <= t < start + duration. t is clamped into
 * [0, duration] first, exactly as sampleStory clamps it, so this
 * helper and the `dialogue` field of a sampled frame always agree.
 * The story's dialogue array order is preserved (it is sorted by
 * (start, memberId) in the data model); stories with no dialogue —
 * including pre-dialogue stories whose `dialogue` is absent at
 * runtime — yield []. Returned lines are fresh copies; the story
 * is never mutated.
 */
export function activeDialogue(story: StorySpec, t: number): DialogueLine[] {
  const time = clampStoryTime(story, t);
  const lines: DialogueLine[] = story.dialogue ?? [];
  return lines
    .filter((line) => line.start <= time && time < line.start + line.duration)
    .map((line) => ({ ...line }));
}

/**
 * Sample the story at time t and return the frame's StoryFrame:
 * the frame's SceneRig plus the dialogue lines active at t
 * (SPEC-DIALOGUE, see StoryFrame.dialogue / activeDialogue) plus
 * the sampled camera state at t (SPEC-CAMERA, see
 * StoryFrame.camera / camera.ts sampleCamera).
 *
 * t is clamped into [0, duration]. Each tracked member's state at t
 * (pose, x, scale, facing) overrides the base scene's member; the
 * overridden scene — a copy; the story is never mutated — is then
 * assembled by scene/assembleScene, so a frame is realised by
 * exactly the still-scene pipeline.
 *
 * Throws on a track naming a cast member the scene does not have, or
 * on two tracks for the same member (SPEC-STORY: at most one track
 * per member): a broken story must fail loud, never sample silently
 * with a track dropped. Errors from pose resolution and scene
 * assembly propagate unchanged.
 */
export function sampleStory(story: StorySpec, t: number): StoryFrame {
  const time = clampStoryTime(story, t);
  const scene: SceneSpec = story.scene;

  const membersById = new Map<string, CastMember>();
  for (const member of scene.cast) {
    membersById.set(member.id, member);
  }

  const sampledById = new Map<string, SampledMemberState>();
  for (const track of story.tracks) {
    const member = membersById.get(track.memberId);
    if (member === undefined) {
      throw new Error(
        `sampleStory: track for unknown cast member '${track.memberId}' in story '${story.name}'`,
      );
    }
    if (sampledById.has(track.memberId)) {
      throw new Error(
        `sampleStory: duplicate track for cast member '${track.memberId}' in story '${story.name}'`,
      );
    }
    const sampled = sampleTrack(resolveTrack(track, member), time, track.memberId);
    sampledById.set(track.memberId, {
      pose: sampled.pose,
      x: sampled.x,
      scale: sampled.scale,
      facing: sampled.facing,
    });
  }

  const sampledScene: SceneSpec = {
    name: scene.name,
    stage: { ...scene.stage },
    groundLineY: scene.groundLineY,
    background:
      scene.background.kind === 'horizon' && scene.background.sun !== undefined
        ? { ...scene.background, sun: { ...scene.background.sun } }
        : { ...scene.background },
    ...(scene.props !== undefined
      ? { props: scene.props.map((prop) => ({ ...prop })) }
      : {}),
    cast: scene.cast.map((member) => {
      const sampled = sampledById.get(member.id);
      if (sampled === undefined) {
        return { ...member };
      }
      return {
        ...member,
        pose: sampled.pose,
        x: sampled.x,
        scale: sampled.scale,
        facing: sampled.facing,
      };
    }),
  };

  const rig = assembleScene(sampledScene);
  return { ...rig, dialogue: activeDialogue(story, time), camera: sampleCamera(story, time) };
}

/** Alias for sampleStory — one sampled frame of the story. */
export const sampleStoryFrame = sampleStory;
