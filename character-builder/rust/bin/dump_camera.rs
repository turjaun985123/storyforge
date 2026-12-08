//! storyforge / character-builder — Rust camera sampling dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_camera -- <script-file> <times-file> <joint-file>
//!
//! Implements the Rust half of the PARITY-CAMERA sections 4-5
//! gates: compiles <script-file> with the Rust DSL compiler
//! (src/wgpu/dsl.rs) and samples the compiled story's camera
//! with story::sample_camera at the times listed in <times-file>
//! (comma- or whitespace-separated seconds, generated from the
//! fixture by scripts/compare_camera.py --gen), printing one
//! JSON object to stdout in the same shape as the TS dumper
//! (scripts/dump_camera.mjs):
//!
//!   { "samples": [{ "t": <n>, "camera": {"x","y","zoom"},
//!                   "screen": {"x","y"} }, ...] }
//!
//! `screen` is the pinned stage joint read from <joint-file>
//! ("<x> <y>", generated from the fixture by compare_camera.py
//! --gen — the adult's handAnchorR from scene-golden) mapped
//! through story::stage_to_screen with the SAMPLED camera — the
//! model-layer transform itself, never re-derived here.
//!
//! This crate depends on serde only (no serde_json), so the
//! output is written by the small hand-rolled writer below,
//! mirroring the dump_dialogue.rs pattern. Compilation failure
//! panics (non-zero exit): the section 3 compile gate proper
//! lives in scripts/compare_camera.py over the dump_dsl outputs;
//! this dumper only feeds sections 4-5.

use std::env;
use std::fs;

use storyforge_head::dsl::compile;
use storyforge_head::story::{sample_camera, stage_to_screen, CameraState};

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
    let script_path =
        env::args().nth(1).expect("usage: dump_camera <script-file> <times-file> <joint-file>");
    let times_path =
        env::args().nth(2).expect("usage: dump_camera <script-file> <times-file> <joint-file>");
    let joint_path =
        env::args().nth(3).expect("usage: dump_camera <script-file> <times-file> <joint-file>");
    let source = fs::read_to_string(&script_path).expect("dump_camera: cannot read script file");
    let times_text = fs::read_to_string(&times_path).expect("dump_camera: cannot read times file");
    let joint_text = fs::read_to_string(&joint_path).expect("dump_camera: cannot read joint file");
    let times: Vec<f64> = times_text
        .split(|c: char| c == ',' || c.is_whitespace())
        .filter(|s| !s.is_empty())
        .map(|s| s.parse::<f64>().expect("dump_camera: bad time in times file"))
        .collect();
    let joint: Vec<f64> = joint_text
        .split_whitespace()
        .map(|s| s.parse::<f64>().expect("dump_camera: bad number in joint file"))
        .collect();
    assert!(joint.len() == 2, "dump_camera: joint file must hold exactly '<x> <y>'");
    let (stage_x, stage_y) = (joint[0], joint[1]);

    let story = compile(&source)
        .unwrap_or_else(|diags| panic!("dump_camera: script failed to compile: {diags:?}"));

    let mut out = String::from("{\"samples\":[");
    for (i, t) in times.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let camera = sample_camera(&story, *t);
        let (sx, sy) = stage_to_screen(&camera, stage_x, stage_y);
        out.push_str(&format!(
            "{{\"camera\":{},\"screen\":{{\"x\":{},\"y\":{}}},\"t\":{}}}",
            camera_json(&camera),
            num64(sx),
            num64(sy),
            num64(*t as f64)
        ));
    }
    out.push_str("]}");
    println!("{out}");
}
