//! storyforge / character-builder — Rust face dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_face
//!
//! Prints one JSON object to stdout (hand-rolled writer — this
//! crate depends on serde only, no serde_json, mirroring the
//! other dumpers):
//!
//!   { "presets": [
//!       { "preset": "<preset-id>",
//!         "face": [
//!           { "name": "face.browLeft", "fill": "#1A1A1A",
//!             "points": [[x, y], ...] },
//!           ... ] },
//!       ... ] }
//!
//! For each of the six built-in presets (in registry order:
//! regular-adult, kid, elder, broad-worker, round-belly-dad,
//! tall-slim), the preset's CharacterSpec is resolved through
//! `scene::resolve_preset` (the canonical preset construction —
//! the same source the scene/story dumpers consume), assembled
//! at REST via `character::assemble_character_rest`, and the
//! FACE ENTRIES of the assembled character are dumped: the
//! entries the render list gains immediately after the head
//! outline (SPEC-FACES render-list law), in their pinned order
//! — face.browLeft, face.browRight, face.eyeLeft, face.eyeRight,
//! face.mouth — each with its name, its fill (the head spec's
//! face colour, default #1A1A1A), and its outline points in BODY
//! space as [x, y] pairs. A preset whose brow style is 'none'
//! emits no brow entries, so its "face" array is shorter; the
//! entry ORDER never changes.
//!
//! This is the Rust half of the SPEC-FACES face dump gate
//! (surface 4): scripts/dump_face.mjs produces the same shape
//! from the TS model (buildRenderList face entries for the same
//! six presets at REST) and the comparator checks names, fills
//! and points agree (tolerance 0.5 rig units; target exact
//! after the canonical 6dp pinning — every number below is
//! emitted through that pinning law, see `fmt_num`).
//!
//! Checks that DO run here, and panic on failure (the
//! dump_assembly precedent): preset resolution (an unknown id
//! in PRESET_IDS is a dumper bug, not a data case), the
//! mutation check (the input spec is unchanged after assembly
//! + face sampling, compared via PartialEq) and stability
//! (assembling and sampling the same preset twice produces
//! identical face entries).
//!
//! DEPENDENCY / WIRING (coordinator, Batch 17 — wired):
//!   * The face sampler is the model-layer sibling
//!     src/wgpu/face.rs, called here through ONE call site:
//!         storyforge_head::face::face_entries(
//!             spec: &HeadSpec, head_origin_body: head::Point)
//!             -> Vec<FaceEntry>
//!     where FaceEntry carries { name, fill, outline } —
//!     `name`: the render-list entry name (e.g. "face.eyeLeft"),
//!     `fill`: the entry's fill colour string, `outline`: the
//!     body-space outline points (head::Point). The head origin
//!     is recovered from the assembled rig by `head_origin`
//!     below — the TS render list's law (renderList.ts
//!     `headTranslationOf`): the placed head outline's first
//!     point minus the head-local outline's first point.
//!   * rust/lib.rs registers the face module:
//!         #[path = "../src/wgpu/face.rs"]
//!         pub mod face;
//!   * rust/Cargo.toml registers this bin:
//!         [[bin]]
//!         name = "dump_face"
//!         path = "bin/dump_face.rs"

use storyforge_head::character::{assemble_character_rest, CharacterRig, CharacterSpec};
use storyforge_head::face::face_entries;
use storyforge_head::head::{self, Point as HeadPoint};
use storyforge_head::scene::resolve_preset;

/// The six built-in preset ids, in registry order (the order
/// `scene::resolve_preset` matches them and the TS preset
/// registry lists them).
const PRESET_IDS: [&str; 6] = [
    "regular-adult",
    "kid",
    "elder",
    "broad-worker",
    "round-belly-dad",
    "tall-slim",
];

// ---------------------------------------------------------------------------
// Number formatting (canonical — the SPEC-RENDER / dump_svg law)
// ---------------------------------------------------------------------------

/// Format one number by the canonical 6dp law: pin to 6 decimal
/// places (round-half-away-from-zero at the 6th place), spell
/// zero as `0` (never `-0`), strip trailing fraction zeros,
/// integers bare. Mirrors `fmt_num` in src/wgpu/svg.rs so the
/// comparator's 6dp pinning sees identical text on both sides.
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

/// JSON-escape a string value (names and hex fills are tame,
/// but the writer stays honest — same law as dump_svg's `esc`).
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

// ---------------------------------------------------------------------------
// Per-preset dump
// ---------------------------------------------------------------------------

/// The head origin in BODY space for an assembled rig, recovered
/// exactly as the TS render list recovers it (renderList.ts
/// `headTranslationOf`): the placed head outline's first point
/// minus the head-local outline's first point — the local
/// outline re-sampled with `head::sample_outline_default`, the
/// same pure function assembly used. (0, 0) when either outline
/// is empty, as in TS. (The coordinator's documented choice for
/// adapting this caller to the face module's real API.)
fn head_origin(spec: &CharacterSpec, rig: &CharacterRig) -> HeadPoint {
    let local = head::sample_outline_default(&spec.head);
    match (rig.outlines.head.first(), local.first()) {
        (Some(placed), Some(local0)) => {
            HeadPoint::new(placed.x - local0[0], placed.y - local0[1])
        }
        _ => HeadPoint::new(0.0, 0.0),
    }
}

fn dump_preset(id: &str, spec: &CharacterSpec) -> String {
    // Mutation + stability checks (dump_assembly precedent).
    let before = spec.clone();
    let rig = assemble_character_rest(spec);
    let entries = face_entries(&spec.head, head_origin(spec, &rig));
    assert_eq!(
        *spec, before,
        "dump_face: assembly/face sampling mutated the {id} input spec"
    );
    let rig2 = assemble_character_rest(spec);
    let entries2 = face_entries(&spec.head, head_origin(spec, &rig2));
    assert_eq!(
        entries.len(),
        entries2.len(),
        "dump_face: re-sampling {id} changed the face entry count"
    );
    for (a, b) in entries.iter().zip(entries2.iter()) {
        assert_eq!(a.name, b.name, "dump_face: {id} face entry name drift");
        assert_eq!(a.fill, b.fill, "dump_face: {id} face entry fill drift");
        assert_eq!(
            a.outline.len(),
            b.outline.len(),
            "dump_face: {id} face entry '{}' point count drift",
            a.name
        );
        for (pa, pb) in a.outline.iter().zip(b.outline.iter()) {
            assert!(
                pa.x == pb.x && pa.y == pb.y,
                "dump_face: {id} face entry '{}' is not stable",
                a.name
            );
        }
    }
    eprintln!("dump_face: {id}: mutation + stability checks OK");

    let mut out = String::new();
    out.push_str(&format!("{{\"preset\":{},\"face\":[", esc(id)));
    for (i, entry) in entries.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!(
            "{{\"name\":{},\"fill\":{},\"points\":[",
            esc(&entry.name),
            esc(&entry.fill),
        ));
        for (j, p) in entry.outline.iter().enumerate() {
            if j > 0 {
                out.push(',');
            }
            out.push_str(&format!("[{},{}]", fmt_num(p.x), fmt_num(p.y)));
        }
        out.push_str("]}");
    }
    out.push_str("]}");
    out
}

fn main() {
    let mut out = String::from("{\"presets\":[");
    for (i, id) in PRESET_IDS.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let spec = resolve_preset(id)
            .unwrap_or_else(|| panic!("dump_face: preset '{id}' did not resolve"));
        out.push_str(&dump_preset(id, &spec));
    }
    out.push_str("]}");
    println!("{out}");
}
