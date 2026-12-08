//! storyforge / character-builder — Rust interiors sampling + placed-prop dumper (CI harness).
//!
//! Usage: cargo run --bin dump_interiors -- <script-file> <times-file>
//!
//! Implements the Rust half of the PARITY-INTERIORS gates
//! (sections 4 and 5), mirroring scripts/dump_interiors.mjs:
//! compiles <script-file> (the-visit) with the Rust DSL compiler
//! (src/wgpu/dsl.rs) and prints one JSON object to stdout:
//!
//!   { "samples": [{ "t", "members": { <id>: { "holdPresent",
//!        "hold", "x", "pose" } } }],
//!     "placedProps": [ { "id", "kind", "layer", "primitives" } ],
//!     "drawOrder": [...] }
//!
//! `samples` reads each member through story::sample_member_state
//! — the model's own sampling law (hold is the Batch-26 STEP law,
//! the three-state Option<Option<String>>: outer None = field
//! absent, Some(None) = explicit null, Some(Some(kind)) =
//! holding). A member with NO track (the elder) reports its seed
//! x, holdPresent false, and pose null — mirroring the TS dumper
//! (its pose is scene state; the fixture pins no pose for it).
//! `placedProps` + `drawOrder` come from scene::assemble_scene
//! over the compiled scene — the same assembly the PROPS gate's
//! dump_props exercises.
//!
//! This crate depends on serde only (no serde_json), so the
//! output is written by the small hand-rolled writer below,
//! mirroring the dump_held.rs pattern. Compilation failure
//! panics (non-zero exit): the section 3 compile gate proper
//! lives in scripts/compare_interiors.py over the dump_dsl
//! outputs; this dumper only feeds sections 4 and 5.

use std::env;
use std::fs;

use storyforge_head::character::CharacterPose;
use storyforge_head::dsl::compile;
use storyforge_head::scene::{assemble_scene, PropLayer, StagePropPrimitive};
use storyforge_head::story::{sample_member_state, StorySpec};

fn num64(v: f64) -> String {
    // Pin to 6 decimals before printing (the canonical law's
    // precision), mirroring dump_dsl.rs's num64.
    let r = (v * 1e6).round() / 1e6;
    if r == r.trunc() && r.abs() < 1e15 {
        format!("{}", r as i64)
    } else {
        format!("{}", r)
    }
}

fn esc(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            _ => out.push(c),
        }
    }
    out
}

fn prim_json(prim: &StagePropPrimitive) -> String {
    match prim {
        StagePropPrimitive::Rect {
            x,
            y,
            w,
            h,
            color,
        } => format!(
            "{{\"color\":\"{}\",\"h\":{},\"type\":\"rect\",\"w\":{},\"x\":{},\"y\":{}}}",
            esc(color),
            num64(*h),
            num64(*w),
            num64(*x),
            num64(*y)
        ),
        StagePropPrimitive::Circle { cx, cy, r, color } => format!(
            "{{\"color\":\"{}\",\"cx\":{},\"cy\":{},\"r\":{},\"type\":\"circle\"}}",
            esc(color),
            num64(*cx),
            num64(*cy),
            num64(*r)
        ),
        StagePropPrimitive::Poly { points, color } => {
            let pts: Vec<String> = points
                .iter()
                .map(|(x, y)| format!("[{},{}]", num64(*x), num64(*y)))
                .collect();
            format!(
                "{{\"color\":\"{}\",\"points\":[{}],\"type\":\"poly\"}}",
                esc(color),
                pts.join(",")
            )
        }
    }
}

fn pose_json(pose: &CharacterPose) -> String {
    format!(
        "{{\"armLeft\":{{\"elbowBend\":{},\"shoulderAngle\":{}}},\
         \"armRight\":{{\"elbowBend\":{},\"shoulderAngle\":{}}},\
         \"legLeft\":{{\"hipAngle\":{},\"kneeBend\":{}}},\
         \"legRight\":{{\"hipAngle\":{},\"kneeBend\":{}}},\
         \"torsoBend\":{},\"torsoLean\":{}}}",
        num64(pose.arm_left.elbow_bend),
        num64(pose.arm_left.shoulder_angle),
        num64(pose.arm_right.elbow_bend),
        num64(pose.arm_right.shoulder_angle),
        num64(pose.leg_left.hip_angle),
        num64(pose.leg_left.knee_bend),
        num64(pose.leg_right.hip_angle),
        num64(pose.leg_right.knee_bend),
        num64(pose.torso_bend),
        num64(pose.torso_lean),
    )
}

fn member_sample_json(story: &StorySpec, member_id: &str, t: f64) -> String {
    let has_track = story
        .tracks
        .iter()
        .any(|tr| tr.member_id == member_id);
    let state = sample_member_state(story, member_id, t)
        .unwrap_or_else(|| panic!("dump_interiors: member '{member_id}' cannot be sampled"));
    let (present, hold) = match &state.hold {
        None => (false, "null".to_string()),
        Some(None) => (true, "null".to_string()),
        Some(Some(kind)) => (true, format!("\"{}\"", esc(kind))),
    };
    // Mirror the TS dumper: a trackless member's pose is scene
    // state, reported as null (the fixture pins no pose for it).
    let pose = if has_track {
        pose_json(&state.pose)
    } else {
        "null".to_string()
    };
    format!(
        "{{\"hold\":{},\"holdPresent\":{},\"pose\":{},\"x\":{}}}",
        hold,
        present,
        pose,
        num64(state.x)
    )
}

fn compile_or_panic(path: &str, label: &str) -> StorySpec {
    let source = fs::read_to_string(path)
        .unwrap_or_else(|_| panic!("dump_interiors: cannot read {label} file {path}"));
    compile(&source)
        .unwrap_or_else(|diags| panic!("dump_interiors: {label} failed to compile: {diags:?}"))
}

fn main() {
    let script_path = env::args()
        .nth(1)
        .expect("usage: dump_interiors <script-file> <times-file>");
    let times_path = env::args()
        .nth(2)
        .expect("usage: dump_interiors <script-file> <times-file>");
    let times_text =
        fs::read_to_string(&times_path).expect("dump_interiors: cannot read times file");
    let times: Vec<f64> = times_text
        .split(|c: char| c == ',' || c.is_whitespace())
        .filter(|s| !s.is_empty())
        .map(|s| {
            s.parse::<f64>()
                .expect("dump_interiors: bad time in times file")
        })
        .collect();

    let story = compile_or_panic(&script_path, "the-visit");
    let member_ids: Vec<String> = story.scene.cast.iter().map(|m| m.id.clone()).collect();

    let mut out = String::from("{\"samples\":[");
    for (i, t) in times.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str("{\"members\":{");
        for (j, id) in member_ids.iter().enumerate() {
            if j > 0 {
                out.push(',');
            }
            out.push_str(&format!(
                "\"{}\":{}",
                esc(id),
                member_sample_json(&story, id, *t)
            ));
        }
        out.push_str(&format!("}},\"t\":{}}}", num64(*t)));
    }

    let rig = assemble_scene(&story.scene);
    out.push_str("],\"placedProps\":[");
    for (i, p) in rig.props.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let prims: Vec<String> = p.primitives.iter().map(prim_json).collect();
        let layer = match p.layer {
            PropLayer::Back => "back",
            PropLayer::Front => "front",
        };
        out.push_str(&format!(
            "{{\"id\":\"{}\",\"kind\":\"{}\",\"layer\":\"{}\",\"primitives\":[{}]}}",
            esc(&p.id),
            esc(p.kind.id()),
            esc(layer),
            prims.join(",")
        ));
    }
    out.push_str("],\"drawOrder\":[");
    for (i, d) in rig.draw_order.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!("\"{}\"", esc(d)));
    }
    out.push_str("]}");
    println!("{out}");
}
