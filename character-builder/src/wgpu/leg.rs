//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — LEGS (Batch 5), wgpu (Rust) mirror.
//!
//! This file is the Rust half of the shared leg model defined in
//! `SPEC-LEGS.md`. It contains DATA ONLY: serde structs mirroring the
//! TypeScript `LegSpec` / `LegJoints`, the canonical forward
//! kinematics, the outline sampling function for all six registered
//! leg types, and an outline-to-triangle-fan helper that produces
//! the vertex / index data a wgpu fill pass will consume (same
//! helper shape as `head.rs` / `torso.rs` / `arm.rs`). There is
//! deliberately NO wgpu device, queue, pipeline, or shader code in
//! this batch.
//!
//! Charter: legs are 2D tapered shapes grown along the leg bones,
//! camera-facing, never 3D-modelled. Characters are FOOTLESS BY
//! DEFAULT (standing user law) — this batch ends at the ankle plus
//! a foot anchor; feet / shoes are a LATER batch.
//!
//! Coordinate law (spec): leg LOCAL space, origin = hip point,
//! +x = outward (away from the body), +y DOWN (screen space), units
//! = rig units. Local space always uses +x outward: for
//! `side = 'left'` outward is -x in body space, but that mirroring
//! happens at the ATTACH step, NOT here — `side` is stored on the
//! spec and intentionally does not affect any local geometry in
//! this file.
//!
//! Parity contract (spec): `compute_joints` and
//! `sample_leg_outline` are THE contract between the TS and Rust
//! renderers — both must produce points agreeing within 0.5 rig
//! units on the golden fixtures (pose A: hipAngle 8, kneeBend 0,
//! standing stance; pose B: hipAngle 18, kneeBend 25, stepping
//! pose). The maths below is therefore kept to plain, easily
//! mirrored formulae.
//!
//! ------------------------------------------------------------------
//! FORWARD KINEMATICS (canonical, spec; fixtures pin this):
//! angles in degrees, rad = deg * PI / 180. The thigh direction is
//! the +y (straight-down) axis rotated toward +x by `hipAngle`:
//!
//!   dirThigh = (sin(hipAngle), cos(hipAngle))
//!   knee     = hip + dirThigh * thighLength
//!
//! The shin direction uses the SIGN LAW pinned in the spec —
//! `kneeBend` SUBTRACTS from the hip angle (a positive bend swings
//! the shin backward / inward in screen space):
//!
//!   dirShin  = (sin(hipAngle - kneeBend), cos(hipAngle - kneeBend))
//!   ankle    = knee + dirShin * shinLength
//!   footAnchor = ankle + dirShin * 6
//!
//! (`hipAngle`: 0 = straight down, + = outward from body centre,
//! range -15..60. `kneeBend`: 0 = straight, + = shin bends
//! backward, range -10..120. The hip in local space is the origin
//! (0, 0), so knee = dirThigh * thighLength here.)
//!
//! ------------------------------------------------------------------
//! TYPE MULTIPLIERS (spec): thigh / shin / thickness multipliers
//! applied to the generic defaults (thighLength 85, shinLength 82,
//! thickness 10) when a spec is created from a type:
//!
//!   slim:       thigh 1.00, shin 1.00, thickness 0.78
//!   regular:    thigh 1.00, shin 1.00, thickness 1.00
//!   long:       thigh 1.16, shin 1.18, thickness 0.92
//!   muscular:   thigh 0.98, shin 0.96, thickness 1.42
//!   kid:        pinned ABSOLUTE defaults thigh 56, shin 52,
//!               thickness 8.5 (no multiplier products)
//!   elder-thin: thigh 0.97, shin 0.96, thickness 0.68
//!
//! EFFECTIVE-VALUES LAW (spec): the multipliers are a
//! CREATION-TIME default derivation only (`LegSpec::new`):
//! `compute_joints` and `sample_leg_outline` always consume the
//! authored `thigh_length` / `shin_length` / `thickness` fields
//! exactly as given, for ALL six types, never re-applying
//! multipliers inside the sampler.
//!
//! ------------------------------------------------------------------
//! TAPER PROFILE (spec): width along the whole leg path
//! (hip -> knee -> ankle, total path length
//! Lt = thighLength + shinLength):
//!
//!   halfWidth(s) = thickness * taper(s),   s in 0..1 over Lt
//!   taper(0) = 1.00, taper(sKnee) = 0.85, taper(1) = 0.60
//!   sKnee = thighLength / Lt
//!
//! piecewise-linear in arc length:
//!
//!   taper(s) = 1.00 + (0.85 - 1.00) * (s / sKnee)              s <= sKnee
//!            = 0.85 + (0.60 - 0.85) * ((s - sKnee) / (1 - sKnee))  s > sKnee
//!
//! ------------------------------------------------------------------
//! OUTLINE SAMPLING (spec, mirrors ARMS): `sample_leg_outline(spec,
//! segments = 64)` returns segments + 2 points.
//!
//! perpLeft, exactly as pinned in the spec (verbatim from the ARMS
//! law): for a bone direction `dir = (dx, dy)`:
//!
//!   perpLeft(dir) = (dy, -dx)
//!
//! and the opposite side of the path uses `-perpLeft(dir)`.
//!
//! Sampling procedure (spec): n = segments / 2 points per side;
//! path points at arc-length fractions s_i = i / (n - 1),
//! i in 0..n, mapped over the two bones (arc distance
//! d = s_i * Lt; d <= thighLength follows the thigh bone from the
//! hip, otherwise the shin bone from the knee; a point at exactly
//! d == thighLength is the knee and uses the THIGH bone's
//! direction for its perpendicular). Points are emitted in this
//! order:
//!
//!   1. left points, hip -> ankle:
//!        pathPoint(s_i) + perpLeft(dirBone(s_i)) * halfWidth(s_i)
//!   2. ankle cap point:  ankle + dirShin * halfWidth(1)
//!   3. right points, ankle -> hip (the same s_i in reverse):
//!        pathPoint(s_i) - perpLeft(dirBone(s_i)) * halfWidth(s_i)
//!   4. hip cap point: hip - dirThigh * halfWidth(0)
//!
//! Total emitted points = 2 * n + 2 = segments + 2 at the default
//! (64 + 2 = 66): `segments` counts the per-side sampling density,
//! and the two cap points are additional. The path closes
//! implicitly from the hip cap point back to the first left point;
//! no duplicated closing point is emitted.
//!
//! No crates beyond `serde`. No local builds/tests were run for
//! this file (workspace law: CI is the only judge).

use serde::{Deserialize, Serialize};

/// Default outline sample count (spec: `segments = 64`, per-side
/// density; the emitted outline has `segments + 2` points — see the
/// module header).
pub const DEFAULT_SEGMENTS: usize = 64;

/// Stub length past the ankle where the feet batch will attach
/// (spec: `footAnchor = ankle + dirShin * 6`).
pub const FOOT_STUB: f64 = 6.0;

/// Generic default thigh length before type multipliers (spec).
pub const DEFAULT_THIGH_LENGTH: f64 = 85.0;
/// Generic default shin length before type multipliers (spec).
pub const DEFAULT_SHIN_LENGTH: f64 = 82.0;
/// Generic default base half-width at the hip (spec).
pub const DEFAULT_THICKNESS: f64 = 10.0;

/// Taper at the hip (s = 0).
pub const TAPER_HIP: f64 = 1.00;
/// Taper at the knee (s = sKnee).
pub const TAPER_KNEE: f64 = 0.85;
/// Taper at the ankle (s = 1).
pub const TAPER_ANKLE: f64 = 0.60;

// ---------------------------------------------------------------------------
// Registry ids
// ---------------------------------------------------------------------------

/// Leg type registry id (spec batch: six types). Serialises to the
/// exact kebab-case strings used by the TS model, e.g.
/// `"elder-thin"`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum LegType {
    Slim,
    Regular,
    Long,
    Muscular,
    Kid,
    ElderThin,
}

impl LegType {
    /// Type multipliers `(thigh, shin, thickness)` on the generic
    /// defaults, from the spec table. See the module header. For
    /// `kid` these are nominal only — its registry defaults are
    /// pinned absolutes (see the `default_*` methods below).
    pub fn multipliers(self) -> (f64, f64, f64) {
        match self {
            LegType::Slim => (1.00, 1.00, 0.78),
            LegType::Regular => (1.00, 1.00, 1.00),
            LegType::Long => (1.16, 1.18, 0.92),
            LegType::Muscular => (0.98, 0.96, 1.42),
            LegType::Kid => (1.00, 1.00, 1.00),
            LegType::ElderThin => (0.97, 0.96, 0.68),
        }
    }

    /// Spec default thigh length for the type: the multiplier
    /// product, EXCEPT `kid`, whose registry-pinned absolute
    /// default (56) wins.
    pub fn default_thigh_length(self) -> f64 {
        match self {
            LegType::Kid => 56.0,
            _ => DEFAULT_THIGH_LENGTH * self.multipliers().0,
        }
    }

    /// Spec default shin length for the type: the multiplier
    /// product, EXCEPT `kid`, whose registry-pinned absolute
    /// default (52) wins.
    pub fn default_shin_length(self) -> f64 {
        match self {
            LegType::Kid => 52.0,
            _ => DEFAULT_SHIN_LENGTH * self.multipliers().1,
        }
    }

    /// Spec default thickness (base half-width at the hip) for the
    /// type: `DEFAULT_THICKNESS * thickness multiplier`, EXCEPT
    /// `kid`, whose registry-pinned absolute default (8.5) wins.
    pub fn default_thickness(self) -> f64 {
        match self {
            LegType::Kid => 8.5,
            _ => DEFAULT_THICKNESS * self.multipliers().2,
        }
    }
}

/// Which leg of the body this is. Stored on the spec for the
/// ATTACH step (which mirrors local +x-outward space into body
/// space); it does not affect local geometry. Serialises to the
/// TS strings `"left"` / `"right"`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LegSide {
    Left,
    Right,
}

// ---------------------------------------------------------------------------
// Shared model (mirrors the TS interfaces in SPEC-LEGS.md field for field)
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

/// LegSpec: the authored leg description (hip -> knee -> ankle).
/// Mirrors the TS interface exactly. All fields are EFFECTIVE
/// values (spec law): the sampler consumes them directly, for
/// every type. Joints are NOT part of the spec; they are computed
/// by [`compute_joints`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LegSpec {
    /// Registry id, e.g. `LegType::ElderThin` <-> `"elder-thin"`.
    #[serde(rename = "type")]
    pub leg_type: LegType,
    /// Body side; attach-step mirroring only (see [`LegSide`]).
    pub side: LegSide,
    /// Hip->knee length in rig units, default 85 (kid: 56),
    /// range 50..115.
    pub thigh_length: f64,
    /// Knee->ankle length in rig units, default 82 (kid: 52),
    /// range 48..110.
    pub shin_length: f64,
    /// Base half-width at the hip, rig units, default 10
    /// (kid: 8.5), range 6..17 (before the type multiplier at
    /// creation time).
    pub thickness: f64,
    /// Degrees: 0 = straight down, + = outward from body centre,
    /// range -15..60. Default 8 (pose A standing stance).
    pub hip_angle: f64,
    /// Degrees: 0 = straight, + = shin bends backward (sign law:
    /// shin angle = hipAngle - kneeBend), range -10..120.
    /// Default 0.
    pub knee_bend: f64,
    /// Hex colour.
    pub fill: String,
    /// Hex colour.
    pub outline: String,
    /// Rig units, default 5.
    pub outline_width: f64,
}

/// Computed joint positions in leg local space (origin = hip).
/// Computed, not authored (spec). `foot_anchor` is the stub point
/// where the later feet batch attaches — characters are footless
/// by default, so nothing is drawn there in this batch.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LegJoints {
    pub hip: Point,
    pub knee: Point,
    pub ankle: Point,
    pub foot_anchor: Point,
}

impl LegSpec {
    /// A leg of `leg_type` on `side` with every other field at
    /// its spec default (lengths / thickness derived from the type
    /// multipliers; `kid` uses its pinned absolute values). Pose
    /// defaults to the pose A standing stance (hip_angle 8, knee_bend 0).
    pub fn new(leg_type: LegType, side: LegSide) -> Self {
        Self {
            leg_type,
            side,
            thigh_length: leg_type.default_thigh_length(),
            shin_length: leg_type.default_shin_length(),
            thickness: leg_type.default_thickness(),
            hip_angle: 8.0,
            knee_bend: 0.0,
            fill: "#FFFFFF".to_string(),
            outline: "#111111".to_string(),
            outline_width: 5.0,
        }
    }

    /// Compute this leg's joints. See [`compute_joints`].
    pub fn joints(&self) -> LegJoints {
        compute_joints(self)
    }
}

impl Default for LegSpec {
    fn default() -> Self {
        Self::new(LegType::Regular, LegSide::Right)
    }
}

// ---------------------------------------------------------------------------
// Forward kinematics — THE parity contract maths
// ---------------------------------------------------------------------------

/// Degrees -> radians (spec: `rad = deg * PI / 180`).
fn rad(deg: f64) -> f64 {
    deg * std::f64::consts::PI / 180.0
}

/// Thigh bone direction: the +y axis rotated toward +x by
/// `hip_angle` — `(sin(a), cos(a))` with `a` in radians.
pub fn dir_thigh(spec: &LegSpec) -> [f64; 2] {
    let a = rad(spec.hip_angle);
    [a.sin(), a.cos()]
}

/// Shin bone direction: same convention at the angle given by the
/// spec SIGN LAW, `hip_angle - knee_bend` (a positive bend
/// subtracts, swinging the shin backward / inward).
pub fn dir_shin(spec: &LegSpec) -> [f64; 2] {
    let a = rad(spec.hip_angle - spec.knee_bend);
    [a.sin(), a.cos()]
}

/// perpLeft of a bone direction, exactly as pinned in the module
/// header (verbatim from the spec / ARMS law): for dir `(dx, dy)`,
/// `perpLeft = (dy, -dx)`.
pub fn perp_left(dir: [f64; 2]) -> [f64; 2] {
    [dir[1], -dir[0]]
}

/// Compute the leg's joints by canonical FK (see the module
/// header). The hip is the local origin (0, 0):
///
///   knee       = dirThigh * thighLength
///   ankle      = knee + dirShin * shinLength
///   footAnchor = ankle + dirShin * FOOT_STUB (6)
pub fn compute_joints(spec: &LegSpec) -> LegJoints {
    let dt = dir_thigh(spec);
    let ds = dir_shin(spec);
    let knee = Point::new(dt[0] * spec.thigh_length, dt[1] * spec.thigh_length);
    let ankle = Point::new(
        knee.x + ds[0] * spec.shin_length,
        knee.y + ds[1] * spec.shin_length,
    );
    let foot_anchor = Point::new(
        ankle.x + ds[0] * FOOT_STUB,
        ankle.y + ds[1] * FOOT_STUB,
    );
    LegJoints {
        hip: Point::new(0.0, 0.0),
        knee,
        ankle,
        foot_anchor,
    }
}

// ---------------------------------------------------------------------------
// Path + taper profile — THE parity contract maths
// ---------------------------------------------------------------------------

/// Total path length along the two bones: `thighLength + shinLength`.
pub fn path_length(spec: &LegSpec) -> f64 {
    spec.thigh_length + spec.shin_length
}

/// Arc-length fraction of the knee: `thighLength / Lt`
/// (0 when the total length is 0).
pub fn knee_fraction(spec: &LegSpec) -> f64 {
    let lt = path_length(spec);
    if lt > 0.0 {
        spec.thigh_length / lt
    } else {
        0.0
    }
}

/// Taper multiplier at arc-length fraction `s` (clamped to 0..1):
/// piecewise-linear 1.00 (hip) -> 0.85 (knee) -> 0.60 (ankle),
/// as defined in the module header.
pub fn taper(spec: &LegSpec, s: f64) -> f64 {
    let s = s.clamp(0.0, 1.0);
    let sk = knee_fraction(spec);
    if sk <= 0.0 || sk >= 1.0 {
        // Degenerate bone split: fall back to a straight
        // hip -> ankle interpolation.
        return TAPER_HIP + (TAPER_ANKLE - TAPER_HIP) * s;
    }
    if s <= sk {
        TAPER_HIP + (TAPER_KNEE - TAPER_HIP) * (s / sk)
    } else {
        TAPER_KNEE + (TAPER_ANKLE - TAPER_KNEE) * ((s - sk) / (1.0 - sk))
    }
}

/// Half width in rig units at arc-length fraction `s`:
/// `thickness * taper(s)`. Consumes the spec's `thickness`
/// directly (effective-values law — no type multiplier here).
pub fn half_width(spec: &LegSpec, s: f64) -> f64 {
    spec.thickness * taper(spec, s)
}

/// Point on the leg path centreline at arc-length fraction `s`,
/// together with the local bone direction at that point (the
/// thigh bone for arc distance `d <= thighLength` — including the
/// knee point itself, per spec — otherwise the shin bone).
fn path_point(spec: &LegSpec, joints: &LegJoints, s: f64) -> ([f64; 2], [f64; 2]) {
    let s = s.clamp(0.0, 1.0);
    let d = s * path_length(spec);
    if d <= spec.thigh_length {
        let dt = dir_thigh(spec);
        ([dt[0] * d, dt[1] * d], dt)
    } else {
        let ds = dir_shin(spec);
        let past = d - spec.thigh_length;
        (
            [joints.knee.x + ds[0] * past, joints.knee.y + ds[1] * past],
            ds,
        )
    }
}

// ---------------------------------------------------------------------------
// Outline sampling — THE parity contract
// ---------------------------------------------------------------------------

/// Sample the outline of `spec` as defined in the module header:
/// `n = segments / 2` points per side at arc-length fractions
/// `s_i = i / (n - 1)`, left points (`+ perpLeft * halfWidth`),
/// then the ankle cap point, then the right points in reverse
/// (`- perpLeft * halfWidth`), then the hip cap point —
/// `segments + 2` points total, closed implicitly (no duplicated
/// closing point). Returns an empty vec for `segments < 4`.
///
/// Works for all six leg types identically: the type lives only
/// in the spec's effective field values (creation-time registry
/// derivation), never in this sampler.
///
/// This function is a pure function of the spec: same input, same
/// points, on both render backends.
pub fn sample_leg_outline(spec: &LegSpec, segments: usize) -> Vec<[f64; 2]> {
    if segments < 4 {
        return Vec::new();
    }
    let n = segments / 2;
    let joints = compute_joints(spec);
    let dt = dir_thigh(spec);
    let ds = dir_shin(spec);

    // Path centreline + per-point side offsets, hip -> ankle.
    let mut left = Vec::with_capacity(n);
    let mut right = Vec::with_capacity(n);
    for i in 0..n {
        let s = if n > 1 {
            (i as f64) / ((n - 1) as f64)
        } else {
            0.0
        };
        let (p, dir) = path_point(spec, &joints, s);
        let perp = perp_left(dir);
        let hw = half_width(spec, s);
        left.push([p[0] + perp[0] * hw, p[1] + perp[1] * hw]);
        right.push([p[0] - perp[0] * hw, p[1] - perp[1] * hw]);
    }

    let mut points = Vec::with_capacity(segments + 2);
    points.extend_from_slice(&left);
    // Ankle cap: ankle + dirShin * halfWidth(ankle).
    let hw_ankle = half_width(spec, 1.0);
    points.push([
        joints.ankle.x + ds[0] * hw_ankle,
        joints.ankle.y + ds[1] * hw_ankle,
    ]);
    // Right points reversed: ankle -> hip.
    for p in right.iter().rev() {
        points.push(*p);
    }
    // Hip cap: hip - dirThigh * halfWidth(0); the hip is the
    // local origin (0, 0).
    let hw_hip = half_width(spec, 0.0);
    points.push([-dt[0] * hw_hip, -dt[1] * hw_hip]);
    points
}

/// Sample the outline at the spec default of 64 segments
/// (66 emitted points including the two caps).
pub fn sample_leg_outline_default(spec: &LegSpec) -> Vec<[f64; 2]> {
    sample_leg_outline(spec, DEFAULT_SEGMENTS)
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

/// Arithmetic mean of the outline points. For a mildly bent leg
/// the centroid lies inside the shape, which is what a triangle
/// fan requires; a strongly bent leg (large `kneeBend`) forms an
/// L / V silhouette whose centroid can fall OUTSIDE the outline,
/// in which case the renderer batch — not this data helper — must
/// triangulate differently.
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
/// order; the consuming wgpu pipeline must pick its front-face /
/// cull settings accordingly — that choice belongs to the renderer
/// batch, not this data helper.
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
pub fn leg_fill_fan(spec: &LegSpec, segments: usize) -> TriangleFan {
    outline_to_triangle_fan(&sample_leg_outline(spec, segments))
}
