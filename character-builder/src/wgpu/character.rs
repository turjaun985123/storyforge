//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — ASSEMBLY (Batch 7), wgpu (Rust) mirror.
//!
//! This file is the Rust half of the shared assembly model defined in
//! `SPEC-ASSEMBLY.md`. It contains DATA ONLY: serde structs mirroring
//! the TypeScript `CharacterSpec` / `CharacterPose`, and
//! [`assemble_character`], which turns ONE character spec + pose into
//! a complete BODY-SPACE rig — per-part outlines, joints, the derived
//! ground line, height, bounding box and draw order — by composing
//! the part modules (`head`, `torso`, `arm`, `hand`, `leg`, `foot`).
//! There is deliberately NO wgpu device, queue, pipeline, or shader
//! code in this batch.
//!
//! Charter: recognisable stickman, 2D parts, FOOTLESS BY DEFAULT
//! (feet are optional and absent unless authored), identity
//! consistency (a preset IS a character).
//!
//! Coordinate law (spec): BODY space — origin at the torso's local
//! origin (the neck point, exactly as the torso spec), +x right,
//! +y DOWN, units = rig units. The ground line is DERIVED, never
//! authored (see GROUND below).
//!
//! ------------------------------------------------------------------
//! PER-PART API USED (each part module's own functions; no part
//! geometry is re-derived in this file):
//!
//!   head:  `head::sample_outline_default` (outline),
//!          `spec.head.anchors.neck` (authored/computed anchor field)
//!   torso: `torso::sample_torso_outline_default` (outline),
//!          `torso::compute_anchors` (neck / shoulders / hips)
//!   arm:   `arm::sample_arm_outline_default` (outline),
//!          `arm::compute_joints` (local FK), `arm::dir_fore`
//!   hand:  `hand::sample_hand_outline_default` (outline),
//!          `hand::outline_to_arm_space` (local -> arm space, the
//!          hand module's own attach mapping)
//!   leg:   `leg::sample_leg_outline_default` (outline),
//!          `leg::compute_joints` (local FK)
//!   foot:  `foot::sample_foot_outline_default` (outline),
//!          `foot::sole_y` (ground law)
//!
//! ------------------------------------------------------------------
//! ATTACH LAWS APPLIED (mirroring the TS attach modules, which are
//! the canonical statements of these laws):
//!
//!   head (TS torso/attachHead.ts): the head's neck anchor lands on
//!     the torso neck anchor, pushed DOWN by an overlap of
//!     0.12 * radius so the joint can never gap:
//!       translation = torsoNeck + (0, 0.12 * radius) - headNeckLocal
//!     `headNeckLocal` is the head spec's computed `anchors.neck`
//!     verbatim (the TS "anchors supplied" path — exact for
//!     non-round types).
//!   arm (TS arm/attachArm.ts + arm/anchors.ts): the arm's shoulder
//!     (local origin) lands EXACTLY on the torso shoulder anchor;
//!     local +x (outward) is mirrored for the left side:
//!       body = (translate.x + mirrorX * local.x,
//!               translate.y + local.y),  mirrorX = -1 left / +1 right
//!   hand (TS hand/placement.ts): hand local -> arm local via the
//!     hand module's basis mapping (origin on the arm's handAnchor,
//!     +y along dirFore, +x = perpLeft(dirFore)), THEN arm local ->
//!     body via the arm attach transform above.
//!   leg (TS leg/attachLeg.ts + leg/anchors.ts): the leg's hip
//!     (local origin) lands EXACTLY on the torso hip anchor, same
//!     mirror law as the arm.
//!   foot (TS foot/attachFoot.ts): the foot frame is GROUND-ALIGNED
//!     — NO rotation, whatever the shin angle. The foot's local
//!     origin lands on the leg's BODY-SPACE footAnchor; local +x
//!     (forward / toe direction) is mirrored by side:
//!       body = (footAnchor.x + mirrorX * local.x,
//!               footAnchor.y + local.y)
//!
//! POSE APPLICATION (spec): pose angles are applied to CLONES of
//! the part specs (arm shoulderAngle / elbowBend, leg hipAngle /
//! kneeBend, torso bend / lean overwritten); authored specs are
//! never mutated. Which side a limb is comes from the CharacterSpec
//! FIELD it sits in (`arm_left` is the left arm), matching the
//! spec's "side fields set accordingly".
//!
//! GROUND (spec, FEET ruling 2 — the DRAWN sole line): if any foot
//! is present, `ground_y` is the max over present feet of
//! `footAnchorBody.y + foot::sole_y(foot)`; otherwise it is
//! `max(ankleL.y, ankleR.y)` (footless characters stand on their
//! ankles). `height = ground_y - minY` over ALL outlines.
//!
//! DEFAULT HANDS (spec): an absent `hand_left` / `hand_right`
//! means the registry default — a `round` hand of size 13
//! (`hand::HandSpec::new(hand::HandType::Round)`) — so the rig's
//! hand outlines are always present. Feet have NO default: absent
//! means footless and the outline is `None`.
//!
//! ------------------------------------------------------------------
//! PART API GAPS (noted for the integrator — assembly works around
//! each, none silently):
//!
//! 1. NO RUST ATTACH MODULES: the TS side states the attach laws in
//!    dedicated files (attachArm / attachLeg / attachHead /
//!    attachFoot / hand placement), but the Rust part modules
//!    expose NO attach functions (hand.rs's `local_to_arm_space` /
//!    `outline_to_arm_space` are the only exception, and they ARE
//!    used here). The mirror/translate transforms above are
//!    therefore re-stated in this file from the TS laws. If a Rust
//!    attach module lands later, this file should call it instead.
//! 2. HEAD ANCHORS ARE AN AUTHORED FIELD in Rust: `head::HeadSpec`
//!    carries `anchors` as a required serde field, so a deserialised
//!    spec must include it (or be built via `HeadSpec::new`, which
//!    computes it). The TS attach path can fall back to
//!    `(0, radius * squashY)` when anchors are omitted; the Rust
//!    model has no such fallback at the spec level.
//! 3. TORSO ANCHORS: `torso::compute_anchors` is the formula-only
//!    derivation. The TS `computeTorsoAnchors` additionally refines
//!    half-widths from a sampled outline WHEN one is passed; with
//!    no outline passed (the assembly default) the two agree.
//! 4. EACH PART MODULE DEFINES ITS OWN `Point` type; this file
//!    defines the assembly-level [`Point`] and converts via each
//!    module's `to_array()` / the `[f64; 2]` outline form.
//!
//! No crates beyond `serde`. No local builds/tests were run for
//! this file (workspace law: CI is the only judge).

use serde::{Deserialize, Serialize};

use crate::arm::{self, ArmSide, ArmSpec};
use crate::foot::{self, FootSpec};
use crate::hand::{self, HandSpec, HandType};
use crate::head::{self, HeadSpec};
use crate::leg::{self, LegSide, LegSpec};
use crate::torso::{self, TorsoSpec};

/// Head-neck overlap fraction (TS attachHead law: the head is
/// pushed 0.12 * radius INTO the torso past neck-on-neck contact).
pub const HEAD_NECK_OVERLAP_FRACTION: f64 = 0.12;

// ---------------------------------------------------------------------------
// Assembly-level point / bbox (see API gap 4 in the module header)
// ---------------------------------------------------------------------------

/// A 2D point in BODY space, rig units, serialised as `{ x, y }`.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Point {
    pub x: f64,
    pub y: f64,
}

impl Point {
    pub const fn new(x: f64, y: f64) -> Self {
        Self { x, y }
    }
    /// Array form, matching the part modules' outline points.
    pub const fn to_array(self) -> [f64; 2] {
        [self.x, self.y]
    }
}

impl From<[f64; 2]> for Point {
    fn from(p: [f64; 2]) -> Self {
        Self::new(p[0], p[1])
    }
}

/// Axis-aligned bounding box over all body-space outlines.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct BBox {
    pub min: Point,
    pub max: Point,
}

// ---------------------------------------------------------------------------
// Shared model (mirrors the TS interfaces in SPEC-ASSEMBLY.md)
// ---------------------------------------------------------------------------

/// Reserved palette (spec): parts carry their own fills; this only
/// records an optional skin tone for later batches.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct Palette {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub skin: Option<String>,
}

/// CharacterSpec: ONE complete character — the layer the story
/// agent authors. Mirrors the TS interface field for field.
/// Absent hands default to round size-13 hands at assembly time;
/// absent feet mean the character is FOOTLESS (the default law).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CharacterSpec {
    pub name: String,
    pub head: HeadSpec,
    pub torso: TorsoSpec,
    pub arm_left: ArmSpec,
    pub arm_right: ArmSpec,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hand_left: Option<HandSpec>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hand_right: Option<HandSpec>,
    pub leg_left: LegSpec,
    pub leg_right: LegSpec,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub foot_left: Option<FootSpec>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub foot_right: Option<FootSpec>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub palette: Option<Palette>,
}

/// Pose for one arm (degrees; overwrites the arm spec's fields on a
/// clone at assembly time).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArmPose {
    pub shoulder_angle: f64,
    pub elbow_bend: f64,
}

/// Pose for one leg (degrees; overwrites the leg spec's fields on
/// a clone at assembly time).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LegPose {
    pub hip_angle: f64,
    pub knee_bend: f64,
}

/// CharacterPose: per-limb angles plus torso bend / lean, all in
/// degrees / spec fractions, applied to spec clones (never mutated
/// in place).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CharacterPose {
    pub arm_left: ArmPose,
    pub arm_right: ArmPose,
    pub leg_left: LegPose,
    pub leg_right: LegPose,
    pub torso_bend: f64,
    pub torso_lean: f64,
}

/// The spec's REST_POSE: arms (10, 8) on both sides (slight natural
/// hang — mirroring is handled by side), legs (8, 0), torso
/// bend 0 / lean 0.
pub fn rest_pose() -> CharacterPose {
    CharacterPose {
        arm_left: ArmPose {
            shoulder_angle: 10.0,
            elbow_bend: 8.0,
        },
        arm_right: ArmPose {
            shoulder_angle: 10.0,
            elbow_bend: 8.0,
        },
        leg_left: LegPose {
            hip_angle: 8.0,
            knee_bend: 0.0,
        },
        leg_right: LegPose {
            hip_angle: 8.0,
            knee_bend: 0.0,
        },
        torso_bend: 0.0,
        torso_lean: 0.0,
    }
}

impl Default for CharacterPose {
    fn default() -> Self {
        rest_pose()
    }
}

// ---------------------------------------------------------------------------
// Assembly output (canonical, per SPEC-ASSEMBLY.md)
// ---------------------------------------------------------------------------

/// Part ids in draw order. Serialises to the kebab-case names used
/// by the TS render list, e.g. `"leg-left"`, `"foot-right"`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PartId {
    LegLeft,
    LegRight,
    FootLeft,
    FootRight,
    Torso,
    ArmLeft,
    ArmRight,
    HandLeft,
    HandRight,
    Head,
}

/// Per-part body-space outlines. Hands are always present (absent
/// hand specs default to round size-13 hands — see the module
/// header); feet are `None` when the character is footless on that
/// side.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CharacterOutlines {
    pub torso: Vec<Point>,
    pub head: Vec<Point>,
    pub arm_left: Vec<Point>,
    pub arm_right: Vec<Point>,
    pub hand_left: Vec<Point>,
    pub hand_right: Vec<Point>,
    pub leg_left: Vec<Point>,
    pub leg_right: Vec<Point>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub foot_left: Option<Vec<Point>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub foot_right: Option<Vec<Point>>,
}

/// All assembly joints in BODY space, computed through the parts'
/// own anchor / FK functions and the attach laws in the header.
/// `hip_l` / `hip_r` are the torso anchors the legs attach to;
/// `shoulder_l` / `shoulder_r` likewise for the arms.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CharacterJoints {
    pub neck: Point,
    pub shoulder_l: Point,
    pub shoulder_r: Point,
    pub elbow_l: Point,
    pub elbow_r: Point,
    pub wrist_l: Point,
    pub wrist_r: Point,
    pub hand_anchor_l: Point,
    pub hand_anchor_r: Point,
    pub hip_l: Point,
    pub hip_r: Point,
    pub knee_l: Point,
    pub knee_r: Point,
    pub ankle_l: Point,
    pub ankle_r: Point,
    pub foot_anchor_l: Point,
    pub foot_anchor_r: Point,
}

/// The assembled rig: everything a renderer needs, in body space.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CharacterRig {
    pub outlines: CharacterOutlines,
    pub joints: CharacterJoints,
    /// Derived ground line (see GROUND in the module header).
    pub ground_y: f64,
    /// `ground_y` minus the highest (min-y) outline point.
    pub height: f64,
    pub bbox: BBox,
    /// Paint order: legs (behind the torso hem), feet, torso,
    /// arms, hands, head last / on top. Foot entries appear only
    /// when that foot is present.
    pub draw_order: Vec<PartId>,
}

// ---------------------------------------------------------------------------
// Attach transform helpers (API gap 1: re-stated TS attach laws)
// ---------------------------------------------------------------------------

/// Mirror factor for a side: left limbs mirror local +x (outward)
/// onto body -x; right limbs are unmirrored.
fn mirror_x_left(is_left: bool) -> f64 {
    if is_left {
        -1.0
    } else {
        1.0
    }
}

/// Apply a limb attach transform (mirror in x, then translate) to
/// one local point — the shared arm / leg attach law.
fn attach_point(p: [f64; 2], translate: Point, mirror_x: f64) -> Point {
    Point::new(translate.x + mirror_x * p[0], translate.y + p[1])
}

/// Apply a limb attach transform to a whole outline.
fn attach_outline(outline: &[[f64; 2]], translate: Point, mirror_x: f64) -> Vec<Point> {
    outline
        .iter()
        .map(|p| attach_point(*p, translate, mirror_x))
        .collect()
}

/// Convert a part module's `Point` (each module defines its own —
/// API gap 4) into the assembly [`Point`] via its array form.
fn conv<P: Into<[f64; 2]>>(p: P) -> Point {
    Point::from(p.into())
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

/// Assemble one limb pair's worth of arm data: posed spec, body
/// joints and body outlines for the arm and its (defaulted) hand.
struct ArmAssembly {
    shoulder: Point,
    elbow: Point,
    wrist: Point,
    hand_anchor: Point,
    arm_outline: Vec<Point>,
    hand_outline: Vec<Point>,
}

fn assemble_arm(
    spec: &ArmSpec,
    pose: &ArmPose,
    hand_spec: &HandSpec,
    shoulder_anchor: Point,
    is_left: bool,
) -> ArmAssembly {
    // Pose application: clone, overwrite the pose fields, and pin
    // the side to the CharacterSpec field this arm sits in.
    let mut posed = spec.clone();
    posed.shoulder_angle = pose.shoulder_angle;
    posed.elbow_bend = pose.elbow_bend;
    posed.side = if is_left {
        ArmSide::Left
    } else {
        ArmSide::Right
    };

    let mirror_x = mirror_x_left(is_left);
    let local_joints = arm::compute_joints(&posed);
    let to_body = |p: [f64; 2]| attach_point(p, shoulder_anchor, mirror_x);

    // Hand: sample in hand local space, map into ARM space with the
    // hand module's own attach mapping (origin on the arm-local
    // handAnchor, basis from the posed arm's dirFore), then carry
    // the result into body space with the arm attach transform.
    let hand_local = hand::sample_hand_outline_default(hand_spec);
    let hand_arm_space = hand::outline_to_arm_space(
        &hand_local,
        local_joints.hand_anchor.to_array(),
        arm::dir_fore(&posed),
    );

    ArmAssembly {
        shoulder: to_body(local_joints.shoulder.to_array()),
        elbow: to_body(local_joints.elbow.to_array()),
        wrist: to_body(local_joints.wrist.to_array()),
        hand_anchor: to_body(local_joints.hand_anchor.to_array()),
        arm_outline: attach_outline(
            &arm::sample_arm_outline_default(&posed),
            shoulder_anchor,
            mirror_x,
        ),
        hand_outline: attach_outline(&hand_arm_space, shoulder_anchor, mirror_x),
    }
}

/// Assemble one leg and its optional foot: posed spec, body joints
/// and body outlines.
struct LegAssembly {
    knee: Point,
    ankle: Point,
    foot_anchor: Point,
    leg_outline: Vec<Point>,
    foot_outline: Option<Vec<Point>>,
    /// Drawn sole line for this side's foot, when present:
    /// `footAnchorBody.y + foot soleY` (FEET ruling 2).
    sole_line: Option<f64>,
}

fn assemble_leg(
    spec: &LegSpec,
    pose: &LegPose,
    foot_spec: Option<&FootSpec>,
    hip_anchor: Point,
    is_left: bool,
) -> LegAssembly {
    let mut posed = spec.clone();
    posed.hip_angle = pose.hip_angle;
    posed.knee_bend = pose.knee_bend;
    posed.side = if is_left {
        LegSide::Left
    } else {
        LegSide::Right
    };

    let mirror_x = mirror_x_left(is_left);
    let local_joints = leg::compute_joints(&posed);
    let to_body = |p: [f64; 2]| attach_point(p, hip_anchor, mirror_x);
    let foot_anchor = to_body(local_joints.foot_anchor.to_array());

    // Foot: ground-aligned frame — origin on the BODY-space
    // footAnchor, mirror in x only, NO rotation (TS attachFoot law).
    let (foot_outline, sole_line) = match foot_spec {
        Some(foot) => {
            let local = foot::sample_foot_outline_default(foot);
            let body: Vec<Point> = local
                .iter()
                .map(|p| {
                    Point::new(
                        foot_anchor.x + mirror_x * p[0],
                        foot_anchor.y + p[1],
                    )
                })
                .collect();
            (Some(body), Some(foot_anchor.y + foot::sole_y(foot)))
        }
        None => (None, None),
    };

    LegAssembly {
        knee: to_body(local_joints.knee.to_array()),
        ankle: to_body(local_joints.ankle.to_array()),
        foot_anchor,
        leg_outline: attach_outline(
            &leg::sample_leg_outline_default(&posed),
            hip_anchor,
            mirror_x,
        ),
        foot_outline,
        sole_line,
    }
}

/// Assemble a complete character rig from `spec` under `pose`.
///
/// Pure composition of the part modules (see the module header for
/// the exact per-part API and attach laws). Body space throughout:
/// torso local space IS body space, so the torso outline and
/// anchors are used verbatim; every other part is carried into
/// body space by its attach law.
pub fn assemble_character(spec: &CharacterSpec, pose: &CharacterPose) -> CharacterRig {
    // --- Torso (posed clone; torso local space == body space) ---
    let mut posed_torso = spec.torso.clone();
    posed_torso.bend = pose.torso_bend;
    posed_torso.lean = pose.torso_lean;
    let torso_anchors = torso::compute_anchors(&posed_torso);
    let torso_outline: Vec<Point> = torso::sample_torso_outline_default(&posed_torso)
        .iter()
        .map(|p| Point::from(*p))
        .collect();
    let neck = conv(torso_anchors.neck.to_array());
    let shoulder_l = conv(torso_anchors.shoulder_l.to_array());
    let shoulder_r = conv(torso_anchors.shoulder_r.to_array());
    let hip_l = conv(torso_anchors.hip_l.to_array());
    let hip_r = conv(torso_anchors.hip_r.to_array());

    // --- Head (attachHead law: neck-on-neck + 0.12 * radius in) ---
    let head_neck_local = spec.head.anchors.neck;
    let overlap = HEAD_NECK_OVERLAP_FRACTION * spec.head.radius;
    let head_translate = Point::new(
        neck.x - head_neck_local.x,
        neck.y + overlap - head_neck_local.y,
    );
    let head_outline: Vec<Point> = head::sample_outline_default(&spec.head)
        .iter()
        .map(|p| Point::new(p[0] + head_translate.x, p[1] + head_translate.y))
        .collect();

    // --- Arms + hands (absent hands default to round, size 13) ---
    let default_hand = HandSpec::new(HandType::Round);
    let hand_left_spec = spec.hand_left.as_ref().unwrap_or(&default_hand);
    let hand_right_spec = spec.hand_right.as_ref().unwrap_or(&default_hand);
    let arm_l = assemble_arm(
        &spec.arm_left,
        &pose.arm_left,
        hand_left_spec,
        shoulder_l,
        true,
    );
    let arm_r = assemble_arm(
        &spec.arm_right,
        &pose.arm_right,
        hand_right_spec,
        shoulder_r,
        false,
    );

    // --- Legs + optional feet (absent = footless) ---
    let leg_l = assemble_leg(
        &spec.leg_left,
        &pose.leg_left,
        spec.foot_left.as_ref(),
        hip_l,
        true,
    );
    let leg_r = assemble_leg(
        &spec.leg_right,
        &pose.leg_right,
        spec.foot_right.as_ref(),
        hip_r,
        false,
    );

    // --- Ground (derived): drawn sole line if any foot is
    // present, else the lower of the two ankles. ---
    let ground_y = match (leg_l.sole_line, leg_r.sole_line) {
        (Some(a), Some(b)) => a.max(b),
        (Some(a), None) => a,
        (None, Some(b)) => b,
        (None, None) => leg_l.ankle.y.max(leg_r.ankle.y),
    };

    // --- BBox + height over ALL outlines ---
    let mut min_x = f64::INFINITY;
    let mut min_y = f64::INFINITY;
    let mut max_x = f64::NEG_INFINITY;
    let mut max_y = f64::NEG_INFINITY;
    let mut absorb = |outline: &[Point]| {
        for p in outline {
            min_x = min_x.min(p.x);
            min_y = min_y.min(p.y);
            max_x = max_x.max(p.x);
            max_y = max_y.max(p.y);
        }
    };
    absorb(&torso_outline);
    absorb(&head_outline);
    absorb(&arm_l.arm_outline);
    absorb(&arm_r.arm_outline);
    absorb(&arm_l.hand_outline);
    absorb(&arm_r.hand_outline);
    absorb(&leg_l.leg_outline);
    absorb(&leg_r.leg_outline);
    if let Some(foot) = &leg_l.foot_outline {
        absorb(foot);
    }
    if let Some(foot) = &leg_r.foot_outline {
        absorb(foot);
    }
    let bbox = BBox {
        min: Point::new(min_x, min_y),
        max: Point::new(max_x, max_y),
    };
    let height = ground_y - min_y;

    // --- Draw order (spec): legs, feet, torso, arms, hands,
    // head on top. Foot entries only when present. ---
    let mut draw_order = vec![PartId::LegLeft, PartId::LegRight];
    if leg_l.foot_outline.is_some() {
        draw_order.push(PartId::FootLeft);
    }
    if leg_r.foot_outline.is_some() {
        draw_order.push(PartId::FootRight);
    }
    draw_order.extend_from_slice(&[
        PartId::Torso,
        PartId::ArmLeft,
        PartId::ArmRight,
        PartId::HandLeft,
        PartId::HandRight,
        PartId::Head,
    ]);

    CharacterRig {
        outlines: CharacterOutlines {
            torso: torso_outline,
            head: head_outline,
            arm_left: arm_l.arm_outline,
            arm_right: arm_r.arm_outline,
            hand_left: arm_l.hand_outline,
            hand_right: arm_r.hand_outline,
            leg_left: leg_l.leg_outline,
            leg_right: leg_r.leg_outline,
            foot_left: leg_l.foot_outline,
            foot_right: leg_r.foot_outline,
        },
        joints: CharacterJoints {
            neck,
            shoulder_l,
            shoulder_r,
            elbow_l: arm_l.elbow,
            elbow_r: arm_r.elbow,
            wrist_l: arm_l.wrist,
            wrist_r: arm_r.wrist,
            hand_anchor_l: arm_l.hand_anchor,
            hand_anchor_r: arm_r.hand_anchor,
            hip_l,
            hip_r,
            knee_l: leg_l.knee,
            knee_r: leg_r.knee,
            ankle_l: leg_l.ankle,
            ankle_r: leg_r.ankle,
            foot_anchor_l: leg_l.foot_anchor,
            foot_anchor_r: leg_r.foot_anchor,
        },
        ground_y,
        height,
        bbox,
        draw_order,
    }
}

/// Convenience: assemble `spec` at the spec's REST_POSE.
pub fn assemble_character_rest(spec: &CharacterSpec) -> CharacterRig {
    assemble_character(spec, &rest_pose())
}
