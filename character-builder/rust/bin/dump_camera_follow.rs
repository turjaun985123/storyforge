//! storyforge / character-builder — Rust camera-follow sampling dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_camera_follow -- <script-file> <times-file>
//!
//! Implements the Rust half of the PARITY-CAMERA-FOLLOW section 4
//! gate: compiles <script-file> with the Rust DSL compiler
//! (src/wgpu/dsl.rs) and, at the times listed in <times-file>
//! (comma- or whitespace-separated seconds, generated from the
//! fixture by scripts/compare_camera_follow.py --gen), samples
//! BOTH the story's camera (story::sample_camera — the function-
//! evaluation follow law) and the followed member's x (the kid,
//! via story::sample_member_state), printing one JSON object to
//! stdout in the same shape as the TS dumper
//! (scripts/dump_camera_follow.mjs):
//!
//!   { "samples": [{ "t": <n>, "camera": {"x","y","zoom"},
//!                   "kidX": <n> }, ...] }
//!
//! This crate depends on serde only (no serde_json), so the
//! output is written by the small hand-rolled writer below,
//! mirroring the dump_camera.rs pattern. Compilation failure
//! panics (non-zero exit): the section 3 compile gate proper
//! lives in scripts/compare_camera_follow.py over the dump_dsl
//! outputs; this dumper only feeds section 4.

use std::env;
use std::fs;

use storyforge_head::dsl::compile;
use storyforge_head::story::{sample_camera, sample_member_state, CameraState};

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

fn camera_json(c: &CameraState) -> String {
    format!(
        "{{\"x\":{},\"y\":{},\"zoom\":{}}}",
        num64(c.x),
        num64(c.y),
        num64(c.zoom)
    )
}

fn main() {
    let script_path = env::args()
        .nth(1)
        .expect("usage: dump_camera_follow <script-file> <times-file>");
    let times_path = env::args()
        .nth(2)
        .expect("usage: dump_camera_follow <script-file> <times-file>");
    let source = fs::read_to_string(&script_path).expect("dump_camera_follow: cannot read script file");
    let times_text = fs::read_to_string(&times_path).expect("dump_camera_follow: cannot read times file");
    let times: Vec<f64> = times_text
        .split(|c: char| c == ',' || c.is_whitespace())
        .filter(|s| !s.is_empty())
        .map(|s| s.parse::<f64>().expect("dump_camera_follow: bad time in times file"))
        .collect();

    let story = compile(&source)
        .unwrap_or_else(|diags| panic!("dump_camera_follow: script failed to compile: {diags:?}"));

    let mut out = String::from("{\"samples\":[");
    for (i, t) in times.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let camera = sample_camera(&story, *t);
        let kid = sample_member_state(&story, "kid", *t)
            .expect("dump_camera_follow: followed member 'kid' cannot be sampled");
        out.push_str(&format!(
            "{{\"camera\":{},\"kidX\":{},\"t\":{}}}",
            camera_json(&camera),
            num64(kid.x),
            num64(*t)
        ));
    }
    out.push_str("]}");
    println!("{out}");
}
