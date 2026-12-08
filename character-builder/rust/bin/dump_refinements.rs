//! storyforge / character-builder — Rust refinements sampling dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_refinements -- <story-file> <times-file>
//!
//! The Rust half of the PARITY-REFINEMENTS gates (sections 3-5),
//! mirroring scripts/dump_refinements.mjs: compiles the `.story`
//! script (the-garden-shift) with the Rust DSL compiler and writes
//! JSON to stdout in the same shape as the TS dumper:
//!
//!   { "elements": { "rainLight": [...], "rainHeavy": [...] },
//!     "samples": [{ "t", "scene",
//!        "weather": { "kind", "intensity"? } | null, "fadeAlpha",
//!        "members": { "<id>": { "present", "x"?, "pose"?,
//!           "facing"?, "holdPresent", "hold?",
//!           "holdFlipPresent", "holdFlip"? } },
//!        "dialogue": [{ "memberId", "text" }] }],
//!     "heldEntry": { "name", "kind", "primitives" } | null }
//!
//! `elements` are the fixture's two pinned weather probes, read
//! straight from scene::weather_elements — a pure function of
//! (kind, intensity, t): rain light at t=2 (45 streaks, speed
//! 600) and rain heavy at t=10 (140 streaks, speed 1200), per
//! SPEC-REFINEMENTS section 1. Member state comes from
//! story::sample_member_state — the model's own step values with
//! their presence laws (hold's three-state Option<Option<String>>:
//! outer None = field absent; hold_flip's Option<bool> is Some
//! exactly when hold is present) — resolved against the ACTIVE
//! scene (the Batch-20 state-carry law); the active scene's
//! weather {kind, intensity} is read off story::active_scene.
//! `heldEntry` is gran's held watering-can entry at t=2 via
//! svg::member_held_entry — the frame renderer's own hold
//! resolution + transform code (flip included).
//!
//! Fail-loud law: usage errors, an unreadable file, DSL error
//! diagnostics, or a malformed times file print to stderr and
//! exit 1, writing nothing to stdout.
//!
//! Wiring: rust/Cargo.toml registers this bin as
//! `dump_refinements` (Batch 31 coordinator).

use std::env;
use std::fs;
use std::process::exit;

use storyforge_head::character::CharacterPose;
use storyforge_head::dsl::compile;
use storyforge_head::scene::{
    resolve_pose, weather_elements, Facing, StagePropPrimitive, WeatherElement, WeatherIntensity,
    WeatherKind,
};
use storyforge_head::story::{
    active_scene, fade_alpha_at, sample_member_state, sample_story_with_dialogue, StorySpec,
};
use storyforge_head::svg::member_held_entry;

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

/// Serialize a weather element (same writer as dump_weather's
/// `element_json`).
fn element_json(e: &WeatherElement) -> String {
    match e {
        WeatherElement::Line { x1, y1, x2, y2 } => format!(
            "{{\"kind\":\"line\",\"x1\":{},\"y1\":{},\"x2\":{},\"y2\":{}}}",
            fmt_num(*x1),
            fmt_num(*y1),
            fmt_num(*x2),
            fmt_num(*y2)
        ),
        WeatherElement::Circle { cx, cy, r } => format!(
            "{{\"kind\":\"circle\",\"cx\":{},\"cy\":{},\"r\":{}}}",
            fmt_num(*cx),
            fmt_num(*cy),
            fmt_num(*r)
        ),
    }
}

/// Serialize a placed prop primitive (same writer as
/// dump_held's `prim_json`).
fn prim_json(prim: &StagePropPrimitive) -> String {
    match prim {
        StagePropPrimitive::Rect {
            x,
            y,
            w,
            h,
            color,
        } => format!(
            "{{\"color\":{},\"h\":{},\"type\":\"rect\",\"w\":{},\"x\":{},\"y\":{}}}",
            esc(color),
            fmt_num(*h),
            fmt_num(*w),
            fmt_num(*x),
            fmt_num(*y)
        ),
        StagePropPrimitive::Circle { cx, cy, r, color } => format!(
            "{{\"color\":{},\"cx\":{},\"cy\":{},\"r\":{},\"type\":\"circle\"}}",
            esc(color),
            fmt_num(*cx),
            fmt_num(*cy),
            fmt_num(*r)
        ),
        StagePropPrimitive::Poly { points, color } => {
            let pts: Vec<String> = points
                .iter()
                .map(|(x, y)| format!("[{},{}]", fmt_num(*x), fmt_num(*y)))
                .collect();
            format!(
                "{{\"color\":{},\"points\":[{}],\"type\":\"poly\"}}",
                esc(color),
                pts.join(",")
            )
        }
    }
}

/// Serialize a CharacterPose in the TS type's field shape (same
/// writer as dump_transitions' `pose_json`).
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
/// TS dumper reads from character/poses' listPoseIds).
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
        fail("usage: dump_refinements <story-file> <times-file>");
    }
    let story_path = &args[1];
    let times_path = &args[2];

    let source = match fs::read_to_string(story_path) {
        Ok(s) => s,
        Err(e) => fail(&format!("{story_path}: error: cannot read file: {e}")),
    };
    let story: StorySpec = match compile(&source) {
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
                "dump_refinements: invalid sample time '{part}' in times file '{times_path}'"
            )),
        }
    }
    if times.is_empty() {
        fail("dump_refinements: times file is empty");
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

    // The two pinned weather probes (SPEC-REFINEMENTS section 1).
    let light = weather_elements(
        Some(WeatherKind::Rain),
        Some(WeatherIntensity::Light),
        2.0,
    );
    let heavy = weather_elements(
        Some(WeatherKind::Rain),
        Some(WeatherIntensity::Heavy),
        10.0,
    );
    let elements_json = format!(
        "{{\"rainLight\":[{}],\"rainHeavy\":[{}]}}",
        light.iter().map(element_json).collect::<Vec<_>>().join(","),
        heavy.iter().map(element_json).collect::<Vec<_>>().join(",")
    );

    let mut samples_json: Vec<String> = Vec::new();
    for &t in &times {
        let sampled = sample_story_with_dialogue(&story, t);
        let scene = active_scene(&story, t);
        let weather_json = match scene.weather {
            Some(kind) => {
                let intensity = match scene.weather_intensity {
                    Some(i) => format!(",\"intensity\":{}", esc(i.id())),
                    None => String::new(),
                };
                format!("{{\"kind\":{}{}}}", esc(kind.id()), intensity)
            }
            None => "null".to_string(),
        };
        let mut members_json: Vec<String> = Vec::new();
        for id in &member_ids {
            let placed = sampled.rig.members.iter().find(|m| &m.id == id);
            let state = sample_member_state(&story, id, t);
            match (placed, state) {
                (Some(_), Some(state)) => {
                    let facing = match state.facing {
                        Facing::Left => "\"left\"",
                        Facing::Right => "\"right\"",
                    };
                    let (hold_present, hold_json) = match &state.hold {
                        Some(inner) => {
                            let value = match inner {
                                Some(kind) => esc(kind),
                                None => "null".to_string(),
                            };
                            (true, format!(",\"hold\":{value}"))
                        }
                        None => (false, String::new()),
                    };
                    let (flip_present, flip_json) = match &state.hold_flip {
                        Some(v) => (true, format!(",\"holdFlip\":{v}")),
                        None => (false, String::new()),
                    };
                    members_json.push(format!(
                        "{}:{{\"present\":true,\"x\":{},\"pose\":{},\"facing\":{},\"holdPresent\":{}{},\"holdFlipPresent\":{}{}}}",
                        esc(id),
                        fmt_num(state.x),
                        pose_out(&state.pose),
                        facing,
                        hold_present,
                        hold_json,
                        flip_present,
                        flip_json
                    ));
                }
                _ => {
                    members_json.push(format!(
                        "{}:{{\"present\":false,\"holdPresent\":false,\"holdFlipPresent\":false}}",
                        esc(id)
                    ));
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
            "{{\"t\":{},\"scene\":{},\"weather\":{},\"fadeAlpha\":{},\"members\":{{{}}},\"dialogue\":[{}]}}",
            fmt_num(t),
            esc(&sampled.scene_name),
            weather_json,
            fmt_num(fade_alpha_at(&story, t)),
            members_json.join(","),
            dialogue_json.join(",")
        ));
    }

    // Gran's flipped held entry at t=2 (the section 4 geometry
    // row), via the frame renderer's own entry builder.
    let held_entry_json = {
        let sampled = sample_story_with_dialogue(&story, 2.0);
        match sampled.rig.members.iter().find(|m| m.id == "gran") {
            Some(member) => match member_held_entry(&story, 2.0, member) {
                Some((kind, prims)) => {
                    let prims_json: Vec<String> = prims.iter().map(prim_json).collect();
                    format!(
                        "{{\"kind\":{},\"name\":{},\"primitives\":[{}]}}",
                        esc(&kind),
                        esc(&format!("held:{kind}")),
                        prims_json.join(",")
                    )
                }
                None => "null".to_string(),
            },
            None => fail("dump_refinements: gran is not placed at t=2"),
        }
    };

    println!(
        "{{\"elements\":{},\"samples\":[{}],\"heldEntry\":{}}}",
        elements_json,
        samples_json.join(","),
        held_entry_json
    );
}
