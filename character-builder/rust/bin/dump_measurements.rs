//! storyforge / character-builder — Rust preset measurements dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_measurements
//!
//! The Rust half of the Batch 22 measurements gate
//! (tests/PARITY-EPISODE.md section 8): assembles every built-in
//! preset at REST through the canonical path (`scene::resolve_preset`
//! then `character::assemble_character` with `rest_pose`) and
//! writes JSON to stdout in the same shape as the TS dumper:
//!
//!   [{ "preset", "height", "bbox": { "minX", "minY", "maxX", "maxY" } }]
//!
//! `height` is the assembled rig's own height; the guide's width
//! is bbox.maxX - bbox.minX (derived by the comparator, not
//! here). The dumper derives nothing else.
//!
//! The TS half is scripts/dump_measurements.mjs (same shape);
//! scripts/compare_measurements.py compares both and prints the
//! guide table.
//!
//! Wiring (Batch 22 coordinator): rust/Cargo.toml registers this
//! bin as `dump_measurements`.

use std::process::exit;

use storyforge_head::character::{assemble_character, rest_pose};
use storyforge_head::scene::resolve_preset;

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

/// The seven built-in preset ids, in registry order (the same
/// order the TS dumper reads from CHARACTER_PRESETS; `youngster`
/// appended in Batch 23).
const PRESET_IDS: [&str; 7] = [
    "regular-adult",
    "kid",
    "elder",
    "broad-worker",
    "round-belly-dad",
    "tall-slim",
    "youngster",
];

fn main() {
    let mut rows: Vec<String> = Vec::new();
    for id in PRESET_IDS {
        let spec = match resolve_preset(id) {
            Some(spec) => spec,
            None => fail(&format!("dump_measurements: unknown preset '{id}'")),
        };
        let rig = assemble_character(&spec, &rest_pose());
        rows.push(format!(
            "{{\"preset\":{},\"height\":{},\"bbox\":{{\"minX\":{},\"minY\":{},\"maxX\":{},\"maxY\":{}}}}}",
            esc(id),
            fmt_num(rig.height),
            fmt_num(rig.bbox.min.x),
            fmt_num(rig.bbox.min.y),
            fmt_num(rig.bbox.max.x),
            fmt_num(rig.bbox.max.y)
        ));
    }
    println!("[{}]", rows.join(","));
}
