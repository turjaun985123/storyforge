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
//!     src/wgpu/face.rs: `face_entries_local(&HeadSpec)` yields
//!     the head-local entries ({ name, fill, outline }), and
//!     this dumper composes them with the assembled rig's head
//!     placement via `face_entries_body` below — the TS render
//!     list's law (renderList.ts `headPlacementOf`): origin,
//!     facing mirror and scale recovered from the placed head
//!     outline against the head-local outline. (A body-space
//!     rig is never mirrored and never scaled, so there the
//!     recovery reduces to assembly's head translation — but it
//!     is computed by the same formula on both sides, so the
//!     dumped points agree bit-for-bit before pinning.)
//!   * rust/lib.rs registers the face module:
//!         #[path = "../src/wgpu/face.rs"]
//!         pub mod face;
//!   * rust/Cargo.toml registers this bin:
//!         [[bin]]
//!         name = "dump_face"
//!         path = "bin/dump_face.rs"

use storyforge_head::character::{assemble_character_rest, CharacterRig, CharacterSpec};
use storyforge_head::face::{face_entries_local, FaceEntry};
use storyforge_head::head::{self, Point as HeadPoint};
use storyforge_head::scene::resolve_preset;

/// The seven built-in preset ids, in registry order (the order
/// `scene::resolve_preset` matches them and the TS preset
/// registry lists them; `youngster` appended in Batch 23).
const PRESET_IDS: [&str; 7] = [
    "regular-adult",
    "kid",
    "elder",
    "broad-worker",
    "round-belly-dad",
    "tall-slim",
    "youngster",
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

/// The head's placement in BODY space for an assembled rig as
/// `(origin, mirror, scale)`, recovered exactly as the TS
/// render list recovers it (renderList.ts `headPlacementOf`,
/// operation for operation): scale is the placed/local outline
/// width ratio; mirror is -1 when the placed outline's first
/// point sits left of its bbox centre; the origin then solves
/// from point 0. The local outline is re-sampled with
/// `head::sample_outline_default`, the same pure function
/// assembly used. `(origin (0, 0), 1, 1)` when either outline
/// is empty, as in TS. On a body-space rig mirror is always 1
/// and scale always 1, so the composition reduces to assembly's
/// head translation — computed, not assumed.
fn head_placement(spec: &CharacterSpec, rig: &CharacterRig) -> (HeadPoint, f64, f64) {
    let local = head::sample_outline_default(&spec.head);
    let placed = &rig.outlines.head;
    if placed.is_empty() || local.is_empty() {
        return (HeadPoint::new(0.0, 0.0), 1.0, 1.0);
    }
    let mut local_min_x = f64::INFINITY;
    let mut local_max_x = f64::NEG_INFINITY;
    for p in &local {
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
    let origin = HeadPoint::new(
        placed[0].x - mirror * scale * local[0][0],
        placed[0].y - scale * local[0][1],
    );
    (origin, mirror, scale)
}

/// The preset's face entries in BODY space: the face module's
/// head-local entries composed with the rig's head placement
/// (see `head_placement`) — the same composition the TS render
/// list performs for its dump.
fn face_entries_body(spec: &CharacterSpec, rig: &CharacterRig) -> Vec<FaceEntry> {
    let (origin, mirror, scale) = head_placement(spec, rig);
    face_entries_local(&spec.head)
        .into_iter()
        .map(|mut entry| {
            entry.outline = entry
                .outline
                .iter()
                .map(|p| {
                    HeadPoint::new(
                        origin.x + mirror * scale * p.x,
                        origin.y + scale * p.y,
                    )
                })
                .collect();
            entry
        })
        .collect()
}

fn dump_preset(id: &str, spec: &CharacterSpec) -> String {
    // Mutation + stability checks (dump_assembly precedent).
    let before = spec.clone();
    let rig = assemble_character_rest(spec);
    let entries = face_entries_body(spec, &rig);
    assert_eq!(
        *spec, before,
        "dump_face: assembly/face sampling mutated the {id} input spec"
    );
    let rig2 = assemble_character_rest(spec);
    let entries2 = face_entries_body(spec, &rig2);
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
