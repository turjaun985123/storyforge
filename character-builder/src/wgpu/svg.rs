//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — RENDER / EXPORT (Batch 16),
//! wgpu (Rust) mirror of the SVG frame renderer.
//!
//! This file is the Rust half of the shared SVG renderer defined
//! in `SPEC-RENDER.md`. [`render_frame_svg`] evaluates a story at
//! one instant (via `story::sample_story` for the stage-space rig,
//! `story::sample_camera` for the view, and
//! `story::active_dialogue` for the caption) and serialises the
//! frame as ONE deterministic SVG string. The output must be
//! BYTE-IDENTICAL to the TS `renderFrameSvg` for the same story
//! and `t` (the render fixture pins full SVG strings at fixed
//! times and both backends are compared against them) — so every
//! formatting choice below is law, not taste:
//!
//!   * Document: `<svg xmlns="http://www.w3.org/2000/svg"
//!     viewBox="0 0 1080 1920" width="1080" height="1920">`, then
//!     ONE world group, then the caption (screen space, OUTSIDE
//!     the world group), then `</svg>`. Elements are joined with
//!     '\n', there is no indentation and no trailing space, and
//!     the string ends with a final '\n'.
//!   * World group: `<g transform="translate(540 960) scale(z)
//!     translate(-cx -cy)">` from the SAMPLED (clamped) camera
//!     state — always emitted, even for the static camera (one
//!     code path; SPEC-RENDER).
//!   * Paint order is the rig's `draw_order`, never re-sorted:
//!     background shapes, then BACK props, then cast members,
//!     then FRONT props. A member paints its parts in the
//!     canonical character draw order (legs, feet when present,
//!     torso, arms, hands, head — the order `character.rs`
//!     assembles and the TS `buildRenderList` iterates), each
//!     part as ONE `<path>` with the fill from the member's
//!     resolved spec (the TS render list's colour law; an absent
//!     hand spec falls back to the default hand style's fill
//!     `#FFFFFF`, mirroring `DEFAULT_HAND_STYLE` in
//!     `src/character/renderList.ts`).
//!   * Face entries (SPEC-FACES, Batch 17): immediately after a
//!     member's head path, the face features paint in the spec
//!     order browLeft, browRight, eyeLeft, eyeRight, mouth —
//!     one `<path>` per entry, through the same `path_element`
//!     writer as every other part (byte format identical). The
//!     entries come from `crate::face` (`face_entries` over the
//!     member's head spec and the head origin in stage space),
//!     mirroring the face entries the TS `buildRenderList`
//!     appends after the head entry; a head whose brow style is
//!     `none` yields no brow entries (the face module omits
//!     them). The head origin is recovered exactly as the TS
//!     render list recovers it (renderList.ts
//!     `headTranslationOf`): the placed head outline's first
//!     point minus the head-local outline's first point, (0, 0)
//!     when either outline is empty. Fill is each entry's own
//!     fill (the face module's `FACE_FEATURE_FILL`): SPEC-FACES
//!     pins the head spec's face colour with a `#1A1A1A`
//!     default, and `HeadSpec` authors no face-colour field, so
//!     the default always applies in v1.
//!   * Element forms (attribute order is fixed as written):
//!       rect:    `<rect x=".." y=".." width=".." height=".." fill=".."/>`
//!       circle:  `<circle cx=".." cy=".." r=".." fill=".."/>`
//!       polygon: `<polygon points="x,y x,y .." fill=".."/>`
//!       path:    `<path d="M x y L x y .. Z" fill=".."/>`
//!   * Caption: when at least one dialogue line is active, the
//!     players' pick — the LATEST-starting active line, ties to
//!     the later line in story order (SPEC-DIALOGUE player law) —
//!     rendered as the pinned rounded rect + centred text, with
//!     the caption string `memberId: text` XML-escaped.
//!
//! NUMBER FORMATTING (the canonical law, shared with the DSL
//! canonical JSON): a value is pinned to 6 decimal places
//! (round-half-away-from-zero at the 6th place, via
//! `(v * 1e6).round() / 1e6`), a pinned zero is spelled `0`
//! (never `-0`), trailing zeros in the fraction are stripped,
//! and integers are bare (no decimal point). See [`fmt_num`].
//!
//! No crates beyond `serde` (unused here). No local builds/tests
//! were run for this file (workspace law: CI is the only judge).

use crate::character::{CharacterOutlines, CharacterSpec, Point};
use crate::scene::{BackgroundShape, PlacedMember, SceneRig, StagePropPrimitive};
use crate::story::{active_dialogue, sample_camera, sample_story, StorySpec};

// ---------------------------------------------------------------------------
// Number formatting (canonical — see the header)
// ---------------------------------------------------------------------------

/// Format one number by the canonical 6dp law: pin to 6 decimal
/// places, spell zero as `0`, strip trailing fraction zeros,
/// integers bare. Mirrors the TS formatter in `src/render/svg.ts`
/// (and the canonical JSON number law the DSL fixtures pin).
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

/// XML-escape text content: `&` first (it introduces the other
/// entities), then `<`, `>`, `"` (SPEC-RENDER pins all four).
fn escape_text(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for ch in text.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            _ => out.push(ch),
        }
    }
    out
}

// ---------------------------------------------------------------------------
// Element writers (attribute order is law — see the header)
// ---------------------------------------------------------------------------

fn rect_element(x: f64, y: f64, w: f64, h: f64, fill: &str) -> String {
    format!(
        "<rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"{}\"/>",
        fmt_num(x),
        fmt_num(y),
        fmt_num(w),
        fmt_num(h),
        fill,
    )
}

fn circle_element(cx: f64, cy: f64, r: f64, fill: &str) -> String {
    format!(
        "<circle cx=\"{}\" cy=\"{}\" r=\"{}\" fill=\"{}\"/>",
        fmt_num(cx),
        fmt_num(cy),
        fmt_num(r),
        fill,
    )
}

fn polygon_element(points: &[(f64, f64)], fill: &str) -> String {
    let pts: Vec<String> = points
        .iter()
        .map(|&(x, y)| format!("{},{}", fmt_num(x), fmt_num(y)))
        .collect();
    format!("<polygon points=\"{}\" fill=\"{}\"/>", pts.join(" "), fill)
}

/// One part outline as a closed path: `M` on the first point,
/// `L` on every later point, `Z` to close (SPEC-RENDER).
fn path_element(outline: &[Point], fill: &str) -> String {
    let mut d = String::new();
    for (i, p) in outline.iter().enumerate() {
        if i > 0 {
            d.push(' ');
        }
        d.push_str(if i == 0 { "M " } else { "L " });
        d.push_str(&fmt_num(p.x as f64));
        d.push(' ');
        d.push_str(&fmt_num(p.y as f64));
    }
    d.push_str(" Z");
    format!("<path d=\"{d}\" fill=\"{fill}\"/>")
}

// ---------------------------------------------------------------------------
// Paint pieces
// ---------------------------------------------------------------------------

fn background_elements(rig: &SceneRig, out: &mut Vec<String>) {
    for shape in &rig.background {
        match shape {
            BackgroundShape::Rect {
                x,
                y,
                width,
                height,
                fill,
                ..
            } => out.push(rect_element(
                *x as f64,
                *y as f64,
                *width as f64,
                *height as f64,
                fill,
            )),
            BackgroundShape::Circle { cx, cy, r, fill, .. } => {
                out.push(circle_element(*cx as f64, *cy as f64, *r as f64, fill))
            }
        }
    }
}

fn prop_elements(rig: &SceneRig, prop_id: &str, out: &mut Vec<String>) {
    let Some(prop) = rig.props.iter().find(|p| p.id == prop_id) else {
        return;
    };
    for prim in &prop.primitives {
        match prim {
            StagePropPrimitive::Rect {
                x,
                y,
                w,
                h,
                color,
            } => out.push(rect_element(*x, *y, *w, *h, color)),
            StagePropPrimitive::Circle { cx, cy, r, color } => {
                out.push(circle_element(*cx, *cy, *r, color))
            }
            StagePropPrimitive::Poly { points, color } => {
                out.push(polygon_element(points, color))
            }
        }
    }
}

/// The fill for one part of a member, from its RESOLVED spec —
/// the TS render list's colour law. An absent hand spec falls
/// back to the default (round, size 13) hand style's fill.
fn part_fill(spec: &CharacterSpec, part: &str) -> String {
    const DEFAULT_HAND_FILL: &str = "#FFFFFF";
    match part {
        "legLeft" => spec.leg_left.fill.clone(),
        "legRight" => spec.leg_right.fill.clone(),
        "footLeft" => spec
            .foot_left
            .as_ref()
            .map(|f| f.fill.clone())
            .unwrap_or_default(),
        "footRight" => spec
            .foot_right
            .as_ref()
            .map(|f| f.fill.clone())
            .unwrap_or_default(),
        "torso" => spec.torso.fill.clone(),
        "armLeft" => spec.arm_left.fill.clone(),
        "armRight" => spec.arm_right.fill.clone(),
        "handLeft" => spec
            .hand_left
            .as_ref()
            .map(|h| h.fill.clone())
            .unwrap_or_else(|| DEFAULT_HAND_FILL.to_string()),
        "handRight" => spec
            .hand_right
            .as_ref()
            .map(|h| h.fill.clone())
            .unwrap_or_else(|| DEFAULT_HAND_FILL.to_string()),
        "head" => spec.head.fill.clone(),
        _ => String::new(),
    }
}

fn member_elements(member: &PlacedMember, out: &mut Vec<String>) {
    let o: &CharacterOutlines = &member.outlines;
    // Canonical character draw order (SPEC-ASSEMBLY): legs, feet
    // (only when present), torso, arms, hands, head — the order
    // `character::assemble_character` emits in its draw_order and
    // the TS buildRenderList iterates. Feet with no outline are
    // skipped, exactly as the render list skips absent parts.
    let parts: [(&str, Option<&Vec<Point>>); 10] = [
        ("legLeft", Some(&o.leg_left)),
        ("legRight", Some(&o.leg_right)),
        ("footLeft", o.foot_left.as_ref()),
        ("footRight", o.foot_right.as_ref()),
        ("torso", Some(&o.torso)),
        ("armLeft", Some(&o.arm_left)),
        ("armRight", Some(&o.arm_right)),
        ("handLeft", Some(&o.hand_left)),
        ("handRight", Some(&o.hand_right)),
        ("head", Some(&o.head)),
    ];
    for (part, outline) in parts {
        if let Some(outline) = outline {
            out.push(path_element(outline, &part_fill(&member.character, part)));
        }
    }
    // Face entries (SPEC-FACES): immediately after the head
    // path, in the face module's spec order (browLeft,
    // browRight, eyeLeft, eyeRight, mouth — brow entries absent
    // when the brow style is `none`), each as ONE path through
    // the same writer as the parts above, filled with the
    // entry's own fill. Mirrors the TS buildRenderList appending
    // its `face.*` entries after the head entry.
    //
    // ORIGIN RECOVERY (the coordinator's documented choice): the
    // face module wants the head-local origin in stage space.
    // It is recovered exactly as the TS render list recovers it
    // (renderList.ts `headTranslationOf`): the placed head
    // outline's first point minus the head-local outline's first
    // point — the local outline re-sampled with
    // `head::sample_outline_default`, the same pure function
    // assembly used. (0, 0) when either outline is empty, as in
    // TS. The face module's outlines are `head::Point`s; they
    // are converted to the assembly `Point` for the shared path
    // writer.
    let local_head = crate::head::sample_outline_default(&member.character.head);
    let head_origin = match (o.head.first(), local_head.first()) {
        (Some(placed), Some(local)) => {
            crate::head::Point::new(placed.x - local[0], placed.y - local[1])
        }
        _ => crate::head::Point::new(0.0, 0.0),
    };
    for entry in crate::face::face_entries(&member.character.head, head_origin) {
        let outline: Vec<Point> = entry
            .outline
            .iter()
            .map(|p| Point::new(p.x, p.y))
            .collect();
        out.push(path_element(&outline, &entry.fill));
    }
}

// ---------------------------------------------------------------------------
// The renderer
// ---------------------------------------------------------------------------

/// Render the story's frame at time `t` as an SVG string,
/// byte-identical to the TS `renderFrameSvg(story, t)`
/// (SPEC-RENDER — see the module header for the full formatting
/// law). `t` is clamped by the samplers, exactly as in the TS
/// sample path. The story is never mutated.
pub fn render_frame_svg(story: &StorySpec, t: f64) -> String {
    let rig: SceneRig = sample_story(story, t);
    let camera = sample_camera(story, t);

    let mut lines: Vec<String> = Vec::new();
    lines.push(
        "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1080 1920\" \
         width=\"1080\" height=\"1920\">"
            .to_string(),
    );
    lines.push(format!(
        "<g transform=\"translate(540 960) scale({}) translate({} {})\">",
        fmt_num(camera.zoom),
        fmt_num(-camera.x),
        fmt_num(-camera.y),
    ));

    // Paint in the rig's draw order, never re-sorted: background,
    // back props, cast, front props.
    for entry in &rig.draw_order {
        if entry == "background" {
            background_elements(&rig, &mut lines);
        } else if let Some(prop_id) = entry.strip_prefix("prop:") {
            prop_elements(&rig, prop_id, &mut lines);
        } else if let Some(member) = rig.members.iter().find(|m| &m.id == entry) {
            member_elements(member, &mut lines);
        }
    }
    lines.push("</g>".to_string());

    // Caption (screen space, outside the world group): the
    // latest-starting active line wins; ties go to the later
    // line in story order (SPEC-DIALOGUE player law).
    let active = active_dialogue(story, t);
    if let Some(line) = active
        .iter()
        .enumerate()
        .max_by(|(ia, a), (ib, b)| {
            a.start
                .partial_cmp(&b.start)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| ia.cmp(ib))
        })
        .map(|(_, line)| line)
    {
        lines.push(
            "<rect x=\"90\" y=\"1560\" width=\"900\" height=\"110\" rx=\"24\" \
             fill=\"#000000\" opacity=\"0.72\"/>"
                .to_string(),
        );
        lines.push(format!(
            "<text x=\"540\" y=\"1630\" font-size=\"44\" fill=\"#FFFFFF\" \
             text-anchor=\"middle\" font-family=\"sans-serif\">{}</text>",
            escape_text(&format!("{}: {}", line.member_id, line.text)),
        ));
    }

    lines.push("</svg>".to_string());
    let mut out = lines.join("\n");
    out.push('\n');
    out
}
