/**
 * storyforge / character-builder — story/timeline: shared data-model types.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-STORY.md, "Data model" + "Sampling law".
 * These types are the contract shared by both render backends (Three.js
 * preview and wgpu/Rust final): TS and Rust sample the SAME StorySpec at
 * the SAME time t into the SAME SceneRig, never separate models. A story
 * is a scene plus time — the animation core the story agent authors.
 *
 * Scope law (SPEC-STORY): TIMELINE SAMPLING ONLY in the model layer.
 * No renderer playback loop, no audio. Playback (the Three.js player)
 * is a viewer over sampled frames, never part of this data model.
 *
 * Camera (SPEC-CAMERA, Batch 14): a story may also carry authored
 * camera KEYS (CameraKey below) — the keyframed frame centre + zoom
 * over the same timeline. The keys are plain authored data in this
 * model, validated and serialised with the story; the sampled camera
 * STATE at a time t (interpolation, centre clamp, stage→screen
 * transform) is derived view law, and RENDERING through the camera
 * stays a viewer concern, exactly like playback. Dialogue captions
 * are screen-space and are never camera-transformed.
 *
 * Dialogue (SPEC-DIALOGUE, Batch 13): a story also carries authored
 * dialogue LINES (DialogueLine below) — who says what, when, for how
 * long. The lines are plain authored data in this model, validated
 * with the story and serialised with it; which lines are ACTIVE at a
 * sample time is derived from them (start <= t < start + duration).
 * Caption RENDERING (the bar, the speaker prefix) stays a viewer
 * concern, exactly like playback.
 *
 * Multi-scene (SPEC-SCENES, Batch 20): a story may carry authored
 * scene CUTS (SceneCut below) — the story plays in one scene, then
 * hard-cuts to another at a cut time. The cuts are plain authored
 * data in this model, validated and serialised with the story; WHICH
 * scene is active at a sample time is derived from them (the last
 * cut with cut.t <= t). The opening scene stays in the legacy
 * `scene` field (and is repeated as the first cut), so single-scene
 * stories — which carry no `scenes` field at all — are untouched.
 * A cut may also carry a fade duration (SceneCut.fade,
 * SPEC-WEATHER): the derived black-overlay alpha around the cut is
 * view state computed by sample.ts fadeAlphaAt, never authored
 * beyond the duration itself.
 *
 * Sampling law (canonical, SPEC-STORY — the interpolator implements it,
 * these types pin its inputs and outputs):
 *
 * - sampleStory(story, t) clamps t into [0, duration].
 * - Per member, the segment [k_i, k_{i+1}] containing t is found in the
 *   member's track (first key is REQUIRED at t = 0; after the last key,
 *   the last key's state holds). Members without a track hold their
 *   scene state for the whole story.
 * - Segment progress u = (t - k_i.t) / (k_{i+1}.t - k_i.t); the eased
 *   progress u' is u for 'linear' and u*u*(3-2u) for 'smooth'. The ease
 *   is read from the segment's STARTING key (default 'linear').
 * - Before any interpolation, every key is resolved to a FULL state
 *   (see ResolvedKey): a field missing on a key carries forward the
 *   previous key's resolved value, and the first key falls back to the
 *   scene member's authored values (its pose — resolved from PoseRef to
 *   a full CharacterPose — its x, its scale defaulting to 1, its facing
 *   defaulting to 'right').
 * - Numeric fields (x, scale, and EVERY numeric field of the pose)
 *   lerp with the same u': value = a + (b - a) * u'. Angles are in
 *   degrees and lerp PLAINLY — no shortest-path wrapping; poses are
 *   authored within sane ranges.
 * - facing is a STEP function: the starting key's resolved facing holds
 *   for the whole segment; it never blends.
 * - face (SPEC-EXPRESSIONS, Batch 18) is likewise a STEP track: the
 *   active face at t is the latest key (t_key <= t) carrying `face`;
 *   before any such key the member keeps its scene character's own
 *   head face. A key's `face` is a FULL resolved FaceSpec, never a
 *   partial override — partial edits are merged by the authoring
 *   layer (the DSL compiler) before the key is written.
 * - faceBlend (SPEC-TRANSITIONS, Batch 30) is the ONE exception to
 *   the face step law: a face key may also carry `faceBlend`
 *   (seconds > 0), and inside the window [t_key, t_key + faceBlend)
 *   the sampled face BLENDS from the previous resolved face (the
 *   prior face key's face, else the scene character's own head
 *   face) to this key's face — every numeric field of the FaceSpec
 *   lerps linearly with u = (t - t_key) / faceBlend, and the style
 *   ids take the source face's while u < 0.5, the target's from
 *   u = 0.5. At/after t_key + faceBlend the face is exactly the
 *   key's face. A key WITHOUT faceBlend steps exactly as before, so
 *   a story whose keys carry no faceBlend samples byte-identically
 *   to before this batch. The blend law lives in sample.ts
 *   (activeFaceAt / blendFaces); keyframes store only the plain
 *   face plus the blend seconds.
 * - hold (SPEC-HELD, Batch 26) is likewise a STEP track: a key may
 *   author `hold` — a prop kind id (the member holds that prop in
 *   the right hand) or null (explicitly empty-handed). Resolution
 *   carries the latest hold key's value forward, but the field has
 *   a PRESENCE law the other step tracks do not need: the resolved
 *   / sampled `hold` is present iff at least one key at or before
 *   the sample time authors one, with that resolved value (string
 *   or null). Before any hold key the member holds nothing and the
 *   sampled state carries no `hold` field at all, so a story whose
 *   keys never author hold samples byte-identically to before this
 *   batch. Rendering the held prop is a render-list concern (see
 *   SPEC-HELD "Render"); this layer only resolves and samples it.
 * - holdFlip (SPEC-REFINEMENTS, Batch 31) is hold's companion STEP
 *   field: whether the held prop is drawn mirrored in its own
 *   local x (see Keyframe.holdFlip). It resolves beside hold under
 *   the SAME presence law — present on a resolved / sampled state
 *   exactly when `hold` is present there, with the value the
 *   latest hold statement set (a plain hold sets it false, a
 *   flipped hold true, `hold none` clears it to false alongside
 *   the hand it empties). A story whose keys never author hold
 *   carries no `holdFlip` either, and a story whose holds are all
 *   unflipped renders byte-identically to before this batch.
 * - yOff (SPEC-POSES-PLUS, Batch 19) is a key's VERTICAL OFFSET in
 *   stage pixels (negative = up). Unlike x it does NOT carry
 *   forward: a key without yOff contributes 0 (SPEC-POSES-PLUS pins
 *   "Absent = 0"), so resolution is per-key, and the resolved values
 *   lerp with the segment's eased u' exactly like x. Placement adds
 *   the sampled yOff to the ground line: the member's ground point
 *   lands at (x, groundLineY + yOff). A story whose keys carry no
 *   yOff samples byte-identically to before this batch.
 * - The sampled member states override the base scene's members
 *   (pose / x / scale / facing) and the modified scene is assembled via
 *   assembleScene. Sampling NEVER mutates the story.
 * - Multi-scene (SPEC-SCENES): when `scenes` is present, the ACTIVE
 *   scene at t is the last cut with cut.t <= t, and only that scene's
 *   cast is sampled and drawn. Member tracks are GLOBAL and
 *   absolute-time: a member's state at t comes from their track at t
 *   regardless of cuts (state carries across a cut), resolved against
 *   the ACTIVE scene's authored member (the seed for carry-forward).
 *   A member absent from the active scene is not drawn; their track
 *   still resolves when they return in a later scene. Dialogue and
 *   camera stay global. A story with no `scenes` samples exactly as
 *   before this batch.
 */

import type { CharacterPose } from '../character/types';
import type { FaceSpec } from '../parts/head/types';
import type { Facing, PoseRef, SceneSpec } from '../scene/types';

export type { FaceSpec } from '../parts/head/types';

export type { CharacterPose } from '../character/types';
export type { Facing, PoseRef, SceneSpec } from '../scene/types';

/**
 * Easing of the segment STARTING at a keyframe: how segment progress u
 * is shaped before interpolation.
 *
 * - 'linear': u' = u.
 * - 'smooth': u' = u*u*(3-2u) (smoothstep — eases in and out).
 *
 * The ease belongs to the key the segment starts FROM, never the key
 * it ends at; a key with no following segment has an inert ease.
 */
export type Ease = 'linear' | 'smooth';

/**
 * One authored keyframe on a member's track. Only `t` is required;
 * every other field is optional and CARRIES FORWARD (see the sampling
 * law): an omitted field means "whatever the member's resolved state
 * already is at this key", not a reset to any default.
 */
export interface Keyframe {
  /** Time in seconds, 0..story duration. Keys are authored sorted by t. */
  t: number;
  /**
   * Pose reference (pose-library id or inline CharacterPose). Omitted =
   * the pose carries forward from the previous key (or, on the first
   * key, from the scene member's authored pose).
   */
  pose?: PoseRef;
  /**
   * Stage-space x of the member's ground point (see CastMember.x).
   * Omitted = carries forward (first key: the scene member's x).
   */
  x?: number;
  /**
   * Vertical offset of the member's ground point, in stage pixels
   * (SPEC-POSES-PLUS): negative lifts the member UP off the ground
   * line, positive sinks it below. Omitted = 0 — yOff does NOT
   * carry forward (a key without yOff contributes 0, so an airborne
   * member returns to the ground at its next key unless that key
   * authors its own yOff). The DSL `jump` sugar writes explicit
   * yOff 0 on its launch and landing keys. Serialised only when a
   * key carries it (an authored 0 included).
   */
  yOff?: number;
  /**
   * Uniform scale about the ground point. Omitted = carries forward
   * (first key: the scene member's scale, default 1).
   */
  scale?: number;
  /**
   * Facing. Omitted = carries forward (first key: the scene member's
   * facing, default 'right'). During sampling facing is a STEP: the
   * starting key's resolved facing holds for the whole segment.
   */
  facing?: Facing;
  /**
   * Face (SPEC-EXPRESSIONS): a FULL resolved FaceSpec (the head
   * model's shape — eyes/mouth/brows styles plus openness, gaze,
   * raise and placement fields). Omitted = no change: the active
   * face carries forward from the previous face-carrying key, or,
   * before any such key, is the scene character's own head face.
   * During sampling face is a STEP like facing: it changes exactly
   * at the key's t and never blends (face styles are discrete — a
   * half-smile/half-frown outline is not a face) — UNLESS the key
   * also carries `faceBlend` (see below), the one sanctioned blend.
   * Named expressions and granular overrides live in expressions.ts
   * / the DSL layer; by the time a face reaches a keyframe it is
   * complete.
   */
  face?: FaceSpec;
  /**
   * Face blend duration in seconds (SPEC-TRANSITIONS), > 0.
   * Meaningful only on a key that also carries `face` (the DSL
   * `face <expression> blend <dur>` writes the pair together); on a
   * key without `face` it is inert — there is no target face to
   * blend to. Inside the window [t, t + faceBlend) the sampled
   * face blends from the PREVIOUS resolved face (the prior face
   * key's face, or, for the first face key, the scene character's
   * own head face) to this key's face: every numeric field of the
   * FaceSpec lerps linearly with u = (t_sample - t) / faceBlend,
   * and the three style ids (eyes / mouth / brows) take the source
   * face's while u < 0.5 and the target's from u = 0.5. At/after
   * t + faceBlend the sampled face is exactly this key's face.
   * Omitted = the Batch-18 step law, unchanged. Blend windows may
   * overlap later keys: the latest face key at or before the
   * sample time governs, its window measured from its own t.
   */
  faceBlend?: number;
  /**
   * Held prop (SPEC-HELD): a prop kind id (a key of the prop
   * registry, e.g. 'book') means the member holds that prop in the
   * right hand from this key on; `null` means explicitly
   * empty-handed (the DSL `hold none` writes exactly this — the
   * string "none" is never stored). Omitted = no change: the
   * resolved hold carries forward from the previous hold-carrying
   * key; before any such key the member holds nothing and the
   * sampled state carries no `hold` field (see the presence law in
   * the header). During sampling hold is a STEP like facing/face:
   * it changes exactly at the key's t and never blends. A hold
   * value that is not a registry kind id is an error (the DSL
   * compiler's unknown-prop-kind family; story validation checks
   * hold keys the same way).
   */
  hold?: string | null;
  /**
   * Held-prop flip (SPEC-REFINEMENTS): true means the held prop
   * is drawn mirrored in its own local x BEFORE the facing mirror
   * is applied (see character/renderList buildHeldPropEntry) — so
   * an asymmetric prop (the watering-can, whose spout sits at
   * local −x) can pour forward for a right-facing holder. This is
   * a companion to `hold`, authored only by the DSL hold
   * statements: `hold <kind> flip` writes { hold: kind,
   * holdFlip: true }, a plain `hold <kind>` writes holdFlip false
   * alongside its kind, and `hold none` clears both (hold: null,
   * holdFlip: false). A key carrying `hold` without `holdFlip`
   * therefore resolves as unflipped, and a key carrying
   * `holdFlip` without `hold` updates the flip state on its own
   * (it takes effect on the currently held prop, if any). During
   * sampling holdFlip is a STEP like hold, resolved beside it
   * under the same presence law: it is present on a resolved /
   * sampled state exactly when `hold` is present there. Omitted
   * on every key = no flip state anywhere, and rendering is
   * byte-identical to before this batch.
   */
  holdFlip?: boolean;
  /**
   * Easing of the segment STARTING at this key; default 'linear'.
   * Inert on the last key (no segment starts there).
   */
  ease?: Ease;
}

/**
 * The keyframe track of ONE cast member. At most one track per member
 * id in a story (a second track for the same member is an error, never
 * merged). The member id must exist in the cast of SOME scene of the
 * story (SPEC-SCENES: tracks are global across cuts — for a
 * single-scene story, simply the base scene's cast).
 */
export interface MemberTrack {
  /** Cast member id this track animates (CastMember.id in some scene of the story). */
  memberId: string;
  /**
   * Keyframes sorted by t. The FIRST key must be at t = 0 — this is
   * what makes "before the first key" impossible and sampling total
   * over [0, duration].
   */
  keys: Keyframe[];
}

/**
 * One line of spoken dialogue (SPEC-DIALOGUE): a cast member says
 * `text` starting at `start` seconds, for `duration` seconds. The
 * line is ACTIVE at sample time t when start <= t < start + duration.
 * Dialogue never touches the member's track or tracked state — it is
 * a parallel authored layer over the same timeline, rendered by the
 * players as a caption.
 */
export interface DialogueLine {
  /** Cast member id who speaks the line (CastMember.id in the scene). */
  memberId: string;
  /** The spoken text; must be non-empty after trimming. */
  text: string;
  /** Start time in seconds, >= 0. */
  start: number;
  /** How long the line stays up, in seconds; must be > 0. */
  duration: number;
}

/**
 * One authored camera keyframe (SPEC-CAMERA): at time `t` the camera
 * frame is centred on the stage point (x, y) at the given `zoom`.
 * The frame size is (1080 / zoom) × (1920 / zoom) stage units.
 * Between keys, x / y / zoom lerp with the STARTING key's ease — the
 * same segment law as member tracks. The centre is clamped at SAMPLE
 * time so the frame stays on stage; the authored values are stored
 * exactly as written.
 */
export interface CameraKey {
  /** Time in seconds, 0..story duration. Keys are authored sorted by t. */
  t: number;
  /**
   * Stage-space x of the frame centre. Any finite value is legal —
   * the sample-time centre clamp handles edges.
   */
  x: number;
  /**
   * Stage-space y of the frame centre. Any finite value is legal —
   * the sample-time centre clamp handles edges.
   */
  y: number;
  /** Zoom factor, 0.5..4. 1 shows the full stage; frame size is (1080 / zoom) × (1920 / zoom). */
  zoom: number;
  /**
   * Follow target (SPEC-CAMERA-FOLLOW, Batch 24): when present,
   * this key's centre is a FUNCTION of t — the followed member's
   * sampled ground point, (memberX(t), activeSceneGroundY − 400) —
   * instead of the constant (x, y). The authored x / y stay present
   * for shape stability and are NOMINAL ONLY (the DSL compiler
   * writes the member's tracked x and the ground-based y at the key
   * time); sampling ignores them while `follow` is present. A
   * follow key always carries an explicit zoom (the DSL compiler
   * resolves the tracked zoom when the statement omits it).
   */
  follow?: string;
  /**
   * Camera cut (SPEC-TRANSITIONS, Batch 30): when true, the segment
   * ENDING at this key does not glide — sampling holds the STARTING
   * key's resolved centre/zoom for the whole segment and this key's
   * state applies exactly at its t (a step, like a scene cut).
   * Authored only via the DSL `camera cut to ...` statement. Absent
   * = the segment into this key lerps as usual. A cut on the FIRST
   * key is meaningless but harmless (no segment ends at it).
   * Serialised only when true.
   */
  cut?: boolean;
  /**
   * Easing of the segment STARTING at this key; default 'linear'.
   * Inert on the last key (no segment starts there).
   */
  ease?: Ease;
}

/**
 * One authored scene cut (SPEC-SCENES): at time `t` the story
 * hard-cuts to `scene` — the previous scene's cast, background and
 * props stop being drawn and the new scene's take over, in the same
 * instant. By default there is no transition or blend: a cut is a
 * step, like facing. A cut MAY carry a `fade` (SPEC-WEATHER,
 * Batch 25): the DRAWN frame then passes through black around the
 * cut instant (see SceneCut.fade and sample.ts fadeAlphaAt), but
 * the cut itself is still a step — the active scene changes exactly
 * at `t`, mid-fade, and no two scenes are ever blended. Member
 * tracks, dialogue and camera are NOT cut — they are global over
 * the whole story (see StorySpec.scenes).
 */
export interface SceneCut {
  /** Cut time in seconds, 0..story duration. Cuts are authored sorted by t, strictly increasing. */
  t: number;
  /** The scene the story cuts TO at time t. The first cut (t = 0) carries the opening scene. */
  scene: SceneSpec;
  /**
   * Fade-through-black duration in seconds (SPEC-WEATHER),
   * 0 < fade <= 4. OPTIONAL — absent means a hard cut with no
   * overlay at any time. When present, a black overlay covers the
   * frame with alpha given by the triangle law around the cut:
   * alpha(t) = 1 − |t − cut.t| / (fade / 2) while
   * |t − cut.t| < fade / 2, else 0 — so the frame is fully black
   * exactly at the cut instant and clear again fade / 2 seconds
   * either side of it. The overlay is pure derived view state
   * (sample.ts fadeAlphaAt); it changes no sampled rig field.
   * Serialised only when a cut carries it (absent stays absent).
   */
  fade?: number;
}

/**
 * A complete, authorable story: a base scene plus a duration plus
 * per-member keyframe tracks. This is the unit the story agent writes
 * per episode segment and the unit both backends sample identically.
 * Members of the base scene without a track are not animated — they
 * hold their scene state for the whole story.
 */
export interface StorySpec {
  /** Story name, e.g. 'the-wave'. */
  name: string;
  /** The base scene (stage, background, cast) the tracks animate. */
  scene: SceneSpec;
  /**
   * The story's scene cuts (SPEC-SCENES), sorted by t and strictly
   * increasing, the first at t = 0. OPTIONAL — present only when the
   * story has 2+ scenes; a single-scene story omits the field and
   * serialisation never invents it (absent stays absent, like
   * `camera`). When present, the first entry's scene EQUALS `scene`
   * (the opening scene lives in both places: `scene` stays the
   * legacy home every pre-cuts consumer reads, `scenes` is the full
   * cut list). In canonical JSON the field is emitted after `scene`.
   * The active scene at sample time t is the last cut with
   * cut.t <= t; only its cast is drawn.
   */
  scenes?: SceneCut[];
  /** Total duration in seconds; must be > 0. Sample times clamp to [0, duration]. */
  duration: number;
  /** At most one track per cast member id; may be empty (a still scene). */
  tracks: MemberTrack[];
  /**
   * The story's dialogue lines, in canonical order: sorted by
   * (start, memberId). Empty when nobody speaks. Required in the
   * model — stories authored before dialogue existed load with []
   * (see storyFromJSON in serialize.ts).
   */
  dialogue: DialogueLine[];
  /**
   * The story's camera keys (SPEC-CAMERA), sorted by t. OPTIONAL —
   * unlike `dialogue`, this field may be absent, and absent stays
   * absent through serialisation (see serialize.ts). A story with
   * no camera field, or an empty array, shows the static full
   * stage: frame centre (540, 960) at zoom 1.
   */
  camera?: CameraKey[];
}

/**
 * A keyframe after carry-forward resolution: EVERY field present.
 * Resolution walks a track's keys in time order, seeding the first key
 * from the scene member's authored state (pose resolved from PoseRef
 * to a full CharacterPose) and carrying each omitted field forward
 * from the previous ResolvedKey. Interpolation only ever runs between
 * two ResolvedKeys, so the interpolator never sees an absent field.
 * Computed, never authored; resolution never mutates the story.
 */
export interface ResolvedKey {
  /** Time in seconds, copied from the authored Keyframe.t. */
  t: number;
  /** Full pose at this key (PoseRef fully resolved to a CharacterPose). */
  pose: CharacterPose;
  /** Stage-space x of the member's ground point at this key. */
  x: number;
  /**
   * Vertical offset at this key, stage pixels (SPEC-POSES-PLUS).
   * Always present after resolution: the key's authored yOff, or 0
   * when the key authors none — yOff never carries forward.
   */
  yOff: number;
  /** Uniform scale about the ground point at this key. */
  scale: number;
  /** Facing at this key (holds, stepped, across the following segment). */
  facing: Facing;
  /**
   * Resolved held prop at this key (SPEC-HELD): the latest hold
   * value authored by this key or any earlier one — a prop kind id,
   * or null for explicitly empty-handed. ABSENT when no key up to
   * and including this one authors `hold` (the presence law: there
   * is no scene seed for hold — a cast member authors none — so
   * before the first hold key there is simply nothing to carry).
   * Once present it is present on every later ResolvedKey.
   */
  hold?: string | null;
  /**
   * Resolved held-prop flip at this key (SPEC-REFINEMENTS): the
   * flip state the latest hold statement at or before this key
   * set (see Keyframe.holdFlip). Present exactly when `hold` is
   * present on this ResolvedKey (the shared presence law), and
   * always a definite boolean then — a hold statement that
   * authors no flip resolves to false, never to "unknown".
   */
  holdFlip?: boolean;
  /** Easing of the segment starting at this key ('linear' when unauthored). */
  ease: Ease;
}

/**
 * The fully sampled state of ONE cast member at one instant: the value
 * sampleStory applies over the base scene's member before scene
 * assembly. Between two ResolvedKeys, pose and x/scale are the eased
 * lerp of the segment's endpoints and facing is the starting key's
 * (stepped); outside a track's key range — and for members with no
 * track at all — it is the held resolved state. Computed, never
 * authored; there is exactly one FullMemberState per cast member per
 * sampled time.
 */
export interface FullMemberState {
  /** Cast member id this state belongs to (CastMember.id). */
  memberId: string;
  /** Full interpolated pose at the sampled time. */
  pose: CharacterPose;
  /** Stage-space x of the member's ground point at the sampled time. */
  x: number;
  /**
   * Vertical offset at the sampled time, stage pixels
   * (SPEC-POSES-PLUS): the eased lerp of the segment endpoints'
   * resolved yOff (0 for members with no track, and everywhere in
   * stories that never author yOff). The sampler applies it over
   * the scene member so placement lands the ground point at
   * groundLineY + yOff; it is also exposed here for checkers.
   */
  yOff: number;
  /** Uniform scale about the ground point at the sampled time. */
  scale: number;
  /** Facing at the sampled time (step function — never blended). */
  facing: Facing;
  /**
   * Held prop at the sampled time (SPEC-HELD): the resolved hold
   * of the segment's starting key — a prop kind id, or null for
   * explicitly empty-handed. ABSENT when no key at or before the
   * sampled time authors `hold` (the presence law), which is
   * everywhere in stories that never author hold — those sample
   * byte-identically to before this batch.
   */
  hold?: string | null;
  /**
   * Held-prop flip at the sampled time (SPEC-REFINEMENTS): the
   * resolved holdFlip of the segment's starting key. ABSENT
   * exactly when `hold` is absent (the shared presence law);
   * when present it is a definite boolean — false for an
   * unflipped hold (including an explicitly empty hand, whose
   * flip was cleared with it), true when the held prop is drawn
   * mirrored in its own local x before the facing mirror.
   */
  holdFlip?: boolean;
}
