//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — TORSO (Batch 2), wgpu (Rust) mirror.
//!
//! This file is the Rust half of the shared torso model defined in
//! `SPEC-TORSO.md`. It contains DATA ONLY: serde structs mirroring the
//! TypeScript `TorsoSpec` / `TorsoAnchors`, the outline sampling
//! function for all six registered torso types, the computed anchors,
//! and an outline-to-triangle-fan helper that produces the vertex /
//! index data a wgpu fill pass will consume (same helper shape as
//! `head.rs`). There is deliberately NO wgpu device, queue, pipeline,
//! or shader code in this batch.
//!
//! Coordinate law (spec): torso local space, origin = neck point,
//! +x right, +y DOWN (screen space), units = rig units. The torso is
//! a 2D vector shape, camera-facing, never 3D-modelled.
//!
//! Parity contract (spec): `sample_torso_outline` is THE contract
//! between the TS and Rust renderers — both must produce points
//! agreeing within 0.5 rig units on the golden fixtures. The maths
//! below is therefore kept to plain, easily mirrored formulae.
//!
//! ------------------------------------------------------------------
//! SPINE (spec): a quadratic Bezier from neck to hipCentre.
//!
//!   P0 = (0, 0)                        neck
//!   P2 = (lean * length, length)       hipCentre
//!   C  = (bend * length + lean * length / 2, length / 2)   control point
//!
//! The control point sits at mid-height and is pushed in +x by
//! `bend * length` ("pushed forward by bend" in screen space, v0.1),
//! plus half the lean (canonical spine, INTEGRATION-TORSO ruling 1).
//! With C.y = length / 2 the curve's y is EXACTLY linear:
//!
//!   spine(t) = (1-t)^2 * P0 + 2(1-t)t * C + t^2 * P2
//!   x(t)     = 2(1-t)t * (bend + lean / 2) * length + t^2 * lean * length
//!   y(t)     = length * t
//!
//! ------------------------------------------------------------------
//! WIDTH PROFILE (spec): per-type multipliers (top, waist, bottom),
//! interpolated top (t = 0) -> waist (t = 0.55) -> bottom (t = 1):
//!
//!   slim:        0.85 / 0.80 / 0.85
//!   regular:     1.00 / 0.92 / 0.95
//!   broad:       1.25 / 1.05 / 1.05
//!   round-belly: 0.95 / 1.35 / 1.00   (belly peak at t = 0.62, below)
//!   athletic:    1.20 / 0.78 / 0.90
//!   kid:         0.95 / 0.95 / 0.95   (and length default 85)
//!
//!   m(t) = top   + (waist - top)    * (t / 0.55)          t <= 0.55
//!        = waist + (bottom - waist) * ((t - 0.55) / 0.45) t >  0.55
//!
//! The authored width FRACTION is interpolated linearly from
//! `width_top` (shoulders, t = 0) to `width_bottom` (hips, t = 1):
//!
//!   w(t) = width_top + (width_bottom - width_top) * t
//!
//! and the full width at t is `length * w(t) * m(t)`; the outline is
//! offset by the HALF width in screen-space x on either side of the
//! spine point (spec v0.1 explicitly allows screen-space x offset
//! instead of a true perpendicular offset).
//!
//! ------------------------------------------------------------------
//! ROUND-BELLY BULGE — CANONICAL FORMULA (golden fixture,
//! INTEGRATION-TORSO ruling 4):
//!
//!   m_base(t) = 0.95 + 0.05 * t         (linear top -> bottom, NO waist knot)
//!   m(t)      = m_base(t) + A * exp( -((t - 0.62)^2) / (2 * 0.13^2) )
//!   A         = 1.35 - m_base(0.62) = 0.369,  so m(0.62) = 1.35 exactly.
//!
//! The bulge is ADDITIVE on the linear base (not multiplicative, and
//! round-belly does NOT use the piecewise waist interpolation). The
//! gaussian tail lifts the endpoints (m(0) = 0.953, m(1) = 1.016);
//! they are deliberately NOT re-normalised to 0.95 / 1.00.
//!
//! ------------------------------------------------------------------
//! OUTLINE SAMPLING (spec): exactly `segments` points (default 64),
//! split evenly between the two edges, closed implicitly (no
//! duplicated closing point):
//!
//!   left edge:  top -> bottom, t = j / (k - 1),  j in 0..k
//!   right edge: bottom -> top, t = 1 - j / (k - 1), j in 0..k
//!
//! with k = segments / 2 (32 + 32 at the default 64; canonical,
//! INTEGRATION-TORSO ruling 3). Both edges are endpoint-INCLUSIVE, so
//! point 0 = shoulderL, point 31 = hipL, point 32 = hipR and
//! point 63 = shoulderR. Point order is: neck-left down the left
//! side, then hip-right up the right side, closing across the top
//! back to neck-left.
//!
//! No crates beyond `serde`. No local builds/tests were run for this
//! file (workspace law: CI is the only judge).

use serde::{Deserialize, Serialize};

/// Default outline sample count (spec: `segments = 64`).
pub const DEFAULT_SEGMENTS: usize = 64;

/// t of the waist anchor in the width profile (spec: 55% length).
pub const WAIST_T: f64 = 0.55;
/// t of the chest anchor (spec: 30% length, prop/badge attach).
pub const CHEST_T: f64 = 0.30;
/// Centre of the round-belly gaussian bulge (spec: belly peak).
pub const BELLY_PEAK_T: f64 = 0.62;
/// Sigma of the round-belly gaussian bulge (canonical, fixture formula).
pub const BELLY_SIGMA: f64 = 0.13;
/// Peak multiplier of the round-belly profile at `BELLY_PEAK_T`.
pub const BELLY_PEAK: f64 = 1.35;

// ---------------------------------------------------------------------------
// Registry ids
// ---------------------------------------------------------------------------

/// Torso type registry id (spec batch: six types). Serialises to the
/// exact kebab-case strings used by the TS model, e.g.
/// `"round-belly"`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum TorsoType {
    Slim,
    Regular,
    Broad,
    RoundBelly,
    Athletic,
    Kid,
}

impl TorsoType {
    /// Intrinsic width profile multipliers `(top, waist, bottom)`
    /// from the spec table. See the module header.
    pub fn profile_multipliers(self) -> (f64, f64, f64) {
        match self {
            TorsoType::Slim => (0.85, 0.80, 0.85),
            TorsoType::Regular => (1.00, 0.92, 0.95),
            TorsoType::Broad => (1.25, 1.05, 1.05),
            TorsoType::RoundBelly => (0.95, 1.35, 1.00),
            TorsoType::Athletic => (1.20, 0.78, 0.90),
            TorsoType::Kid => (0.95, 0.95, 0.95),
        }
    }

    /// Spec default length for the type: `kid` is shorter (85),
    /// every other type uses the generic default (130).
    pub fn default_length(self) -> f64 {
        match self {
            TorsoType::Kid => 85.0,
            _ => 130.0,
        }
    }
}

// ---------------------------------------------------------------------------
// Shared model (mirrors the TS interfaces in SPEC-TORSO.md field for field)
// ---------------------------------------------------------------------------

/// A 2D point in rig units, serialised as `{ x, y }` like the TS model.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Point {
    pub x: f64,
    pub y: f64,
}

impl Point {
    pub const fn new(x: f64, y: f64) -> Self {
        Self { x, y }
    }
    /// Array form used by the outline / vertex data.
    pub const fn to_array(self) -> [f64; 2] {
        [self.x, self.y]
    }
}

/// TorsoSpec: the authored torso description (neck-to-hip segment).
/// Mirrors the TS interface exactly. Anchors are NOT part of the
/// spec; they are computed by [`compute_anchors`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TorsoSpec {
    /// Registry id, e.g. `TorsoType::RoundBelly` <-> `"round-belly"`.
    #[serde(rename = "type")]
    pub torso_type: TorsoType,
    /// Neck->hip distance in rig units, default 130 (kid: 85),
    /// range 80..180.
    pub length: f64,
    /// Shoulder width as a fraction of length, default 0.42,
    /// range 0.25..0.65.
    pub width_top: f64,
    /// Hip width as a fraction of length, default 0.34,
    /// range 0.20..0.60.
    pub width_bottom: f64,
    /// Spine forward bend, -0.3..0.6 (0 straight, >0 hunched/elder),
    /// default 0.
    pub bend: f64,
    /// Sideways lean, -0.3..0.3, default 0.
    pub lean: f64,
    /// Hex colour: clothing / base colour of the torso shape.
    pub fill: String,
    /// Hex colour.
    pub outline: String,
    /// Rig units, default 5.
    pub outline_width: f64,
}

/// Computed anchor points on the torso (later-part attachment).
/// Computed, not authored (spec).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TorsoAnchors {
    /// Top centre — attaches to the head anchors' `neck`.
    pub neck: Point,
    pub shoulder_l: Point,
    pub shoulder_r: Point,
    pub hip_l: Point,
    pub hip_r: Point,
    pub hip_centre: Point,
    /// Waist points at 55% length.
    pub waist_l: Point,
    pub waist_r: Point,
    /// Centre at 30% length (prop / badge attach).
    pub chest: Point,
}

impl TorsoSpec {
    /// A torso of `torso_type` with every other field at its spec
    /// default (length is the type's default: 85 for `kid`, else 130).
    pub fn new(torso_type: TorsoType) -> Self {
        Self {
            torso_type,
            length: torso_type.default_length(),
            width_top: 0.42,
            width_bottom: 0.34,
            bend: 0.0,
            lean: 0.0,
            fill: "#FFFFFF".to_string(),
            outline: "#111111".to_string(),
            outline_width: 5.0,
        }
    }

    /// Compute this torso's anchors. See [`compute_anchors`].
    pub fn anchors(&self) -> TorsoAnchors {
        compute_anchors(self)
    }
}

impl Default for TorsoSpec {
    fn default() -> Self {
        Self::new(TorsoType::Regular)
    }
}

// ---------------------------------------------------------------------------
// Spine + width profile — THE parity contract maths
// ---------------------------------------------------------------------------

/// Clamp a profile parameter to the spine's 0..1 range.
fn clamp_t(t: f64) -> f64 {
    t.clamp(0.0, 1.0)
}

/// Point on the quadratic spine at `t` (0 = neck, 1 = hipCentre).
/// See the module header for the curve definition; y is exactly
/// `length * t`.
pub fn spine_point(spec: &TorsoSpec, t: f64) -> [f64; 2] {
    let t = clamp_t(t);
    let x = spec.length
        * (2.0 * (1.0 - t) * t * (spec.bend + spec.lean / 2.0) + t * t * spec.lean);
    let y = spec.length * t;
    [x, y]
}

/// Width-profile multiplier at `t` BEFORE any belly bulge: piecewise
/// top (t = 0) -> waist (t = 0.55) -> bottom (t = 1) for every type
/// EXCEPT `round-belly`, whose base is the plain linear interpolation
/// top -> bottom (no waist knot; canonical, ruling 4).
pub fn profile_multiplier(spec: &TorsoSpec, t: f64) -> f64 {
    let t = clamp_t(t);
    let (top, waist, bottom) = spec.torso_type.profile_multipliers();
    if spec.torso_type == TorsoType::RoundBelly {
        return top + (bottom - top) * t;
    }
    if t <= WAIST_T {
        top + (waist - top) * (t / WAIST_T)
    } else {
        waist + (bottom - waist) * ((t - WAIST_T) / (1.0 - WAIST_T))
    }
}

/// Round-belly gaussian at `t` (unit peak at `BELLY_PEAK_T`):
///
///   gauss(t) = exp( -((t - 0.62)^2) / (2 * 0.13^2) )
pub fn belly_gauss(t: f64) -> f64 {
    let d = clamp_t(t) - BELLY_PEAK_T;
    (-(d * d) / (2.0 * BELLY_SIGMA * BELLY_SIGMA)).exp()
}

/// Effective width multiplier at `t`: the profile interpolation, with
/// the ADDITIVE gaussian bulge for `round-belly` only:
///
///   m(t) = m_base(t) + A * gauss(t),
///   A = BELLY_PEAK - m_base(BELLY_PEAK_T) = 0.369, so m(0.62) = 1.35.
pub fn width_multiplier(spec: &TorsoSpec, t: f64) -> f64 {
    let m = profile_multiplier(spec, t);
    match spec.torso_type {
        TorsoType::RoundBelly => {
            m + (BELLY_PEAK - profile_multiplier(spec, BELLY_PEAK_T)) * belly_gauss(t)
        }
        _ => m,
    }
}

/// Authored width fraction at `t`, linearly interpolated from
/// `width_top` (t = 0) to `width_bottom` (t = 1).
pub fn width_fraction(spec: &TorsoSpec, t: f64) -> f64 {
    let t = clamp_t(t);
    spec.width_top + (spec.width_bottom - spec.width_top) * t
}

/// Half width in rig units at `t`:
/// `length * width_fraction(t) * width_multiplier(t) / 2`.
pub fn half_width(spec: &TorsoSpec, t: f64) -> f64 {
    spec.length * width_fraction(spec, t) * width_multiplier(spec, t) * 0.5
}

/// Outline point on one edge at `t`: the spine point offset by the
/// half width in screen-space x. `side` is -1 for the left edge,
/// +1 for the right edge (spec v0.1 screen-space offset).
fn edge_point(spec: &TorsoSpec, t: f64, side: f64) -> [f64; 2] {
    let [sx, sy] = spine_point(spec, t);
    [sx + side * half_width(spec, t), sy]
}

// ---------------------------------------------------------------------------
// Outline sampling — THE parity contract
// ---------------------------------------------------------------------------

/// Sample the outline of `spec` into exactly `segments` points
/// (default 64 via [`sample_torso_outline_default`]), split evenly
/// between the left edge (top -> bottom) and the right edge
/// (bottom -> top) as defined in the module header. No duplicated
/// closing point is emitted; the path closes implicitly from the
/// last (top-right) point back to the first (top-left) point.
/// Returns an empty vec for `segments < 4`.
///
/// This function is a pure function of the spec: same input, same
/// points, on both render backends.
pub fn sample_torso_outline(spec: &TorsoSpec, segments: usize) -> Vec<[f64; 2]> {
    if segments < 4 {
        return Vec::new();
    }
    let left_count = segments / 2;
    let right_count = segments - left_count;
    let mut points = Vec::with_capacity(segments);
    // Left edge: neck-left -> hip-left, endpoint-inclusive (t = j/(k-1)).
    for j in 0..left_count {
        let t = if left_count > 1 {
            (j as f64) / ((left_count - 1) as f64)
        } else {
            0.0
        };
        points.push(edge_point(spec, t, -1.0));
    }
    // Right edge: hip-right -> neck-right, endpoint-inclusive.
    for j in 0..right_count {
        let t = if right_count > 1 {
            1.0 - (j as f64) / ((right_count - 1) as f64)
        } else {
            1.0
        };
        points.push(edge_point(spec, t, 1.0));
    }
    points
}

/// Sample the outline at the spec default of 64 segments.
pub fn sample_torso_outline_default(spec: &TorsoSpec) -> Vec<[f64; 2]> {
    sample_torso_outline(spec, DEFAULT_SEGMENTS)
}

// ---------------------------------------------------------------------------
// Anchors (computed, not authored)
// ---------------------------------------------------------------------------

/// Compute the torso anchors from the spine + width formulae
/// directly (NOT from outline extremes), so TS and Rust derive
/// identical anchors regardless of sample count:
///
///   neck      = spine(0)                      = (0, 0)
///   hipCentre = spine(1)                      = (lean * length, length)
///   shoulderL/R = spine(0)    -/+ half width at t = 0
///   hipL/R      = spine(1)    -/+ half width at t = 1
///   waistL/R    = spine(0.55) -/+ half width at t = 0.55
///   chest       = spine(0.30)                 (centre, no offset)
pub fn compute_anchors(spec: &TorsoSpec) -> TorsoAnchors {
    let pair = |t: f64| -> (Point, Point) {
        let [sx, sy] = spine_point(spec, t);
        let hw = half_width(spec, t);
        (Point::new(sx - hw, sy), Point::new(sx + hw, sy))
    };
    let (shoulder_l, shoulder_r) = pair(0.0);
    let (hip_l, hip_r) = pair(1.0);
    let (waist_l, waist_r) = pair(WAIST_T);
    let [nx, ny] = spine_point(spec, 0.0);
    let [hx, hy] = spine_point(spec, 1.0);
    let [cx, cy] = spine_point(spec, CHEST_T);
    TorsoAnchors {
        neck: Point::new(nx, ny),
        shoulder_l,
        shoulder_r,
        hip_l,
        hip_r,
        hip_centre: Point::new(hx, hy),
        waist_l,
        waist_r,
        chest: Point::new(cx, cy),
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
    pub vertices: Vec<[f64; 2]>,
    pub indices: Vec<u32>,
}

/// Arithmetic mean of the outline points. For the mildly bent
/// silhouettes in this registry the centroid lies inside the shape,
/// which is what a triangle fan requires; a strongly bent torso
/// (extreme bend + lean) can push it outside, in which case the
/// renderer batch — not this data helper — must triangulate
/// differently.
pub fn outline_centroid(outline: &[[f64; 2]]) -> [f64; 2] {
    if outline.is_empty() {
        return [0.0, 0.0];
    }
    let mut sum = [0.0f64, 0.0f64];
    for p in outline {
        sum[0] += p[0];
        sum[1] += p[1];
    }
    let n = outline.len() as f64;
    [sum[0] / n, sum[1] / n]
}

/// Build the triangle-fan data for `outline`. An outline with fewer
/// than 3 points yields an empty fan. Winding follows the sampling
/// order (clockwise in +y-down screen space); the consuming wgpu
/// pipeline must pick its front-face / cull settings accordingly —
/// that choice belongs to the renderer batch, not this data helper.
pub fn outline_to_triangle_fan(outline: &[[f64; 2]]) -> TriangleFan {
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
pub fn torso_fill_fan(spec: &TorsoSpec, segments: usize) -> TriangleFan {
    outline_to_triangle_fan(&sample_torso_outline(spec, segments))
}
