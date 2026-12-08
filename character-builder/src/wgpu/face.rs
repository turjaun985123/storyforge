//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — FACE FEATURE SAMPLING, wgpu (Rust)
//! mirror. Batch 17 (FACES IN RENDER, `SPEC-FACES.md`).
//!
//! This module is the Rust half of the face-feature render surface:
//! given a [`HeadSpec`] and the head's body-space placement it
//! produces the face entries the render list carries immediately
//! AFTER the head outline — `face.browLeft`, `face.browRight`,
//! `face.eyeLeft`, `face.eyeRight`, `face.mouth` — each as ONE
//! closed body-space outline plus a fill, in exactly that order.
//! Brow entries are omitted entirely when the brow style is
//! `"none"`. Everything else in the render list is untouched.
//!
//! WHAT `head.rs` ALREADY HAD vs WHAT THIS FILE ADDS: `head.rs`
//! carries the shared data model (`HeadSpec` / `FaceSpec` /
//! `HeadAnchors`), the six head OUTLINE samplers, anchor computation
//! and a triangle-fan helper — but NO face-feature geometry at all.
//! This file adds the missing half: faithful ports of the TS face
//! samplers in `src/parts/head/face/eyes.ts` and
//! `src/parts/head/face/mouthBrows.ts`, the primitive -> outline
//! conversion the render list requires (below), and the body-space
//! composition. It is deliberately NOT registered in `rust/lib.rs`
//! (the batch coordinator wires `pub mod face;`); `svg.rs` is
//! expected to paint these entries after the head part.
//!
//! PRIMITIVES ARE THE PARITY SURFACE (TS design): the TS samplers
//! return drawing primitives — circles, arcs, lines, paths — in
//! HEAD-LOCAL coordinates (head centre = (0, 0), +x right, +y DOWN,
//! rig units; authored face positions are radius fractions scaled
//! by `radius`). The functions [`eye_primitives`],
//! [`eyes_primitives`], [`mouth_primitives`] and
//! [`brow_primitives`] mirror those TS functions formula for
//! formula, including their clamps, so the primitive lists agree
//! point for point with the TS model.
//!
//! PRIMITIVE -> OUTLINE CONVERSION (the render-list law): a render
//! entry carries ONE closed outline point list, so each feature's
//! primitives are converted and CONCATENATED in primitive order.
//! The TS `buildRenderList` (`src/character/renderList.ts`) is
//! CANONICAL for this law; this module mirrors it point for point:
//!
//!   circle  -> 24 points (FACE_LOOP_POINTS) at angle
//!              `i * TAU / 24`, i in 0..24 (starting at +x, no
//!              duplicated closing point);
//!   arc     -> if the sweep `end - start` is a full turn
//!              (>= `TAU - 1e-9`), the 24-point loop above on the
//!              ellipse, starting at `start_angle`; otherwise a
//!              FIXED 16 segments (FACE_ARC_SEGMENTS), sampled
//!              INCLUSIVE of both ends (17 points at
//!              `start + sweep * i / 16`) — the segment count does
//!              NOT depend on the sweep;
//!   line    -> its two endpoints;
//!   path    -> its points verbatim (the TS mouth/brow samplers
//!              pre-sample their curves: grin 17 points, smirk 13,
//!              raised brow 9).
//!
//! This conversion is the one surface the TS `buildRenderList`
//! face work must agree with byte-for-byte (the face dump gate
//! compares names + outline points for the 6 presets at REST,
//! target exact after the canonical 6dp pinning).
//!
//! PLACEMENT: assembly (`character.rs`) places the head by a RIGID
//! TRANSLATION only — `head_outline = sample_outline(spec) +
//! head_translate`, where `head_translate` lands the head's neck
//! anchor on the torso neck with the 0.12 * radius overlap. Face
//! features are head-local, so body space is the same translation:
//! [`face_entries`] takes `head_origin_body`, the body-space
//! position of the head-local origin (0, 0) — i.e. exactly
//! assembly's `head_translate` — and adds it to every local point.
//! [`face_entries_local`] is the same list at the origin, for
//! callers that hold the head in local space. No rotation or scale
//! is applied, and the face samplers key off `radius` only (they
//! ignore squash), exactly as in TS.
//!
//! FILL: `HeadSpec` has NO face-colour field (its only colours are
//! the head's own `fill` / `outline`), so the SPEC-FACES default
//! applies to every feature in v1:
//! [`FACE_FEATURE_FILL`] = `"#1A1A1A"`.
//!
//! KNOWN TS QUIRK, MIRRORED NOT FIXED: `eyes.ts` places each eye
//! at `+/- spacing * radius` (spacing clamped to 0..0.9), while
//! `mouthBrows.ts` places each brow at `+/- spacing / 2 * radius`
//! (spacing clamped to 0..2) — the two modules disagree about what
//! `spacing` means. Both formulae are reproduced verbatim below;
//! parity with the landed TS model outranks tidiness here.
//!
//! No crates beyond `serde`. No local builds/tests were run for
//! this file (workspace law: CI is the only judge).

use crate::head::{FaceSpec, HeadSpec, Point};
use serde::{Deserialize, Serialize};
use std::f64::consts::{PI, TAU};

// ---------------------------------------------------------------------------
// Constants (the conversion + fill law — see the module header)
// ---------------------------------------------------------------------------

/// Fill for every face feature in v1 (SPEC-FACES default; `HeadSpec`
/// authors no face colour of its own).
pub const FACE_FEATURE_FILL: &str = "#1A1A1A";

/// Points on a full ellipse/circle loop (TS renderList
/// `FACE_LOOP_POINTS`): a circle, or an arc whose sweep is a full
/// turn, becomes this many points starting at its start angle.
pub const FACE_LOOP_POINTS: usize = 24;

/// Segments an open arc is sampled into, endpoints included (TS
/// renderList `FACE_ARC_SEGMENTS`): a partial arc always yields
/// `FACE_ARC_SEGMENTS + 1` points, whatever its sweep.
pub const FACE_ARC_SEGMENTS: usize = 16;

/// Render-list entry names, in emission order.
pub const NAME_BROW_LEFT: &str = "face.browLeft";
pub const NAME_BROW_RIGHT: &str = "face.browRight";
pub const NAME_EYE_LEFT: &str = "face.eyeLeft";
pub const NAME_EYE_RIGHT: &str = "face.eyeRight";
pub const NAME_MOUTH: &str = "face.mouth";

// ---------------------------------------------------------------------------
// Drawing primitives (mirror of the TS face modules' primitive unions)
// ---------------------------------------------------------------------------

/// One drawing primitive in head-local rig units. This unifies the
/// TS `EyePrimitive` (eyes.ts: circle / circular arc / line) and
/// `DrawPrimitive` (mouthBrows.ts: line / elliptical arc / path)
/// unions: an eye arc is an [`FacePrimitive::Arc`] with `rx == ry`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum FacePrimitive {
    /// Circle; `filled` = disc (pupils, dot eyes), else outline ring.
    Circle {
        cx: f64,
        cy: f64,
        r: f64,
        filled: bool,
    },
    /// Elliptical arc swept from `start_angle` to `end_angle`
    /// (radians, screen space: 0 = +x, positive turns clockwise
    /// because +y is down). `filled` asks a primitive renderer to
    /// close the arc through its centre and fill it.
    Arc {
        cx: f64,
        cy: f64,
        rx: f64,
        ry: f64,
        start_angle: f64,
        end_angle: f64,
        filled: bool,
    },
    /// Straight segment.
    Line { from: Point, to: Point },
    /// Polyline through `points`; `closed` joins last back to first.
    Path {
        points: Vec<Point>,
        closed: bool,
        filled: bool,
    },
}

/// Which eye (or brow) of the face: screen-left / screen-right at
/// rest. Mirrors the TS `EyeSide` (-1 | 1).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EyeSide {
    Left,
    Right,
}

impl EyeSide {
    /// The TS side sign: -1 for left, +1 for right.
    pub fn sign(self) -> f64 {
        match self {
            EyeSide::Left => -1.0,
            EyeSide::Right => 1.0,
        }
    }
}

// ---------------------------------------------------------------------------
// Helpers (mirroring the TS modules — note each module clamps its own way)
// ---------------------------------------------------------------------------

/// eyes.ts `clamp`: a non-finite value collapses to `min`.
fn clamp_eyes(value: f64, min: f64, max: f64) -> f64 {
    if !value.is_finite() {
        return min;
    }
    if value < min {
        min
    } else if value > max {
        max
    } else {
        value
    }
}

/// mouthBrows.ts `clamp`: plain min/max composition.
fn clamp_plain(value: f64, min: f64, max: f64) -> f64 {
    value.min(max).max(min)
}

/// Sample a quadratic Bezier curve into `segments` points
/// (inclusive ends) — mouthBrows.ts `sampleQuadratic`.
fn sample_quadratic(p0: Point, p1: Point, p2: Point, segments: usize) -> Vec<Point> {
    let mut points = Vec::with_capacity(segments + 1);
    for i in 0..=segments {
        let t = i as f64 / segments as f64;
        let u = 1.0 - t;
        points.push(Point::new(
            u * u * p0.x + 2.0 * u * t * p1.x + t * t * p2.x,
            u * u * p0.y + 2.0 * u * t * p1.y + t * t * p2.y,
        ));
    }
    points
}

// ---------------------------------------------------------------------------
// Eyes — port of src/parts/head/face/eyes.ts
// ---------------------------------------------------------------------------

const OPEN_EPSILON: f64 = 0.05;

/// Eye centre for one side, in rig units (eyes.ts `eyeCentre`).
/// NOTE the quirk in the header: x = side * spacing * radius with
/// spacing clamped to 0..0.9.
fn eye_centre(eyes: &crate::head::EyesSpec, radius: f64, side: EyeSide) -> Point {
    let spacing = clamp_eyes(eyes.spacing, 0.0, 0.9);
    Point::new(
        side.sign() * spacing * radius,
        clamp_eyes(eyes.y, -1.0, 1.0) * radius,
    )
}

/// Pupil offset from the eye centre for a gaze direction
/// (eyes.ts `gazeOffset`).
fn gaze_offset(eyes: &crate::head::EyesSpec, max_offset: f64) -> Point {
    Point::new(
        clamp_eyes(eyes.gaze_x, -1.0, 1.0) * max_offset,
        clamp_eyes(eyes.gaze_y, -1.0, 1.0) * max_offset * 0.75,
    )
}

/// Horizontal closed-lid line through (cx, cy), half-width `half`
/// (eyes.ts `closedLid`).
fn closed_lid(cx: f64, cy: f64, half: f64) -> FacePrimitive {
    FacePrimitive::Line {
        from: Point::new(cx - half, cy),
        to: Point::new(cx + half, cy),
    }
}

/// 'dot' — one small filled disc; openness scales it, gaze shifts it.
fn dot_eye(eyes: &crate::head::EyesSpec, radius: f64, side: EyeSide) -> Vec<FacePrimitive> {
    let openness = clamp_eyes(eyes.openness, 0.0, 1.0);
    let c = eye_centre(eyes, radius, side);
    if openness <= OPEN_EPSILON {
        return vec![closed_lid(c.x, c.y, radius * 0.09)];
    }
    let r = radius * 0.05 * (0.45 + 0.55 * openness);
    let gaze = gaze_offset(eyes, radius * 0.03);
    vec![FacePrimitive::Circle {
        cx: c.x + gaze.x,
        cy: c.y + gaze.y,
        r,
        filled: true,
    }]
}

/// 'round-open' — outlined round eye with a filled pupil that
/// follows gaze, clamped inside the outline.
fn round_open_eye(eyes: &crate::head::EyesSpec, radius: f64, side: EyeSide) -> Vec<FacePrimitive> {
    let openness = clamp_eyes(eyes.openness, 0.0, 1.0);
    let c = eye_centre(eyes, radius, side);
    if openness <= OPEN_EPSILON {
        return vec![closed_lid(c.x, c.y, radius * 0.11)];
    }
    let r = radius * 0.13 * (0.35 + 0.65 * openness);
    let pupil_r = r * 0.42;
    let gaze = gaze_offset(eyes, (r - pupil_r).max(0.0));
    vec![
        FacePrimitive::Circle {
            cx: c.x,
            cy: c.y,
            r,
            filled: false,
        },
        FacePrimitive::Circle {
            cx: c.x + gaze.x,
            cy: c.y + gaze.y,
            r: pupil_r,
            filled: true,
        },
    ]
}

/// 'happy-arc' — inverted-U arc (upper half of a circle in screen
/// space); gaze ignored, the eye is shut.
fn happy_arc_eye(eyes: &crate::head::EyesSpec, radius: f64, side: EyeSide) -> Vec<FacePrimitive> {
    let openness = clamp_eyes(eyes.openness, 0.0, 1.0);
    let c = eye_centre(eyes, radius, side);
    if openness <= OPEN_EPSILON {
        return vec![closed_lid(c.x, c.y, radius * 0.1)];
    }
    let r = radius * 0.11 * (0.4 + 0.6 * openness);
    vec![FacePrimitive::Arc {
        cx: c.x,
        cy: c.y,
        rx: r,
        ry: r,
        start_angle: PI,
        end_angle: PI * 2.0,
        filled: false,
    }]
}

/// 'tired-half' — lid line with the eye's lower arc below it and a
/// pupil peeking out once the lid is raised enough.
fn tired_half_eye(eyes: &crate::head::EyesSpec, radius: f64, side: EyeSide) -> Vec<FacePrimitive> {
    let openness = clamp_eyes(eyes.openness, 0.0, 1.0);
    let c = eye_centre(eyes, radius, side);
    let eye_r = radius * 0.12;
    if openness <= OPEN_EPSILON {
        return vec![closed_lid(c.x, c.y, eye_r)];
    }
    let lid_y = c.y + eye_r * (0.1 - 0.9 * openness);
    let half_chord = (eye_r * eye_r - (lid_y - c.y) * (lid_y - c.y))
        .max(0.0)
        .sqrt();
    let arc_start = (lid_y - c.y).atan2(half_chord);
    let mut arc_end = (lid_y - c.y).atan2(-half_chord);
    if arc_end <= arc_start {
        arc_end += TAU;
    }
    let mut primitives = vec![
        FacePrimitive::Arc {
            cx: c.x,
            cy: c.y,
            rx: eye_r,
            ry: eye_r,
            start_angle: arc_start,
            end_angle: arc_end,
            filled: false,
        },
        closed_lid(c.x, lid_y, half_chord),
    ];
    let pupil_r = eye_r * 0.36;
    let pupil_y = c.y + eye_r * 0.45;
    if pupil_y - pupil_r > lid_y {
        let gaze = gaze_offset(eyes, eye_r * 0.3);
        primitives.push(FacePrimitive::Circle {
            cx: c.x + gaze.x,
            cy: pupil_y + gaze.y * 0.5,
            r: pupil_r,
            filled: true,
        });
    }
    primitives
}

/// 'surprised-o' — large outline circle with a tiny centred pupil.
fn surprised_o_eye(eyes: &crate::head::EyesSpec, radius: f64, side: EyeSide) -> Vec<FacePrimitive> {
    let openness = clamp_eyes(eyes.openness, 0.0, 1.0);
    let c = eye_centre(eyes, radius, side);
    let r = radius * 0.15 * (0.65 + 0.35 * openness);
    let pupil_r = r * 0.28;
    let gaze = gaze_offset(eyes, r * 0.3);
    vec![
        FacePrimitive::Circle {
            cx: c.x,
            cy: c.y,
            r,
            filled: false,
        },
        FacePrimitive::Circle {
            cx: c.x + gaze.x,
            cy: c.y + gaze.y,
            r: pupil_r,
            filled: true,
        },
    ]
}

/// 'closed' — one gently curved line: a very shallow downward arc
/// through the chord ends and a dip point below them.
fn closed_eye(eyes: &crate::head::EyesSpec, radius: f64, side: EyeSide) -> Vec<FacePrimitive> {
    let c = eye_centre(eyes, radius, side);
    let half = radius * 0.1;
    if half <= 0.0 {
        return vec![closed_lid(c.x, c.y, 0.0)];
    }
    let sag = half * 0.25;
    let r = (half * half + sag * sag) / (2.0 * sag);
    let cy = c.y + sag - r;
    let start_angle = (c.y - cy).atan2(half);
    let end_angle = (c.y - cy).atan2(-half);
    vec![FacePrimitive::Arc {
        cx: c.x,
        cy,
        rx: r,
        ry: r,
        start_angle,
        end_angle,
        filled: false,
    }]
}

/// Primitives for ONE eye, dispatched on `eyes.style`. Unknown
/// styles fall back to 'dot', as in TS (`eyePrimitives`).
pub fn eye_primitives(
    eyes: &crate::head::EyesSpec,
    radius: f64,
    side: EyeSide,
) -> Vec<FacePrimitive> {
    let radius = radius.max(0.0);
    match eyes.style.as_str() {
        "round-open" => round_open_eye(eyes, radius, side),
        "happy-arc" => happy_arc_eye(eyes, radius, side),
        "tired-half" => tired_half_eye(eyes, radius, side),
        "surprised-o" => surprised_o_eye(eyes, radius, side),
        "closed" => closed_eye(eyes, radius, side),
        _ => dot_eye(eyes, radius, side),
    }
}

/// Primitives for BOTH eyes of a face, left eye first, then right
/// (TS `eyesPrimitives` — the entry point primitive renderers use).
pub fn eyes_primitives(face: &FaceSpec, radius: f64) -> Vec<FacePrimitive> {
    let mut out = eye_primitives(&face.eyes, radius, EyeSide::Left);
    out.extend(eye_primitives(&face.eyes, radius, EyeSide::Right));
    out
}

// ---------------------------------------------------------------------------
// Mouth + brows — port of src/parts/head/face/mouthBrows.ts
// ---------------------------------------------------------------------------

/// Mouth primitives for a face (TS `mouthPrimitives`).
/// halfWidth = clamp(width, 0, 1.6) * radius / 2; cy = y * radius.
pub fn mouth_primitives(mouth: &crate::head::MouthSpec, radius: f64) -> Vec<FacePrimitive> {
    let openness = clamp_plain(mouth.openness, 0.0, 1.0);
    let half_width = (clamp_plain(mouth.width, 0.0, 1.6) * radius) / 2.0;
    let cy = mouth.y * radius;
    match mouth.style.as_str() {
        "flat" => vec![FacePrimitive::Line {
            from: Point::new(-half_width, cy),
            to: Point::new(half_width, cy),
        }],
        "open-o" => {
            let rx = half_width * (0.35 + 0.3 * openness);
            let ry = rx * (0.7 + 0.9 * openness) + 1.0;
            vec![FacePrimitive::Arc {
                cx: 0.0,
                cy,
                rx,
                ry,
                start_angle: 0.0,
                end_angle: TAU,
                filled: true,
            }]
        }
        "grin" => grin_mouth(half_width, cy, openness),
        "sad" => {
            let depth = half_width * (0.4 + 0.3 * openness);
            vec![FacePrimitive::Arc {
                cx: 0.0,
                cy: cy + depth / 2.0,
                rx: half_width,
                ry: depth,
                start_angle: 1.15 * PI,
                end_angle: 1.85 * PI,
                filled: false,
            }]
        }
        "smirk" => smirk_mouth(half_width, cy, openness),
        // 'smile': bottom-half elliptical arc, stroked. (The TS
        // switch is exhaustive over its style union; this arm is
        // also the fallback for an unrecognised string id here.)
        _ => {
            let depth = half_width * (0.45 + 0.35 * openness);
            vec![FacePrimitive::Arc {
                cx: 0.0,
                cy: cy - depth / 2.0,
                rx: half_width,
                ry: depth,
                start_angle: 0.15 * PI,
                end_angle: 0.85 * PI,
                filled: false,
            }]
        }
    }
}

/// 'grin' — closed filled shape (flat top chord, deep bottom arc,
/// sampled at 16 segments) plus two vertical tooth separators.
/// The point order below reproduces the TS construction VERBATIM,
/// including its start point at (-halfWidth, topY) followed by the
/// arc sweep from +x back around to -x.
fn grin_mouth(half_width: f64, cy: f64, openness: f64) -> Vec<FacePrimitive> {
    let depth = half_width * (0.55 + 0.45 * openness);
    let top_y = cy - depth * 0.35;
    let segments = 16usize;

    let mut points = vec![Point::new(-half_width, top_y)];
    for i in 1..segments {
        let a = (i as f64 / segments as f64) * PI;
        points.push(Point::new(
            half_width * a.cos(),
            top_y + depth * a.sin(),
        ));
    }
    points.push(Point::new(half_width, top_y));

    let bottom_at = |x: f64| -> f64 {
        top_y + depth * (1.0 - (x / half_width) * (x / half_width)).max(0.0).sqrt()
    };
    let tooth = |x: f64| -> FacePrimitive {
        FacePrimitive::Line {
            from: Point::new(x, top_y),
            to: Point::new(x, bottom_at(x)),
        }
    };

    vec![
        FacePrimitive::Path {
            points,
            closed: true,
            filled: true,
        },
        tooth(-half_width / 3.0),
        tooth(half_width / 3.0),
    ]
}

/// 'smirk' — shallow quadratic-Bezier curve pulled up at the +x
/// end, plus a short upward tick at that corner.
fn smirk_mouth(half_width: f64, cy: f64, openness: f64) -> Vec<FacePrimitive> {
    let lift = half_width * (0.25 + 0.2 * openness);
    let start = Point::new(-half_width, cy + lift * 0.3);
    let end = Point::new(half_width, cy - lift);
    let control = Point::new(half_width * 0.1, cy + lift * 0.55);
    let curve = sample_quadratic(start, control, end, 12);
    let tick = FacePrimitive::Line {
        from: end,
        to: Point::new(end.x + half_width * 0.18, end.y - lift * 0.45),
    };
    vec![
        FacePrimitive::Path {
            points: curve,
            closed: false,
            filled: false,
        },
        tick,
    ]
}

const BROW_LENGTH_FRACTION: f64 = 0.34; // of radius
const RAISE_TRAVEL_FRACTION: f64 = 0.1; // of radius, at |raise| = 1

/// One brow centred at `cx` (TS `oneBrow`). The "inner" end faces
/// the nose: for the left brow that is its +x end, for the right
/// brow its -x end. Worried raises the inner ends, angry lowers
/// them.
fn one_brow(
    style: &str,
    cx: f64,
    half_len: f64,
    base_y: f64,
    radius: f64,
) -> Vec<FacePrimitive> {
    let inner_sign = if cx < 0.0 { 1.0 } else { -1.0 };
    let inner = Point::new(cx + inner_sign * half_len, base_y);
    let outer = Point::new(cx - inner_sign * half_len, base_y);
    let slant = radius * 0.09;
    let arch = radius * 0.045;

    match style {
        "neutral" => vec![FacePrimitive::Line {
            from: outer,
            to: inner,
        }],
        "raised" => {
            let mid = Point::new(cx, base_y - arch * 2.0);
            let points = sample_quadratic(
                Point::new(outer.x, outer.y - arch),
                mid,
                Point::new(inner.x, inner.y - arch),
                8,
            );
            vec![FacePrimitive::Path {
                points,
                closed: false,
                filled: false,
            }]
        }
        "worried" => vec![FacePrimitive::Line {
            from: Point::new(outer.x, outer.y + slant * 0.6),
            to: Point::new(inner.x, inner.y - slant),
        }],
        "angry" => vec![FacePrimitive::Line {
            from: Point::new(outer.x, outer.y - slant * 0.6),
            to: Point::new(inner.x, inner.y + slant),
        }],
        // 'none' (and anything unknown reaching here) draws nothing.
        _ => Vec::new(),
    }
}

/// The brow placement shared by [`brow_primitives`] and the
/// per-side entry builder: (eyeX, halfLen, baseY). NOTE the quirk
/// in the header: eyeX = spacing / 2 * radius, spacing clamped to
/// 0..2 — NOT the eye sampler's own spacing law.
fn brow_layout(
    brows: &crate::head::BrowsSpec,
    eyes: &crate::head::EyesSpec,
    radius: f64,
) -> (f64, f64, f64) {
    let eye_x = (clamp_plain(eyes.spacing, 0.0, 2.0) * radius) / 2.0;
    let half_len = (BROW_LENGTH_FRACTION * radius) / 2.0;
    let lift = -clamp_plain(brows.raise, -1.0, 1.0) * RAISE_TRAVEL_FRACTION * radius;
    let base_y = brows.y * radius + lift;
    (eye_x, half_len, base_y)
}

/// Brow primitives for BOTH brows, left first (TS
/// `browPrimitives`); empty when the style is 'none'.
pub fn brow_primitives(
    brows: &crate::head::BrowsSpec,
    eyes: &crate::head::EyesSpec,
    radius: f64,
) -> Vec<FacePrimitive> {
    if brows.style == "none" {
        return Vec::new();
    }
    let (eye_x, half_len, base_y) = brow_layout(brows, eyes, radius);
    let mut out = one_brow(&brows.style, -eye_x, half_len, base_y, radius);
    out.extend(one_brow(&brows.style, eye_x, half_len, base_y, radius));
    out
}

/// Brow primitives for ONE side (empty for style 'none'), used to
/// build the per-side render entries.
fn brow_primitives_for_side(
    brows: &crate::head::BrowsSpec,
    eyes: &crate::head::EyesSpec,
    radius: f64,
    side: EyeSide,
) -> Vec<FacePrimitive> {
    if brows.style == "none" {
        return Vec::new();
    }
    let (eye_x, half_len, base_y) = brow_layout(brows, eyes, radius);
    one_brow(
        &brows.style,
        side.sign() * eye_x,
        half_len,
        base_y,
        radius,
    )
}

// ---------------------------------------------------------------------------
// Primitive -> outline conversion (the render-list law — see header)
// ---------------------------------------------------------------------------

/// Sample one primitive into outline points (head-local).
pub fn primitive_outline(prim: &FacePrimitive) -> Vec<Point> {
    match prim {
        FacePrimitive::Circle { cx, cy, r, .. } => (0..FACE_LOOP_POINTS)
            .map(|i| {
                let a = TAU * (i as f64) / (FACE_LOOP_POINTS as f64);
                Point::new(cx + r * a.cos(), cy + r * a.sin())
            })
            .collect(),
        FacePrimitive::Arc {
            cx,
            cy,
            rx,
            ry,
            start_angle,
            end_angle,
            ..
        } => arc_outline(*cx, *cy, *rx, *ry, *start_angle, *end_angle),
        FacePrimitive::Line { from, to } => vec![*from, *to],
        FacePrimitive::Path { points, .. } => points.clone(),
    }
}

/// Arc sampling (TS renderList `arcOutlinePoints`): a full turn
/// uses the loop law (FACE_LOOP_POINTS points starting at
/// `start_angle`, no duplicated closing point); a partial sweep
/// uses a FIXED FACE_ARC_SEGMENTS segments, inclusive of both
/// ends — the count never depends on the sweep.
fn arc_outline(
    cx: f64,
    cy: f64,
    rx: f64,
    ry: f64,
    start_angle: f64,
    end_angle: f64,
) -> Vec<Point> {
    let sweep = end_angle - start_angle;
    if sweep >= TAU - 1e-9 {
        return (0..FACE_LOOP_POINTS)
            .map(|i| {
                let a = start_angle + TAU * (i as f64) / (FACE_LOOP_POINTS as f64);
                Point::new(cx + rx * a.cos(), cy + ry * a.sin())
            })
            .collect();
    }
    (0..=FACE_ARC_SEGMENTS)
        .map(|i| {
            let a = start_angle + sweep * (i as f64) / (FACE_ARC_SEGMENTS as f64);
            Point::new(cx + rx * a.cos(), cy + ry * a.sin())
        })
        .collect()
}

/// One feature's outline: its primitives converted and
/// concatenated in primitive order.
fn feature_outline(prims: &[FacePrimitive]) -> Vec<Point> {
    let mut out = Vec::new();
    for prim in prims {
        out.extend(primitive_outline(prim));
    }
    out
}

// ---------------------------------------------------------------------------
// Render entries (SPEC-FACES render-list law)
// ---------------------------------------------------------------------------

/// One face render entry: the render-list shape (name, body-space
/// outline points, fill) that `svg.rs` paints immediately after
/// the head part. Field-identical in spirit to a TS `RenderPart`
/// minus part bookkeeping (`partId` / `z` belong to the list
/// builder, not the sampler).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct FaceEntry {
    /// `"face.browLeft"` etc. — see the NAME_* constants.
    pub name: String,
    /// Closed outline polygon in BODY space (or head-local space
    /// from [`face_entries_local`]).
    pub outline: Vec<Point>,
    /// Feature fill — [`FACE_FEATURE_FILL`] for every entry in v1.
    pub fill: String,
}

fn entry(name: &str, prims: &[FacePrimitive], origin: Point) -> FaceEntry {
    FaceEntry {
        name: name.to_string(),
        outline: feature_outline(prims)
            .into_iter()
            .map(|p| Point::new(p.x + origin.x, p.y + origin.y))
            .collect(),
        fill: FACE_FEATURE_FILL.to_string(),
    }
}

/// The face entries for `spec`, in HEAD-LOCAL space (origin at the
/// head centre): browLeft, browRight, eyeLeft, eyeRight, mouth —
/// brow entries omitted when the brow style is 'none'.
pub fn face_entries_local(spec: &HeadSpec) -> Vec<FaceEntry> {
    face_entries(spec, Point::new(0.0, 0.0))
}

/// The face entries for `spec` in BODY space. `head_origin_body`
/// is the body-space position of the head-local origin — exactly
/// the rigid translation assembly applied to the head outline
/// (`character.rs`'s `head_translate`). Entries are emitted in the
/// SPEC-FACES order: browLeft, browRight, eyeLeft, eyeRight,
/// mouth, each filled with [`FACE_FEATURE_FILL`].
pub fn face_entries(spec: &HeadSpec, head_origin_body: Point) -> Vec<FaceEntry> {
    let face = &spec.face;
    let radius = spec.radius;
    let mut entries = Vec::with_capacity(5);

    let brow_left = brow_primitives_for_side(&face.brows, &face.eyes, radius, EyeSide::Left);
    if !brow_left.is_empty() {
        entries.push(entry(NAME_BROW_LEFT, &brow_left, head_origin_body));
    }
    let brow_right = brow_primitives_for_side(&face.brows, &face.eyes, radius, EyeSide::Right);
    if !brow_right.is_empty() {
        entries.push(entry(NAME_BROW_RIGHT, &brow_right, head_origin_body));
    }

    entries.push(entry(
        NAME_EYE_LEFT,
        &eye_primitives(&face.eyes, radius, EyeSide::Left),
        head_origin_body,
    ));
    entries.push(entry(
        NAME_EYE_RIGHT,
        &eye_primitives(&face.eyes, radius, EyeSide::Right),
        head_origin_body,
    ));
    entries.push(entry(
        NAME_MOUTH,
        &mouth_primitives(&face.mouth, radius),
        head_origin_body,
    ));
    entries
}
