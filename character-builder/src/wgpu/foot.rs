//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — FEET (Batch 6), wgpu (Rust) mirror.
//!
//! This file is the Rust half of the shared foot model defined in
//! `SPEC-FEET.md`. It contains DATA ONLY: a serde struct mirroring
//! the TypeScript `FootSpec`, the outline sampling function for all
//! six registered foot types, the sole / centre helpers, and an
//! outline-to-triangle-fan helper that produces the vertex / index
//! data a wgpu fill pass will consume (same helper shape as
//! `head.rs` / `torso.rs` / `arm.rs` / `hand.rs`). There is
//! deliberately NO wgpu device, queue, pipeline, or shader code in
//! this batch.
//!
//! Charter: feet are OPTIONAL — characters are footless by default
//! (standing user law). A foot is a simple 2D shoe/foot silhouette
//! attached at the leg's foot anchor, sole flat on the ground line.
//! No toes, no laces geometry, no 3D modelling.
//!
//! Coordinate law (spec): foot LOCAL space, origin = ankle attach
//! point (the leg's `footAnchor` lands here), +x = forward (toe
//! direction; attach mirrors for the left foot so toes point
//! outward-forward), +y DOWN. Units = rig units.
//!
//! Ground law (spec): the sole sits at
//!
//!   soleY = height - 4
//!
//! in local space — the ankle point (origin) is 4 rig units above
//! the sole line inside the shoe (`ANKLE_DROP = 4`). The standing
//! ground line in body space is derived from this at the attach
//! step; this file pins LOCAL geometry only.
//!
//! EFFECTIVE-VALUES LAW (from ARMS integration): spec fields are
//! final values. Type factors / registry defaults are applied at
//! CREATION time only (`FootSpec::new`); `sample_foot_outline`
//! consumes the authored `length` / `height` fields exactly as
//! given and never re-applies a type size multiplier. (The
//! per-type intrinsic SHAPE factors below — superellipse exponent
//! `n` and `ryFactor` — are part of the sampling formula itself,
//! not size multipliers — same ruling as the head batch.)
//!
//! ------------------------------------------------------------------
//! OUTLINE SAMPLING (spec, canonical): the foot silhouette is a
//! superellipse blob CLAMPED at the sole. `sample_foot_outline`
//! returns exactly `segments` points (default 48), closed
//! implicitly (no duplicated closing point). Point `i` sits at
//! angle `theta = 2 * PI * i / segments` (+y down) around the
//! blob centre:
//!
//!   soleY  = height - 4
//!   C      = (0.16 * length, soleY - height / 2 + 4)
//!   rx     = 0.60 * length
//!   ry     = height * ryFactor          (per type, table below)
//!   p      = C + (rx * sign(cos) * |cos|^(2/n),
//!                 ry * sign(sin) * |sin|^(2/n))
//!   if p.y > soleY { p.y = soleY }      (flat sole clamp)
//!
//! Per-type intrinsic factors (spec table):
//!
//!   round-toe: n = 2.4, ryFactor = 0.52
//!   shoe:      n = 3.0, ryFactor = 0.55
//!   sneaker:   n = 2.8, ryFactor = 0.62   (chunkier)
//!   boot:      n = 2.6, ryFactor = 1.05   (registry height 26 —
//!                                          shaft included; the blob
//!                                          simply extends above the
//!                                          origin under the same
//!                                          centre law)
//!   kid-shoe:  n = 2.6, ryFactor = 0.55   (registry length 19)
//!   sandal:    n = 3.4, ryFactor = 0.34   (flat, thin)
//!
//! The clamp is what makes the sole read flat: every sampled point
//! that would dip below the sole line is pulled up onto it, so the
//! bottom of the outline is a straight run of points at `soleY`
//! and the foot stands on the ground line instead of rocking on a
//! curve.
//!
//! Parity contract (spec): `sample_foot_outline` is THE contract
//! between the TS and Rust renderers — both must produce points
//! agreeing within 0.5 rig units on the golden fixtures. The maths
//! above is therefore kept to plain, easily mirrored formulae.
//!
//! No crates beyond `serde`. No local builds/tests were run for
//! this file (workspace law: CI is the only judge).

use serde::{Deserialize, Serialize};

/// Default outline sample count (spec: `segments = 48`).
pub const DEFAULT_SEGMENTS: usize = 48;

/// Generic default foot length (heel -> toe) in rig units
/// (spec: default 27, range 16..40).
pub const DEFAULT_LENGTH: f32 = 27.0;

/// Generic default foot height (sole -> top at ankle) in rig
/// units (spec: default 12, range 7..20).
pub const DEFAULT_HEIGHT: f32 = 12.0;

/// Registry default foot length for `kid-shoe` (spec: smaller
/// foot, absolute default — creation time only).
pub const KID_DEFAULT_LENGTH: f32 = 19.0;

/// Registry default foot height for `boot` (spec: 26, shaft
/// included — creation time only; taller than the generic
/// 7..20 height range because the shaft rises above the ankle).
pub const BOOT_DEFAULT_HEIGHT: f32 = 26.0;

/// Distance from the ankle attach point (origin) down to the
/// sole line inside the shoe, in rig units (spec: ankleDrop = 4;
/// soleY = height - ANKLE_DROP).
pub const ANKLE_DROP: f32 = 4.0;

/// Blob centre x offset from the ankle origin, as a fraction of
/// `length` (spec: C.x = 0.16 * length — the blob sits mostly
/// forward of the ankle, toward the toe).
pub const CENTRE_X_FACTOR: f32 = 0.16;

/// Blob horizontal radius, as a fraction of `length`
/// (spec: rx = 0.60 * length).
pub const RADIUS_X_FACTOR: f32 = 0.60;

// ---------------------------------------------------------------------------
// Registry ids
// ---------------------------------------------------------------------------

/// Foot type registry id (spec batch: six types). Serialises to
/// the exact kebab-case strings used by the TS model, e.g.
/// `"round-toe"`, `"kid-shoe"`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum FootType {
    RoundToe,
    Shoe,
    Sneaker,
    Boot,
    KidShoe,
    Sandal,
}

impl FootType {
    /// Intrinsic shape factors `(n, ry_factor)` of the sampling
    /// formula (spec table in the module header): the superellipse
    /// exponent and the vertical radius as a fraction of `height`.
    /// These are part of the outline maths, applied by the sampler
    /// on both backends.
    pub fn shape_factors(self) -> (f32, f32) {
        match self {
            FootType::RoundToe => (2.4, 0.52),
            FootType::Shoe => (3.0, 0.55),
            FootType::Sneaker => (2.8, 0.62),
            FootType::Boot => (2.6, 1.05),
            FootType::KidShoe => (2.6, 0.55),
            FootType::Sandal => (3.4, 0.34),
        }
    }

    /// Registry default `length` for the type (creation time
    /// only): the generic default 27, EXCEPT `kid-shoe`, whose
    /// spec default is the absolute 19.
    pub fn default_length(self) -> f32 {
        match self {
            FootType::KidShoe => KID_DEFAULT_LENGTH,
            _ => DEFAULT_LENGTH,
        }
    }

    /// Registry default `height` for the type (creation time
    /// only): the generic default 12, EXCEPT `boot`, whose spec
    /// default is the absolute 26 (shaft included).
    pub fn default_height(self) -> f32 {
        match self {
            FootType::Boot => BOOT_DEFAULT_HEIGHT,
            _ => DEFAULT_HEIGHT,
        }
    }
}

// ---------------------------------------------------------------------------
// Shared model (mirrors the TS interface in SPEC-FEET.md field for field)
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

/// FootSpec: the authored foot description, in foot LOCAL space
/// (origin = ankle attach point). Mirrors the TS interface
/// exactly. The sampled outline is NOT part of the spec; it is
/// computed by [`sample_foot_outline`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FootSpec {
    /// Registry id, e.g. `FootType::RoundToe` <-> `"round-toe"`.
    #[serde(rename = "type")]
    pub foot_type: FootType,
    /// Heel -> toe length in rig units, default 27 (kid-shoe: 19),
    /// range 16..40.
    pub length: f32,
    /// Sole -> top height at the ankle in rig units, default 12
    /// (boot: 26, shaft included), range 7..20 for non-boot types.
    pub height: f32,
    /// Hex colour.
    pub fill: String,
    /// Hex colour.
    pub outline: String,
    /// Rig units, default 5.
    pub outline_width: f32,
}

impl FootSpec {
    /// A foot of `foot_type` with every other field at its spec
    /// default (`length` / `height` from the type's registry
    /// defaults).
    pub fn new(foot_type: FootType) -> Self {
        Self {
            foot_type,
            length: foot_type.default_length(),
            height: foot_type.default_height(),
            fill: "#FFFFFF".to_string(),
            outline: "#111111".to_string(),
            outline_width: 5.0,
        }
    }

    /// This foot's sole line in local space. See [`sole_y`].
    pub fn sole_y(&self) -> f32 {
        sole_y(self)
    }

    /// This foot's blob centre in local space. See [`foot_centre`].
    pub fn centre(&self) -> Point {
        foot_centre(self)
    }
}

impl Default for FootSpec {
    fn default() -> Self {
        Self::new(FootType::RoundToe)
    }
}

// ---------------------------------------------------------------------------
// Geometry helpers — THE parity contract maths
// ---------------------------------------------------------------------------

/// The sole line in foot local space (spec ground law):
/// `soleY = height - 4`. The ankle origin sits `ANKLE_DROP`
/// (4 rig units) above this line inside the shoe, and the sampled
/// outline never extends below it (sole clamp in
/// [`sample_foot_outline`]).
pub fn sole_y(spec: &FootSpec) -> f32 {
    spec.height - ANKLE_DROP
}

/// The superellipse blob centre in foot local space (spec):
/// `C = (0.16 * length, soleY - height / 2 + 4)`. The centre sits
/// forward of the ankle toward the toe, with its top near the
/// ankle; for `boot` the same formula applies and the tall blob
/// (ryFactor 1.05 at height 26) simply extends above the origin
/// as the shaft.
pub fn foot_centre(spec: &FootSpec) -> Point {
    Point::new(
        CENTRE_X_FACTOR * spec.length,
        sole_y(spec) - spec.height / 2.0 + ANKLE_DROP,
    )
}

/// One outline point at angle `theta` (radians) for `spec`,
/// following the canonical formula in the module header:
/// superellipse sample around the blob centre, then the flat
/// sole clamp (`p.y` never exceeds `soleY`).
fn outline_point(spec: &FootSpec, centre: Point, theta: f32) -> [f32; 2] {
    let cos = theta.cos();
    let sin = theta.sin();
    let (n, ry_factor) = spec.foot_type.shape_factors();
    let rx = RADIUS_X_FACTOR * spec.length;
    let ry = spec.height * ry_factor;
    let px = cos.signum() * cos.abs().powf(2.0 / n);
    let py = sin.signum() * sin.abs().powf(2.0 / n);
    let mut point = [centre.x + rx * px, centre.y + ry * py];
    let sole = sole_y(spec);
    if point[1] > sole {
        point[1] = sole;
    }
    point
}

// ---------------------------------------------------------------------------
// Outline sampling — THE parity contract
// ---------------------------------------------------------------------------

/// Sample the outline of `spec`: exactly `segments` points,
/// point `i` at angle `theta = 2 * PI * i / segments` around the
/// blob centre, each point sole-clamped, closed implicitly (no
/// duplicated closing point). Returns an empty vec for
/// `segments < 3`.
///
/// This function is a pure function of the spec: same input, same
/// points, on both render backends.
pub fn sample_foot_outline(spec: &FootSpec, segments: usize) -> Vec<[f32; 2]> {
    if segments < 3 {
        return Vec::new();
    }
    let centre = foot_centre(spec);
    let mut points = Vec::with_capacity(segments);
    for i in 0..segments {
        let theta = 2.0 * std::f32::consts::PI * (i as f32) / (segments as f32);
        points.push(outline_point(spec, centre, theta));
    }
    points
}

/// Sample the outline at the spec default of 48 segments.
pub fn sample_foot_outline_default(spec: &FootSpec) -> Vec<[f32; 2]> {
    sample_foot_outline(spec, DEFAULT_SEGMENTS)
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

/// Arithmetic mean of the outline points. The superellipse blob
/// is convex, and clamping it against the sole line (intersecting
/// with a half-plane) keeps it convex, so the centroid of the
/// sampled points lies inside the shape for every foot type in
/// this batch, which is what a triangle fan requires.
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
/// order; the consuming wgpu pipeline must pick its front-face /
/// cull settings accordingly — that choice belongs to the renderer
/// batch, not this data helper.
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
pub fn foot_fill_fan(spec: &FootSpec, segments: usize) -> TriangleFan {
    outline_to_triangle_fan(&sample_foot_outline(spec, segments))
}
