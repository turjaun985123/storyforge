//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — HANDS (Batch 4), wgpu (Rust) mirror.
//!
//! This file is the Rust half of the shared hand model defined in
//! `SPEC-HANDS.md`. It contains DATA ONLY: a serde struct mirroring
//! the TypeScript `HandSpec`, the outline sampling function for all
//! six registered hand types, the hand-centre helper, the
//! local-to-arm-space mapping used at the attach step, and an
//! outline-to-triangle-fan helper that produces the vertex / index
//! data a wgpu fill pass will consume (same helper shape as
//! `head.rs` / `torso.rs` / `arm.rs`). There is deliberately NO
//! wgpu device, queue, pipeline, or shader code in this batch.
//!
//! Charter: hands are simple 2D shapes GROWN ALONG THE FOREARM —
//! connected geometry at the wrist, never separate floating
//! sprites, never realistic fingered hands. One thumb bump max
//! (the `mitten` type); no individual fingers in this batch.
//!
//! Coordinate law (spec): hand LOCAL space, origin = wrist attach
//! point (the arm's `handAnchor` lands here), +y = along the
//! forearm direction pointing OUTWARD (the hand grows +y from the
//! wrist), +x = perpendicular — `perpLeft` of the forearm
//! direction, as pinned in the ARMS batch: for a direction
//! `(dx, dy)`, `perpLeft = (dy, -dx)`. Units = rig units.
//!
//! Hand shape centre (spec):
//!
//!   centre = (0, size * 0.72)
//!
//! The wrist overlaps the shape's top by ~28% of `size` (the shape
//! reaches up to `centre.y - size = -0.28 * size` for the round
//! type) so the joint never gaps — the hand reads as grown from
//! the arm, not pinned to it.
//!
//! EFFECTIVE-VALUES LAW (from ARMS integration): spec fields are
//! final values. Type factors / registry defaults are applied at
//! CREATION time only (`HandSpec::new`); `sample_hand_outline`
//! consumes the authored `size` / `squashX` / `squashY` fields
//! exactly as given and never re-applies a type size multiplier.
//! (The per-type intrinsic SHAPE factors below are part of the
//! sampling formula itself, not size multipliers — same ruling as
//! the head batch.)
//!
//! ------------------------------------------------------------------
//! OUTLINE SAMPLING (spec): `sample_hand_outline(spec, segments = 48)`
//! returns exactly `segments` points, closed implicitly (no
//! duplicated closing point). Point `i` sits at angle
//! `theta = 2 * PI * i / segments` around the hand centre, with
//! direction `u = (cos(theta), sin(theta))` (+y down):
//!
//!   ellipse family (round / oval / kid-round / long, and the
//!   mitten base): point = centre + (fx * size * squashX * cos,
//!                                   fy * size * squashY * sin)
//!   soft-square: superellipse exponent n = 3.2 —
//!     point = centre + (size * squashX * sign(cos) * |cos|^(2/n),
//!                       size * squashY * sign(sin) * |sin|^(2/n))
//!
//! Intrinsic shape factors (fx / fy), spec:
//!
//!   round:       1.00 / 1.00   (circle)
//!   oval:        0.88 / 1.12
//!   mitten:      0.95 / 1.05   (ellipse base + thumb, see below)
//!   soft-square: 1.00 / 1.00   (superellipse n = 3.2)
//!   kid-round:   1.00 / 1.00   (circle; registry default size 10)
//!   long:        0.80 / 1.30
//!
//! ------------------------------------------------------------------
//! MITTEN THUMB MERGE (spec, exact rule as implemented here):
//! the thumb is an extra circle of radius `rt = 0.42 * size`
//! centred at `T = (+0.78 * size, centre.y - 0.10 * size)` in
//! local space (the offset and radius are stated in raw `size`
//! units; squash is NOT applied to the thumb). The merged outline
//! is taken MAX-RADIUS-PER-ANGLE around the hand centre: for each
//! sampled direction `u`, compute the boundary radius of each
//! shape along the ray `centre + r * u` and keep the FARTHEST:
//!
//!   r_ellipse = 1 / sqrt( (cos / a)^2 + (sin / b)^2 ),
//!               a = 0.95 * size * squashX, b = 1.05 * size * squashY
//!   r_thumb   = proj + sqrt(rt^2 - perp2),   when the ray hits
//!               the thumb circle, where d = T - centre,
//!               proj = d . u, perp2 = |d|^2 - proj^2; the ray
//!               misses (no thumb contribution) when perp2 > rt^2,
//!               and a hit with r_thumb <= 0 also contributes
//!               nothing.
//!   r         = max(r_ellipse, r_thumb),  point = centre + r * u
//!
//! This is well-defined at every angle: the ellipse term always
//! exists, and the thumb term is the far intersection of the ray
//! with the thumb circle. Where the thumb circle pokes outside
//! the ellipse (around its centre direction) it wins and forms
//! the single bump; everywhere else the ellipse wins.
//!
//! ------------------------------------------------------------------
//! LOCAL -> ARM SPACE (attach step): the arm batch pins the
//! forearm direction `dirFore` and the anchor point `handAnchor`
//! in arm local space. A hand-local point `p` maps to arm space
//! by building the basis (xAxis, yAxis) from the forearm
//! direction and translating by the anchor:
//!
//!   xAxis = perpLeft(dirFore) = (dirFore.y, -dirFore.x)
//!   yAxis = dirFore
//!   armPoint = handAnchor + xAxis * p.x + yAxis * p.y
//!
//! so local +y runs along the forearm outward and the wrist
//! origin lands exactly on the hand anchor. `dirFore` is assumed
//! unit length (the arm FK produces unit directions); it is used
//! as given, not re-normalised.
//!
//! Parity contract (spec): `sample_hand_outline` is THE contract
//! between the TS and Rust renderers — both must produce points
//! agreeing within 0.5 rig units on the golden fixtures. The
//! maths above is therefore kept to plain, easily mirrored
//! formulae.
//!
//! No crates beyond `serde`. No local builds/tests were run for
//! this file (workspace law: CI is the only judge).

use serde::{Deserialize, Serialize};

/// Default outline sample count (spec: `segments = 48`).
pub const DEFAULT_SEGMENTS: usize = 48;

/// Generic default hand radius in rig units (spec: default 13,
/// range 8..20).
pub const DEFAULT_SIZE: f32 = 13.0;

/// Registry default hand radius for `kid-round` (spec: smaller
/// hand, absolute default — creation time only).
pub const KID_DEFAULT_SIZE: f32 = 10.0;

/// Hand centre offset from the wrist origin, as a fraction of
/// `size` (spec: centre = (0, size * 0.72); the wrist overlaps
/// the shape's top by ~28% of size so the joint never gaps).
pub const CENTRE_Y_FACTOR: f32 = 0.72;

/// Superellipse exponent for `soft-square` (spec: n = 3.2).
pub const SOFT_SQUARE_EXPONENT: f32 = 3.2;

/// Mitten thumb circle radius, as a fraction of `size` (spec: 0.42).
pub const THUMB_RADIUS_FACTOR: f32 = 0.42;
/// Mitten thumb centre x offset, as a fraction of `size` (spec: +0.78).
pub const THUMB_OFFSET_X_FACTOR: f32 = 0.78;
/// Mitten thumb centre y offset from the hand centre, as a
/// fraction of `size` (spec: centre.y - 0.10 * size).
pub const THUMB_OFFSET_Y_FACTOR: f32 = -0.10;

// ---------------------------------------------------------------------------
// Registry ids
// ---------------------------------------------------------------------------

/// Hand type registry id (spec batch: six types). Serialises to
/// the exact kebab-case strings used by the TS model, e.g.
/// `"soft-square"`, `"kid-round"`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum HandType {
    Round,
    Oval,
    Mitten,
    SoftSquare,
    KidRound,
    Long,
}

impl HandType {
    /// Intrinsic shape factors `(fx, fy)` of the sampling formula
    /// (spec table in the module header). These are part of the
    /// outline maths, applied by the sampler on both backends.
    pub fn shape_factors(self) -> (f32, f32) {
        match self {
            HandType::Round => (1.00, 1.00),
            HandType::Oval => (0.88, 1.12),
            HandType::Mitten => (0.95, 1.05),
            HandType::SoftSquare => (1.00, 1.00),
            HandType::KidRound => (1.00, 1.00),
            HandType::Long => (0.80, 1.30),
        }
    }

    /// Registry default `size` for the type (creation time only):
    /// the generic default 13, EXCEPT `kid-round`, whose spec
    /// default is the absolute 10.
    pub fn default_size(self) -> f32 {
        match self {
            HandType::KidRound => KID_DEFAULT_SIZE,
            _ => DEFAULT_SIZE,
        }
    }
}

// ---------------------------------------------------------------------------
// Shared model (mirrors the TS interface in SPEC-HANDS.md field for field)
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

/// HandSpec: the authored hand description, in hand LOCAL space
/// (origin = wrist attach point). Mirrors the TS interface
/// exactly. The sampled outline is NOT part of the spec; it is
/// computed by [`sample_hand_outline`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HandSpec {
    /// Registry id, e.g. `HandType::SoftSquare` <-> `"soft-square"`.
    #[serde(rename = "type")]
    pub hand_type: HandType,
    /// Hand radius in rig units, default 13 (kid-round: 10),
    /// range 8..20.
    pub size: f32,
    /// Horizontal squash, default 1.0, range 0.8..1.25.
    pub squash_x: f32,
    /// Vertical squash, default 1.0, range 0.8..1.3.
    pub squash_y: f32,
    /// Hex colour.
    pub fill: String,
    /// Hex colour.
    pub outline: String,
    /// Rig units, default 5.
    pub outline_width: f32,
}

impl HandSpec {
    /// A hand of `hand_type` with every other field at its spec
    /// default (`size` from the type's registry default; squash
    /// 1.0 / 1.0).
    pub fn new(hand_type: HandType) -> Self {
        Self {
            hand_type,
            size: hand_type.default_size(),
            squash_x: 1.0,
            squash_y: 1.0,
            fill: "#FFFFFF".to_string(),
            outline: "#111111".to_string(),
            outline_width: 5.0,
        }
    }

    /// This hand's shape centre in local space. See [`hand_centre`].
    pub fn centre(&self) -> Point {
        hand_centre(self)
    }
}

impl Default for HandSpec {
    fn default() -> Self {
        Self::new(HandType::Round)
    }
}

// ---------------------------------------------------------------------------
// Geometry helpers — THE parity contract maths
// ---------------------------------------------------------------------------

/// The hand shape centre in local space (spec):
/// `(0, size * 0.72)`. The wrist origin overlaps the shape's top
/// by ~28% of `size`, so the hand reads as grown from the arm.
pub fn hand_centre(spec: &HandSpec) -> Point {
    Point::new(0.0, spec.size * CENTRE_Y_FACTOR)
}

/// perpLeft of a direction, exactly as pinned in the ARMS batch
/// (and restated in SPEC-HANDS.md): for dir `(dx, dy)`,
/// `perpLeft = (dy, -dx)`.
pub fn perp_left(dir: [f32; 2]) -> [f32; 2] {
    [dir[1], -dir[0]]
}

/// Boundary radius of the mitten thumb circle along the ray
/// `centre + r * u`, or `None` when the ray misses the circle or
/// the far intersection lies behind the centre. See the module
/// header for the exact merge rule this feeds.
fn thumb_radius(spec: &HandSpec, cos: f32, sin: f32) -> Option<f32> {
    let rt = THUMB_RADIUS_FACTOR * spec.size;
    // d = T - centre, with T = (+0.78 * size, centre.y - 0.10 * size)
    // and centre.x = 0, so d = (0.78 * size, -0.10 * size).
    let d = [
        THUMB_OFFSET_X_FACTOR * spec.size,
        THUMB_OFFSET_Y_FACTOR * spec.size,
    ];
    let proj = d[0] * cos + d[1] * sin;
    let perp2 = (d[0] * d[0] + d[1] * d[1]) - proj * proj;
    let disc = rt * rt - perp2;
    if disc < 0.0 {
        return None;
    }
    let r = proj + disc.sqrt();
    if r > 0.0 {
        Some(r)
    } else {
        None
    }
}

/// One outline point at angle `theta` (radians) for `spec`,
/// following the per-type formulae in the module header.
fn outline_point(spec: &HandSpec, centre: Point, theta: f32) -> [f32; 2] {
    let cos = theta.cos();
    let sin = theta.sin();
    let (fx, fy) = spec.hand_type.shape_factors();
    match spec.hand_type {
        HandType::SoftSquare => {
            let n = SOFT_SQUARE_EXPONENT;
            let px = cos.signum() * cos.abs().powf(2.0 / n);
            let py = sin.signum() * sin.abs().powf(2.0 / n);
            [
                centre.x + spec.size * spec.squash_x * px,
                centre.y + spec.size * spec.squash_y * py,
            ]
        }
        HandType::Mitten => {
            // Max-radius-per-angle merge of the base ellipse and
            // the thumb circle (module header).
            let a = fx * spec.size * spec.squash_x;
            let b = fy * spec.size * spec.squash_y;
            let r_ellipse = 1.0 / ((cos / a).powi(2) + (sin / b).powi(2)).sqrt();
            let r = match thumb_radius(spec, cos, sin) {
                Some(r_thumb) => r_ellipse.max(r_thumb),
                None => r_ellipse,
            };
            [centre.x + r * cos, centre.y + r * sin]
        }
        _ => [
            centre.x + fx * spec.size * spec.squash_x * cos,
            centre.y + fy * spec.size * spec.squash_y * sin,
        ],
    }
}

// ---------------------------------------------------------------------------
// Outline sampling — THE parity contract
// ---------------------------------------------------------------------------

/// Sample the outline of `spec`: exactly `segments` points,
/// point `i` at angle `theta = 2 * PI * i / segments` around the
/// hand centre, closed implicitly (no duplicated closing point).
/// Returns an empty vec for `segments < 3`.
///
/// This function is a pure function of the spec: same input, same
/// points, on both render backends.
pub fn sample_hand_outline(spec: &HandSpec, segments: usize) -> Vec<[f32; 2]> {
    if segments < 3 {
        return Vec::new();
    }
    let centre = hand_centre(spec);
    let mut points = Vec::with_capacity(segments);
    for i in 0..segments {
        let theta = 2.0 * std::f32::consts::PI * (i as f32) / (segments as f32);
        points.push(outline_point(spec, centre, theta));
    }
    points
}

/// Sample the outline at the spec default of 48 segments.
pub fn sample_hand_outline_default(spec: &HandSpec) -> Vec<[f32; 2]> {
    sample_hand_outline(spec, DEFAULT_SEGMENTS)
}

// ---------------------------------------------------------------------------
// Local -> arm space mapping (attach step)
// ---------------------------------------------------------------------------

/// Map one hand-local point into arm space (module header):
///
///   armPoint = handAnchor + perpLeft(dirFore) * p.x + dirFore * p.y
///
/// `hand_anchor` is the arm's `handAnchor` (in arm local space)
/// and `fore_dir` is the arm's unit forearm direction. The wrist
/// origin (0, 0) maps exactly onto `hand_anchor`, and local +y
/// runs along the forearm outward, so the sampled hand outline
/// grows out of the wrist with the ~28% overlap intact.
pub fn local_to_arm_space(
    local: [f32; 2],
    hand_anchor: [f32; 2],
    fore_dir: [f32; 2],
) -> [f32; 2] {
    let x_axis = perp_left(fore_dir);
    [
        hand_anchor[0] + x_axis[0] * local[0] + fore_dir[0] * local[1],
        hand_anchor[1] + x_axis[1] * local[0] + fore_dir[1] * local[1],
    ]
}

/// Map a whole sampled hand outline into arm space with
/// [`local_to_arm_space`], preserving point order.
pub fn outline_to_arm_space(
    outline: &[[f32; 2]],
    hand_anchor: [f32; 2],
    fore_dir: [f32; 2],
) -> Vec<[f32; 2]> {
    outline
        .iter()
        .map(|p| local_to_arm_space(*p, hand_anchor, fore_dir))
        .collect()
}

/// Convenience: sample `spec` and map its outline into arm space
/// in one call.
pub fn hand_outline_arm_space(
    spec: &HandSpec,
    segments: usize,
    hand_anchor: [f32; 2],
    fore_dir: [f32; 2],
) -> Vec<[f32; 2]> {
    outline_to_arm_space(
        &sample_hand_outline(spec, segments),
        hand_anchor,
        fore_dir,
    )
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

/// Arithmetic mean of the outline points. For every hand type in
/// this batch the sampled shape is star-convex around its centre
/// and the centroid lies inside the shape, which is what a
/// triangle fan requires; the mitten's single thumb bump does
/// not change that.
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
pub fn hand_fill_fan(spec: &HandSpec, segments: usize) -> TriangleFan {
    outline_to_triangle_fan(&sample_hand_outline(spec, segments))
}
