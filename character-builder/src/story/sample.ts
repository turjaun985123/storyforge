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
// POSES+ batch addition (SPEC-POSES-PLUS): a keyframe may carry
// `yOff`, a vertical offset in stage pixels (negative = up). yOff
// resolution + interpolation live in story/interpolate.ts with the
// rest of the per-track law (per-key, never carried: absent = 0;
// lerped with the segment's eased progress exactly like x). This
// module only APPLIES the sampled value: it is written over the
// scene copy's member (only when non-zero, so a no-yOff story's
// scene copy is exactly as before) and scene placement lands the
// member's ground point at groundLineY + yOff — an airborne member
// genuinely leaves the ground line. The sampled value is also
// exposed on SampledMemberState (and on interpolate's
// FullMemberState) for the story checker. Pure addition: a story
// whose keys carry no yOff samples byte-identically to before.
//
// MULTI-SCENE batch addition (SPEC-SCENES): a story may carry
// scene CUTS (StorySpec.scenes — a sorted list of {t, scene}, the
// first at t = 0 repeating the opening scene). Sampling picks the
// ACTIVE scene — the last cut with cut.t <= t — and assembles THAT
// scene instead of always assembling story.scene; only the active
// scene's cast is drawn. Member tracks are GLOBAL and
// absolute-time: a tracked member in the active scene is sampled
// from their track at t exactly as before (the track is resolved
// against the ACTIVE scene's authored member, so state carries
// across a cut), a tracked member absent from the active scene is
// simply not sampled this frame (no error — they may return in a
// later scene), and a track naming a member in NO scene of the
// story still fails loud. Dialogue and camera stay global. The
// returned frame also carries `sceneName` — the active scene's
// name (SceneSpec.name: the authored name of a custom scene, the
// example id of an example scene), which is also the rig's own
// `name`. Pure addition: a story whose `scenes` is absent samples
// byte-identically to before — its active scene is story.scene at
// every t.
//
// WEATHER batch addition (SPEC-WEATHER): a scene cut may carry a
// `fade` duration (SceneCut.fade) — the story fades through black
// around the cut. The overlay alpha is a pure function of t over
// the cut list (the triangle law, max over cuts), so it lives here
// with the other story-level derivations as fadeAlphaAt. It is NOT
// added to the sampled frame: the frame's rig fields are exactly
// as before, and renderers/players consult fadeAlphaAt themselves
// when they paint the overlay. Pure addition: a story whose cuts
// carry no fade has alpha 0 at every t and samples byte-identically
// to before.
//
// HELD batch addition (SPEC-HELD): a keyframe may carry `hold`
// (Keyframe.hold — a prop kind id, or null for explicitly
// empty-handed). Hold resolution + stepping live in
// story/interpolate.ts with the rest of the per-track law (a STEP
// track like facing, carried forward once authored, with a
// presence law: the sampled hold exists iff some key at or before
// t authors one). This module only EXPOSES the sampled value: it
// is copied onto SampledMemberState (present exactly when the
// interpolator's state carries it), where the render layer reads
// it to draw the held prop at the member's right hand anchor. It
// is deliberately NOT applied over the scene copy's member — the
// assembled rig is exactly as before; drawing the prop is a
// render-list concern (SPEC-HELD "Render"). Pure addition: a story
// whose keys carry no hold samples byte-identically to before.
//
// REFINEMENTS batch addition (SPEC-REFINEMENTS): a hold statement
// may also flip the held prop (`hold <kind> flip` — Keyframe.
// holdFlip). Flip resolution lives in story/interpolate.ts beside
// hold's (a companion step state under the SAME presence law);
// this module only passes the sampled value through onto
// SampledMemberState, present exactly when the sampled hold is
// present, so the story checker can assert it (the `hold` check's
// optional flip expectation) and renderers that consume sampled
// state can mirror the prop. The SVG renderer resolves the flip
// from the track itself, like the hold (see render/svg.ts). Pure
// addition: a story whose holds are all unflipped samples
// byte-identically to before.
//
// EXPRESSIONS batch addition (SPEC-EXPRESSIONS): a keyframe may
// carry a full `face` (Keyframe.face, a FaceSpec). Face is a STEP
// track like facing, but it steps at its OWN keys, independent of
// segments: the active face at the (clamped) sample time is the
// face of the LATEST keyframe with t_key <= t that carries one;
// before any such key — and for members whose track never carries
// one — the scene character's own head face holds. When a face key
// is active, the sampled member's character is replaced by a copy
// of its resolved CharacterSpec whose head.face is the active face,
// so the face lands in the assembled frame at
// frame.cast[i].character.head.face — exactly where the render
// list / SVG / players already read it (Batch 17), so they follow
// with no change. The step scan is story-level bookkeeping over
// the authored keys, and it lives here beside the dialogue filter
// for the same reason. Pure addition: a story whose keys carry no
// face samples byte-identically to before.
//
// TRANSITIONS batch addition (SPEC-TRANSITIONS): a face key may
// also carry `faceBlend` (Keyframe.faceBlend, seconds > 0) — the
// one exception to the step law above. Inside the blend window
// [t_key, t_key + faceBlend) the sampled face is a BLEND from the
// previous resolved face (the prior face key's face, else the
// scene character's own head face) to the governing key's face:
// every numeric field of the FaceSpec lerps linearly with
// u = (t - t_key) / faceBlend, and the style ids take the source
// face's while u < 0.5, the target's from u = 0.5. At/after the
// window the face is exactly the key's face. The blend lives in
// activeFaceAt / blendFaces below — still story-level bookkeeping
// over the authored keys, NOT in story/interpolate.ts (faces are
// not segment state; blend windows are measured from face keys and
// may overlap pose segments freely). sampleStory supplies the
// scene character's own face as the blend source for a first face
// key. Pure addition: a story whose keys carry no faceBlend
// samples byte-identically to before — the blend branch is reached
// only when the governing key authors a positive blend.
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
//     shortest-path wrapping. x and scale lerp with u' too, and so
//     does yOff (SPEC-POSES-PLUS) — except that yOff resolves
//     per-key (absent = 0) instead of carrying forward.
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

import { assembleScene, resolveCharacter } from '../scene/assembleScene';
import type { CastMember, CharacterSpec, SceneRig, SceneSpec } from '../scene/types';
import type { CharacterPose } from '../character/types';
import type { FaceSpec } from '../parts/head/types';
import { sampleCamera } from './camera';
import type { CameraState } from './camera';
import { resolveTrack, sampleTrack } from './interpolate';
import type { DialogueLine, MemberTrack, SceneCut, StorySpec } from './types';

/** A member's fully sampled state at one instant. */
export interface SampledMemberState {
  pose: CharacterPose;
  x: number;
  /**
   * The member's vertical offset at the sample time, in stage
   * pixels (SPEC-POSES-PLUS): the eased lerp of the segment
   * endpoints' resolved yOff values. 0 for members with no track
   * and everywhere in stories that never author yOff. Exposed for
   * the story checker (the `yoff` check kind); placement consumes
   * it via the scene member it is applied over.
   */
  yOff: number;
  scale: number;
  facing: 'left' | 'right';
  /**
   * The member's held prop at the sample time (SPEC-HELD): a prop
   * kind id, or null when the member is explicitly empty-handed.
   * ABSENT when no key at or before the sample time authors
   * `hold` — the member then holds nothing and its sampled state
   * is exactly as before this batch (the presence law; see
   * story/types.ts). The render layer draws the named prop at the
   * member's right hand anchor; this layer only reports it.
   */
  hold?: string | null;
  /**
   * The member's held-prop flip at the sample time
   * (SPEC-REFINEMENTS): whether the held prop is drawn mirrored
   * in its own local x before the facing mirror. ABSENT exactly
   * when `hold` is absent (the shared presence law); when
   * present, a definite boolean — false for an unflipped hold
   * (including an explicitly empty hand, whose flip was cleared
   * with it), true for a flipped one. Exposed for the story
   * checker (the `hold` check kind's optional flip expectation);
   * the render layer resolves the same value from the track.
   */
  holdFlip?: boolean;
  /**
   * The member's active face at the sample time (SPEC-EXPRESSIONS):
   * the full FaceSpec of the latest keyframe at or before the
   * sample time that carries one, as a fresh copy — or, while that
   * key's `faceBlend` window is open (SPEC-TRANSITIONS), the blend
   * of the previous resolved face into it (see activeFaceAt).
   * ABSENT when no key up to the sample time carries a face — the
   * member then keeps its scene character's own head face, and its
   * sampled scene entry is exactly as before this batch.
   */
  face?: FaceSpec;
}

/**
 * One sampled story frame: the frame's SceneRig plus the dialogue
 * lines active at the sampled time (SPEC-DIALOGUE) plus the sampled
 * camera state (SPEC-CAMERA) plus the active scene's name
 * (SPEC-SCENES). Structurally a SceneRig — every rig field is
 * present and unchanged — with the added fields `dialogue`,
 * `camera` and `sceneName`. The rig is assembled from the ACTIVE
 * scene (see the module header), so the rig's own `name`, stage,
 * background, props and cast are the active scene's too.
 */
export interface StoryFrame extends SceneRig {
  /**
   * The name of the scene active at the sampled time
   * (SPEC-SCENES): the SceneSpec.name of the scene the frame was
   * assembled from — the authored name of a custom scene, the
   * example id of an example scene. Identical to the rig's `name`;
   * exposed under its own field so checkers and players can read
   * WHICH scene a frame belongs to without knowing the rig carries
   * it. For a single-scene story this is story.scene.name at
   * every t.
   */
  sceneName: string;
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
 * The scene cut in effect at time t (SPEC-SCENES): the LAST cut in
 * StorySpec.scenes with cut.t <= t, where t is clamped into
 * [0, duration] first, exactly as sampleStory clamps it. Cuts are
 * consumed in authored order (the data model requires them sorted
 * by t), so the last match wins. A story with no `scenes` field —
 * and one whose field is an empty array at runtime — has a single
 * implicit cut: { t: 0, scene: story.scene }. The returned cut is a
 * fresh wrapper; its `scene` is the story's own SceneSpec object
 * (sampling never mutates it — sampleStory assembles a copy).
 */
export function activeSceneCutAt(story: StorySpec, t: number): SceneCut {
  const time = clampStoryTime(story, t);
  const cuts = story.scenes ?? [];
  let active: SceneCut = { t: 0, scene: story.scene };
  for (const cut of cuts) {
    if (cut.t <= time) {
      active = cut;
    }
  }
  return active;
}

/**
 * The name of the scene active at time t (SPEC-SCENES): the
 * SceneSpec.name of activeSceneCutAt's scene — the authored name of
 * a custom scene, the example id of an example scene. This is the
 * value a sampled frame exposes as `sceneName`, so this helper and
 * the frame field always agree.
 */
export function activeSceneNameAt(story: StorySpec, t: number): string {
  return activeSceneCutAt(story, t).scene.name;
}

/**
 * The fade-through-black overlay alpha at time t (SPEC-WEATHER):
 * a pure function of the story's cuts. For each cut carrying a
 * `fade` duration f, the cut contributes
 * a = 1 − |t − cut.t| / (f / 2) while |t − cut.t| < f / 2, and 0
 * outside that window; the story's alpha is the MAX over all cuts
 * (overlapping fade windows never stack past the strongest single
 * fade, and a fully black frame — alpha 1 — occurs exactly at a
 * faded cut's instant). Cuts without `fade` contribute nothing, so
 * a hard-cut story's alpha is 0 at every t. t is clamped into
 * [0, duration] first, exactly as sampleStory clamps it, so this
 * helper and any frame rendered from it always agree. The overlay
 * is derived view state only: it is NOT part of the sampled frame
 * and changes no rig field — renderers draw it from this helper.
 */
export function fadeAlphaAt(story: StorySpec, t: number): number {
  const time = clampStoryTime(story, t);
  let alpha = 0;
  for (const cut of story.scenes ?? []) {
    if (cut.fade === undefined) {
      continue;
    }
    const half = cut.fade / 2;
    const distance = Math.abs(time - cut.t);
    if (distance < half) {
      alpha = Math.max(alpha, 1 - distance / half);
    }
  }
  return alpha;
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

/** Deep-copy a face (a FaceSpec is three small flat groups). */
function cloneFace(face: FaceSpec): FaceSpec {
  return {
    eyes: { ...face.eyes },
    mouth: { ...face.mouth },
    brows: { ...face.brows },
  };
}

/** Plain linear interpolation: a at u = 0, b at u = 1. */
function lerpNumber(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

/**
 * Blend two full faces at progress u (SPEC-TRANSITIONS): EVERY
 * numeric field of the FaceSpec lerps linearly — eyes.openness,
 * eyes.gazeX, eyes.gazeY, eyes.spacing, eyes.y (placement fields
 * included: the spec lerps "whatever numeric fields the resolved
 * face carries", and expression faces pin placement identically,
 * so placement only ever moves for granular-authored faces whose
 * placements genuinely differ) — while the three style ids
 * (eyes.style, mouth.style, brows.style) take the SOURCE face's
 * while u < 0.5 and the TARGET face's from u = 0.5 (styles are
 * discrete; a half-drawn style is not a face). Returns a fresh
 * face; inputs are never mutated.
 */
export function blendFaces(source: FaceSpec, target: FaceSpec, u: number): FaceSpec {
  const sourceStyles = u < 0.5;
  return {
    eyes: {
      style: sourceStyles ? source.eyes.style : target.eyes.style,
      openness: lerpNumber(source.eyes.openness, target.eyes.openness, u),
      gazeX: lerpNumber(source.eyes.gazeX, target.eyes.gazeX, u),
      gazeY: lerpNumber(source.eyes.gazeY, target.eyes.gazeY, u),
      spacing: lerpNumber(source.eyes.spacing, target.eyes.spacing, u),
      y: lerpNumber(source.eyes.y, target.eyes.y, u),
    },
    mouth: {
      style: sourceStyles ? source.mouth.style : target.mouth.style,
      openness: lerpNumber(source.mouth.openness, target.mouth.openness, u),
      width: lerpNumber(source.mouth.width, target.mouth.width, u),
      y: lerpNumber(source.mouth.y, target.mouth.y, u),
    },
    brows: {
      style: sourceStyles ? source.brows.style : target.brows.style,
      raise: lerpNumber(source.brows.raise, target.brows.raise, u),
      y: lerpNumber(source.brows.y, target.brows.y, u),
    },
  };
}

/**
 * The active face on one member's track at time t
 * (SPEC-EXPRESSIONS): the face carried by the LATEST keyframe with
 * t_key <= t that carries one, or undefined when no key up to t
 * carries a face — the scene character's own head face then holds.
 * Face is a STEP: it changes exactly at a face key's t, and is
 * independent of the pose/x segments (a face key may sit
 * mid-segment). Keys are consumed in authored order (the data
 * model requires them sorted by t), so the last match wins,
 * including between keys sharing a t. `t` is taken as given —
 * sampleStory passes the CLAMPED sample time, exactly as
 * activeDialogue clamps its own. The returned face is a fresh
 * copy; the authored story is never mutated or aliased.
 *
 * BLEND exception (SPEC-TRANSITIONS): when the governing (latest)
 * face key also carries a positive `faceBlend` b and t lies inside
 * [t_key, t_key + b), the returned face is blendFaces(source,
 * target, u) with u = (t - t_key) / b, where target is the key's
 * face and source is the PREVIOUS resolved face — the face of the
 * latest face key BEFORE the governing one, or, when there is no
 * earlier face key, `ownFace` (the scene character's own head
 * face, which sampleStory supplies). At/after t_key + b the face
 * is exactly the key's face. A governing key without faceBlend —
 * and every key in a story authored before this batch — takes the
 * step path above, byte-identically. If no source is available at
 * all (no earlier face key and no `ownFace` passed — only possible
 * for a direct caller of this helper), the blend cannot be formed
 * and the key's face steps in, exactly as without the blend.
 */
export function activeFaceAt(
  track: MemberTrack,
  t: number,
  ownFace?: FaceSpec,
): FaceSpec | undefined {
  let governing: { face: FaceSpec; t: number; faceBlend?: number } | undefined;
  let previous: FaceSpec | undefined;
  for (const key of track.keys) {
    if (key.t <= t && key.face !== undefined) {
      previous = governing?.face;
      governing = { face: key.face, t: key.t, faceBlend: key.faceBlend };
    }
  }
  if (governing === undefined) {
    return undefined;
  }
  const blend = governing.faceBlend;
  if (blend !== undefined && blend > 0 && t < governing.t + blend) {
    const source = previous ?? ownFace;
    if (source !== undefined) {
      return blendFaces(source, governing.face, (t - governing.t) / blend);
    }
  }
  return cloneFace(governing.face);
}

/**
 * A copy of a member's resolved CharacterSpec with its head face
 * replaced by `face`: fresh objects along the spec -> head -> face
 * path only (the rest of the spec is shared by reference and never
 * mutated, exactly as scene assembly already treats inline specs).
 * Preset members resolve through scene/assembleScene's own
 * resolveCharacter, which builds a fresh spec per call, so a
 * preset's face is overridden without touching the registry.
 */
function characterWithFace(member: CastMember, face: FaceSpec): CharacterSpec {
  const spec = resolveCharacter(member);
  return { ...spec, head: { ...spec.head, face: cloneFace(face) } };
}

/**
 * Sample the story at time t and return the frame's StoryFrame:
 * the frame's SceneRig plus the dialogue lines active at t
 * (SPEC-DIALOGUE, see StoryFrame.dialogue / activeDialogue) plus
 * the sampled camera state at t (SPEC-CAMERA, see
 * StoryFrame.camera / camera.ts sampleCamera).
 *
 * t is clamped into [0, duration]. Each tracked member's state at t
 * (pose, x, yOff, scale, facing) overrides the ACTIVE scene's member
 * (SPEC-SCENES: the scene of the last cut at or before t — for a
 * single-scene story, always the base scene); the overridden scene
 * — a copy; the story is never mutated — is then assembled by
 * scene/assembleScene, so a frame is realised by exactly the
 * still-scene pipeline. A member with an active face key at t
 * (SPEC-EXPRESSIONS, see activeFaceAt) additionally has its
 * character replaced by a face-overridden copy, so the active face
 * lands in the frame at cast[i].character.head.face.
 *
 * Throws on a track naming a cast member NO scene of the story has,
 * or on two tracks for the same member (SPEC-STORY: at most one
 * track per member): a broken story must fail loud, never sample
 * silently with a track dropped. A track for a member who exists in
 * some other scene but not the active one is NOT an error — that
 * member is simply off-stage at t. Errors from pose resolution and
 * scene assembly propagate unchanged.
 */
export function sampleStory(story: StorySpec, t: number): StoryFrame {
  const time = clampStoryTime(story, t);
  const scene: SceneSpec = activeSceneCutAt(story, time).scene;

  const membersById = new Map<string, CastMember>();
  for (const member of scene.cast) {
    membersById.set(member.id, member);
  }

  // Every member id appearing in ANY scene of the story (the base
  // scene plus every cut scene): a track may name any of them
  // (SPEC-SCENES — tracks are global), but a track naming an id in
  // NO scene is still a broken story and fails loud below.
  const allMemberIds = new Set<string>();
  for (const member of story.scene.cast) {
    allMemberIds.add(member.id);
  }
  for (const cut of story.scenes ?? []) {
    for (const member of cut.scene.cast) {
      allMemberIds.add(member.id);
    }
  }

  const seenTrackIds = new Set<string>();
  const sampledById = new Map<string, SampledMemberState>();
  for (const track of story.tracks) {
    if (seenTrackIds.has(track.memberId)) {
      throw new Error(
        `sampleStory: duplicate track for cast member '${track.memberId}' in story '${story.name}'`,
      );
    }
    seenTrackIds.add(track.memberId);
    const member = membersById.get(track.memberId);
    if (member === undefined) {
      if (!allMemberIds.has(track.memberId)) {
        throw new Error(
          `sampleStory: track for unknown cast member '${track.memberId}' in story '${story.name}'`,
        );
      }
      // Known to the story but not in the ACTIVE scene: off-stage
      // at t — not sampled, not drawn; the track resolves again
      // when a later cut brings the member's scene back.
      continue;
    }
    const sampled = sampleTrack(resolveTrack(track, member), time, track.memberId);
    // The member's own head face is resolved only when the track
    // carries a face at all: it is the blend source for a FIRST
    // face key carrying faceBlend (SPEC-TRANSITIONS). Face-less
    // tracks never pay for (or trip over) the resolution.
    const face = track.keys.some((key) => key.face !== undefined)
      ? activeFaceAt(track, time, resolveCharacter(member).head.face)
      : undefined;
    sampledById.set(track.memberId, {
      pose: sampled.pose,
      x: sampled.x,
      yOff: sampled.yOff,
      scale: sampled.scale,
      facing: sampled.facing,
      // Hold passes through with its presence intact (SPEC-HELD):
      // the interpolator's state carries the field iff a hold key
      // is in effect, and an authored null must survive as null —
      // so this is a presence check, not a truthiness check.
      // HoldFlip passes through beside it under the same law
      // (SPEC-REFINEMENTS): present exactly when the hold is, and
      // definite then (resolution guarantees the value; `?? false`
      // only satisfies the optional typing).
      ...(sampled.hold !== undefined
        ? { hold: sampled.hold, holdFlip: sampled.holdFlip ?? false }
        : {}),
      ...(face !== undefined ? { face } : {}),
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
    // Weather (SPEC-WEATHER §1) is copied through untouched, so
    // the assembled frame's rig carries the ACTIVE scene's kind.
    ...(scene.weather !== undefined ? { weather: scene.weather } : {}),
    // Weather intensity (SPEC-REFINEMENTS §1) rides beside the
    // kind the same way: absent stays absent (= normal).
    ...(scene.weatherIntensity !== undefined
      ? { weatherIntensity: scene.weatherIntensity }
      : {}),
    cast: scene.cast.map((member) => {
      const sampled = sampledById.get(member.id);
      if (sampled === undefined) {
        return { ...member };
      }
      return {
        ...member,
        ...(sampled.face !== undefined
          ? { character: characterWithFace(member, sampled.face) }
          : {}),
        pose: sampled.pose,
        x: sampled.x,
        // yOff is applied only when non-zero: a member at offset 0
        // keeps the exact scene entry (and placement) it had before
        // SPEC-POSES-PLUS, so no-yOff stories are byte-identical.
        ...(sampled.yOff !== 0 ? { yOff: sampled.yOff } : {}),
        scale: sampled.scale,
        facing: sampled.facing,
      };
    }),
  };

  const rig = assembleScene(sampledScene);
  return {
    ...rig,
    sceneName: scene.name,
    dialogue: activeDialogue(story, time),
    camera: sampleCamera(story, time),
  };
}

/** Alias for sampleStory — one sampled frame of the story. */
export const sampleStoryFrame = sampleStory;
