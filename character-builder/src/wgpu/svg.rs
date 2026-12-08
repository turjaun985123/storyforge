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
//!     entries come from `crate::face` (`face_entries_local`
//!     over the member's head spec, composed with the head's
//!     placement in stage space), mirroring the face entries
//!     the TS `buildRenderList` appends after the head entry; a
//!     head whose brow style is `none` yields no brow entries
//!     (the face module omits them). The placement (origin,
//!     facing mirror, scale) is recovered exactly as the TS
//!     render list recovers it (renderList.ts
//!     `headPlacementOf`, see `head_placement` below): a
//!     translation-only recovery lands the face outside a
//!     left-facing member's head, because scene placement
//!     mirrors the outline point-for-point. Fill is each
//!     entry's own fill (the face module's
//!     `FACE_FEATURE_FILL`): SPEC-FACES pins the head spec's
//!     face colour with a `#1A1A1A` default, and `HeadSpec`
//!     authors no face-colour field, so the default always
//!     applies in v1.
//!   * Held props (SPEC-HELD, Batch 26): when the member's
//!     resolved `hold` at `t` names a prop kind, the kind's
//!     registry primitives paint as the render list's
//!     `held:<kind>` entry — immediately AFTER the member's
//!     handRight path and BEFORE its head path — one SVG
//!     element per primitive, in registry order, through the
//!     same element writers as the placed scene props. The
//!     placed rig carries no hold field (unlike the face, the
//!     hold has no character-spec slot for `sample_story` to
//!     apply it into), so the renderer resolves the STEP value
//!     from the member's authored track itself — the latest
//!     hold-carrying key at or before the clamped `t`, exactly
//!     the `active_face_at` scan applied to `Keyframe::hold`;
//!     an absent value or an explicit `null` (empty hands)
//!     paints nothing, and a story without hold keys renders
//!     byte-identically to before this batch. Transform law
//!     (SPEC-HELD): the prop's local bottom-centre sits at the
//!     member's stage-space RIGHT hand anchor
//!     (`joints.hand_anchor_r`, which the placement and the
//!     yOff shift have already landed in stage space); a local
//!     point `(lx, ly)` lands at `(anchor.x + mirror * lx * s,
//!     anchor.y - ly * s)` with `s = 0.55 * scale`, where
//!     `mirror` (the facing sign) and `scale` (the member
//!     scale) are the head placement's recovered values — the
//!     same recovery the face entries compose with, so the
//!     held prop mirrors and scales with the member exactly
//!     as its face does. A hold value that names no registry
//!     kind paints nothing (validation rejects such stories;
//!     the renderer stays total).
//!   * Hold flip (SPEC-REFINEMENTS §2, Batch 31): when the
//!     member's resolved `holdFlip` at `t` is true, the held
//!     prop's local x is mirrored (lx → −lx) BEFORE the facing
//!     mirror is applied — the flip composes with facing, so
//!     flip + facing-left returns the prop to its unflipped
//!     orientation (its position law is unchanged apart from
//!     the prop's own geometry). The renderer resolves the
//!     flip with the story layer's combined scan
//!     (`active_hold_flip`: a hold-carrying key sets the flip
//!     with the hold, a flip-only key updates it alone); a
//!     never-set flip resolves to false, so stories without
//!     hold keys render byte-identically to before this
//!     batch. In
//!     `held_entry_primitives` the flip folds into the mirror
//!     sign before any primitive is transformed — operation
//!     for operation the composition flip-then-facing,
//!     including the rect left-edge choice, which depends only
//!     on the combined sign.
//!   * Element forms (attribute order is fixed as written):
//!       rect:    `<rect x=".." y=".." width=".." height=".." fill=".."/>`
//!       circle:  `<circle cx=".." cy=".." r=".." fill=".."/>`
//!       polygon: `<polygon points="x,y x,y .." fill=".."/>`
//!       path:    `<path d="M x y L x y .. Z" fill=".."/>`
//!   * Weather (SPEC-WEATHER §1, Batch 25): when the ACTIVE
//!     scene carries a `weather` kind, its elements
//!     (`scene::weather_elements`, a pure function of (kind,
//!     intensity, t) shared with the TS helper — the scene's
//!     `weather_intensity` scales the count and fall speed,
//!     Batch 31, SPEC-REFINEMENTS §1) paint in SCREEN space — after
//!     the world group closes, before the fade overlay and the
//!     caption — one element per line, in list order:
//!       line:   `<line x1=".." y1=".." x2=".." y2=".."
//!               stroke="#FFFFFF" stroke-width="3" opacity="0.35"/>`
//!       circle: `<circle cx=".." cy=".." r=".."
//!               fill="#FFFFFF" opacity="0.85"/>`
//!     A weather-free scene emits nothing (no group, no marker),
//!     so pre-Batch-25 frames stay byte-identical.
//!   * Caption: when at least one dialogue line is active, the
//!     players' pick — the LATEST-starting active line, ties to
//!     the later line in story order (SPEC-DIALOGUE player law) —
//!     rendered as the pinned rounded rect + centred text, with
//!     the caption string `memberId: text` XML-escaped.
//!   * Fade overlay (SPEC-WEATHER, Batch 25): when the story's
//!     fade alpha at `t` ([`fade_alpha_at`]) is greater than 0,
//!     ONE black full-stage rect paints in screen space AFTER
//!     the weather group and BEFORE the caption group:
//!     `<rect x="0" y="0" width="1080" height="1920"
//!     fill="#000000" opacity="a"/>` with `a` formatted by the
//!     canonical number law. At alpha 0 — every hard-cut story,
//!     and every instant outside a fade window — NO element is
//!     emitted, so pre-Batch-25 frames stay byte-identical.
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
use crate::scene::{
    prop_primitives, weather_elements, BackgroundShape, PlacedMember, PropKind, PropPrimitive,
    SceneRig, StagePropPrimitive, WeatherElement,
};
use crate::story::{
    active_dialogue, active_scene, fade_alpha_at, sample_camera, sample_story, StorySpec,
};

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

/// The weather elements of the ACTIVE scene at `t`, in screen
/// space (SPEC-WEATHER §1): one element per weather element, in
/// `weather_elements` list order — rain streaks as `<line>`s
/// (stroke #FFFFFF, width 3, opacity 0.35), snow flakes as
/// `<circle>`s (fill #FFFFFF, opacity 0.85), the paint attributes
/// the spec pins per kind. The scene's `weather_intensity`
/// (Batch 31) rides along into the element function — count and
/// fall speed only. A weather-free active scene yields no
/// elements at all, so its frames stay byte-identical to their
/// pre-Batch-25 form.
fn weather_svg_elements(story: &StorySpec, t: f64, out: &mut Vec<String>) {
    // The field is evaluated at the story's CLAMPED sample time
    // (the same time `sample_story` clamped to, so the field
    // matches the frame) — the TS renderer's
    // `clampStoryTime(story, t)`, spelled out here because
    // story.rs's `clamp_t` is module-private. The clamped time
    // also selects the active scene, exactly as the frame's
    // sampled scene was selected.
    let t = if t.is_nan() {
        0.0
    } else {
        t.clamp(0.0, story.duration.max(0.0))
    };
    let scene = active_scene(story, t);
    for element in weather_elements(scene.weather, scene.weather_intensity, t) {
        match element {
            WeatherElement::Line { x1, y1, x2, y2 } => out.push(format!(
                "<line x1=\"{}\" y1=\"{}\" x2=\"{}\" y2=\"{}\" \
                 stroke=\"#FFFFFF\" stroke-width=\"3\" opacity=\"0.35\"/>",
                fmt_num(x1),
                fmt_num(y1),
                fmt_num(x2),
                fmt_num(y2),
            )),
            WeatherElement::Circle { cx, cy, r } => out.push(format!(
                "<circle cx=\"{}\" cy=\"{}\" r=\"{}\" fill=\"#FFFFFF\" opacity=\"0.85\"/>",
                fmt_num(cx),
                fmt_num(cy),
                fmt_num(r),
            )),
        }
    }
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

/// One stage-space prop primitive as an SVG element — the
/// single element-writing match shared by placed scene props
/// (`prop_elements`) and held props (`held_prop_elements`), so
/// the two paths can never drift in element form.
fn stage_primitive_element(prim: &StagePropPrimitive) -> String {
    match prim {
        StagePropPrimitive::Rect {
            x,
            y,
            w,
            h,
            color,
        } => rect_element(*x, *y, *w, *h, color),
        StagePropPrimitive::Circle { cx, cy, r, color } => {
            circle_element(*cx, *cy, *r, color)
        }
        StagePropPrimitive::Poly { points, color } => polygon_element(points, color),
    }
}

fn prop_elements(rig: &SceneRig, prop_id: &str, out: &mut Vec<String>) {
    let Some(prop) = rig.props.iter().find(|p| p.id == prop_id) else {
        return;
    };
    for prim in &prop.primitives {
        out.push(stage_primitive_element(prim));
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

/// The member's resolved held prop kind at time `t`
/// (SPEC-HELD): the value of the LATEST keyframe on the
/// member's track with `key.t <= t` that carries a `hold`, or
/// `None` when no key up to `t` carries one, or when the
/// latest such key emptied the hand (`hold: null`). Hold is a
/// STEP: it changes exactly at a hold key's `t` and never
/// blends. This is the `active_face_at` scan applied to the
/// three-state `Keyframe::hold`, taken at the story's CLAMPED
/// sample time (spelled out here as in `weather_svg_elements`,
/// because story.rs's `clamp_t` is module-private) — the same
/// value the model's sampled member state carries, resolved
/// here because the placed rig has no slot for it.
fn active_hold(story: &StorySpec, member_id: &str, t: f64) -> Option<String> {
    let t = if t.is_nan() {
        0.0
    } else {
        t.clamp(0.0, story.duration.max(0.0))
    };
    let track = story.tracks.iter().find(|tr| tr.member_id == member_id)?;
    let mut active: Option<&Option<String>> = None;
    for key in &track.keys {
        if key.t <= t {
            if let Some(hold) = &key.hold {
                active = Some(hold);
            }
        }
    }
    active.and_then(|hold| hold.clone())
}

/// The member's resolved hold flip at time `t`
/// (SPEC-REFINEMENTS §2): the flip state of the member's
/// track at the clamped `t`, resolved with the story layer's
/// law key for key (the TS renderer's `activeHoldStateAt`
/// scan, mirroring `resolveTrack`): a key carrying `hold`
/// sets the flip WITH the hold — its own `holdFlip` when it
/// carries one, `false` when it does not, and `false`
/// unconditionally when the hold is `null` (`hold none` clears
/// both); a key carrying `holdFlip` without `hold` updates
/// the flip state alone. `false` when nothing ever set it.
/// Resolved here for the same reason as the hold itself — the
/// placed rig has no slot for it. The model's sampled member
/// state carries the same state via
/// `story::active_hold_flip_at`; the two scans agree by
/// construction. The returned flip is meaningful only beside
/// a held kind (see [`active_hold`]); beside an empty or
/// never-authored hand no entry is built from it.
fn active_hold_flip(story: &StorySpec, member_id: &str, t: f64) -> bool {
    let t = if t.is_nan() {
        0.0
    } else {
        t.clamp(0.0, story.duration.max(0.0))
    };
    let Some(track) = story.tracks.iter().find(|tr| tr.member_id == member_id) else {
        return false;
    };
    let mut flip = false;
    for key in &track.keys {
        if key.t <= t {
            if let Some(hold) = &key.hold {
                flip = match hold {
                    None => false,
                    Some(_) => key.hold_flip.unwrap_or(false),
                };
            } else if let Some(f) = key.hold_flip {
                flip = f;
            }
        }
    }
    flip
}

/// Resolve a held prop kind id to the scene registry's
/// [`PropKind`], or `None` when the id names no kind (the
/// renderer then paints nothing — see the header). Delegates
/// to [`PropKind::from_id`], which derives from the canonical
/// [`PropKind::ALL`] table — this function used to hand-keep
/// its own `[PropKind; 18]` copy (Batch 28 derivation
/// cleanup).
fn prop_kind_from_id(id: &str) -> Option<PropKind> {
    PropKind::from_id(id)
}

/// The held prop's elements (SPEC-HELD): the kind's registry
/// primitives under the held transform — local bottom-centre
/// at the member's stage-space right hand anchor, facing
/// mirror around the anchor, scale `0.55 * member scale`
/// (the `mirror` / `scale` pair recovered by
/// [`head_placement`]). Element forms mirror `prop_elements`
/// (and `place_prop`'s local→stage conversion): a rect's
/// stage top edge is the transformed local TOP edge, and its
/// stage left edge is the transformed local left edge when
/// facing right, the transformed local RIGHT edge when
/// mirrored.
///
/// Hold flip (SPEC-REFINEMENTS §2): when `flip` is true the
/// prop's local x is mirrored (lx → −lx) BEFORE the facing
/// mirror applies. The fold below — negating the mirror sign
/// up front — is that composition operation for operation:
/// every primitive's `sx` then computes
/// `anchor.x + mirror * (−lx) * s`, and the rect left-edge
/// branch, which depends only on the combined sign, picks the
/// transformed edge of the flipped-then-faced span. With
/// `flip` false the transform is exactly the pre-Batch-31 law.
pub fn held_entry_primitives(
    member: &PlacedMember,
    kind_id: &str,
    mirror: f64,
    scale: f64,
    flip: bool,
) -> Option<Vec<StagePropPrimitive>> {
    let kind = prop_kind_from_id(kind_id)?;
    let mirror = if flip { -mirror } else { mirror };
    let s = 0.55 * scale;
    let anchor = member.joints.hand_anchor_r;
    let sx = |lx: f64| anchor.x + mirror * lx * s;
    let sy = |ly: f64| anchor.y - ly * s;
    let prims = prop_primitives(kind)
        .into_iter()
        .map(|prim| match prim {
            PropPrimitive::Rect {
                x,
                y,
                w,
                h,
                color,
            } => {
                let left = if mirror >= 0.0 { sx(x) } else { sx(x + w) };
                StagePropPrimitive::Rect {
                    x: left,
                    y: sy(y + h),
                    w: w * s,
                    h: h * s,
                    color,
                }
            }
            PropPrimitive::Circle { cx, cy, r, color } => StagePropPrimitive::Circle {
                cx: sx(cx),
                cy: sy(cy),
                r: r * s,
                color,
            },
            PropPrimitive::Poly { points, color } => StagePropPrimitive::Poly {
                points: points.iter().map(|&(lx, ly)| (sx(lx), sy(ly))).collect(),
                color,
            },
        })
        .collect();
    Some(prims)
}

/// The member's held entry at time `t` (SPEC-HELD): the
/// resolved kind (via [`active_hold`]) and its stage
/// primitives (via [`held_entry_primitives`], with the
/// placement recovered by [`head_placement`] exactly as
/// `member_elements` recovers it and the flip resolved via
/// [`active_hold_flip`]), or `None` when the member
/// holds nothing at `t`. Pub for the dump_held CI harness —
/// the PARITY-HELD section 5 render-list gate reads the entry
/// through this function, so the gate exercises the frame
/// renderer's own resolution + transform code; only the
/// entry's POSITION (immediately after handRight, by
/// construction in `member_elements`) is not observable here
/// — it is proven by the byte-identical adopted frame
/// (PARITY-HELD section 7).
pub fn member_held_entry(
    story: &StorySpec,
    t: f64,
    member: &PlacedMember,
) -> Option<(String, Vec<StagePropPrimitive>)> {
    let kind_id = active_hold(story, &member.id, t)?;
    let flip = active_hold_flip(story, &member.id, t);
    let local_head = crate::head::sample_outline_default(&member.character.head);
    let (_, _, mirror, scale) = head_placement(&member.outlines.head, &local_head);
    let prims = held_entry_primitives(member, &kind_id, mirror, scale, flip)?;
    Some((kind_id, prims))
}

fn held_prop_elements(
    member: &PlacedMember,
    kind_id: &str,
    mirror: f64,
    scale: f64,
    flip: bool,
    out: &mut Vec<String>,
) {
    let Some(prims) = held_entry_primitives(member, kind_id, mirror, scale, flip) else {
        return;
    };
    for prim in &prims {
        out.push(stage_primitive_element(prim));
    }
}

fn member_elements(story: &StorySpec, t: f64, member: &PlacedMember, out: &mut Vec<String>) {
    let o: &CharacterOutlines = &member.outlines;
    // The head placement (origin, facing mirror, member
    // scale), recovered once: the face entries compose with
    // it below and the held prop's transform reads its
    // mirror/scale (see `held_prop_elements`).
    let local_head = crate::head::sample_outline_default(&member.character.head);
    let (origin_x, origin_y, mirror, scale) = head_placement(&o.head, &local_head);
    // The member's held prop at this instant (SPEC-HELD),
    // resolved from its track: the `held:<kind>` entry paints
    // immediately after the handRight part, below. Its flip
    // companion (SPEC-REFINEMENTS §2) resolves beside it.
    let hold = active_hold(story, &member.id, t);
    let hold_flip = active_hold_flip(story, &member.id, t);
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
        // Held prop (SPEC-HELD): the `held:<kind>` entry sits
        // immediately after the member's hand entries — after
        // handRight, before the head — in the render list's
        // order, so it paints here, between the two parts.
        if part == "handRight" {
            if let Some(kind_id) = &hold {
                held_prop_elements(member, kind_id, mirror, scale, hold_flip, out);
            }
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
    // PLACEMENT RECOVERY (mirrors renderList.ts
    // `headPlacementOf`, operation for operation — see
    // `head_placement` below): the face module's head-local
    // entries are composed with the head's stage-space
    // placement (origin, facing mirror, scale) recovered from
    // the placed head outline against the re-sampled local
    // outline. The face module's outlines are `head::Point`s;
    // the composed points are converted to the assembly
    // `Point` for the shared path writer. (The recovery itself
    // happened once, at the top of this function, where the
    // held prop's transform also reads it.)
    for entry in crate::face::face_entries_local(&member.character.head) {
        let outline: Vec<Point> = entry
            .outline
            .iter()
            .map(|p| {
                Point::new(
                    origin_x + mirror * scale * p.x,
                    origin_y + scale * p.y,
                )
            })
            .collect();
        out.push(path_element(&outline, &entry.fill));
    }
}

/// The head's placement in stage space as `(origin_x, origin_y,
/// mirror, scale)`: a head-local point `p` lands at
/// `(origin_x + mirror * scale * p.x, origin_y + scale * p.y)`.
/// Recovered from the placed head outline against the head-local
/// outline exactly as the TS render list recovers it
/// (renderList.ts `headPlacementOf`): scale is the placed/local
/// outline width ratio; mirror is -1 when `placed[0]` sits left
/// of the placed bbox centre (every head sampler starts at
/// angle 0, right of its local centre, so a left-side first
/// point means the placement mirrored x); the origin then
/// solves from point 0. `(0, 0, 1, 1)` when either outline is
/// empty, as in TS.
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
            member_elements(story, t, member, &mut lines);
        }
    }
    lines.push("</g>".to_string());

    // Weather (screen space, outside the world group;
    // SPEC-WEATHER §1): the active scene's weather elements at
    // `t`, painted after the world group and before the fade
    // overlay and the caption.
    weather_svg_elements(story, t, &mut lines);

    // Fade overlay (screen space, outside the world group;
    // SPEC-WEATHER): a black full-stage rect at the story's
    // fade alpha, painted after the weather group and before
    // the caption. Emitted ONLY when the alpha is greater than
    // 0, so hard-cut stories (alpha 0 everywhere) serialize
    // byte-identically to their pre-Batch-25 frames.
    let fade_alpha = fade_alpha_at(story, t);
    if fade_alpha > 0.0 {
        lines.push(format!(
            "<rect x=\"0\" y=\"0\" width=\"1080\" height=\"1920\" \
             fill=\"#000000\" opacity=\"{}\"/>",
            fmt_num(fade_alpha),
        ));
    }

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
