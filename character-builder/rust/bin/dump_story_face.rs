//! storyforge / character-builder — Rust story face dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_story_face -- <story-file> <member-id> <times>
//!
//! The Rust mirror of scripts/dump_story_face.mjs (the TS half of
//! the SPEC-EXPRESSIONS face-geometry gate): compiles the `.story`
//! script with the Rust DSL compiler, samples the story with
//! `story::sample_story` at each requested time, and writes the
//! named member's FACE ENTRIES to stdout in the same shape the TS
//! script emits:
//!
//!   { "story": <story name>, "member": <member-id>,
//!     "samples": [{ "t": <t>, "face": [{ "name", "fill",
//!         "points": [[x, y], ...] }, ...] }, ...] }
//!
//! (The TS script spells each outline as [{"x","y"}, ...] objects;
//! this crate's dumpers spell points as [x, y] pairs — the
//! dump_face precedent — and the comparator normalises both.)
//!
//! The entries are the very entries the Rust SVG renderer paints:
//! `face::face_entries_local` over the sampled member's head spec
//! (whose face is the ACTIVE face at t — the story sampler writes
//! it into the placed member's character), composed with the
//! head's stage-space placement recovered from the placed head
//! outline against the re-sampled local outline, operation for
//! operation as `svg::member_elements` composes them (see
//! `head_placement` below). Points are STAGE space and pinned to
//! 6 decimals by the canonical law (`fmt_num`).
//!
//! Differences from the TS script, by construction: the TS script
//! also accepts a compiled-story `.json` file; this crate has no
//! JSON parser (serde only, no serde_json), so this bin takes the
//! `.story` script only — the CI gate passes the script to both.
//!
//! Fail-loud law (mirrors the TS script): usage errors, an
//! unreadable story file, DSL error diagnostics, a malformed
//! times list, an unknown member id, or a sample yielding NO face
//! entries all print to stderr and exit 1, writing nothing to
//! stdout.
//!
//! Wiring (Batch 18 coordinator): rust/Cargo.toml registers this
//! bin as `dump_story_face`.

use std::env;
use std::fs;
use std::process::exit;

use storyforge_head::character::Point;
use storyforge_head::dsl::compile;
use storyforge_head::face::face_entries_local;
use storyforge_head::head;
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

/// The head's placement in stage space as `(origin_x, origin_y,
/// mirror, scale)` — copied operation-for-operation from
/// src/wgpu/svg.rs `head_placement` (the TS render list's
/// `headPlacementOf` law): scale is the placed/local outline
/// width ratio; mirror is -1 when `placed[0]` sits left of the
/// placed bbox centre; the origin then solves from point 0.
/// `(0, 0, 1, 1)` when either outline is empty.
fn head_placement(placed: &[Point], local: &[[f64; 2]]) -> (f64, f64, f64, f64) {
    if placed.is_empty() || local.is_empty() {
        return (0.0, 0.0, 1.0, 1.0);
    }
    let mut local_min_x = f64::INFINITY;
    let mut local_max_x = f64::NEG_INFINITY;
    for p in local {
        if p[0] < local_min_x {
            local_min_x = p[0];
        }
        if p[0] > local_max_x {
            local_max_x = p[0];
        }
    }
    let mut placed_min_x = f64::INFINITY;
    let mut placed_max_x = f64::NEG_INFINITY;
    for p in placed {
        if p.x < placed_min_x {
            placed_min_x = p.x;
        }
        if p.x > placed_max_x {
            placed_max_x = p.x;
        }
    }
    let local_width = local_max_x - local_min_x;
    let placed_width = placed_max_x - placed_min_x;
    let scale = if local_width > 0.0 {
        placed_width / local_width
    } else {
        1.0
    };
    let placed_centre_x = (placed_min_x + placed_max_x) / 2.0;
    let mirror = if placed[0].x >= placed_centre_x {
        1.0
    } else {
        -1.0
    };
    let origin_x = placed[0].x - mirror * scale * local[0][0];
    let origin_y = placed[0].y - scale * local[0][1];
    (origin_x, origin_y, mirror, scale)
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() != 4 {
        fail("usage: dump_story_face <story-file> <member-id> <times>");
    }
    let story_path = &args[1];
    let member_id = &args[2];
    let times_arg = &args[3];

    let mut times: Vec<f64> = Vec::new();
    for part in times_arg.split(',') {
        let trimmed = part.trim();
        match trimmed.parse::<f64>() {
            Ok(v) if !trimmed.is_empty() && v.is_finite() => times.push(v),
            _ => fail(&format!(
                "dump_story_face: invalid sample time '{part}' in times list '{times_arg}'"
            )),
        }
    }
    if times.is_empty() {
        fail("dump_story_face: times list is empty");
    }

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

    let mut samples_json: Vec<String> = Vec::new();
    for &t in &times {
        let rig = sample_story(&story, t);
        let member = match rig.members.iter().find(|m| m.id == *member_id) {
            Some(m) => m,
            None => fail(&format!(
                "dump_story_face: member '{member_id}' not in sampled cast of story \
                 '{}' (cast: {})",
                story.name,
                rig.members
                    .iter()
                    .map(|m| m.id.as_str())
                    .collect::<Vec<_>>()
                    .join(", ")
            )),
        };
        let local_head = head::sample_outline_default(&member.character.head);
        let (origin_x, origin_y, mirror, scale) =
            head_placement(&member.outlines.head, &local_head);
        let entries = face_entries_local(&member.character.head);
        if entries.is_empty() {
            fail(&format!(
                "dump_story_face: member '{member_id}' produced no face entries at t={t} — \
                 the face surface (SPEC-FACES) is missing or regressed"
            ));
        }
        let mut face_json = String::new();
        for (i, entry) in entries.iter().enumerate() {
            if i > 0 {
                face_json.push(',');
            }
            face_json.push_str(&format!(
                "{{\"name\":{},\"fill\":{},\"points\":[",
                esc(&entry.name),
                esc(&entry.fill),
            ));
            for (j, p) in entry.outline.iter().enumerate() {
                if j > 0 {
                    face_json.push(',');
                }
                let x = origin_x + mirror * scale * p.x;
                let y = origin_y + scale * p.y;
                face_json.push_str(&format!("[{},{}]", fmt_num(x), fmt_num(y)));
            }
            face_json.push_str("]}");
        }
        samples_json.push(format!(
            "{{\"t\":{},\"face\":[{}]}}",
            fmt_num(t),
            face_json
        ));
    }

    println!(
        "{{\"story\":{},\"member\":{},\"samples\":[{}]}}",
        esc(&story.name),
        esc(member_id),
        samples_json.join(",")
    );
}
