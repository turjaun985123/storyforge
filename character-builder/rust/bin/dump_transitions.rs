//! storyforge / character-builder — Rust transitions sampling dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_transitions -- <story-file> <times-file>
//!
//! The Rust half of the PARITY-TRANSITIONS sampling gates
//! (sections 3-5): compiles the `.story` script with the Rust DSL compiler
//! and samples it with `story::sample_story_with_dialogue` /
//! `story::sample_member_state` / `story::sample_camera` /
//! `story::fade_alpha_at` at each time in <times-file> (comma- or
//! whitespace-separated seconds, the dump_svg times-file
//! convention), writing JSON to stdout in the same shape as the
//! TS dumper:
//!
//!   { "samples": [{ "t": <t>, "scene": "<name>",
//!       "weather": "rain"|"snow"|null, "fadeAlpha": <n>,
//!       "camera": { "x", "y", "zoom" },
//!       "members": { "<member-id>": { "present": bool, "x"?,
//!       "pose"?, "facing"?, "face"?, "holdPresent"?, "hold"? } },
//!       "dialogue": [{ "memberId", "text" }] }] }
//!
//! `scene` is the sampled frame's active scene name
//! (SPEC-SCENES). The member set is the union of every scene's
//! cast (opening scene first, then cut scenes in order);
//! `present` says whether the member is in the active scene.
//! For a present member, `x` / `pose` / `facing` are
//! `sample_member_state`'s own values (the member's global track
//! resolved against the ACTIVE scene's authored member — the
//! state-carry law — or the authored state for a member with no
//! track); `pose` is the pose library id when the sampled pose
//! equals a library pose exactly (after the canonical 6dp pin),
//! else the inline pose object; `face` is the placed member's
//! `character.head.face` in the sampled rig — the face the story
//! sampler resolved — under Batch 30 the BLEND law inside a
//! blend window (SPEC-TRANSITIONS section 1). `holdPresent` / `hold` are
//! the SPEC-HELD presence law read off `MemberState.hold`: the
//! outer Option is Some iff a hold key exists at or before t;
//! the inner value is the kind id, or None for an explicit
//! `hold none`. `weather` is the ACTIVE scene's weather kind or
//! null; `fadeAlpha` is `story::fade_alpha_at` (SPEC-WEATHER);
//! `camera` is `story::sample_camera`'s clamped state
//! (SPEC-CAMERA). The dumper derives nothing else.
//!
//! The TS half is scripts/dump_transitions.mjs (same shape);
//! scripts/compare_transitions.py compares both against the
//! fixture.
//!
//! Fail-loud law: usage errors, an unreadable file, DSL error
//! diagnostics, or a malformed times file print to stderr and
//! exit 1, writing nothing to stdout.
//!
//! Wiring (Batch 30 coordinator): rust/Cargo.toml registers this
//! bin as `dump_transitions`. Adapted from dump_agent_test_3.rs
//! (Batch 29); the output shape is identical.

use std::env;
use std::fs;
use std::process::exit;

use storyforge_head::character::CharacterPose;
use storyforge_head::dsl::compile;
use storyforge_head::head::FaceSpec;
use storyforge_head::scene::{resolve_pose, Facing};
use storyforge_head::story::{
    active_scene, fade_alpha_at, sample_camera, sample_member_state,
    sample_story_with_dialogue,
};

/// Format one number by the canonical 6dp law (see dump_face.rs).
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

/// JSON-escape a string value (same law as dump_face's `esc`).
fn esc(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

fn fail(message: &str) -> ! {
    eprintln!("{message}");
    exit(1);
}

/// Serialize a FaceSpec in the TS type's field shape (the
/// comparator canonicalizes before comparing, so emission order
/// only needs to be complete). Same writer as dump_dsl's
/// `face_json`.
fn face_json(face: &FaceSpec) -> String {
    format!(
        "{{\"brows\":{{\"raise\":{},\"style\":{},\"y\":{}}},\
         \"eyes\":{{\"gazeX\":{},\"gazeY\":{},\"openness\":{},\"spacing\":{},\"style\":{},\"y\":{}}},\
         \"mouth\":{{\"openness\":{},\"style\":{},\"width\":{},\"y\":{}}}}}",
        fmt_num(face.brows.raise),
        esc(&face.brows.style),
        fmt_num(face.brows.y),
        fmt_num(face.eyes.gaze_x),
        fmt_num(face.eyes.gaze_y),
        fmt_num(face.eyes.openness),
        fmt_num(face.eyes.spacing),
        esc(&face.eyes.style),
        fmt_num(face.eyes.y),
        fmt_num(face.mouth.openness),
        esc(&face.mouth.style),
        fmt_num(face.mouth.width),
        fmt_num(face.mouth.y),
    )
}

/// Serialize a CharacterPose in the TS type's field shape (same
/// writer as dump_dsl's `pose_json`).
fn pose_json(p: &CharacterPose) -> String {
    format!(
        "{{\"armLeft\":{{\"elbowBend\":{},\"shoulderAngle\":{}}},\"armRight\":{{\"elbowBend\":{},\"shoulderAngle\":{}}},\"legLeft\":{{\"hipAngle\":{},\"kneeBend\":{}}},\"legRight\":{{\"hipAngle\":{},\"kneeBend\":{}}},\"torsoBend\":{},\"torsoLean\":{}}}",
        fmt_num(p.arm_left.elbow_bend),
        fmt_num(p.arm_left.shoulder_angle),
        fmt_num(p.arm_right.elbow_bend),
        fmt_num(p.arm_right.shoulder_angle),
        fmt_num(p.leg_left.hip_angle),
        fmt_num(p.leg_left.knee_bend),
        fmt_num(p.leg_right.hip_angle),
        fmt_num(p.leg_right.knee_bend),
        fmt_num(p.torso_bend),
        fmt_num(p.torso_lean),
    )
}

fn pin(v: f64) -> f64 {
    (v * 1e6).round() / 1e6
}

fn pose_fields(p: &CharacterPose) -> [f64; 10] {
    [
        p.arm_left.shoulder_angle,
        p.arm_left.elbow_bend,
        p.arm_right.shoulder_angle,
        p.arm_right.elbow_bend,
        p.leg_left.hip_angle,
        p.leg_left.knee_bend,
        p.leg_right.hip_angle,
        p.leg_right.knee_bend,
        p.torso_bend,
        p.torso_lean,
    ]
}

/// The pose library ids in registration order (the same list the
/// TS dumper reads from character/poses' listPoseIds; Batch 28
/// appended the six POSES-2 poses).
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

/// A sampled pose is emitted as its library id when it equals a
/// library pose exactly after the canonical 6dp pin, else as the
/// inline pose object (the TS dumper's law).
fn pose_out(p: &CharacterPose) -> String {
    let fields = pose_fields(p);
    for id in POSE_IDS {
        if let Some(lib) = resolve_pose(id) {
            let lib_fields = pose_fields(&lib);
            if fields
                .iter()
                .zip(lib_fields.iter())
                .all(|(a, b)| pin(*a) == pin(*b))
            {
                return esc(id);
            }
        }
    }
    pose_json(p)
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() != 3 {
        fail("usage: dump_transitions <story-file> <times-file>");
    }
    let story_path = &args[1];
    let times_path = &args[2];

    let source = match fs::read_to_string(story_path) {
        Ok(s) => s,
        Err(e) => fail(&format!("{story_path}: error: cannot read file: {e}")),
    };
    let story = match compile(&source) {
        Ok(story) => story,
        Err(diags) => {
            for d in &diags {
                eprintln!("{d}");
            }
            exit(1);
        }
    };

    let times_text = match fs::read_to_string(times_path) {
        Ok(s) => s,
        Err(e) => fail(&format!("{times_path}: error: cannot read file: {e}")),
    };
    let mut times: Vec<f64> = Vec::new();
    for part in times_text.split(|c: char| c == ',' || c.is_whitespace()) {
        let trimmed = part.trim();
        if trimmed.is_empty() {
            continue;
        }
        match trimmed.parse::<f64>() {
            Ok(v) if v.is_finite() => times.push(v),
            _ => fail(&format!(
                "dump_transitions: invalid sample time '{part}' in times file '{times_path}'"
            )),
        }
    }
    if times.is_empty() {
        fail("dump_transitions: times file is empty");
    }

    // The member universe: every scene's cast, first-appearance
    // order (opening scene, then the cut scenes in authored order).
    let mut member_ids: Vec<String> = Vec::new();
    for member in &story.scene.cast {
        if !member_ids.contains(&member.id) {
            member_ids.push(member.id.clone());
        }
    }
    if let Some(cuts) = &story.scenes {
        for cut in cuts {
            for member in &cut.scene.cast {
                if !member_ids.contains(&member.id) {
                    member_ids.push(member.id.clone());
                }
            }
        }
    }

    let mut samples_json: Vec<String> = Vec::new();
    for &t in &times {
        let sampled = sample_story_with_dialogue(&story, t);
        let camera = sample_camera(&story, t);
        let weather_json = match active_scene(&story, t).weather {
            Some(kind) => esc(kind.id()),
            None => "null".to_string(),
        };
        let mut members_json: Vec<String> = Vec::new();
        for id in &member_ids {
            let placed = sampled.rig.members.iter().find(|m| &m.id == id);
            let state = sample_member_state(&story, id, t);
            match (placed, state) {
                (Some(placed), Some(state)) => {
                    let facing = match state.facing {
                        Facing::Left => "\"left\"",
                        Facing::Right => "\"right\"",
                    };
                    let hold_json = match &state.hold {
                        Some(inner) => {
                            let value = match inner {
                                Some(kind) => esc(kind),
                                None => "null".to_string(),
                            };
                            format!(",\"holdPresent\":true,\"hold\":{value}")
                        }
                        None => ",\"holdPresent\":false".to_string(),
                    };
                    members_json.push(format!(
                        "{}:{{\"present\":true,\"x\":{},\"pose\":{},\"facing\":{},\"face\":{}{}}}",
                        esc(id),
                        fmt_num(state.x),
                        pose_out(&state.pose),
                        facing,
                        face_json(&placed.character.head.face),
                        hold_json
                    ));
                }
                _ => {
                    members_json.push(format!("{}:{{\"present\":false}}", esc(id)));
                }
            }
        }
        let dialogue_json: Vec<String> = sampled
            .dialogue
            .iter()
            .map(|l| {
                format!(
                    "{{\"memberId\":{},\"text\":{}}}",
                    esc(&l.member_id),
                    esc(&l.text)
                )
            })
            .collect();
        samples_json.push(format!(
            "{{\"t\":{},\"scene\":{},\"weather\":{},\"fadeAlpha\":{},\"camera\":{{\"x\":{},\"y\":{},\"zoom\":{}}},\"members\":{{{}}},\"dialogue\":[{}]}}",
            fmt_num(t),
            esc(&sampled.scene_name),
            weather_json,
            fmt_num(fade_alpha_at(&story, t)),
            fmt_num(camera.x),
            fmt_num(camera.y),
            fmt_num(camera.zoom),
            members_json.join(","),
            dialogue_json.join(",")
        ));
    }

    println!("{{\"samples\":[{}]}}", samples_json.join(","));
}
