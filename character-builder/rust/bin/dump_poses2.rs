//! storyforge / character-builder — Rust poses-2 dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_poses2
//!
//! The Rust half of the PARITY-POSES2 sections 2-3 gates: resolves
//! the seventeen library pose ids through `scene::resolve_pose`
//! and, for each of the twelve poses2-golden entries (the six
//! Batch-28 poses x regular-adult + kid), assembles the preset
//! spec — built from the part modules' `::new` creation defaults,
//! exactly as rust/bin/dump_assembly.rs builds them, including its
//! kid torso width_top = 0.40 override — with the LIBRARY pose via
//! `character::assemble_character`, writing JSON to stdout in the
//! same shape as scripts/dump_poses2.mjs:
//!
//!   { "poseIds": [...resolved ids, canonical order...],
//!     "library": { "<pose-id>": <CharacterPose>, ... },
//!     "poses": [{ "preset", "poseId", "pose", "joints",
//!                 "headCentre", "groundY", "height" }, ...] }
//!
//! `poseIds` lists only the ids that actually resolve, so a pose
//! missing from the Rust library shows up as a shorter list and
//! fails the comparator's registry gate rather than passing
//! silently. headCentre is the midpoint of the assembled head
//! outline's bounding box (the same derivation as
//! dump_assembly.rs). Numbers are written by the canonical 6dp
//! pinning law (see dump_expressions.rs `fmt_num`).
//!
//! Round-trip hygiene (the dump_pose.rs precedent): each input
//! spec is compared (PartialEq) before/after assembly and a second
//! assembly must produce an identical rig; violations panic.
//!
//! Wiring: rust/Cargo.toml registers this bin as `dump_poses2`.

use storyforge_head::arm::{ArmSide, ArmSpec, ArmType};
use storyforge_head::character::{
    assemble_character, CharacterPose, CharacterRig, CharacterSpec, Point,
};
use storyforge_head::hand::{HandSpec, HandType};
use storyforge_head::head::{HeadSpec, HeadType};
use storyforge_head::leg::{LegSide, LegSpec, LegType};
use storyforge_head::scene::resolve_pose;
use storyforge_head::torso::{TorsoSpec, TorsoType};

/// The seventeen library pose ids in canonical (append-only) order.
const POSE_IDS: [&str; 17] = [
    "rest",
    "wave-right",
    "step",
    "sit-prep",
    "think",
    "sit",
    "kneel",
    "crouch",
    "point-right",
    "run",
    "jump",
    "bow",
    "clap",
    "shrug",
    "wave-left",
    "dance-a",
    "dance-b",
];

/// The twelve poses2-golden entries, in fixture order:
/// (preset, poseId).
const ENTRIES: [(&str, &str); 12] = [
    ("regular-adult", "bow"),
    ("kid", "bow"),
    ("regular-adult", "clap"),
    ("kid", "clap"),
    ("regular-adult", "shrug"),
    ("kid", "shrug"),
    ("regular-adult", "wave-left"),
    ("kid", "wave-left"),
    ("regular-adult", "dance-a"),
    ("kid", "dance-a"),
    ("regular-adult", "dance-b"),
    ("kid", "dance-b"),
];

fn build_regular_adult() -> CharacterSpec {
    CharacterSpec {
        name: "regular-adult".to_string(),
        head: HeadSpec::new(HeadType::Round),
        torso: TorsoSpec::new(TorsoType::Regular),
        arm_left: ArmSpec::new(ArmType::Regular, ArmSide::Left),
        arm_right: ArmSpec::new(ArmType::Regular, ArmSide::Right),
        hand_left: Some(HandSpec::new(HandType::Round)),
        hand_right: Some(HandSpec::new(HandType::Round)),
        leg_left: LegSpec::new(LegType::Regular, LegSide::Left),
        leg_right: LegSpec::new(LegType::Regular, LegSide::Right),
        foot_left: None,
        foot_right: None,
        palette: None,
    }
}

fn build_kid() -> CharacterSpec {
    let mut torso = TorsoSpec::new(TorsoType::Kid);
    // Assembly-fixture canonical value (registry kid widthTop 0.40);
    // see dump_assembly.rs's header for why ::new's 0.42 is
    // overridden here.
    torso.width_top = 0.40;
    CharacterSpec {
        name: "kid".to_string(),
        head: HeadSpec::new(HeadType::Round),
        torso,
        arm_left: ArmSpec::new(ArmType::Kid, ArmSide::Left),
        arm_right: ArmSpec::new(ArmType::Kid, ArmSide::Right),
        hand_left: Some(HandSpec::new(HandType::KidRound)),
        hand_right: Some(HandSpec::new(HandType::KidRound)),
        leg_left: LegSpec::new(LegType::Kid, LegSide::Left),
        leg_right: LegSpec::new(LegType::Kid, LegSide::Right),
        foot_left: None,
        foot_right: None,
        palette: None,
    }
}

/// Format one number by the canonical 6dp law (see dump_expressions.rs).
fn fmt_num(v: f64) -> String {
    let pinned = (v * 1e6).round() / 1e6;
    if pinned == 0.0 {
        return "0".to_string();
    }
    let mut s = format!("{pinned:.6}");
    while s.ends_with('0') {
        s.pop();
    }
    if s.ends_with('.') {
        s.pop();
    }
    s
}

fn point_json(p: Point) -> String {
    format!("{{\"x\":{},\"y\":{}}}", fmt_num(p.x), fmt_num(p.y))
}

fn pose_json(p: &CharacterPose) -> String {
    format!(
        "{{\"armLeft\":{{\"shoulderAngle\":{},\"elbowBend\":{}}},\
         \"armRight\":{{\"shoulderAngle\":{},\"elbowBend\":{}}},\
         \"legLeft\":{{\"hipAngle\":{},\"kneeBend\":{}}},\
         \"legRight\":{{\"hipAngle\":{},\"kneeBend\":{}}},\
         \"torsoBend\":{},\"torsoLean\":{}}}",
        fmt_num(p.arm_left.shoulder_angle),
        fmt_num(p.arm_left.elbow_bend),
        fmt_num(p.arm_right.shoulder_angle),
        fmt_num(p.arm_right.elbow_bend),
        fmt_num(p.leg_left.hip_angle),
        fmt_num(p.leg_left.knee_bend),
        fmt_num(p.leg_right.hip_angle),
        fmt_num(p.leg_right.knee_bend),
        fmt_num(p.torso_bend),
        fmt_num(p.torso_lean),
    )
}

fn dump_pose_entry(
    preset: &str,
    spec: &CharacterSpec,
    pose_id: &str,
    pose: &CharacterPose,
) -> String {
    let before = spec.clone();
    let rig: CharacterRig = assemble_character(spec, pose);
    assert_eq!(
        *spec, before,
        "dump_poses2: assemble_character mutated the {preset} input spec"
    );
    let rig2: CharacterRig = assemble_character(spec, pose);
    assert_eq!(
        rig, rig2,
        "dump_poses2: re-assembly of {preset} in pose {pose_id} is not stable"
    );

    let j = &rig.joints;
    let mut out = String::new();
    out.push_str(&format!(
        "{{\"preset\":\"{preset}\",\"poseId\":\"{pose_id}\",\"pose\":{},\"joints\":{{",
        pose_json(pose)
    ));
    out.push_str(&format!(
        "\"neck\":{},\"shoulderL\":{},\"shoulderR\":{},\"elbowL\":{},\"elbowR\":{},\
         \"wristL\":{},\"wristR\":{},\"handAnchorL\":{},\"handAnchorR\":{},\
         \"hipL\":{},\"hipR\":{},\"kneeL\":{},\"kneeR\":{},\"ankleL\":{},\"ankleR\":{},\
         \"footAnchorL\":{},\"footAnchorR\":{}}}",
        point_json(j.neck),
        point_json(j.shoulder_l),
        point_json(j.shoulder_r),
        point_json(j.elbow_l),
        point_json(j.elbow_r),
        point_json(j.wrist_l),
        point_json(j.wrist_r),
        point_json(j.hand_anchor_l),
        point_json(j.hand_anchor_r),
        point_json(j.hip_l),
        point_json(j.hip_r),
        point_json(j.knee_l),
        point_json(j.knee_r),
        point_json(j.ankle_l),
        point_json(j.ankle_r),
        point_json(j.foot_anchor_l),
        point_json(j.foot_anchor_r),
    ));

    let head = &rig.outlines.head;
    let (mut min_x, mut min_y) = (f64::INFINITY, f64::INFINITY);
    let (mut max_x, mut max_y) = (f64::NEG_INFINITY, f64::NEG_INFINITY);
    for p in head {
        min_x = min_x.min(p.x);
        min_y = min_y.min(p.y);
        max_x = max_x.max(p.x);
        max_y = max_y.max(p.y);
    }
    out.push_str(&format!(
        ",\"headCentre\":{},\"groundY\":{},\"height\":{}}}",
        point_json(Point::new((min_x + max_x) / 2.0, (min_y + max_y) / 2.0)),
        fmt_num(rig.ground_y),
        fmt_num(rig.height),
    ));
    out
}

fn main() {
    let adult = build_regular_adult();
    let kid = build_kid();

    let mut resolved_ids: Vec<&str> = Vec::new();
    let mut library = String::new();
    for id in POSE_IDS {
        let pose = match resolve_pose(id) {
            Some(p) => p,
            None => continue,
        };
        resolved_ids.push(id);
        if !library.is_empty() {
            library.push(',');
        }
        library.push_str(&format!("\"{id}\":{}", pose_json(&pose)));
    }

    let mut poses = String::new();
    for (preset, pose_id) in ENTRIES {
        let spec = if preset == "kid" { &kid } else { &adult };
        let pose = match resolve_pose(pose_id) {
            Some(p) => p,
            None => continue,
        };
        if !poses.is_empty() {
            poses.push(',');
        }
        poses.push_str(&dump_pose_entry(preset, spec, pose_id, &pose));
    }

    let ids_json = resolved_ids
        .iter()
        .map(|id| format!("\"{id}\""))
        .collect::<Vec<_>>()
        .join(",");
    println!("{{\"poseIds\":[{ids_json}],\"library\":{{{library}}},\"poses\":[{poses}]}}");
}
