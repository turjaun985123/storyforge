//! storyforge / character-builder — Rust poses-plus sampling dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_poses_plus -- <story-file> <times-file>
//!
//! The Rust half of the PARITY-POSES-PLUS section 5 sampling gate:
//! compiles the `.story` script with the Rust DSL compiler and, at
//! each time in <times-file> (comma- or whitespace-separated
//! seconds, the dump_svg times-file convention), writes JSON to
//! stdout in the same shape as scripts/dump_poses_plus.mjs:
//!
//!   { "samples": [{ "t": <t>, "members": { "<member-id>":
//!       { "pose": <CharacterPose>, "x": <n>, "yOff": <n>,
//!         "groundPointY": <n> }, ... } }, ...] }
//!
//! Per member, `pose` / `x` / `yOff` are the track sampler's own
//! values (`story::sample_member_state` — the MemberState the
//! story sampler itself consumes), and `groundPointY` is the
//! placed member's `ground_y` in the `story::sample_story` frame —
//! the stage y the member's ground point actually lands on
//! (ground_line_y + y_off by the placement law). The dumper
//! derives nothing itself. Members appear in cast order.
//!
//! Fail-loud law: usage errors, an unreadable file, DSL error
//! diagnostics, or a malformed times file print to stderr and
//! exit 1, writing nothing to stdout.
//!
//! Wiring: rust/Cargo.toml registers this bin as `dump_poses_plus`.

use std::env;
use std::fs;
use std::process::exit;

use storyforge_head::character::CharacterPose;
use storyforge_head::dsl::compile;
use storyforge_head::story::{sample_member_state, sample_story};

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

fn fail(message: &str) -> ! {
    eprintln!("{message}");
    exit(1);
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

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() != 3 {
        fail("usage: dump_poses_plus <story-file> <times-file>");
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

    let times_raw = match fs::read_to_string(times_path) {
        Ok(s) => s,
        Err(e) => fail(&format!("{times_path}: error: cannot read file: {e}")),
    };
    let mut times: Vec<f64> = Vec::new();
    for tok in times_raw.split(|c: char| c == ',' || c.is_whitespace()) {
        if tok.is_empty() {
            continue;
        }
        match tok.parse::<f64>() {
            Ok(v) => times.push(v),
            Err(_) => fail(&format!("{times_path}: error: malformed time '{tok}'")),
        }
    }

    let mut samples = String::new();
    for t in &times {
        let rig = sample_story(&story, *t);
        let mut members = String::new();
        for member in &story.scene.cast {
            let state = match sample_member_state(&story, &member.id, *t) {
                Some(s) => s,
                None => fail(&format!("dump_poses_plus: unknown member '{}'", member.id)),
            };
            let placed = match rig.members.iter().find(|m| m.id == member.id) {
                Some(p) => p,
                None => fail(&format!(
                    "dump_poses_plus: member '{}' missing from sampled frame",
                    member.id
                )),
            };
            if !members.is_empty() {
                members.push(',');
            }
            members.push_str(&format!(
                "\"{}\":{{\"pose\":{},\"x\":{},\"yOff\":{},\"groundPointY\":{}}}",
                member.id,
                pose_json(&state.pose),
                fmt_num(state.x),
                fmt_num(state.y_off),
                fmt_num(placed.ground_y),
            ));
        }
        if !samples.is_empty() {
            samples.push(',');
        }
        samples.push_str(&format!(
            "{{\"t\":{},\"members\":{{{members}}}}}",
            fmt_num(*t)
        ));
    }
    println!("{{\"samples\":[{samples}]}}");
}
