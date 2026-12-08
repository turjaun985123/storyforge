//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — STORY / TIMELINE (Batch 9),
//! wgpu (Rust) mirror.
//!
//! This file is the Rust half of the shared story model defined in
//! `SPEC-STORY.md`. It contains DATA ONLY: serde structs mirroring
//! the TypeScript `StorySpec` / `MemberTrack` / `Keyframe`, and
//! [`sample_story`], which evaluates a story at one instant and
//! returns the STAGE-SPACE [`SceneRig`] for that instant by
//! delegating to `scene::assemble_scene`. There is deliberately NO
//! playback loop or audio work in the model layer (out of
//! scope for the story batch — the Three.js player is a viewer,
//! not part of the model). Dialogue IS part of the model since
//! Batch 13 (SPEC-DIALOGUE): a story carries [`DialogueLine`]s and
//! sampling reports the lines active at `t` (see DIALOGUE below);
//! only the caption RENDERING lives in the players. The CAMERA is
//! part of the model since Batch 14 (SPEC-CAMERA): a story may
//! carry a keyframed [`CameraKey`] track, sampled by
//! [`sample_camera`] into a clamped frame centre + zoom, with
//! [`stage_to_screen`] mapping stage points to screen points;
//! only the RENDERING through that transform lives in the players.
//! EXPRESSIONS are part of the model since Batch 18
//! (SPEC-EXPRESSIONS): a keyframe may carry a full [`FaceSpec`]
//! (see EXPRESSIONS below), sampled as a step track and applied
//! over the member's character before assembly. VERTICAL MOTION
//! is part of the model since Batch 19 (SPEC-POSES-PLUS): a
//! keyframe may carry a `yOff` — a vertical offset in stage
//! pixels (see VERTICAL MOTION below) — so a member can leave
//! the ground (the DSL's `jump` sugar authors it). MULTI-SCENE
//! stories are part of the model since Batch 20 (SPEC-SCENES):
//! a story may carry a list of scene cuts (see MULTI-SCENE
//! below); sampling assembles the ACTIVE scene at `t` while
//! member tracks stay global and absolute-time.
//!
//! A STORY = a scene + time: a base [`SceneSpec`] plus, per cast
//! member, at most one keyframe track. Sampling is DETERMINISTIC:
//! TS and Rust produce the same frame at the same `t`.
//!
//! SAMPLING LAW (canonical, SPEC-STORY.md):
//!   * `t` is clamped into `[0, duration]`.
//!   * Each track's keys are first resolved to FULL states
//!     (see RESOLUTION below), then the segment `[k_i, k_{i+1}]`
//!     containing `t` is found (after the last key, the last key
//!     holds; the first key is required to sit at `t = 0`).
//!   * Progress `u = (t - k_i.t) / (k_{i+1}.t - k_i.t)`, eased by
//!     the STARTING key's ease: `linear` -> `u' = u`;
//!     `smooth` -> `u' = u*u*(3 - 2u)` (default `linear`).
//!   * `x` and `scale` lerp with `u'`; EVERY numeric field of the
//!     pose lerps with the same `u'` (angles in degrees, plain
//!     lerp — NO shortest-path wrapping; poses are authored
//!     within sane ranges).
//!   * `yOff` lerps with the same `u'` between the segment
//!     endpoints' RESOLVED offsets (see RESOLUTION: an unauthored
//!     `yOff` resolves to 0, never to the previous key's value).
//!   * `facing` is a STEP function: the starting key's facing
//!     holds for the whole segment.
//!   * The sampled states override pose / x / scale / facing on a
//!     CLONE of the base scene, which is then assembled by
//!     `scene::assemble_scene`. Sampling NEVER mutates the story.
//!     Members without a track hold their scene state throughout.
//!
//! RESOLUTION (carry-forward): a key that omits a field inherits
//! the member's RESOLVED value at that key — pose, x, scale, and
//! facing each carry forward from earlier keys, falling back for
//! the first key to the scene member's authored values (its own
//! pose — id-resolved or REST when absent — its `x`, its `scale`
//! defaulting to 1, its `facing` defaulting to `right`). `face`
//! (Batch 18) carries forward the same way, falling back to the
//! scene character's own head face, but is APPLIED as a step:
//! the resolved face at a key is the face in force from that
//! key on, never blended toward the next key's. `ease`
//! is NOT carried: it is a per-key property (default `linear`)
//! naming the easing of the segment that STARTS at that key.
//! `yOff` (Batch 19) is NOT carried either — and unlike the
//! other fields it does not fall back to the scene state: a key
//! that omits it resolves to 0 ("absent = 0"). It is a transient
//! offset, not a state: an airborne member returns to the
//! ground at its next key unless that key authors its own
//! `yOff`.
//!
//! WALK HELPER (canonical formula, SPEC-STORY.md): [`walk_pose`]
//! maps a phase in cycles (any real number, `p = phase mod 1`)
//! to a full pose:
//!     s = sin(2*pi*p)
//!     legLeft  = { hipAngle:  20*s, kneeBend: 30 * max(0, -s) }
//!     legRight = { hipAngle: -20*s, kneeBend: 30 * max(0,  s) }
//!     armLeft  = { shoulderAngle: 10 - 12*s, elbowBend: 8 }
//!     armRight = { shoulderAngle: 10 + 12*s, elbowBend: 8 }
//!     torsoBend 0.04, torsoLean 0
//! (The spec also names `c = sin(2*pi*(p + 0.5))` — identically
//! `-s`; it feeds no field directly and is noted only so the
//! formula reads as authored.) [`generate_walk_keys`] emits keys
//! at each quarter-cycle boundary (5 keys per cycle, boundaries
//! shared between cycles) with `pose = walkPose(phase)`, `x`
//! lerped across the whole walk, and `ease = linear`; it sets NO
//! scale. Facing: when the params carry one, EVERY generated key
//! carries it (INTEGRATION-STORY ruling 3 — the generated keys are
//! pinned authored data, the fixture's
//! `walkGeneration.expandedKeys`); when they carry none, no key
//! does, and resolution carries the member's authored value. (In
//! `the-wave` the kid's walk is generated with `facing: left`, so
//! every walk key states it.)
//!
//! NUMERICS: interpolation is computed in f64. Sampled RESULTS
//! are stored as f64 (poses, member state), mirroring the scene
//! module's practice; the residual backend drift sits far inside
//! the parity gate (PARITY-STORY). Keyframe `t` and `x` are the
//! exception — they are f64, because they are the DSL's
//! canonical-compilation surface: at stage magnitudes (~574) an
//! f64 grid step is ~6e-5, which exceeds the canonical JSON
//! law's 6-decimal pin and made compiled stories diverge
//! byte-wise from the f64 TS compiler on inexact walk fractions
//! (AGENT-TEST fix round: morning-shift's 540→950 walk in
//! twelfths). Resolution converts them to f64 immediately
//! either way, so sampling is unchanged.
//!
//! RESOLUTION LIMITS (inherited from `scene.rs`): preset and pose
//! ids are resolved by the scene module's minimal registries —
//! the six built-in preset ids and five built-in pose ids only.
//! An unknown pose id in a keyframe PANICS with a named error
//! (mirroring the TS pose library, which throws), never a silent
//! fallback. Tracks naming a member id that is not in the scene
//! cast are ignored by [`sample_story`] (the TS validator flags
//! them as errors at authoring time; the sampler stays total).
//!
//! DIALOGUE (Batch 13, SPEC-DIALOGUE): a story carries a list of
//! [`DialogueLine`]s — who says what, from when, for how long —
//! kept sorted by `(start, memberId)` (the DSL compiler emits
//! them in that canonical order regardless of file order; a story
//! with no speech carries an empty list). Sampling gains the
//! ACTIVE lines at `t`: a line is active on the half-open window
//! `start <= t < start + duration`, with `t` clamped exactly as
//! for track sampling, and the active lines are returned in story
//! order (the list's stored order). [`validate_dialogue`] mirrors
//! the TS `validateStory` dialogue rules: the member must exist
//! in the scene cast; the text must be non-empty after trimming;
//! `duration` must be finite and `> 0`; `start` must be finite
//! and `>= 0`; `start + duration` must not exceed the story
//! duration (with the spec's 1e-9 slack); and two lines of the
//! SAME member never overlap (different members may — the players
//! show the latest-starting active line). Dialogue never touches
//! member tracks or sampling geometry.
//!
//! CAMERA (Batch 14, SPEC-CAMERA): a story may carry a camera
//! track — a list of [`CameraKey`]s `{ t, x, y, zoom, ease? }`,
//! where `(x, y)` is the frame CENTRE in stage coordinates and
//! the frame size is `(1080 / zoom) x (1920 / zoom)`. The field
//! is OPTIONAL: absent (or an empty list) means the static full
//! stage, state `{ x: 540, y: 960, zoom: 1 }`, and an absent field
//! stays absent through a serde round-trip. Sampling mirrors the
//! member-track law: keys are sorted by `t`; before the first key
//! the first key's state holds; after the last key the last
//! key's state holds; between keys `x` / `y` / `zoom` lerp with
//! the STARTING key's ease. The sampled centre is CLAMPED at
//! sample time (never stored): on an axis where the frame fits
//! the stage (`frame <= stage`), the centre clamps into
//! `[frame/2, stage - frame/2]`; on an axis where the frame is
//! larger than the stage (`zoom < 1`), the centre is the stage
//! centre (540 / 960). [`stage_to_screen`] maps a stage point
//! through a sampled state: `screen = (stage - centre) * zoom +
//! (540, 960)` per axis. [`validate_camera`] mirrors the TS
//! validation rules: `zoom` in `[0.5, 4]`; key times finite,
//! within `[0, duration]`, and strictly increasing (equal `t`
//! after sorting is an error); `x` / `y` finite (any stage
//! coordinates are allowed — the sample-time clamp handles the
//! edges). The camera is a VIEW: it never touches member tracks,
//! dialogue, or sampled geometry, which stay stage-space.
//!
//! CAMERA FOLLOW (Batch 24, SPEC-CAMERA-FOLLOW): a [`CameraKey`]
//! may carry `follow: memberId` — the camera tracks that member.
//! A follow key always carries an explicit `zoom` (the DSL
//! compiler resolves the tracked zoom when the statement omits
//! it); its authored `x` / `y` are NOMINAL (the compiler writes
//! the member's tracked x and the scene ground-based y at the
//! key time for shape stability) and sampling IGNORES them
//! while follow is active. Sampling is FUNCTION EVALUATION:
//! every key resolves to a centre function of `t` — a static key
//! is the constant `(x, y)`; a follow key is the live target
//! `(memberX(t), activeSceneGroundY - 400)`, where `memberX(t)`
//! is the followed member's sampled `x` at `t`
//! ([`sample_member_state`]) and `activeSceneGroundY` is the
//! ground line of the scene active at `t` ([`active_scene`]).
//! A segment from key A (the starting key; its ease governs) to
//! key B samples `lerp(centreA(t), centreB(t), easedProgress)`
//! — BOTH endpoints evaluated AT `t`, so a follow target moves
//! during its own segment and during a glide onto / off it.
//! Before the first key the first key's FUNCTION holds; after
//! the last key its function holds (a trailing follow key
//! follows forever). Zoom lerps between key zooms exactly as
//! before (a follow key's zoom is a plain constant on the key).
//! Static-to-static segments reproduce the Batch-14 law
//! exactly. The sample-time clamp applies LAST, unchanged. If
//! the followed member cannot be sampled at `t` (it is absent
//! from the active scene's cast), the target's x falls back to
//! the key's nominal `x` — the y still follows the active
//! scene's ground line.
//!
//! CAMERA CUT (Batch 30, SPEC-TRANSITIONS §3): a [`CameraKey`]
//! may carry `cut: true` — authored only via the DSL's
//! `camera cut to <x> <y> zoom <z>` statement. A segment whose
//! END key carries `cut` does NOT glide: sampling holds the
//! START key's resolved state — its centre FUNCTION evaluated
//! at `t` (so a follow start key keeps tracking its member
//! right up to the cut) and its zoom — for the whole segment,
//! and the cut key's state applies exactly at its own `t` (a
//! step, like a scene cut; the starting key's ease is inert
//! on such a segment). A cut on the FIRST key is meaningless
//! but harmless (no segment ends at it), and segments whose
//! end key carries no cut are byte-identical to before this
//! batch. The field is serialized ONLY when true, so
//! pre-Batch-30 stories serialize byte-identically.
//!
//! EXPRESSIONS (Batch 18, SPEC-EXPRESSIONS): a [`Keyframe`] may
//! carry a full [`FaceSpec`] in its optional `face` field — the
//! member's face from that key on. Face is a STEP track like
//! `facing` (it is NOT interpolated and NOT eased): the active
//! face at `t` is the latest key's `face` at or before `t`, and
//! before any face key the member keeps its scene character's
//! own head face. The field is OPTIONAL exactly like `camera`:
//! absent stays absent through a serde round-trip, so stories
//! authored before Batch 18 (and every DSL script without a
//! `face` statement) serialize byte-identically. The named
//! expression presets that resolve to these full faces live in
//! the sibling `expressions` module.
//!
//! FACE BLENDS (Batch 30, SPEC-TRANSITIONS §1): a face-carrying
//! [`Keyframe`] may ALSO carry `faceBlend` — a blend duration
//! in seconds (`> 0`), authored only via the DSL's
//! `face <expression> blend <dur>` statement. Absent = the
//! Batch-18 step law above, unchanged. When the GOVERNING face
//! key at `t` (the latest face key at or before `t`) carries a
//! blend `b` and `t` lies in the half-open window
//! `[key.t, key.t + b)`, the sampled face is a BLEND from the
//! PREVIOUS resolved face (the face in effect just before that
//! key — the prior face key's face, or, for the first face key,
//! the scene character's own head face) to the key's face:
//! every numeric field of the resolved [`FaceSpec`] lerps
//! linearly with `u = (t - key.t) / b` (see [`blend_faces`] for
//! the field list), and the style-id fields take the SOURCE
//! face's ids while `u < 0.5`, the TARGET's from `u = 0.5`. At
//! or after `key.t + b` the face is exactly the key's face.
//! Blend windows may overlap later keys: the latest face key at
//! or before `t` still governs, its window measured from its
//! own `t`. Blending is a SAMPLING law only — keyframes store
//! the plain face plus the blend seconds, and renderers consume
//! the sampled face exactly as before. The field is OPTIONAL
//! exactly like `face`: absent stays absent through a serde
//! round-trip, so pre-Batch-30 stories serialize
//! byte-identically.
//!
//! VERTICAL MOTION (Batch 19, SPEC-POSES-PLUS): a [`Keyframe`]
//! may carry `yOff` — the vertical offset of the member's
//! ground point in stage pixels: negative lifts the member UP
//! off the ground line, positive sinks it below. Sampling
//! resolves each key's offset as its authored value or 0 (it
//! NEVER carries forward — see RESOLUTION), lerps it across
//! each segment with the starting key's ease exactly like `x`,
//! and applies it at placement: the member's ground point lands
//! at `(x, ground_line_y + yOff)`. The field is OPTIONAL
//! exactly like `face`: absent stays absent through a serde
//! round-trip (an authored 0, which the DSL `jump` sugar writes
//! on its launch and landing keys, round-trips as present), so
//! stories authored before Batch 19 serialize byte-identically.
//! Ground CONTACT is the author's business whenever the sampled
//! offset is non-zero — airborne frames are the point. In this
//! backend the offset is applied over the assembled rig: scene
//! placement is a pure y-translation (`ty = ground_line_y -
//! s * rig.ground_y`), so shifting a placed member's outlines,
//! joints, and bbox by the sampled offset is exactly `ty +=
//! yOff`, and its placed `ground_y` becomes `ground_line_y +
//! yOff` — where its ground point actually landed.
//!
//! MULTI-SCENE (Batch 20, SPEC-SCENES): a story may carry
//! [`SceneCut`]s in its optional `scenes` field — present only
//! when the story has 2+ scenes, sorted by `t`, starting at
//! `t = 0`, with the first cut's scene EQUAL to the legacy
//! `scene` field (the opening scene lives in both places; the
//! field is the back-compat home). Single-scene stories keep
//! `scenes` absent and serialize/sample byte-identically. The
//! ACTIVE scene at time `t` is the last cut with `cut.t <= t`
//! ([`active_scene`]); sampling assembles THAT scene, and only
//! its cast is drawn. Member tracks stay GLOBAL and
//! absolute-time: a member's state at `t` comes from their
//! track at `t` regardless of cuts, so state (pose / x / face /
//! facing / yOff) carries across a cut naturally — but track
//! RESOLUTION seeds from the ACTIVE scene's member entry (its
//! authored pose / x / scale / facing), because that is the
//! member the frame actually draws. A member absent from the
//! active scene is not drawn (their track still resolves if
//! they return in a later scene). Dialogue and camera remain
//! global, exactly as before. The active scene's name — every
//! scene has one: custom scenes their authored name, example
//! scenes their example id, both carried by `SceneSpec.name` —
//! surfaces as the sampled rig's `name` and as
//! [`SampledStory::scene_name`] / [`active_scene_name`] for
//! checkers. [`validate_scenes`] mirrors the structural rules
//! (present-only-for-2+-scenes is an authoring contract the
//! validator can only partially see: it checks the sorted /
//! starts-at-0 / first-cut-equals-`scene` / within-duration
//! laws on a present list).
//!
//! HELD PROPS (Batch 26, SPEC-HELD): a [`Keyframe`] may carry
//! a `hold` — the id of a prop kind the member holds in its
//! right hand from that key on, or an explicit `null` (the DSL
//! `hold none`) for empty hands. Hold is a STEP track like
//! `face` / `facing` (it is NOT interpolated and NOT eased):
//! the value in force at `t` is the latest hold key's at or
//! before `t`, and it is a THREE-STATE field — a key either
//! omits `hold` (no change), carries a kind id string (holding
//! that kind), or carries `null` (explicitly empty-handed) —
//! so the Rust field is `Option<Option<String>>` with a custom
//! deserializer that keeps an authored `null` distinct from an
//! absent field (see [`Keyframe::hold`]). The SAMPLED member
//! state carries `hold` ONLY when at least one hold key exists
//! at or before `t` (with its resolved value, kind or `null`);
//! stories without hold keys sample exactly as before this
//! batch. Only the model lives here — the RENDERING of the
//! held prop (at the member's right hand anchor, scale 0.55)
//! lives in the renderers. [`validate_holds`] mirrors the
//! validation rule: a present hold value must be one of the
//! eighteen canonical prop kind ids.
//!
//! HOLD FLIP (Batch 31, SPEC-REFINEMENTS §2): a [`Keyframe`]
//! may also carry `holdFlip` — a companion STEP field to
//! `hold` that says whether the held prop's own local geometry
//! is mirrored in the hand. Its resolution is hold's, key for
//! key (see [`active_hold_flip_at`]): every key that authors
//! `hold` (re)sets the flip state WITH the hold — its own
//! `holdFlip` when it carries one, `false` when it does not,
//! and `false` unconditionally when the hold is `null`
//! (`hold none` clears both) — while a key authoring
//! `holdFlip` WITHOUT `hold` updates the flip state alone.
//! The DSL's `hold` statements always write the two fields
//! together (plain `hold <kind>` → `false`,
//! `hold <kind> flip` → `true`, `hold none` → `false` beside
//! the null). Unlike `hold` the field needs no three-state
//! encoding: the value itself is a boolean, so the Rust field
//! is a plain `Option<bool>` (outer `None` = the key does not
//! mention flip). The SAMPLED member state carries `holdFlip`
//! under the same presence law as `hold` — present EXACTLY
//! when `hold` is present, with the resolved boolean (always
//! definite then: a hold key has set it) — so stories whose
//! keys never author hold sample exactly as before this batch.
//! Only the model lives here — the RENDERING (the prop's
//! local x mirrored BEFORE the facing mirror) lives in the
//! renderers.
//!
//! FADE CUTS (Batch 25, SPEC-WEATHER): a [`SceneCut`] may carry
//! a `fade` — the duration in seconds of a fade-through-black
//! centred on the cut (absent = hard cut, the pre-Batch-25
//! behaviour everywhere). The overlay alpha is a pure function
//! of `t` ([`fade_alpha_at`]): for each cut with fade `f`,
//! `a = 1 - |t - cut.t| / (f / 2)` when `|t - cut.t| < f / 2`,
//! else 0; the story's alpha is the MAX over its cuts. A story
//! whose cuts carry no fade has alpha 0 at every `t`, so its
//! frames stay byte-identical. Only the RENDERING of the
//! overlay (a black full-stage rect at that opacity) lives in
//! the renderers; the field is OPTIONAL exactly like `face`:
//! absent stays absent through a serde round-trip.
//!
//! No crates beyond `serde`. No local builds/tests were run for
//! this file (workspace law: CI is the only judge).

use std::f64::consts::TAU;

use serde::{Deserialize, Serialize};

use crate::character::{ArmPose, CharacterPose, CharacterSpec, LegPose};
use crate::head::FaceSpec;
use crate::scene::{
    assemble_scene, resolve_pose, resolve_preset, CastMember, CharacterRef, Facing, PlacedMember,
    PoseRefOwned, PropKind, SceneRig, SceneSpec,
};

// ---------------------------------------------------------------------------
// Shared model (mirrors the TS interfaces in SPEC-STORY.md)
// ---------------------------------------------------------------------------

/// Easing of the segment STARTING at a keyframe (spec). Default
/// is `linear` (an absent `ease` field means linear).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Ease {
    #[default]
    Linear,
    Smooth,
}

impl Ease {
    /// Apply the easing to raw segment progress `u` in `[0, 1]`:
    /// linear is the identity; smooth is the smoothstep
    /// polynomial `u*u*(3 - 2u)` (spec formula, verbatim).
    fn apply(self, u: f64) -> f64 {
        match self {
            Ease::Linear => u,
            Ease::Smooth => u * u * (3.0 - 2.0 * u),
        }
    }
}

/// Deserialize a THREE-STATE optional field (Batch 26,
/// SPEC-HELD): the field may be ABSENT (no change — the outer
/// `None`, supplied by `#[serde(default)]` when the key is
/// missing entirely), present as JSON `null` (an explicit
/// value — `Some(None)`), or present as a value (`Some(Some)`).
/// Plain `Option<Option<T>>` deserialization collapses the
/// first two states (serde reads a JSON `null` as the outer
/// `None`), so a present field is routed through this helper:
/// the inner `Option` consumes the authored value-or-null and
/// the result is wrapped in `Some`, keeping all three states
/// distinct through a round-trip.
fn de_present_or_null<'de, D>(deserializer: D) -> Result<Option<Option<String>>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    Ok(Some(Option::deserialize(deserializer)?))
}

/// One keyframe (spec). Every field but `t` is optional; an absent
/// field inherits the member's resolved value at this key by
/// carry-forward (see RESOLUTION in the header). `ease` names the
/// easing of the segment STARTING at this key. `face` (Batch 18)
/// is the exception in kind, not in mechanics: it also carries
/// forward, but as a STEP — the value holds whole from its key
/// until the next face key, never interpolated.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Keyframe {
    /// Seconds, `0..=duration` (a contract concern; the model
    /// stays permissive and resolution/sampling stay total).
    /// f64 — see NUMERICS in the header.
    pub t: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pose: Option<PoseRefOwned>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub x: Option<f64>,
    /// Vertical offset of the member's ground point, in stage
    /// pixels (Batch 19, SPEC-POSES-PLUS): negative lifts the
    /// member UP off the ground line, positive sinks it below.
    /// Absent = 0 — `yOff` does NOT carry forward (a key without
    /// it contributes 0, so an airborne member returns to the
    /// ground at its next key unless that key authors its own).
    /// `#[serde(default)]` + `skip_serializing_if`: pre-Batch-19
    /// stories deserialize with `None` AND serialize back
    /// WITHOUT the field; an authored 0 (the DSL `jump` sugar's
    /// launch/landing keys) serializes as present.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub y_off: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scale: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub facing: Option<Facing>,
    /// The member's full face from this key on (Batch 18,
    /// SPEC-EXPRESSIONS): a STEP value like `facing`, never
    /// interpolated. Absent = no change — resolution carries the
    /// previously active face forward (the scene character's own
    /// head face before the first face key). `#[serde(default)]`
    /// + `skip_serializing_if`: pre-Batch-18 stories deserialize
    /// with `None` AND serialize back WITHOUT the field.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub face: Option<FaceSpec>,
    /// Blend duration in seconds for THIS key's `face` (Batch
    /// 30, SPEC-TRANSITIONS §1): when present (`> 0`), the
    /// sampled face inside `[t, t + face_blend)` blends from the
    /// previously resolved face to this key's face (numeric
    /// fields lerp linearly; style ids switch at `u = 0.5`) —
    /// see FACE BLENDS in the header and [`blend_faces`].
    /// Meaningful only on a key that carries a `face`; the DSL
    /// compiler only ever writes it there. Absent = the
    /// Batch-18 step law. `#[serde(default)]` +
    /// `skip_serializing_if`: pre-Batch-30 stories deserialize
    /// with `None` AND serialize back WITHOUT the field.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub face_blend: Option<f64>,
    /// What the member holds in its right hand from this key on
    /// (Batch 26, SPEC-HELD): a STEP value like `face`, never
    /// interpolated. THREE-STATE, mirroring the TS
    /// `hold?: string | null`:
    ///   * outer `None` — the key does not mention hold (no
    ///     change; resolution carries the previously active
    ///     hold forward, and before the first hold key the
    ///     member holds nothing);
    ///   * `Some(Some(kind))` — holding the prop kind `kind`
    ///     (one of the eighteen canonical prop kind ids, checked
    ///     by [`validate_holds`]);
    ///   * `Some(None)` — explicitly empty-handed (the DSL
    ///     `hold none` statement; serializes as `"hold": null`).
    /// `#[serde(default)]` + `skip_serializing_if` keep an
    /// absent field absent through a round-trip (pre-Batch-26
    /// stories serialize byte-identically), while
    /// [`de_present_or_null`] keeps an authored `null` distinct
    /// from that absence on the way in.
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "de_present_or_null"
    )]
    pub hold: Option<Option<String>>,
    /// Whether the held prop's own local geometry is mirrored
    /// in the hand from this key on (Batch 31,
    /// SPEC-REFINEMENTS §2): a companion STEP field to
    /// [`Keyframe::hold`]. A key carrying `hold` sets the flip
    /// state with the hold — this field when present, `false`
    /// when the key carries a kind without it, and `false`
    /// unconditionally beside a `null` hold; a key carrying
    /// `holdFlip` WITHOUT `hold` updates the flip state on its
    /// own (see [`active_hold_flip_at`]). The DSL's `hold`
    /// statements always write it beside `hold` (plain
    /// `hold <kind>` → `false`, `hold <kind> flip` → `true`,
    /// `hold none` → `false`, clearing both). A plain
    /// `Option<bool>` suffices — unlike `hold` there is no
    /// authored-null state to keep distinct from absence,
    /// since the value itself is boolean. `#[serde(default)]`
    /// + `skip_serializing_if`: pre-Batch-31 stories
    /// deserialize with `None` AND serialize back WITHOUT the
    /// field.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hold_flip: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ease: Option<Ease>,
}

/// One member's keyframe track (spec). Keys are sorted by `t`
/// with the first key at `t = 0` (authoring contract, enforced by
/// the TS validator; sampling trusts the authored order).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemberTrack {
    /// Must exist in `scene.cast` (unknown ids are ignored by the
    /// sampler and flagged by the validator).
    pub member_id: String,
    pub keys: Vec<Keyframe>,
}

/// One line of dialogue (SPEC-DIALOGUE): `member_id` speaks
/// `text` from `start` seconds for `duration` seconds. The line
/// is ACTIVE on the half-open window `[start, start + duration)`.
/// `start` / `duration` are f64 for the same reason keyframe `t`
/// and `x` are (see NUMERICS in the header): they are authored
/// times on the DSL's canonical-compilation surface.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DialogueLine {
    /// Must exist in `scene.cast` (checked by [`validate_dialogue`]).
    pub member_id: String,
    /// The spoken text; non-empty after trimming (validation).
    pub text: String,
    /// Seconds from the story start, `>= 0`.
    pub start: f64,
    /// Seconds the line stays active, `> 0`.
    pub duration: f64,
}

/// One camera keyframe (SPEC-CAMERA): at time `t` the camera
/// frame's CENTRE sits at stage coordinates `(x, y)` with zoom
/// factor `zoom` (frame size `(1080 / zoom) x (1920 / zoom)`).
/// `ease` names the easing of the segment STARTING at this key
/// (absent = linear), exactly as on a member [`Keyframe`]. All
/// numeric fields are f64, like keyframe `t` / `x`: authored
/// camera values sit on the DSL's canonical-compilation surface
/// (see NUMERICS in the header).
///
/// Batch 24 (SPEC-CAMERA-FOLLOW): a key may instead FOLLOW a
/// cast member — see the `follow` field. The field is OPTIONAL
/// exactly like `ease`: absent stays absent through a serde
/// round-trip, so every pre-Batch-24 story serializes
/// byte-identically.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CameraKey {
    /// Seconds, `0..=duration` (checked by [`validate_camera`]).
    pub t: f64,
    /// Frame centre, stage x (finite; clamped at sample time).
    /// NOMINAL on a follow key (see `follow`): sampling ignores
    /// it while follow is active.
    pub x: f64,
    /// Frame centre, stage y (finite; clamped at sample time).
    /// NOMINAL on a follow key (see `follow`): sampling ignores
    /// it while follow is active.
    pub y: f64,
    /// Zoom factor, `0.5..=4` (checked by [`validate_camera`]).
    /// Always explicit on a follow key (the compiler resolves
    /// the tracked zoom when the statement omits it).
    pub zoom: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ease: Option<Ease>,
    /// The cast member this key's camera follows (Batch 24,
    /// SPEC-CAMERA-FOLLOW): while this key is the segment's
    /// endpoint being evaluated, the centre is the live target
    /// `(memberX(t), activeSceneGroundY - 400)` instead of the
    /// nominal `(x, y)` — see CAMERA FOLLOW in the header and
    /// [`sample_camera`].
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub follow: Option<String>,
    /// Camera cut (Batch 30, SPEC-TRANSITIONS): when `true`,
    /// the segment ENDING at this key does not glide — sampling
    /// holds the STARTING key's resolved centre/zoom for the
    /// whole segment and this key's state applies exactly at
    /// its `t` (a step, like a scene cut). Authored only via
    /// the DSL `camera cut to ...` statement. Absent = the
    /// segment into this key lerps as usual. A cut on the
    /// FIRST key is meaningless but harmless (no segment ends
    /// at it). Serialized ONLY when true (the TS model's law),
    /// via [`cut_not_true`]: a hand-authored `Some(false)`
    /// deserializes but serializes away, exactly as the TS
    /// `cut?: boolean` field omits `false`.
    #[serde(default, skip_serializing_if = "cut_not_true")]
    pub cut: Option<bool>,
}

/// Serde skip predicate for [`CameraKey::cut`]: the field is
/// serialized only when it is `Some(true)` (see the field).
fn cut_not_true(cut: &Option<bool>) -> bool {
    *cut != Some(true)
}

/// The camera state at one instant: frame centre `(x, y)` in
/// stage coordinates plus the zoom factor — the output of
/// [`sample_camera`], with the centre already clamped by the
/// sample-time clamp law (see CAMERA in the header).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct CameraState {
    pub x: f64,
    pub y: f64,
    pub zoom: f64,
}

impl DialogueLine {
    /// The first instant the line is no longer active.
    pub fn end(&self) -> f64 {
        self.start + self.duration
    }

    /// Whether the line is active at time `t` (seconds): the
    /// half-open window law, `start <= t < start + duration`.
    pub fn is_active(&self, t: f64) -> bool {
        t >= self.start && t < self.end()
    }
}

/// One scene cut (Batch 20, SPEC-SCENES): from time `t` on, the
/// story's active scene is `scene`, until the next cut. Cuts are
/// HARD by default — no transition — unless the cut carries a
/// `fade` (Batch 25, SPEC-WEATHER; see the field). The first cut
/// sits at `t = 0` and its scene equals the story's legacy
/// `scene` field (see [`StorySpec::scenes`]). `t` is f64, like
/// keyframe `t`: it is an authored time on the DSL's
/// canonical-compilation surface (see NUMERICS in the header).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SceneCut {
    /// Seconds from the story start, `0..=duration`.
    pub t: f64,
    /// The scene that becomes active at `t`.
    pub scene: SceneSpec,
    /// Fade-through-black duration in seconds, centred on the
    /// cut (Batch 25, SPEC-WEATHER): when present, the renderers
    /// overlay a black full-stage rect whose opacity follows
    /// [`fade_alpha_at`] — 0 at `t - fade/2`, 1 exactly at `t`,
    /// 0 again at `t + fade/2`. The authoring contract is
    /// `0 < fade <= 4` (the DSL compiler enforces it as a
    /// diagnostic; the model stays total — a non-positive or
    /// non-finite value simply never raises the alpha).
    /// `#[serde(default)]` + `skip_serializing_if`: pre-Batch-25
    /// stories deserialize with `None` AND serialize back
    /// WITHOUT the field, so every hard-cut story stays
    /// byte-identical.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fade: Option<f64>,
}

/// StorySpec: a scene + time (spec) — the base scene, the total
/// duration in seconds (`> 0`), at most one track per cast
/// member, the story's dialogue lines (SPEC-DIALOGUE), sorted by
/// `(start, memberId)`; empty when nobody speaks — and an
/// OPTIONAL camera track (SPEC-CAMERA); absent when the camera
/// is the static full stage.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorySpec {
    pub name: String,
    pub scene: SceneSpec,
    /// Scene cuts (Batch 20, SPEC-SCENES): present ONLY when the
    /// story has 2+ scenes — sorted by `t`, starting at `t = 0`,
    /// and the first cut's scene EQUALS `scene` above (the
    /// opening scene stays in the legacy field for back-compat).
    /// `#[serde(default)]` + `skip_serializing_if`: a
    /// single-scene story deserializes with `None` AND
    /// serializes back WITHOUT the field — absent stays absent,
    /// so every pre-Batch-20 story is byte-identical. In the
    /// canonical (sorted-key) JSON the field sorts immediately
    /// after `scene`, as SPEC-SCENES pins.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scenes: Option<Vec<SceneCut>>,
    pub duration: f64,
    pub tracks: Vec<MemberTrack>,
    /// Dialogue lines in canonical `(start, memberId)` order.
    /// `#[serde(default)]`: stories authored before Batch 13 (and
    /// v0.1/v0.2 DSL output, which sets this to `[]`) deserialize
    /// with no dialogue.
    #[serde(default)]
    pub dialogue: Vec<DialogueLine>,
    /// Camera keys in authored order (sampling sorts by `t`).
    /// `#[serde(default)]` + `skip_serializing_if`: the field is
    /// OPTIONAL in the TS model (`camera?: CameraKey[]`), so a
    /// story without a camera deserializes with `None` AND
    /// serializes back WITHOUT the field — an absent camera
    /// stays absent through a round-trip (SPEC-CAMERA). A present
    /// list (even an empty one) round-trips as present.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub camera: Option<Vec<CameraKey>>,
}

/// A member's fully resolved state at one instant: the output of
/// track sampling before it is applied over the base scene.
/// (No longer `Copy`: the EXPRESSIONS `face` field carries a
/// [`FaceSpec`], which owns strings.)
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemberState {
    pub pose: CharacterPose,
    pub x: f64,
    /// Vertical offset at the sampled time, stage pixels
    /// (Batch 19, SPEC-POSES-PLUS): the eased lerp of the
    /// segment endpoints' resolved `yOff` (0 for members with
    /// no track, and everywhere in stories that never author
    /// `yOff`). Always present — the TS `FullMemberState.yOff`
    /// mirror. [`sample_story`] applies it over the assembled
    /// member so its ground point lands at `ground_line_y +
    /// y_off`; checkers read it here.
    pub y_off: f64,
    pub scale: f64,
    pub facing: Facing,
    /// The member's active face at the sampled time
    /// (SPEC-EXPRESSIONS): the full [`FaceSpec`] of the latest
    /// keyframe at or before the sample time that carries one,
    /// as a fresh copy. ABSENT (`None`) when no key up to the
    /// sample time carries a face — the member then keeps its
    /// scene character's own head face, and its sampled scene
    /// entry is exactly as before this batch.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub face: Option<FaceSpec>,
    /// What the member holds at the sampled time (Batch 26,
    /// SPEC-HELD): the resolved value of the hold STEP track,
    /// in the same three-state encoding as [`Keyframe::hold`].
    /// ABSENT (outer `None`) when NO hold key exists at or
    /// before the sample time — the member's sampled state is
    /// then exactly as before this batch. Once any hold key is
    /// in force the field is present: `Some(Some(kind))` while
    /// holding that prop kind, `Some(None)` (serializes as
    /// `"hold": null`) once a `hold none` key has emptied the
    /// hand.
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "de_present_or_null"
    )]
    pub hold: Option<Option<String>>,
    /// Whether the member's held prop is flipped at the
    /// sampled time (Batch 31, SPEC-REFINEMENTS §2): the
    /// resolved value of the `holdFlip` STEP track, riding
    /// beside [`MemberState::hold`]. ABSENT (`None`) exactly
    /// when `hold` is absent — the same presence law, so
    /// stories whose keys never author hold sample exactly as
    /// before this batch. When present the value is always
    /// definite: the hold key that made `hold` present set the
    /// flip state with it (later flip-only keys may have
    /// updated it since).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hold_flip: Option<bool>,
}

// ---------------------------------------------------------------------------
// Resolution (carry-forward) + interpolation
// ---------------------------------------------------------------------------

/// One key resolved to a FULL state (header, RESOLUTION).
#[derive(Debug, Clone, Copy)]
struct ResolvedKey {
    t: f64,
    pose: CharacterPose,
    x: f64,
    /// The key's authored `yOff`, or 0 when it authors none —
    /// always present after resolution, NEVER carried forward
    /// (SPEC-POSES-PLUS; see RESOLUTION in the header).
    y_off: f64,
    scale: f64,
    facing: Facing,
    ease: Ease,
}

/// The scene member's authored base state: pose id-resolved
/// (REST when absent), `x`, `scale` defaulting to 1, `facing`
/// defaulting to `right`. Panics with a named error on an
/// unknown pose id (via `scene::resolve_pose`).
fn member_base_state(story_name: &str, member: &CastMember) -> MemberState {
    let pose = match &member.pose {
        None => crate::character::rest_pose(),
        Some(PoseRefOwned::Inline(inline)) => *inline,
        Some(PoseRefOwned::Id(id)) => resolve_pose(id).unwrap_or_else(|| {
            panic!("story '{story_name}': unknown pose id '{id}'")
        }),
    };
    MemberState {
        pose,
        x: member.x,
        // The scene state carries no vertical offset: a member
        // with no track (or before resolution) stands on the
        // ground line (SPEC-POSES-PLUS).
        y_off: 0.0,
        scale: member.scale.unwrap_or(1.0),
        facing: member.facing.unwrap_or_default(),
        // No face key is in force at the base state by
        // definition: the member keeps its scene character's
        // own head face (SPEC-EXPRESSIONS).
        face: None,
        // No hold key is in force at the base state either:
        // the sampled `hold` field stays ABSENT until a hold
        // key exists at or before the sample time (SPEC-HELD).
        hold: None,
        // Same for the flip companion (SPEC-REFINEMENTS §2):
        // ABSENT until a hold key is in force (it is present
        // exactly when `hold` is).
        hold_flip: None,
    }
}

/// Resolve a pose reference carried by a KEYFRAME to a full pose.
/// Panics with a named error on an unknown pose id.
fn resolve_key_pose(story_name: &str, member_id: &str, pose_ref: &PoseRefOwned) -> CharacterPose {
    match pose_ref {
        PoseRefOwned::Inline(inline) => *inline,
        PoseRefOwned::Id(id) => resolve_pose(id).unwrap_or_else(|| {
            panic!(
                "story '{story_name}': unknown pose id '{id}' in track '{member_id}'"
            )
        }),
    }
}

/// Resolve every key of `track` to a full state by carry-forward
/// from `base` (the scene member's authored state).
fn resolve_track(story_name: &str, base: MemberState, track: &MemberTrack) -> Vec<ResolvedKey> {
    let mut pose = base.pose;
    let mut x = base.x as f64;
    let mut scale = base.scale as f64;
    let mut facing = base.facing;
    track
        .keys
        .iter()
        .map(|key| {
            if let Some(pose_ref) = &key.pose {
                pose = resolve_key_pose(story_name, &track.member_id, pose_ref);
            }
            if let Some(key_x) = key.x {
                x = key_x;
            }
            if let Some(key_scale) = key.scale {
                scale = key_scale as f64;
            }
            if let Some(key_facing) = key.facing {
                facing = key_facing;
            }
            ResolvedKey {
                t: key.t,
                pose,
                x,
                // NOT carried forward and NOT seeded from the
                // base state: the key's own authored offset, or
                // 0 (SPEC-POSES-PLUS — "absent = 0").
                y_off: key.y_off.unwrap_or(0.0),
                scale,
                facing,
                // Per-key property, NOT carried forward.
                ease: key.ease.unwrap_or_default(),
            }
        })
        .collect()
}

fn lerp(a: f64, b: f64, u: f64) -> f64 {
    a + (b - a) * u
}

/// Interpolate two poses field by field with progress `u`
/// (spec: every numeric field of `CharacterPose` lerps with the
/// same eased progress; plain lerp, no angle wrapping).
pub fn lerp_pose(a: &CharacterPose, b: &CharacterPose, u: f64) -> CharacterPose {
    let u = u as f64;
    let arm = |p: &ArmPose, q: &ArmPose| ArmPose {
        shoulder_angle: lerp(p.shoulder_angle as f64, q.shoulder_angle as f64, u) as f64,
        elbow_bend: lerp(p.elbow_bend as f64, q.elbow_bend as f64, u) as f64,
    };
    let leg = |p: &LegPose, q: &LegPose| LegPose {
        hip_angle: lerp(p.hip_angle as f64, q.hip_angle as f64, u) as f64,
        knee_bend: lerp(p.knee_bend as f64, q.knee_bend as f64, u) as f64,
    };
    CharacterPose {
        arm_left: arm(&a.arm_left, &b.arm_left),
        arm_right: arm(&a.arm_right, &b.arm_right),
        leg_left: leg(&a.leg_left, &b.leg_left),
        leg_right: leg(&a.leg_right, &b.leg_right),
        torso_bend: lerp(a.torso_bend as f64, b.torso_bend as f64, u) as f64,
        torso_lean: lerp(a.torso_lean as f64, b.torso_lean as f64, u) as f64,
    }
}

/// Sample a resolved track at time `t` (already clamped by the
/// caller). Before the first key — impossible under the contract
/// (first key at 0, `t >= 0`) — the first key holds; after the
/// last key, the last key holds.
fn sample_resolved(keys: &[ResolvedKey], t: f64) -> MemberState {
    debug_assert!(!keys.is_empty());
    let first = keys[0];
    if t <= first.t {
        return MemberState {
            pose: first.pose,
            x: first.x as f64,
            y_off: first.y_off,
            scale: first.scale as f64,
            facing: first.facing,
            // Face is not segment state: it is scanned from the
            // authored keys by `active_face_at` and attached by
            // `sample_member_state` (SPEC-EXPRESSIONS).
            face: None,
            // Hold is not segment state either: scanned by
            // `active_hold_at`, attached the same way (SPEC-HELD).
            hold: None,
            // Nor is its flip companion: scanned by
            // `active_hold_flip_at`, attached the same way
            // (SPEC-REFINEMENTS §2).
            hold_flip: None,
        };
    }
    let last = keys[keys.len() - 1];
    if t >= last.t {
        return MemberState {
            pose: last.pose,
            x: last.x as f64,
            y_off: last.y_off,
            scale: last.scale as f64,
            facing: last.facing,
            face: None,
            hold: None,
            hold_flip: None,
        };
    }
    // The segment starting at the LAST key whose time is <= t.
    let i = keys
        .iter()
        .rposition(|k| k.t <= t)
        .unwrap_or(0)
        .min(keys.len() - 2);
    let (a, b) = (keys[i], keys[i + 1]);
    let span = b.t - a.t;
    let u = if span > 0.0 { (t - a.t) / span } else { 0.0 };
    let eased = a.ease.apply(u);
    MemberState {
        pose: lerp_pose(&a.pose, &b.pose, eased as f64),
        x: lerp(a.x, b.x, eased) as f64,
        // yOff lerps with the same eased progress as x, between
        // the endpoints' RESOLVED offsets (authored or 0).
        y_off: lerp(a.y_off, b.y_off, eased),
        scale: lerp(a.scale, b.scale, eased) as f64,
        // STEP function: the starting key's facing holds.
        facing: a.facing,
        face: None,
        hold: None,
        hold_flip: None,
    }
}

/// Blend two resolved faces with progress `u` (Batch 30,
/// SPEC-TRANSITIONS §1): EVERY numeric field of the
/// [`FaceSpec`] lerps linearly (`a + (b - a) * u`) — the field
/// list is the whole resolved face:
///   * eyes:  `openness`, `gaze_x`, `gaze_y`, `spacing`, `y`;
///   * mouth: `openness`, `width`, `y`;
///   * brows: `raise`, `y`.
/// The three style-id fields (`eyes.style`, `mouth.style`,
/// `brows.style`) do NOT lerp: they take the SOURCE face's ids
/// while `u < 0.5` and the TARGET's from `u = 0.5`. The result
/// is a fresh face; neither input is mutated.
pub fn blend_faces(source: &FaceSpec, target: &FaceSpec, u: f64) -> FaceSpec {
    let style_side = if u < 0.5 { source } else { target };
    FaceSpec {
        eyes: crate::head::EyesSpec {
            style: style_side.eyes.style.clone(),
            openness: lerp(source.eyes.openness, target.eyes.openness, u),
            gaze_x: lerp(source.eyes.gaze_x, target.eyes.gaze_x, u),
            gaze_y: lerp(source.eyes.gaze_y, target.eyes.gaze_y, u),
            spacing: lerp(source.eyes.spacing, target.eyes.spacing, u),
            y: lerp(source.eyes.y, target.eyes.y, u),
        },
        mouth: crate::head::MouthSpec {
            style: style_side.mouth.style.clone(),
            openness: lerp(source.mouth.openness, target.mouth.openness, u),
            width: lerp(source.mouth.width, target.mouth.width, u),
            y: lerp(source.mouth.y, target.mouth.y, u),
        },
        brows: crate::head::BrowsSpec {
            style: style_side.brows.style.clone(),
            raise: lerp(source.brows.raise, target.brows.raise, u),
            y: lerp(source.brows.y, target.brows.y, u),
        },
    }
}

/// The active face on one member's track at time `t`
/// (SPEC-EXPRESSIONS + SPEC-TRANSITIONS §1): the face carried
/// by the LATEST keyframe with `t_key <= t` that carries one,
/// or `None` when no key up to `t` carries a face — the scene
/// character's own head face then holds. Without `faceBlend`
/// the face is a STEP: it changes exactly at a face key's `t`
/// and is independent of the pose / x segments (a face key may
/// sit mid-segment). When the governing key carries a
/// `faceBlend` and `t` is inside its blend window, the result
/// is [`blend_faces`] of the PREVIOUS face key's face into the
/// governing key's face (see [`blended_face_at`]). Keys are
/// consumed in authored order (the data model requires them
/// sorted by `t`), so the last match wins, including between
/// keys sharing a `t`. `t` is taken as given —
/// [`sample_member_state`] passes the CLAMPED sample time. The
/// returned face is a fresh copy; the authored story is never
/// mutated or aliased.
///
/// NOTE: this entry point does not know the scene character's
/// own head face, so a blend on the FIRST face key — whose
/// source IS that own face — cannot blend here and falls back
/// to the key's face whole. [`sample_member_state`] routes
/// through [`blended_face_at`] with the member's own face
/// whenever a track carries a blend, so the sampled pipeline
/// always blends per spec; this function stays exact for every
/// non-blend track and for blends from a prior face key.
pub fn active_face_at(track: &MemberTrack, t: f64) -> Option<FaceSpec> {
    blended_face_at(track, t, None)
}

/// [`active_face_at`] with the member's own head face supplied
/// as `base_face`: the blend source for a FIRST face key that
/// carries a `faceBlend` (SPEC-TRANSITIONS §1 — a blend on the
/// first face key blends from the character's own face). The
/// scan tracks, in authored order among keys with `t_key <= t`,
/// the governing (latest) face key and the face key before it;
/// inside the governing key's window `[key.t, key.t + b)` the
/// result is `blend_faces(previous_or_base, governing, u)` with
/// `u = (t - key.t) / b`, and at/after the window it is the
/// governing face whole. A non-positive blend is not a blend
/// at all (the step law applies; `NaN > 0` is false, so a NaN
/// blend steps too) — the DSL only ever authors `b > 0`, and
/// the sampler stays total. The condition is exactly the TS
/// `blend > 0 && t < key.t + blend`, no extra finiteness guard,
/// so the two samplers agree on every input.
pub fn blended_face_at(
    track: &MemberTrack,
    t: f64,
    base_face: Option<&FaceSpec>,
) -> Option<FaceSpec> {
    // (face, face_blend, key_t) of the latest face key at or
    // before `t`, and the face of the face key before it.
    let mut previous: Option<&FaceSpec> = None;
    let mut governing: Option<(&FaceSpec, Option<f64>, f64)> = None;
    for key in &track.keys {
        if key.t <= t {
            if let Some(face) = &key.face {
                if let Some((prev_face, _, _)) = governing {
                    previous = Some(prev_face);
                }
                governing = Some((face, key.face_blend, key.t));
            }
        }
    }
    let (target, blend, key_t) = governing?;
    if let Some(b) = blend {
        if b > 0.0 && t < key_t + b {
            let source = previous.or(base_face);
            if let Some(source) = source {
                let u = (t - key_t) / b;
                return Some(blend_faces(source, target, u));
            }
        }
    }
    Some(target.clone())
}

/// The active hold on one member's track at time `t`
/// (Batch 26, SPEC-HELD): the value carried by the LATEST
/// keyframe with `t_key <= t` that MENTIONS hold, in the
/// three-state encoding of [`Keyframe::hold`] — `Some(Some(kind))`
/// while that kind is held, `Some(None)` after a `hold none`
/// key — or outer `None` when NO key up to `t` mentions hold at
/// all (the sampled member then carries no `hold` field, so
/// stories without hold keys sample exactly as before this
/// batch). Hold is a STEP: it changes exactly at a hold key's
/// `t`, never blends, and is independent of the pose / x
/// segments (a hold key may sit mid-segment). Keys are consumed
/// in authored order (the data model requires them sorted by
/// `t`), so the last mention wins, including between keys
/// sharing a `t`. `t` is taken as given —
/// [`sample_member_state`] passes the CLAMPED sample time.
pub fn active_hold_at(track: &MemberTrack, t: f64) -> Option<Option<String>> {
    let mut active: Option<Option<String>> = None;
    for key in &track.keys {
        if key.t <= t {
            if let Some(hold) = &key.hold {
                active = Some(hold.clone());
            }
        }
    }
    active
}

/// The active hold flip on one member's track at time `t`
/// (Batch 31, SPEC-REFINEMENTS §2): the flip state resolved
/// beside [`active_hold_at`]'s hold, key for key — every key
/// at or before `t` that authors `hold` (re)sets the state
/// WITH the hold (its own `holdFlip` when it carries one,
/// `false` when it carries a kind without one, `false`
/// unconditionally when the hold is `null`), and a key
/// authoring `holdFlip` without `hold` updates the state
/// alone. The result is `Some(flip)` EXACTLY when the hold
/// scan finds a hold key at or before `t` (the shared
/// presence law: the sampled member carries `holdFlip`
/// exactly when it carries `hold`), else `None` — so stories
/// without hold keys sample exactly as before this batch.
/// Flip is a STEP: it changes exactly at an authoring key's
/// `t` and never blends. Keys are consumed in authored order,
/// so the last authoring key wins, including between keys
/// sharing a `t`. `t` is taken as given —
/// [`sample_member_state`] passes the CLAMPED sample time.
/// This mirrors the TS `resolveTrack` flip state in
/// story/interpolate.ts operation for operation.
pub fn active_hold_flip_at(track: &MemberTrack, t: f64) -> Option<bool> {
    let mut seen_hold = false;
    let mut flip = false;
    for key in &track.keys {
        if key.t <= t {
            if let Some(hold) = &key.hold {
                seen_hold = true;
                flip = match hold {
                    None => false,
                    Some(_) => key.hold_flip.unwrap_or(false),
                };
            } else if let Some(f) = key.hold_flip {
                flip = f;
            }
        }
    }
    if seen_hold {
        Some(flip)
    } else {
        None
    }
}

/// Resolve a cast member's character reference to a full spec
/// (preset id via `scene::resolve_preset`, inline cloned) —
/// the same resolution `scene::assemble_scene` performs per
/// member, with the same panic on an unknown preset id. Used
/// by [`sample_story`] to land an active face on a copy of the
/// member's spec (SPEC-EXPRESSIONS).
fn resolve_member_character(scene_name: &str, member: &CastMember) -> CharacterSpec {
    match &member.character {
        CharacterRef::Preset(id) => resolve_preset(id).unwrap_or_else(|| {
            panic!("scene '{scene_name}': unknown character preset id '{id}'")
        }),
        CharacterRef::Inline(inline) => (**inline).clone(),
    }
}

/// The story's scene cuts as a slice: the authored list when
/// `scenes` is present, empty otherwise (a single-scene story
/// has no cuts — its `scene` is active throughout).
pub fn scene_cuts(story: &StorySpec) -> &[SceneCut] {
    story.scenes.as_deref().unwrap_or(&[])
}

/// The ACTIVE scene of `story` at time `t` (Batch 20,
/// SPEC-SCENES): the scene of the LAST cut with `cut.t <= t`,
/// scanning the cuts in authored order (the data model requires
/// them sorted by `t`, so the last match is the latest cut).
/// `t` is clamped into `[0, duration]` exactly as for track
/// sampling. A story with no cuts — and, defensively, a time
/// before the first cut of a malformed list — yields the legacy
/// `scene` field, which for a well-formed multi-scene story IS
/// the first cut's scene, so the two readings agree at `t = 0`.
pub fn active_scene(story: &StorySpec, t: f64) -> &SceneSpec {
    let t = clamp_t(story, t);
    let mut active: Option<&SceneSpec> = None;
    for cut in scene_cuts(story) {
        if cut.t <= t {
            active = Some(&cut.scene);
        }
    }
    active.unwrap_or(&story.scene)
}

/// The NAME of the active scene at time `t` (see
/// [`active_scene`]): custom scenes carry their authored name,
/// example scenes their example id — both are the scene's
/// `SceneSpec.name`. This is the value the story checker's
/// `scene` check kind compares against, and the same name the
/// sampled rig carries in its `name` field.
pub fn active_scene_name(story: &StorySpec, t: f64) -> &str {
    &active_scene(story, t).name
}

/// The fade-overlay opacity of `story` at time `t` (Batch 25,
/// SPEC-WEATHER): for each scene cut carrying a `fade` of `f`
/// seconds, the cut contributes `1 - |t - cut.t| / (f / 2)` when
/// `|t - cut.t| < f / 2` and 0 otherwise — a triangle peaking at
/// exactly 1 on the cut instant, centred on it. The story's
/// alpha is the MAX over its cuts (overlapping fades never add
/// past black). A story with no cuts, or no fade on any cut, is
/// 0 at every `t` (the hard-cut regression law). `t` is clamped
/// into `[0, duration]` exactly as for track sampling. The
/// renderers paint a black full-stage rect at this opacity
/// after the weather group and before the caption; the function
/// is total — a non-positive or non-finite `fade` contributes 0,
/// because `|t - cut.t| < f / 2` is then never true.
pub fn fade_alpha_at(story: &StorySpec, t: f64) -> f64 {
    let t = clamp_t(story, t);
    let mut alpha = 0.0f64;
    for cut in scene_cuts(story) {
        if let Some(fade) = cut.fade {
            let half = fade / 2.0;
            let d = (t - cut.t).abs();
            if d < half {
                alpha = alpha.max(1.0 - d / half);
            }
        }
    }
    alpha
}

/// Sample one cast member's state at time `t` (clamped into
/// `[0, duration]`): its track state when it has a non-empty
/// track, else its authored scene state. Returns `None` when no
/// cast member carries `member_id` IN THE ACTIVE SCENE at `t`
/// (Batch 20: a member who exists only in another scene is not
/// sampled into this frame — their global track still resolves
/// when a later cut brings their scene back).
pub fn sample_member_state(story: &StorySpec, member_id: &str, t: f64) -> Option<MemberState> {
    let member = active_scene(story, t).cast.iter().find(|m| m.id == member_id)?;
    let base = member_base_state(&story.name, member);
    let t = clamp_t(story, t) as f64;
    match story.tracks.iter().find(|tr| tr.member_id == member_id) {
        Some(track) if !track.keys.is_empty() => {
            let mut state = sample_resolved(&resolve_track(&story.name, base, track), t);
            // The face track rides on the segment state: scanned
            // from the authored keys at the same clamped `t`
            // (SPEC-EXPRESSIONS). When the track carries a
            // `faceBlend` anywhere, the scan goes through
            // `blended_face_at` with the member's OWN head face
            // (resolved from the ACTIVE scene's cast entry — the
            // member this frame draws) as the blend source for a
            // first face key (Batch 30, SPEC-TRANSITIONS §1);
            // tracks without a blend take the plain step scan
            // and never pay for the character resolution.
            state.face = if track
                .keys
                .iter()
                .any(|k| k.face.is_some() && k.face_blend.is_some())
            {
                let scene = active_scene(story, t);
                let own_face = resolve_member_character(&scene.name, member).head.face;
                blended_face_at(track, t, Some(&own_face))
            } else {
                active_face_at(track, t)
            };
            // The hold step track rides the same way (Batch 26,
            // SPEC-HELD): present on the sampled state only
            // once a hold key is in force at `t`.
            state.hold = active_hold_at(track, t);
            // Its flip companion rides beside it (Batch 31,
            // SPEC-REFINEMENTS §2): present exactly when the
            // hold is, with the state the hold keys set.
            state.hold_flip = active_hold_flip_at(track, t);
            Some(state)
        }
        _ => Some(base),
    }
}

fn clamp_t(story: &StorySpec, t: f64) -> f64 {
    if t.is_nan() {
        0.0
    } else {
        t.clamp(0.0, story.duration.max(0.0))
    }
}

/// Segment diagnostics for one member at one instant (PARITY-STORY
/// section 3.6 — the ease gate: the fixtured smooth samples sit at
/// u = 0.5, where the curves coincide in value, so the ease a
/// sampler APPLIED is compared as data). Mirrors the TS dumper's
/// segment report exactly:
///
///   * `t <= first key`: the degenerate segment
///     `{from = to = first.t, u = 0, eased_u = 0, ease = first.ease}`;
///   * `t >= last key`: the LAST segment, at `u = 1`
///     (`eased_u = ease.apply(1)`);
///   * otherwise: the segment starting at the last key at or
///     before `t`, with `u` the raw progress and `eased_u` the
///     starting key's ease applied to it.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SegmentInfo {
    pub from_key_t: f64,
    pub to_key_t: f64,
    pub u: f64,
    pub eased_u: f64,
    pub ease: Ease,
}

/// The segment a member's track is sampled from at time `t`
/// (clamped into `[0, duration]`), or `None` when the member does
/// not exist or has no (non-empty) track. See [`SegmentInfo`] for
/// the reporting convention.
pub fn sample_segment(story: &StorySpec, member_id: &str, t: f64) -> Option<SegmentInfo> {
    let member = active_scene(story, t).cast.iter().find(|m| m.id == member_id)?;
    let track = story.tracks.iter().find(|tr| tr.member_id == member_id)?;
    if track.keys.is_empty() {
        return None;
    }
    let base = member_base_state(&story.name, member);
    let keys = resolve_track(&story.name, base, track);
    let t = clamp_t(story, t) as f64;

    let first = keys[0];
    if t <= first.t {
        return Some(SegmentInfo {
            from_key_t: first.t,
            to_key_t: first.t,
            u: 0.0,
            eased_u: 0.0,
            ease: first.ease,
        });
    }
    let last = keys[keys.len() - 1];
    if t >= last.t {
        if keys.len() < 2 {
            return Some(SegmentInfo {
                from_key_t: first.t,
                to_key_t: first.t,
                u: 0.0,
                eased_u: 0.0,
                ease: first.ease,
            });
        }
        let a = keys[keys.len() - 2];
        return Some(SegmentInfo {
            from_key_t: a.t,
            to_key_t: last.t,
            u: 1.0,
            eased_u: a.ease.apply(1.0),
            ease: a.ease,
        });
    }
    let i = keys
        .iter()
        .rposition(|k| k.t <= t)
        .unwrap_or(0)
        .min(keys.len() - 2);
    let (a, b) = (keys[i], keys[i + 1]);
    let span = b.t - a.t;
    let u = if span > 0.0 { (t - a.t) / span } else { 0.0 };
    Some(SegmentInfo {
        from_key_t: a.t,
        to_key_t: b.t,
        u,
        eased_u: a.ease.apply(u),
        ease: a.ease,
    })
}

// ---------------------------------------------------------------------------
// Walk helper (canonical formula — see the header)
// ---------------------------------------------------------------------------

/// The canonical walk pose at `phase` cycles (any real number;
/// `p = phase mod 1` in the mathematical sense, via
/// `rem_euclid`, so negative phases wrap like positive ones).
pub fn walk_pose(phase: f64) -> CharacterPose {
    let p = (phase as f64).rem_euclid(1.0);
    let s = (TAU * p).sin();
    CharacterPose {
        arm_left: ArmPose {
            shoulder_angle: (10.0 - 12.0 * s) as f64,
            elbow_bend: 8.0,
        },
        arm_right: ArmPose {
            shoulder_angle: (10.0 + 12.0 * s) as f64,
            elbow_bend: 8.0,
        },
        leg_left: LegPose {
            hip_angle: (20.0 * s) as f64,
            knee_bend: (30.0 * (-s).max(0.0)) as f64,
        },
        leg_right: LegPose {
            hip_angle: (-20.0 * s) as f64,
            knee_bend: (30.0 * s.max(0.0)) as f64,
        },
        torso_bend: 0.04,
        torso_lean: 0.0,
    }
}

/// Parameters for [`generate_walk_keys`] (mirrors the TS
/// helper's options object).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WalkKeyParams {
    pub from_x: f64,
    pub to_x: f64,
    pub start_t: f64,
    pub duration: f64,
    /// Whole walk cycles across `duration` (fractional values
    /// round to the nearest quarter-cycle boundary count).
    pub cycles: f64,
    /// Optional facing for the walk: when present, EVERY generated
    /// key carries it (ruling 3); when absent, no key does.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub facing: Option<Facing>,
}

/// Generate a walk track for `member_id`: keys at each
/// quarter-cycle boundary (`cycles * 4 + 1` keys — 5 per cycle,
/// boundaries shared), each with `pose = walk_pose(phase)`, `x`
/// lerped across the whole walk from `from_x` to `to_x`, and
/// `ease = linear`. Scale is left unset so sampling resolution
/// carries the member's authored value; facing is set on every
/// key when the params carry one, and on no key otherwise.
pub fn generate_walk_keys(member_id: &str, params: WalkKeyParams) -> MemberTrack {
    let quarters = (params.cycles as f64 * 4.0).round().max(0.0) as usize;
    let mut keys = Vec::with_capacity(quarters + 1);
    for i in 0..=quarters {
        let fraction = if quarters == 0 {
            0.0
        } else {
            i as f64 / quarters as f64
        };
        let phase = i as f64 / 4.0;
        keys.push(Keyframe {
            t: params.start_t as f64 + params.duration as f64 * fraction,
            pose: Some(PoseRefOwned::Inline(walk_pose(phase as f64))),
            x: Some(lerp(params.from_x as f64, params.to_x as f64, fraction)),
            y_off: None,
            scale: None,
            facing: params.facing,
            face: None,
            face_blend: None,
            hold: None,
            hold_flip: None,
            ease: Some(Ease::Linear),
        });
    }
    MemberTrack {
        member_id: member_id.to_string(),
        keys,
    }
}

// ---------------------------------------------------------------------------
// Sampling (canonical — see the header)
// ---------------------------------------------------------------------------

/// Sample the story at time `t` and return the stage-space scene
/// rig for that instant.
///
/// `t` is clamped into `[0, duration]`; each tracked member's
/// sampled state (pose / x / scale / facing) overrides its base
/// scene entry on a CLONE of the scene, and the modified scene is
/// assembled by `scene::assemble_scene`. The story is never
/// mutated. Panics with a named error on an unknown pose id
/// (member or keyframe) or character preset id (via the scene
/// module's resolution).
/// Shift one placed member vertically by `dy` stage pixels
/// (Batch 19, SPEC-POSES-PLUS): every placed outline point,
/// every joint, and the bbox move by exactly `dy`, and the
/// member's placed `ground_y` — where its ground point landed —
/// moves with them. Scene placement is a pure y-translation
/// (`ty = ground_line_y - s * rig.ground_y`, see scene.rs), so
/// this post-assembly shift is exactly `ty += dy`: the ground
/// point lands at `ground_line_y + dy`. Only called with a
/// non-zero sampled `y_off`; a zero offset leaves the rig
/// untouched, so pre-Batch-19 stories sample byte-identically.
fn shift_placed_member_y(member: &mut PlacedMember, dy: f64) {
    fn shift_outline(outline: &mut [crate::character::Point], dy: f64) {
        for p in outline.iter_mut() {
            p.y += dy;
        }
    }
    fn shift_opt_outline(outline: &mut Option<Vec<crate::character::Point>>, dy: f64) {
        if let Some(points) = outline.as_mut() {
            shift_outline(points, dy);
        }
    }
    let o = &mut member.outlines;
    shift_outline(&mut o.torso, dy);
    shift_outline(&mut o.head, dy);
    shift_outline(&mut o.arm_left, dy);
    shift_outline(&mut o.arm_right, dy);
    shift_outline(&mut o.hand_left, dy);
    shift_outline(&mut o.hand_right, dy);
    shift_outline(&mut o.leg_left, dy);
    shift_outline(&mut o.leg_right, dy);
    shift_opt_outline(&mut o.foot_left, dy);
    shift_opt_outline(&mut o.foot_right, dy);
    let j = &mut member.joints;
    for p in [
        &mut j.neck,
        &mut j.shoulder_l,
        &mut j.shoulder_r,
        &mut j.elbow_l,
        &mut j.elbow_r,
        &mut j.wrist_l,
        &mut j.wrist_r,
        &mut j.hand_anchor_l,
        &mut j.hand_anchor_r,
        &mut j.hip_l,
        &mut j.hip_r,
        &mut j.knee_l,
        &mut j.knee_r,
        &mut j.ankle_l,
        &mut j.ankle_r,
        &mut j.foot_anchor_l,
        &mut j.foot_anchor_r,
    ] {
        p.y += dy;
    }
    member.bbox.min.y += dy;
    member.bbox.max.y += dy;
    member.ground_y += dy;
}

pub fn sample_story(story: &StorySpec, t: f64) -> SceneRig {
    let t = clamp_t(story, t);
    // Batch 20 (SPEC-SCENES): the frame assembles the ACTIVE
    // scene at `t` — the last cut at or before `t` — not always
    // the legacy `scene` field (they are the same scene whenever
    // the story has no cuts, and at any `t` before the first
    // authored cut, so single-scene stories are byte-identical).
    // Only the active scene's cast is drawn; member tracks stay
    // global and absolute-time.
    let mut scene: SceneSpec = active_scene(story, t).clone();
    // Sampled vertical offsets of tracked members (Batch 19),
    // applied over the assembled rig below — placement itself
    // lives in the scene module and knows nothing of stories.
    let mut y_offs: Vec<(String, f64)> = Vec::new();
    for member in scene.cast.iter_mut() {
        if let Some(state) = sample_member_state(story, &member.id, t) {
            // Only tracked members override; untracked members
            // hold their authored scene state verbatim.
            if story.tracks.iter().any(|tr| tr.member_id == member.id) {
                if state.y_off != 0.0 {
                    y_offs.push((member.id.clone(), state.y_off));
                }
                member.pose = Some(PoseRefOwned::Inline(state.pose));
                member.x = state.x;
                member.scale = Some(state.scale);
                member.facing = Some(state.facing);
                // SPEC-EXPRESSIONS: an active face replaces the
                // member's character with a copy of its resolved
                // spec whose head face is the active face, so
                // the face lands in the assembled frame exactly
                // where the render list / SVG / players read it.
                // No active face: the authored character
                // reference stands untouched.
                if let Some(face) = &state.face {
                    let mut character =
                        resolve_member_character(&scene.name, member);
                    character.head.face = face.clone();
                    member.character = CharacterRef::Inline(Box::new(character));
                }
            }
        }
    }
    let mut rig = assemble_scene(&scene);
    // SPEC-POSES-PLUS: land each airborne member's ground point
    // at ground_line_y + y_off (see shift_placed_member_y).
    for (member_id, y_off) in &y_offs {
        if let Some(placed) = rig.members.iter_mut().find(|m| &m.id == member_id) {
            shift_placed_member_y(placed, *y_off);
        }
    }
    rig
}

// ---------------------------------------------------------------------------
// Dialogue (Batch 13, SPEC-DIALOGUE — see the header)
// ---------------------------------------------------------------------------

/// Validate a story's dialogue against the SPEC-DIALOGUE rules,
/// mirroring the TS `validateStory` dialogue checks. Returns one
/// human-readable message per problem found (empty = valid); it
/// NEVER panics, whatever shape the lines are in.
///
/// Rules, per line (index `i` in `story.dialogue`):
///   * `member_id` names a member of `scene.cast`;
///   * `text` is non-empty after trimming;
///   * `duration` is finite and `> 0`;
///   * `start` is finite and `>= 0`;
///   * `start + duration <= story.duration + 1e-9`;
/// and across lines: two lines of the SAME member never overlap
/// (active windows are half-open, so a line starting exactly when
/// the same member's previous line ends is legal). Different
/// members may overlap freely.
pub fn validate_dialogue(story: &StorySpec) -> Vec<String> {
    let mut issues: Vec<String> = Vec::new();
    // Dialogue is GLOBAL (SPEC-SCENES): a line's member must
    // exist in SOME scene of the story — the opening scene's
    // cast for a single-scene story (identical behaviour to
    // before Batch 20), the union of all cuts' casts otherwise.
    let mut cast_ids: Vec<&str> = Vec::new();
    for scene in std::iter::once(&story.scene).chain(scene_cuts(story).iter().map(|c| &c.scene)) {
        for member in &scene.cast {
            if !cast_ids.contains(&member.id.as_str()) {
                cast_ids.push(member.id.as_str());
            }
        }
    }
    let story_duration = story.duration as f64;

    for (i, line) in story.dialogue.iter().enumerate() {
        let base = format!("dialogue[{i}]");
        if !cast_ids.contains(&line.member_id.as_str()) {
            issues.push(format!(
                "{base}.memberId: dialogue memberId '{}' does not match any cast member in the scene (cast: {}). A line spoken by a character who is not in the scene can never be shown.",
                line.member_id,
                if cast_ids.is_empty() {
                    "(empty)".to_string()
                } else {
                    cast_ids.join(", ")
                },
            ));
        }
        if line.text.trim().is_empty() {
            issues.push(format!(
                "{base}.text: dialogue text is empty — a say line needs something to say."
            ));
        }
        if !line.duration.is_finite() || line.duration <= 0.0 {
            issues.push(format!(
                "{base}.duration: dialogue duration must be a finite number greater than 0 (seconds), got {}.",
                line.duration,
            ));
        }
        if !line.start.is_finite() || line.start < 0.0 {
            issues.push(format!(
                "{base}.start: dialogue start must be a finite number >= 0 (seconds), got {}.",
                line.start,
            ));
        }
        if line.start.is_finite()
            && line.duration.is_finite()
            && line.end() > story_duration + 1e-9
        {
            issues.push(format!(
                "{base}: dialogue line for member '{}' ends at {}s, past the story duration {}s — the end of the line would never be sampled.",
                line.member_id,
                line.end(),
                story_duration,
            ));
        }
    }

    // Same-member overlap: half-open windows [start, end) overlap
    // iff each starts before the other ends. Lines with non-finite
    // times were already flagged above and are skipped here.
    for i in 0..story.dialogue.len() {
        for j in (i + 1)..story.dialogue.len() {
            let (a, b) = (&story.dialogue[i], &story.dialogue[j]);
            if a.member_id != b.member_id {
                continue;
            }
            if !a.start.is_finite() || !a.duration.is_finite() || !b.start.is_finite() || !b.duration.is_finite() {
                continue;
            }
            if a.start < b.end() && b.start < a.end() {
                issues.push(format!(
                    "dialogue[{i}] / dialogue[{j}]: lines for member '{}' overlap ({}..{}s and {}..{}s) — one member cannot say two things at once. Different members may overlap; the same member may not.",
                    a.member_id,
                    a.start,
                    a.end(),
                    b.start,
                    b.end(),
                ));
            }
        }
    }

    issues
}

/// The dialogue lines ACTIVE at time `t` in `story`, in story
/// order (the stored order of `story.dialogue`). `t` is clamped
/// into `[0, duration]` exactly as for track sampling, and a line
/// is active on its half-open window `[start, start + duration)`.
/// This is the dialogue half of the sample output: the players
/// pick the latest-starting of these lines for the caption bar.
pub fn active_dialogue(story: &StorySpec, t: f64) -> Vec<DialogueLine> {
    let t = clamp_t(story, t) as f64;
    story
        .dialogue
        .iter()
        .filter(|line| line.is_active(t))
        .cloned()
        .collect()
}

/// One sampled story frame: the stage-space scene rig (exactly
/// [`sample_story`]'s output) plus the dialogue lines active at
/// the same instant, in story order. This is the Rust mirror of
/// the TS sample output gaining `dialogue` (SPEC-DIALOGUE).
#[derive(Debug, Clone, PartialEq)]
pub struct SampledStory {
    pub rig: SceneRig,
    pub dialogue: Vec<DialogueLine>,
    /// The name of the ACTIVE scene at the sampled time
    /// (Batch 20, SPEC-SCENES): the same string the rig carries
    /// in its `name` field, surfaced here so checkers (the
    /// `scene` check kind) can read it without reaching through
    /// the rig. For a single-scene story it is always the one
    /// scene's name.
    pub scene_name: String,
}

/// Sample the story at time `t`, returning the scene rig AND the
/// active dialogue together. `sample_story`'s behaviour is
/// unchanged; this is the same sampling with the dialogue half
/// attached. The story is never mutated.
pub fn sample_story_with_dialogue(story: &StorySpec, t: f64) -> SampledStory {
    SampledStory {
        scene_name: active_scene_name(story, t).to_string(),
        rig: sample_story(story, t),
        dialogue: active_dialogue(story, t),
    }
}

// ---------------------------------------------------------------------------
// Camera (Batch 14, SPEC-CAMERA — see the header)
// ---------------------------------------------------------------------------

/// Stage width in stage units (the screen is the same 1080x1920).
pub const STAGE_WIDTH: f64 = 1080.0;
/// Stage height in stage units.
pub const STAGE_HEIGHT: f64 = 1920.0;
/// Stage centre x — the static camera's centre, and the centre
/// used on any axis where the frame is larger than the stage.
pub const STAGE_CENTER_X: f64 = STAGE_WIDTH / 2.0;
/// Stage centre y.
pub const STAGE_CENTER_Y: f64 = STAGE_HEIGHT / 2.0;

/// The static full-stage camera state: centre of the stage,
/// zoom 1. This is the state of a story with no camera keys.
pub const STATIC_CAMERA: CameraState = CameraState {
    x: STAGE_CENTER_X,
    y: STAGE_CENTER_Y,
    zoom: 1.0,
};

/// Clamp one centre coordinate by the SPEC-CAMERA clamp law: the
/// frame size on the axis is `stage_size / zoom`; if the frame
/// fits the stage (`frame <= stage_size`), the centre clamps
/// into `[frame/2, stage_size - frame/2]`; if the frame is
/// LARGER than the stage (`zoom < 1` on that axis), the centre
/// is the stage centre.
fn clamp_centre_axis(centre: f64, stage_size: f64, zoom: f64) -> f64 {
    let frame = stage_size / zoom;
    if frame <= stage_size {
        let half = frame / 2.0;
        centre.clamp(half, stage_size - half)
    } else {
        stage_size / 2.0
    }
}

/// Apply the sample-time centre clamp to a raw interpolated
/// state (see CAMERA in the header). The zoom itself is never
/// clamped here — range-checking zoom is validation's job.
fn clamp_camera_state(state: CameraState) -> CameraState {
    CameraState {
        x: clamp_centre_axis(state.x, STAGE_WIDTH, state.zoom),
        y: clamp_centre_axis(state.y, STAGE_HEIGHT, state.zoom),
        zoom: state.zoom,
    }
}

/// The follow target's vertical anchor (Batch 24,
/// SPEC-CAMERA-FOLLOW): a follow key's centre y is the active
/// scene's ground line minus this offset, so the followed
/// member stands 400 stage units below the frame centre.
pub const FOLLOW_TARGET_Y_OFFSET: f64 = 400.0;

/// One camera key's centre FUNCTION evaluated at `t` (Batch 24,
/// SPEC-CAMERA-FOLLOW — see CAMERA FOLLOW in the header): a
/// static key is the constant `(x, y)`; a follow key is the
/// live target `(memberX(t), activeSceneGroundY - 400)`, where
/// `memberX(t)` is the followed member's sampled `x` at `t`
/// and the ground line is the ACTIVE scene's at `t`. The key's
/// nominal `x` / `y` are ignored for a follow key — except as
/// the x fallback when the followed member cannot be sampled
/// at `t` (absent from the active scene's cast).
fn camera_key_centre(story: &StorySpec, key: &CameraKey, t: f64) -> (f64, f64) {
    match &key.follow {
        None => (key.x, key.y),
        Some(member_id) => {
            let ground_y = active_scene(story, t).ground_line_y;
            let x = sample_member_state(story, member_id, t)
                .map(|state| state.x)
                .unwrap_or(key.x);
            (x, ground_y - FOLLOW_TARGET_Y_OFFSET)
        }
    }
}

/// The camera's raw (unclamped) state at `t` (already clamped
/// into `[0, duration]`), before the centre clamp: keys sorted
/// by `t`; before the first key the first key's centre FUNCTION
/// holds; after the last key the last key's function holds;
/// between keys the segment lerps the two endpoint functions
/// — both evaluated AT `t` — with the STARTING key's ease, and
/// `zoom` lerps between the key zooms the same way. For
/// static-to-static segments this is exactly the Batch-14 law.
/// Batch 30 (SPEC-TRANSITIONS): a segment whose END key
/// carries `cut` instead holds the START key's resolved state
/// — its centre function evaluated at `t` (a follow start key
/// keeps tracking its member right up to the cut) and its
/// zoom — for the whole segment; the end key's state applies
/// from its own `t` on, which the after-last branch above and
/// the next segment already implement.
fn sample_camera_raw(story: &StorySpec, keys: &[CameraKey], t: f64) -> CameraState {
    debug_assert!(!keys.is_empty());
    let mut sorted: Vec<CameraKey> = keys.to_vec();
    sorted.sort_by(|a, b| a.t.partial_cmp(&b.t).unwrap_or(std::cmp::Ordering::Equal));

    let first = &sorted[0];
    if t <= first.t {
        let (x, y) = camera_key_centre(story, first, t);
        return CameraState {
            x,
            y,
            zoom: first.zoom,
        };
    }
    let last = &sorted[sorted.len() - 1];
    if t >= last.t {
        let (x, y) = camera_key_centre(story, last, t);
        return CameraState {
            x,
            y,
            zoom: last.zoom,
        };
    }
    // The segment starting at the LAST key whose time is <= t.
    let i = sorted
        .iter()
        .rposition(|k| k.t <= t)
        .unwrap_or(0)
        .min(sorted.len() - 2);
    let (a, b) = (&sorted[i], &sorted[i + 1]);
    // Batch 30 (SPEC-TRANSITIONS): a segment whose END key
    // carries `cut` holds the START key's resolved state for
    // the whole segment — no glide at all (the starting key's
    // ease is inert on such a segment).
    if b.cut == Some(true) {
        let (ax, ay) = camera_key_centre(story, a, t);
        return CameraState {
            x: ax,
            y: ay,
            zoom: a.zoom,
        };
    }
    let span = b.t - a.t;
    let u = if span > 0.0 { (t - a.t) / span } else { 0.0 };
    let eased = a.ease.unwrap_or_default().apply(u);
    let (ax, ay) = camera_key_centre(story, a, t);
    let (bx, by) = camera_key_centre(story, b, t);
    CameraState {
        x: lerp(ax, bx, eased),
        y: lerp(ay, by, eased),
        zoom: lerp(a.zoom, b.zoom, eased),
    }
}

/// Sample the story's camera at time `t` (clamped into
/// `[0, duration]` exactly as for track sampling), returning the
/// frame centre + zoom with the centre already clamped by the
/// sample-time clamp law. A story with no camera (absent field
/// or an empty list) samples to [`STATIC_CAMERA`] at every `t`.
/// Keys carrying `follow` resolve through the function-
/// evaluation law (see CAMERA FOLLOW in the header): the
/// followed member is sampled at the same `t`, so a follow
/// frame centres on the member exactly where the frame draws
/// them. The story is never mutated.
pub fn sample_camera(story: &StorySpec, t: f64) -> CameraState {
    let keys: &[CameraKey] = story.camera.as_deref().unwrap_or(&[]);
    if keys.is_empty() {
        return STATIC_CAMERA;
    }
    let t = clamp_t(story, t) as f64;
    clamp_camera_state(sample_camera_raw(story, keys, t))
}

/// Map a stage point to a screen point through a sampled camera
/// state (SPEC-CAMERA): `screen = (stage - centre) * zoom +
/// (540, 960)` per axis, the screen being 1080x1920 like the
/// stage. `camera` is expected to be a SAMPLED state (its centre
/// already clamped by [`sample_camera`]); this function applies
/// the transform only and clamps nothing.
pub fn stage_to_screen(camera: &CameraState, stage_x: f64, stage_y: f64) -> (f64, f64) {
    (
        (stage_x - camera.x) * camera.zoom + STAGE_CENTER_X,
        (stage_y - camera.y) * camera.zoom + STAGE_CENTER_Y,
    )
}

/// Member ids a cast member may not use (SPEC-CAMERA): in the
/// story DSL the literal word `camera` in member position is the
/// camera SUBJECT (`at <t>: camera set/move/reset`), so a cast
/// member named `camera` could never be addressed by any
/// statement. Mirrors the TS list — the canonical list lives in
/// `src/dsl/grammar.ts` (`DSL_RESERVED_WORDS`), enforced on the
/// TS side by `validateScene` (`cast.idReserved`); this crate has
/// no scene validator, so the check lives with the story-level
/// `validate_*` family here, over the story's embedded scene cast.
pub const RESERVED_MEMBER_IDS: [&str; 1] = ["camera"];

/// Validate that no member of the story's scene cast uses a
/// reserved member id (see [`RESERVED_MEMBER_IDS`]). Returns one
/// human-readable message per problem found (empty = valid); it
/// NEVER panics.
pub fn validate_reserved_member_ids(story: &StorySpec) -> Vec<String> {
    let mut issues: Vec<String> = Vec::new();
    // Every scene's cast is checked (Batch 20): the opening
    // scene first, then each cut's scene in order — a reserved
    // id is unaddressable wherever it is cast.
    for scene in std::iter::once(&story.scene).chain(scene_cuts(story).iter().map(|c| &c.scene)) {
        for member in &scene.cast {
            if RESERVED_MEMBER_IDS.contains(&member.id.as_str()) {
                issues.push(format!(
                    "scene.cast: member id '{}' is a reserved word (SPEC-CAMERA: 'camera' is the DSL's camera subject) — rename the member, or no story statement can ever address it",
                    member.id
                ));
            }
        }
    }
    issues
}

/// Validate a story's camera track against the SPEC-CAMERA
/// rules, mirroring the TS validation checks. Returns one
/// human-readable message per problem found (empty = valid); it
/// NEVER panics. An absent camera (or an empty list) is valid —
/// it is the static full stage.
///
/// Rules, per key (index `i` in `story.camera`):
///   * `t` is finite and within `[0, story.duration]`;
///   * `x` and `y` are finite (any stage coordinates are allowed
///     — the sample-time clamp handles the edges);
///   * `zoom` is finite and within `[0.5, 4]`;
/// and across keys: times are strictly increasing — after
/// sorting by `t`, two keys sharing a `t` are an error.
pub fn validate_camera(story: &StorySpec) -> Vec<String> {
    let mut issues: Vec<String> = Vec::new();
    let Some(keys) = story.camera.as_deref() else {
        return issues;
    };
    let story_duration = story.duration as f64;

    for (i, key) in keys.iter().enumerate() {
        let base = format!("camera[{i}]");
        if !key.t.is_finite() || key.t < 0.0 || key.t > story_duration {
            issues.push(format!(
                "{base}.t: camera key time must be a finite number within the story (0..={story_duration}s), got {}.",
                key.t,
            ));
        }
        if !key.x.is_finite() {
            issues.push(format!(
                "{base}.x: camera centre x must be a finite number, got {}.",
                key.x,
            ));
        }
        if !key.y.is_finite() {
            issues.push(format!(
                "{base}.y: camera centre y must be a finite number, got {}.",
                key.y,
            ));
        }
        if !key.zoom.is_finite() || !(0.5..=4.0).contains(&key.zoom) {
            issues.push(format!(
                "{base}.zoom: camera zoom must be a finite number in [0.5, 4], got {}.",
                key.zoom,
            ));
        }
    }

    // Strictly increasing times: after sorting by `t`, equal
    // neighbours are an error. Keys with non-finite times were
    // already flagged above and are skipped here.
    let mut times: Vec<f64> = keys.iter().map(|k| k.t).filter(|t| t.is_finite()).collect();
    times.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    for pair in times.windows(2) {
        if pair[0] == pair[1] {
            issues.push(format!(
                "camera: two camera keys share t={}s — camera key times must be strictly increasing; merge them into one key.",
                pair[0],
            ));
        }
    }

    issues
}

/// Validate a story's hold keys against the SPEC-HELD rule: a
/// key that carries a hold VALUE (the `Some(Some(kind))` state)
/// must name one of the eighteen canonical prop kind ids. The
/// membership list is [`PropKind::ALL`] (the canonical kind
/// table in the scene model) — derived, not hand-kept, since
/// Batch 28; this module used to carry its own
/// `[PropKind; 18]` copy. The other two states need no
/// check — an absent field is no
/// change, and an authored `null` (`hold none`) is empty hands,
/// always legal. Returns one human-readable message per problem
/// found (empty = valid); it NEVER panics.
pub fn validate_holds(story: &StorySpec) -> Vec<String> {
    let mut issues: Vec<String> = Vec::new();
    for (i, track) in story.tracks.iter().enumerate() {
        for (j, key) in track.keys.iter().enumerate() {
            if let Some(Some(kind)) = &key.hold {
                if !PropKind::ALL.iter().any(|k| k.id() == kind.as_str()) {
                    issues.push(format!(
                        "tracks[{i}].keys[{j}].hold: unknown prop kind '{kind}' for member '{}' (known: {}) — a member can only hold a kind from the prop registry.",
                        track.member_id,
                        PropKind::ALL
                            .iter()
                            .map(|k| k.id())
                            .collect::<Vec<_>>()
                            .join(", "),
                    ));
                }
            }
        }
    }
    issues
}

/// Validate a story's scene cuts against the SPEC-SCENES
/// structural rules. Returns one human-readable message per
/// problem found (empty = valid); it NEVER panics. An absent
/// `scenes` field is valid — it is the single-scene story.
///
/// Rules, on a present list (index `i` in `story.scenes`):
///   * the list carries at least 2 cuts (a present list IS the
///     multi-scene form; a 0/1-entry list should have been the
///     absent field);
///   * every cut `t` is finite and within `[0, story.duration]`;
///   * the first cut sits at `t = 0` (the opening scene);
///   * cut times are strictly increasing in authored order
///     (the list is stored sorted; two cuts at the same `t`
///     would make the active scene ambiguous);
///   * the first cut's scene EQUALS the story's legacy `scene`
///     field (the opening scene lives in both places — a
///     divergence would fork the backends, since single-scene
///     consumers read only `scene`).
pub fn validate_scenes(story: &StorySpec) -> Vec<String> {
    let mut issues: Vec<String> = Vec::new();
    let Some(cuts) = story.scenes.as_deref() else {
        return issues;
    };
    let story_duration = story.duration as f64;

    if cuts.len() < 2 {
        issues.push(format!(
            "scenes: a present scenes list must carry at least 2 cuts (the opening scene plus one cut), got {} — a single-scene story omits the field entirely.",
            cuts.len(),
        ));
    }
    for (i, cut) in cuts.iter().enumerate() {
        let base = format!("scenes[{i}]");
        if !cut.t.is_finite() || cut.t < 0.0 || cut.t > story_duration {
            issues.push(format!(
                "{base}.t: scene cut time must be a finite number within the story (0..={story_duration}s), got {}.",
                cut.t,
            ));
        }
    }
    if let Some(first) = cuts.first() {
        if first.t != 0.0 {
            issues.push(format!(
                "scenes[0].t: the first scene cut must sit at t=0 (it IS the opening scene), got {}.",
                first.t,
            ));
        }
        if first.scene != story.scene {
            issues.push(
                "scenes[0].scene: the first cut's scene must equal the story's scene field (the opening scene lives in both places) — the two disagree, so single-scene and multi-scene consumers would sample different openings."
                    .to_string(),
            );
        }
    }
    for pair in cuts.windows(2) {
        if pair[1].t <= pair[0].t {
            issues.push(format!(
                "scenes: cut times must be strictly increasing (sorted, no two cuts at the same t), got {}s followed by {}s — the active scene between them would be ambiguous.",
                pair[0].t,
                pair[1].t,
            ));
        }
    }

    issues
}
