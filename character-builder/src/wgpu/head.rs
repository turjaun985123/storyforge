//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — HEAD, wgpu (Rust) mirror.
//!
//! This file is the Rust half of the shared head model defined in
//! `SPEC-HEAD.md`. It contains DATA ONLY: serde structs mirroring the
//! TypeScript `HeadSpec` / `FaceSpec`, the outline sampling functions for
//! all six registered head types, the computed anchors, and an
//! outline-to-triangle-fan helper that produces the vertex/index data a
//! wgpu fill pass will consume. There is deliberately NO wgpu device,
//! queue, pipeline, or shader code in this batch.
//!
//! Coordinate law (spec): head centre = (0, 0), +x right, +y DOWN
//! (screen space), units = rig units.
//!
//! Parity contract (spec): `sample_outline` is THE contract between the
//! TS and Rust renderers — both must produce points agreeing within
//! 0.5 rig units on the golden fixtures. The maths below is therefore
//! kept to plain, easily mirrored formulae (no iterative solvers):
//!
//!   angle_i = 2 * PI * i / segments,  i in 0..segments
//!   (segments points, NO duplicated closing point; the path is closed
//!   implicitly from the last point back to the first)
//!
//! Per type, with `c = cos(angle)`, `s = sin(angle)`, base radii
//! `rx = radius * type_rx * squash_x`, `ry = radius * type_ry * squash_y`:
//!
//!   round        circle:                x = rx * c,            y = ry * s
//!                                       (type_rx, type_ry) = (1.00, 1.00)
//!   oval-tall    ellipse, tall:         same formula,
//!                                       (type_rx, type_ry) = (0.85, 1.20)
//!   wide-flat    ellipse, wide:         same formula,
//!                                       (type_rx, type_ry) = (1.20, 0.80)
//!   long         ellipse, narrow/tall:  same formula,
//!                                       (type_rx, type_ry) = (0.70, 1.35)
//!   round-square superellipse, n = 3.5: x = rx * sign(c) * |c|^(2/n),
//!                                       y = ry * sign(s) * |s|^(2/n)
//!                                       (type_rx, type_ry) = (1.00, 1.00)
//!   pear         modulated ellipse (canonical fixture formula):
//!                                       x = rx * c * (1 + 0.22 * s),
//!                                       y = ry * s
//!                                       (type_rx, type_ry) = (0.95, 1.10)
//!
//! CANONICAL FACTORS (fix round 2026-12-08): all per-type factors above
//! are the ones in `tests/fixtures/head-golden.json`, which is the
//! ground truth for the TS<->Rust parity gate. The pear formula widens
//! the jaw on the chin side (s > 0, +y down) and narrows the crown,
//! keeping a recognisable cartoon pear without ears/nose/skull
//! geometry (spec: no type may break stickman readability). The
//! round-square exponent n = 3.5 keeps corners clearly rounded, as
//! the type name requires.
//!
//! No crates beyond `serde`. No local builds/tests were run for this
//! file (workspace law: CI is the only judge).

use serde::{Deserialize, Serialize};
use std::f32::consts::TAU;

/// Default outline sample count (spec: `segments = 64`).
pub const DEFAULT_SEGMENTS: usize = 64;

// ---------------------------------------------------------------------------
// Registry ids
// ---------------------------------------------------------------------------

/// Head type registry id (spec batch: six types). Serialises to the
/// exact kebab-case strings used by the TS model, e.g. `"oval-tall"`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum HeadType {
    Round,
    OvalTall,
    WideFlat,
    RoundSquare,
    Pear,
    Long,
}

impl HeadType {
    /// Per-type base radius factors `(type_rx, type_ry)`, applied
    /// before the authored squash. See the module header for the table.
    pub fn radius_factors(self) -> (f32, f32) {
        match self {
            HeadType::Round => (1.00, 1.00),
            HeadType::OvalTall => (0.85, 1.20),
            HeadType::WideFlat => (1.20, 0.80),
            HeadType::RoundSquare => (1.00, 1.00),
            HeadType::Pear => (0.95, 1.10),
            HeadType::Long => (0.70, 1.35),
        }
    }
}

/// Eye style registry id, e.g. `"dot"`. Kept as a string so the
/// registry can grow without changing this mirror's types.
pub type EyeStyleId = String;
/// Mouth style registry id, e.g. `"smile"`.
pub type MouthStyleId = String;
/// Brow style registry id, e.g. `"neutral"`.
pub type BrowStyleId = String;

// ---------------------------------------------------------------------------
// Shared model (mirrors the TS interfaces in SPEC-HEAD.md field for field)
// ---------------------------------------------------------------------------

/// A 2D point in rig units, serialised as `{ x, y }` like the TS model.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Point {
    pub x: f32,
    pub y: f32,
}

impl Point {
    pub const fn new(x: f32, y: f32) -> Self {
        Self { x, y }
    }
    /// Array form used by the outline / vertex data.
    pub const fn to_array(self) -> [f32; 2] {
        [self.x, self.y]
    }
}

/// Eyes sub-spec. Positions are relative to the head centre, in radius
/// fractions (-1..1), per spec.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EyesSpec {
    pub style: EyeStyleId,
    /// 0 = closed, 1 = fully open.
    pub openness: f32,
    /// Gaze direction, -1..1 on each axis.
    pub gaze_x: f32,
    pub gaze_y: f32,
    /// Centre-to-centre distance between the eyes, as a radius
    /// fraction (each eye sits at +/- spacing / 2).
    pub spacing: f32,
    /// Vertical position, radius fraction.
    pub y: f32,
}

/// Mouth sub-spec.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MouthSpec {
    pub style: MouthStyleId,
    pub openness: f32,
    /// Width as a radius fraction.
    pub width: f32,
    /// Vertical position, radius fraction.
    pub y: f32,
}

/// Brows sub-spec.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowsSpec {
    pub style: BrowStyleId,
    /// -1 = lowered, +1 = raised.
    pub raise: f32,
    /// Vertical position, radius fraction.
    pub y: f32,
}

/// FaceSpec: eyes + mouth + brows, all relative to the head centre.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct FaceSpec {
    pub eyes: EyesSpec,
    pub mouth: MouthSpec,
    pub brows: BrowsSpec,
}

/// Computed anchor points on the head (hair/hat/neck attachment).
/// Computed, not authored (spec).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HeadAnchors {
    pub top: Point,
    pub left: Point,
    pub right: Point,
    pub chin: Point,
    /// Neck joint: centre-line point at chin height. The torso batch
    /// attaches the neck here; it coincides vertically with `chin`
    /// but sits on the centre line (x = 0) rather than following any
    /// chin offset.
    pub neck: Point,
    pub face_centre: Point,
}

/// HeadSpec: the authored head description. Mirrors the TS interface
/// exactly, plus the computed `anchors` the spec includes in the model.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HeadSpec {
    /// Registry id, e.g. `HeadType::Round` <-> `"round"`.
    #[serde(rename = "type")]
    pub head_type: HeadType,
    /// Base radius in rig units, default 60, range 40..80.
    pub radius: f32,
    /// Vertical scale, 0.65..1.10, default 1.0.
    pub squash_y: f32,
    /// Horizontal scale, 0.80..1.25, default 1.0.
    pub squash_x: f32,
    /// Hex colour, e.g. `"#FFFFFF"`.
    pub fill: String,
    /// Hex colour.
    pub outline: String,
    /// Rig units, default 5.
    pub outline_width: f32,
    pub face: FaceSpec,
    pub anchors: HeadAnchors,
}

impl Default for FaceSpec {
    fn default() -> Self {
        Self {
            eyes: EyesSpec {
                style: "dot".to_string(),
                openness: 1.0,
                gaze_x: 0.0,
                gaze_y: 0.0,
                spacing: 0.38,
                y: -0.08,
            },
            mouth: MouthSpec {
                style: "smile".to_string(),
                openness: 0.35,
                width: 0.42,
                y: 0.38,
            },
            brows: BrowsSpec {
                style: "neutral".to_string(),
                raise: 0.0,
                y: -0.34,
            },
        }
    }
}

impl HeadSpec {
    /// A head of `head_type` with every other field at its spec
    /// default and anchors computed from the default outline.
    pub fn new(head_type: HeadType) -> Self {
        let mut spec = Self {
            head_type,
            radius: 60.0,
            squash_y: 1.0,
            squash_x: 1.0,
            fill: "#FFFFFF".to_string(),
            outline: "#111111".to_string(),
            outline_width: 5.0,
            face: FaceSpec::default(),
            anchors: HeadAnchors {
                top: Point::new(0.0, 0.0),
                left: Point::new(0.0, 0.0),
                right: Point::new(0.0, 0.0),
                chin: Point::new(0.0, 0.0),
                neck: Point::new(0.0, 0.0),
                face_centre: Point::new(0.0, 0.0),
            },
        };
        spec.anchors = compute_anchors(&spec);
        spec
    }

    /// Effective radii `(rx, ry)` after type factors and squash.
    pub fn effective_radii(&self) -> (f32, f32) {
        let (type_rx, type_ry) = self.head_type.radius_factors();
        (
            self.radius * type_rx * self.squash_x,
            self.radius * type_ry * self.squash_y,
        )
    }

    /// Recompute `self.anchors` from the current outline. Call after
    /// mutating type / radius / squash.
    pub fn refresh_anchors(&mut self) {
        self.anchors = compute_anchors(self);
    }
}

impl Default for HeadSpec {
    fn default() -> Self {
        Self::new(HeadType::Round)
    }
}

// ---------------------------------------------------------------------------
// Outline sampling — THE parity contract
// ---------------------------------------------------------------------------

/// `sign(v) * |v|^exp`, the superellipse helper. Returns 0 at v = 0.
fn signed_pow(v: f32, exp: f32) -> f32 {
    if v == 0.0 {
        0.0
    } else {
        v.signum() * v.abs().powf(exp)
    }
}

/// Sample the outline of `spec` into `segments` points (default 64 via
/// [`sample_outline_default`]). Points start at angle 0 — the rightmost
/// point `(rx, 0)` — and proceed in the direction of increasing angle;
/// with +y down that reads clockwise on screen. No duplicated closing
/// point is emitted. Returns an empty vec for `segments < 3`.
///
/// This function is a pure function of the spec: same input, same
/// points, on both render backends.
pub fn sample_outline(spec: &HeadSpec, segments: usize) -> Vec<[f32; 2]> {
    if segments < 3 {
        return Vec::new();
    }
    let (rx, ry) = spec.effective_radii();
    let mut points = Vec::with_capacity(segments);
    for i in 0..segments {
        let angle = TAU * (i as f32) / (segments as f32);
        let (s, c) = angle.sin_cos();
        let point = match spec.head_type {
            HeadType::Round
            | HeadType::OvalTall
            | HeadType::WideFlat
            | HeadType::Long => {
                // Circle / ellipse family: only the type radius
                // factors differ between these four types.
                [rx * c, ry * s]
            }
            HeadType::RoundSquare => {
                // Superellipse, n = 3.5 -> exponent 2/n ~= 0.5714.
                [rx * signed_pow(c, 2.0 / 3.5), ry * signed_pow(s, 2.0 / 3.5)]
            }
            HeadType::Pear => {
                // Canonical fixture formula — see the module header.
                // (1 + 0.22 * s) widens the jaw on the chin side
                // (s > 0) and narrows the crown (s < 0).
                [rx * c * (1.0 + 0.22 * s), ry * s]
            }
        };
        points.push(point);
    }
    points
}

/// Sample the outline at the spec default of 64 segments.
pub fn sample_outline_default(spec: &HeadSpec) -> Vec<[f32; 2]> {
    sample_outline(spec, DEFAULT_SEGMENTS)
}

// ---------------------------------------------------------------------------
// Anchors (computed, not authored)
// ---------------------------------------------------------------------------

/// Compute the head anchors from the sampled outline's extremes:
/// `top` = highest point (min y), `chin` = lowest point (max y),
/// `left` / `right` = horizontal extremes, `neck` = bounding-box
/// centre x at chin height, `face_centre` = the bounding-box centre
/// of the outline — matching `anchors.ts` (fix round 2026-12-08;
/// previously this returned the head centre (0, 0), which differs
/// for asymmetric outlines such as `pear`). Uses the default
/// 64-segment sample so TS and Rust derive identical anchors.
pub fn compute_anchors(spec: &HeadSpec) -> HeadAnchors {
    let outline = sample_outline_default(spec);
    let mut top = Point::new(0.0, 0.0);
    let mut left = Point::new(0.0, 0.0);
    let mut right = Point::new(0.0, 0.0);
    let mut chin = Point::new(0.0, 0.0);
    let mut min_x = f32::INFINITY;
    let mut max_x = f32::NEG_INFINITY;
    let mut min_y = f32::INFINITY;
    let mut max_y = f32::NEG_INFINITY;
    for p in &outline {
        if p[1] < top.y {
            top = Point::new(p[0], p[1]);
        }
        if p[1] > chin.y {
            chin = Point::new(p[0], p[1]);
        }
        if p[0] < left.x {
            left = Point::new(p[0], p[1]);
        }
        if p[0] > right.x {
            right = Point::new(p[0], p[1]);
        }
        min_x = min_x.min(p[0]);
        max_x = max_x.max(p[0]);
        min_y = min_y.min(p[1]);
        max_y = max_y.max(p[1]);
    }
    let centre_x = (min_x + max_x) * 0.5;
    let centre_y = (min_y + max_y) * 0.5;
    HeadAnchors {
        top,
        left,
        right,
        chin,
        neck: Point::new(centre_x, chin.y),
        face_centre: Point::new(centre_x, centre_y),
    }
}

// ---------------------------------------------------------------------------
// Outline -> triangle fan (data for a wgpu fill pass; no device code)
// ---------------------------------------------------------------------------

/// Vertex + index data for filling a sampled outline with a triangle
/// fan. `vertices[0]` is the fan centre (the outline centroid);
/// `vertices[1..]` are the outline points in sampling order. `indices`
/// holds `outline_len` triangles `(0, 1 + i, 1 + (i + 1) % len)`,
/// closing the fan from the last point back to the first.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TriangleFan {
    pub vertices: Vec<[f32; 2]>,
    pub indices: Vec<u32>,
}

/// Arithmetic mean of the outline points. For the convex and
/// near-convex silhouettes in this registry the centroid lies inside
/// the shape, which is what a triangle fan requires.
pub fn outline_centroid(outline: &[[f32; 2]]) -> [f32; 2] {
    if outline.is_empty() {
        return [0.0, 0.0];
    }
    let mut sum = [0.0f32, 0.0f32];
    for p in outline {
        sum[0] += p[0];
        sum[1] += p[1];
    }
    let n = outline.len() as f32;
    [sum[0] / n, sum[1] / n]
}

/// Build the triangle-fan data for `outline`. An outline with fewer
/// than 3 points yields an empty fan. Winding follows the sampling
/// order (clockwise in +y-down screen space); the consuming wgpu
/// pipeline must pick its front-face / cull settings accordingly —
/// that choice belongs to the renderer batch, not this data helper.
pub fn outline_to_triangle_fan(outline: &[[f32; 2]]) -> TriangleFan {
    if outline.len() < 3 {
        return TriangleFan {
            vertices: Vec::new(),
            indices: Vec::new(),
        };
    }
    let mut vertices = Vec::with_capacity(outline.len() + 1);
    vertices.push(outline_centroid(outline));
    vertices.extend_from_slice(outline);

    let n = outline.len() as u32;
    let mut indices = Vec::with_capacity(outline.len() * 3);
    for i in 0..n {
        indices.push(0);
        indices.push(1 + i);
        indices.push(1 + (i + 1) % n);
    }
    TriangleFan { vertices, indices }
}

/// Convenience: sample `spec` and build its fill fan in one call.
pub fn head_fill_fan(spec: &HeadSpec, segments: usize) -> TriangleFan {
    outline_to_triangle_fan(&sample_outline(spec, segments))
}
