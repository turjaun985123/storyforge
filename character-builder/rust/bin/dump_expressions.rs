//! storyforge / character-builder — Rust expression sampling dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_expressions -- <story-file> <times-file>
//!
//! The Rust half of the PARITY-EXPRESSIONS section 4 sampling gate:
//! compiles the `.story` script with the Rust DSL compiler and
//! samples it with `story::sample_story` at each time in
//! <times-file> (comma- or whitespace-separated seconds, the
//! dump_svg times-file convention), writing JSON to stdout:
//!
//!   { "samples": [{ "t": <t>,
//!       "faces": { "<member-id>": <FaceSpec>, ... } }, ...] }
//!
//! Each member's face is the sampled frame's own value: the
//! placed member's `character.head.face` in the sampled scene
//! rig — the face the story sampler resolved by the STEP law
//! (the latest face key at or before t, else the scene
//! character's own head face) and wrote into the frame exactly
//! where the render list / SVG read it. The dumper derives
//! nothing itself. Members appear in cast order.
//!
//! The TS half is scripts/dump_expressions.mjs (same shape);
//! scripts/compare_expressions.py compares both against the
//! fixture's sampling table (style ids per member per time, and
//! the full FaceSpec deep-equal to the named expression's
//! registry entry).
//!
//! Fail-loud law: usage errors, an unreadable file, DSL error
//! diagnostics, or a malformed times file print to stderr and
//! exit 1, writing nothing to stdout.
//!
//! Wiring (Batch 18 coordinator): rust/Cargo.toml registers this
//! bin as `dump_expressions`.

use std::env;
use std::fs;
use std::process::exit;

use storyforge_head::dsl::compile;
use storyforge_head::head::FaceSpec;
use storyforge_head::story::sample_story;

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

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() != 3 {
        fail("usage: dump_expressions <story-file> <times-file>");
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
                "dump_expressions: invalid sample time '{part}' in times file '{times_path}'"
            )),
        }
    }
    if times.is_empty() {
        fail("dump_expressions: times file is empty");
    }

    let mut samples_json: Vec<String> = Vec::new();
    for &t in &times {
        let rig = sample_story(&story, t);
        let mut faces_json: Vec<String> = Vec::new();
        for member in &rig.members {
            faces_json.push(format!(
                "{}:{}",
                esc(&member.id),
                face_json(&member.character.head.face)
            ));
        }
        samples_json.push(format!(
            "{{\"t\":{},\"faces\":{{{}}}}}",
            fmt_num(t),
            faces_json.join(",")
        ));
    }

    println!("{{\"samples\":[{}]}}", samples_json.join(","));
}
