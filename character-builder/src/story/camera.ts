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
 *
 * CAMERA FOLLOW addition (SPEC-CAMERA-FOLLOW, Batch 24): a key may
 * carry `follow: memberId`, making it a FOLLOW key. Sampling becomes
 * FUNCTION EVALUATION: every key resolves to a centre FUNCTION of t.
 * A static key's function is the constant (x, y); a follow key's
 * function is the moving target
 *     target(t) = (memberX(t), activeSceneGroundY - 400)
 * where memberX(t) is the followed member's SAMPLED x at t (see
 * followTargetAt below for how the member sample reaches this
 * module) and activeSceneGroundY is the ground line of the scene
 * active at t. A segment from key A (the starting key — its ease
 * governs, as before) to key B yields
 *     centre(t) = lerp(centreA(t), centreB(t), easedProgress)
 * with BOTH endpoint functions evaluated AT t: a static -> follow
 * segment glides onto the moving member, a follow -> static segment
 * glides off it onto the fixed point, and follow -> follow hands the
 * target over. Static -> static evaluates both constants, which is
 * exactly the pre-follow arithmetic, operation for operation — the
 * Batch-14 fixture stays byte-identical. Before the first key the
 * first key's FUNCTION holds (evaluated at t, so a leading follow
 * key already tracks its member); after the last key its function
 * holds likewise (a trailing follow key follows forever). Zoom
 * lerps between key zooms exactly as before — a follow key always
 * carries an explicit zoom (the DSL compiler resolves the tracked
 * zoom onto it), so zoom never needs a function. The sample-time
 * centre clamp applies LAST, unchanged, over whatever the functions
 * produced.
 *
 * A follow key's authored x / y are NOMINAL: the compiler writes
 * the member's tracked x and the scene-ground y at the key time so
 * the key keeps the static shape, but sampling IGNORES them while
 * follow is active — nobody should "fix" a follow key's x / y to
 * match a later frame. The one exception is the degenerate fallback
 * in followTargetAt (a member no scene contains), where the nominal
 * centre is all a follow key has.
 *
 * CAMERA CUT addition (SPEC-TRANSITIONS, Batch 30): a key may carry
 * `cut: true` (authored via the DSL `camera cut to ...` statement).
 * A segment whose END key carries `cut` does NOT glide: for the
 * whole segment the sampled state is the START key's resolved
 * centre — its centre FUNCTION evaluated at t, so a follow start
 * key keeps tracking its member right up to the cut — and the
 * start key's zoom; at the end key's t the end key's own state
 * applies (the ordinary "at/after a key" reading takes over). The
 * starting key's ease is inert on such a segment. `cut` on the
 * first key is meaningless but harmless (no segment ends at it),
 * and static segments without a cut end key are byte-identical to
 * the pre-Batch-30 law.
 */

import { applyEase, resolveTrack, sampleTrack } from './interpolate';
import type { SceneSpec } from '../scene/types';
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
 * How far above the active scene's ground line a follow target's
 * centre sits, in stage units (SPEC-CAMERA-FOLLOW):
 * target(t) = (memberX(t), activeSceneGroundY - FOLLOW_GROUND_OFFSET).
 * The ground line itself would put the followed member at the very
 * bottom edge of the frame; 400 units up frames the member in the
 * lower body of the shot at the zooms follow is authored with.
 */
export const FOLLOW_GROUND_OFFSET = 400;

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
  /**
   * Follow target (SPEC-CAMERA-FOLLOW): a cast member id this key's
   * centre TRACKS. When present, the key is a follow key: its centre
   * at sample time t is (memberX(t), activeSceneGroundY - 400) —
   * see the module header — and its authored x / y are nominal
   * (written by the compiler for shape stability, ignored by
   * sampling). A follow key always carries an explicit zoom (the
   * compiler resolves the tracked zoom onto the key when the
   * statement omits one). Absent = a static key.
   */
  follow?: string;
  /**
   * Cut flag (SPEC-TRANSITIONS, Batch 30): when true, the segment
   * ENDING at this key holds the STARTING key's resolved
   * centre/zoom for its whole length instead of gliding — this
   * key's state applies as a step exactly at its t. See the module
   * header's Batch-30 paragraph. Absent = glide as usual; a cut on
   * the first key is meaningless but harmless.
   */
  cut?: boolean;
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
 * The scene active at time `time` (already clamped): the scene of
 * the last cut in StorySpec.scenes with cut.t <= time, or the base
 * scene when there is no such cut. The same rule sample.ts's
 * activeSceneCutAt implements — restated here because sample.ts
 * consumes THIS module (importing it back would be a cycle), and
 * the follow law needs the active scene's ground line and cast.
 */
function activeSceneAt(story: StorySpec, time: number): SceneSpec {
  let scene = story.scene;
  for (const cut of story.scenes ?? []) {
    if (cut.t <= time) {
      scene = cut.scene;
    }
  }
  return scene;
}

/**
 * The follow target of a follow key at time `time` (already
 * clamped), or undefined when the followed member exists in NO
 * scene of the story:
 *     target(t) = (memberX(t), activeSceneGroundY - 400)
 *
 * HOW THE MEMBER SAMPLE REACHES THE CAMERA SAMPLER: sampleCamera
 * keeps its long-standing (story, t) signature — sampleStory, the
 * camera/episode dumpers and direct callers pass nothing extra —
 * so this module samples the followed member itself, through the
 * very functions the story sampler uses (interpolate's
 * resolveTrack / sampleTrack), seeded from the ACTIVE scene's cast
 * member exactly as sampleStory seeds it. The x produced here is
 * therefore the frame's own sampled member x by construction, not a
 * parallel approximation. A member with no track holds its authored
 * scene x. A member who is in the story but NOT in the active scene
 * (off-stage at `time`) is seeded from the first scene containing
 * them — base scene first, then cuts in authored order — so the
 * camera still tracks the member's global track across a cut,
 * matching the tracks-are-global law (SPEC-SCENES). A member in no
 * scene at all yields undefined: story validation rejects such a
 * follow key (unknown member), and sampling — which never throws on
 * authored shape, here as with duplicate key times — falls back to
 * the key's nominal centre (see keyCentreAt).
 */
function followTargetAt(
  story: StorySpec,
  memberId: string,
  time: number,
): StagePoint | undefined {
  const active = activeSceneAt(story, time);
  let seed = active.cast.find((member) => member.id === memberId);
  if (seed === undefined) {
    const scenes: SceneSpec[] = [
      story.scene,
      ...(story.scenes ?? []).map((cut) => cut.scene),
    ];
    for (const scene of scenes) {
      seed = scene.cast.find((member) => member.id === memberId);
      if (seed !== undefined) {
        break;
      }
    }
  }
  if (seed === undefined) {
    return undefined;
  }
  const track = story.tracks.find((tr) => tr.memberId === memberId);
  const memberX =
    track === undefined
      ? seed.x
      : sampleTrack(resolveTrack(track, seed), time, memberId).x;
  return { x: memberX, y: active.groundLineY - FOLLOW_GROUND_OFFSET };
}

/**
 * A camera key's centre FUNCTION evaluated at time `time` (already
 * clamped): a static key is the constant (x, y); a follow key is
 * its moving follow target. The degenerate case — a follow key
 * naming a member no scene contains — evaluates to the key's
 * nominal (x, y): validation rejects such stories, but sampling
 * stays total rather than throwing (see followTargetAt).
 */
function keyCentreAt(story: StorySpec, key: CameraKey, time: number): StagePoint {
  if (key.follow === undefined) {
    return { x: key.x, y: key.y };
  }
  return followTargetAt(story, key.follow, time) ?? { x: key.x, y: key.y };
}

/**
 * Sample the story's camera at time t into its CameraState.
 *
 * t is clamped into [0, duration] (the same clamp sampleStory
 * applies). A story with no camera keys yields the static full-stage
 * camera. Otherwise the keys are taken sorted by t (a copy is sorted
 * — the story is never mutated) and sampled by FUNCTION EVALUATION
 * (SPEC-CAMERA-FOLLOW, see the module header): before the first key
 * the first key's centre function holds (evaluated at t), after the
 * last key the last key's function holds, and between keys the two
 * endpoint functions — each evaluated AT t — lerp with the starting
 * key's eased progress, zoom lerping between the key zooms the same
 * way — UNLESS the segment's end key carries `cut` (Batch 30), in
 * which case the start key's function and zoom hold for the whole
 * segment. For purely static tracks every function is a constant and the
 * arithmetic is the pre-follow law exactly. The returned centre is
 * sample-clamped (see clampCameraCentre), so the state is ready to
 * drive stageToScreen directly.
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
    const centre = keyCentreAt(story, first, time);
    return clampCameraCentre({ x: centre.x, y: centre.y, zoom: first.zoom });
  }
  if (time >= last.t) {
    const centre = keyCentreAt(story, last, time);
    return clampCameraCentre({ x: centre.x, y: centre.y, zoom: last.zoom });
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

  // Batch 30 (SPEC-TRANSITIONS): a segment whose END key carries
  // `cut` holds the START key's resolved state for the whole
  // segment — its centre function evaluated at t (a follow start
  // key keeps tracking) and its zoom — with no glide at all; the
  // end key's state applies from its own t on, which the branches
  // above and the next segment already implement.
  if (b.cut === true) {
    const centre = keyCentreAt(story, a, time);
    return clampCameraCentre({ x: centre.x, y: centre.y, zoom: a.zoom });
  }

  const u = (time - a.t) / (b.t - a.t);
  const eased = applyEase(a.ease, u);
  // Both endpoint functions are evaluated AT the sample time: for a
  // follow endpoint that is the member's position NOW, not at the
  // key's own time — this is what makes a segment glide onto (or
  // off) a moving member instead of chasing where it was.
  const aCentre = keyCentreAt(story, a, time);
  const bCentre = keyCentreAt(story, b, time);
  return clampCameraCentre({
    x: lerp(aCentre.x, bCentre.x, eased),
    y: lerp(aCentre.y, bCentre.y, eased),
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
