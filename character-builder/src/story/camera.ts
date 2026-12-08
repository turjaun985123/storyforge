/**
 * storyforge / character-builder — story: the keyframed camera.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-CAMERA.md (Batch 14). The stage stays
 * 1080×1920; the camera picks the visible window into it. The camera
 * is a VIEW, not geometry: member sampling, ground contact and
 * caption/dialogue activity are all computed in stage space exactly
 * as before, and only a player's stage → screen transform consumes
 * the sampled camera state. Captions are screen-space and are never
 * transformed (SPEC-CAMERA, "Player law").
 *
 * Data model (SPEC-CAMERA): a story may carry `camera: CameraKey[]`
 * — keys sorted by t, each naming the frame CENTRE (x, y) in stage
 * coordinates and a zoom factor. Frame size is derived, never
 * stored: (1080 / zoom) × (1920 / zoom). Absent or empty camera =
 * the static full stage { x: 540, y: 960, zoom: 1 }.
 *
 * Sampling law (SPEC-CAMERA, mirroring the member-track law in
 * story/interpolate.ts):
 *   - t is clamped into [0, duration].
 *   - Before the first key, the first key's state holds; after the
 *     last key, the last key's state holds.
 *   - Between keys, x / y / zoom lerp with the STARTING key's ease
 *     ('linear' -> u, 'smooth' -> u*u*(3-2u), via interpolate's
 *     applyEase, so camera and body ease identically).
 *   - The returned centre is CLAMPED at sample time (never stored):
 *     on each axis, if the frame fits inside the stage (frame size
 *     <= stage size), the centre clamps into
 *     [frame/2, stage - frame/2]; if the frame is LARGER than the
 *     stage on that axis (zoom < 1), the centre is the stage centre
 *     (540 / 960) on that axis. Zoom itself is never clamped here —
 *     its [0.5, 4] range is validation law, not sampling law.
 *
 * Purity law: sampling never mutates the story — the key array is
 * copied before sorting, and every returned state is a fresh object.
 */

import { applyEase } from './interpolate';
import type { Ease, StorySpec } from './types';

/** Stage width in stage units (the screen is the same 1080×1920). */
export const STAGE_WIDTH = 1080;
/** Stage height in stage units. */
export const STAGE_HEIGHT = 1920;
/** Stage centre x — also the static camera's centre x. */
export const STAGE_CENTRE_X = STAGE_WIDTH / 2;
/** Stage centre y — also the static camera's centre y. */
export const STAGE_CENTRE_Y = STAGE_HEIGHT / 2;

/**
 * One authored camera keyframe (SPEC-CAMERA): at time `t` the frame
 * centre is (x, y) in stage coordinates and the zoom is `zoom`.
 * `ease` shapes the segment STARTING at this key (default 'linear');
 * it is inert on the last key. Keys are authored sorted by t.
 */
export interface CameraKey {
  /** Time in seconds, 0..story duration. */
  t: number;
  /** Frame centre x in stage coordinates (any finite value; sampling clamps). */
  x: number;
  /** Frame centre y in stage coordinates (any finite value; sampling clamps). */
  y: number;
  /** Zoom factor; frame size = (1080 / zoom) × (1920 / zoom). Valid range [0.5, 4]. */
  zoom: number;
  /** Easing of the segment starting at this key; absent = 'linear'. */
  ease?: Ease;
}

/**
 * The camera state at one instant: frame centre (x, y) in stage
 * coordinates — already sample-clamped when produced by
 * sampleCamera — and the zoom factor. Computed, never authored.
 */
export interface CameraState {
  /** Frame centre x in stage coordinates. */
  x: number;
  /** Frame centre y in stage coordinates. */
  y: number;
  /** Zoom factor at this instant. */
  zoom: number;
}

/** A point in stage (or screen) coordinates. */
export interface StagePoint {
  x: number;
  y: number;
}

/** The static full-stage camera: the state of a story with no camera keys. */
export const STATIC_CAMERA: CameraState = {
  x: STAGE_CENTRE_X,
  y: STAGE_CENTRE_Y,
  zoom: 1,
};

/**
 * Structural view of a story that may carry a camera track. The
 * camera field is optional in the data model (absent = static);
 * reading it through this shape keeps this module independent of
 * where the field is declared on StorySpec.
 */
type StoryWithCamera = StorySpec & { camera?: CameraKey[] };

/** Plain linear interpolation: a at u = 0, b at u = 1. */
function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

/**
 * The frame size at a zoom factor: (1080 / zoom) × (1920 / zoom)
 * stage units. At zoom 1 the frame is the whole stage; above 1 it
 * is a window into the stage; below 1 it is larger than the stage.
 */
export function frameSize(zoom: number): { width: number; height: number } {
  return { width: STAGE_WIDTH / zoom, height: STAGE_HEIGHT / zoom };
}

/**
 * Clamp one centre coordinate on one axis per SPEC-CAMERA: if the
 * frame fits inside the stage on this axis (frameSize <= stageSize),
 * the centre clamps into [frame/2, stage - frame/2] so the frame
 * never shows outside the stage; if the frame is larger than the
 * stage on this axis, the centre IS the stage centre on this axis.
 */
function clampCentreAxis(centre: number, frame: number, stage: number): number {
  if (frame > stage) {
    return stage / 2;
  }
  const half = frame / 2;
  return Math.min(Math.max(centre, half), stage - half);
}

/**
 * Apply the sample-time centre clamp to a camera state (SPEC-CAMERA:
 * "Centre clamp (applied at SAMPLE time, not stored)"). The zoom is
 * passed through untouched; x and y are clamped independently, each
 * against its own frame/stage sizes. Returns a fresh state; the
 * input is never mutated.
 */
export function clampCameraCentre(state: CameraState): CameraState {
  const frame = frameSize(state.zoom);
  return {
    x: clampCentreAxis(state.x, frame.width, STAGE_WIDTH),
    y: clampCentreAxis(state.y, frame.height, STAGE_HEIGHT),
    zoom: state.zoom,
  };
}

/**
 * Sample the story's camera at time t into its CameraState.
 *
 * t is clamped into [0, duration] (the same clamp sampleStory
 * applies). A story with no camera keys yields the static full-stage
 * camera. Otherwise the keys are taken sorted by t (a copy is sorted
 * — the story is never mutated): before the first key the first
 * state holds, after the last key the last state holds, and between
 * keys x / y / zoom lerp with the starting key's eased progress. The
 * returned centre is sample-clamped (see clampCameraCentre), so the
 * state is ready to drive stageToScreen directly.
 */
export function sampleCamera(story: StorySpec, t: number): CameraState {
  const keys: CameraKey[] = (story as StoryWithCamera).camera ?? [];
  if (keys.length === 0) {
    return { ...STATIC_CAMERA };
  }

  const time = Math.min(Math.max(t, 0), story.duration);
  const sorted = [...keys].sort((a, b) => a.t - b.t);

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (time <= first.t) {
    return clampCameraCentre({ x: first.x, y: first.y, zoom: first.zoom });
  }
  if (time >= last.t) {
    return clampCameraCentre({ x: last.x, y: last.y, zoom: last.zoom });
  }

  // Find the segment [a, b] with a.t <= time < b.t: the last key at
  // or before time starts it. The segment always exists here
  // (first.t < time < last.t) and always has positive length —
  // b.t > time >= a.t — so the division is safe even if a story
  // authors duplicate key times (story validation rejects those,
  // but sampling never divides by zero on their account). Same
  // segment search as interpolate's sampleTrack.
  let i = 0;
  while (sorted[i + 1].t <= time) {
    i += 1;
  }
  const a = sorted[i];
  const b = sorted[i + 1];

  const u = (time - a.t) / (b.t - a.t);
  const eased = applyEase(a.ease, u);
  return clampCameraCentre({
    x: lerp(a.x, b.x, eased),
    y: lerp(a.y, b.y, eased),
    zoom: lerp(a.zoom, b.zoom, eased),
  });
}

/**
 * Map a stage-space point to screen space under a camera state
 * (SPEC-CAMERA): screen = (stage - centre) * zoom + (540, 960) per
 * axis, where (540, 960) is the screen centre of the 1080×1920
 * screen. The camera state is used as given — pass the sampled
 * (already centre-clamped) state from sampleCamera for the pinned
 * on-screen result. Pure arithmetic; the point is never mutated.
 */
export function stageToScreen(point: StagePoint, cam: CameraState): StagePoint {
  return {
    x: (point.x - cam.x) * cam.zoom + STAGE_CENTRE_X,
    y: (point.y - cam.y) * cam.zoom + STAGE_CENTRE_Y,
  };
}
