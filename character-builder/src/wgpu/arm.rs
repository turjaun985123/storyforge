//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — ARMS (Batch 3), wgpu (Rust) mirror.
//!
//! This file is the Rust half of the shared arm model defined in
//! `SPEC-ARMS.md`. It contains DATA ONLY: serde structs mirroring the
//! TypeScript `ArmSpec` / `ArmJoints`, the canonical forward
//! kinematics, the outline sampling function for all six registered
//! arm types, and an outline-to-triangle-fan helper that produces
//! the vertex / index data a wgpu fill pass will consume (same
//! helper shape as `head.rs` / `torso.rs`). There is deliberately NO
//! wgpu device, queue, pipeline, or shader code in this batch.
//!
//! Charter: arms are 2D tapered shapes grown along the arm bones,
//! camera-facing, never 3D-modelled. This batch ends at the wrist
//! plus a hand anchor — hands are a LATER batch.
//!
//! Coordinate law (spec): arm LOCAL space, origin = shoulder point,
//! +x = outward (away from the body), +y DOWN (screen space), units
//! = rig units. Local space always uses +x outward: for
//! `side = 'left'` outward is -x in body space, but that mirroring
//! happens at the ATTACH step, NOT here — `side` is stored on the
//! spec and intentionally does not affect any local geometry in
//! this file.
//!
//! Parity contract (spec): `compute_joints` and
//! `sample_arm_outline` are THE contract between the TS and Rust
//! renderers — both must produce points agreeing within 0.5 rig
//! units on the golden fixtures. The maths below is therefore kept
//! to plain, easily mirrored formulae.
//!
//! ------------------------------------------------------------------
//! FORWARD KINEMATICS (canonical, spec; fixtures pin this):
//! angles in degrees, rad = deg * PI / 180. The upper-arm direction
//! is the +y (straight-down) axis rotated toward +x by
//! `shoulderAngle`:
//!
//!   dirUpper = (sin(shoulderAngle), cos(shoulderAngle))
//!   elbow    = shoulder + dirUpper * upperLength
//!
//! The forearm direction uses the accumulated angle:
//!
//!   dirFore  = (sin(shoulderAngle + elbowBend),
//!               cos(shoulderAngle + elbowBend))
//!   wrist    = elbow + dirFore * foreLength
//!   handAnchor = wrist + dirFore * 6
//!
//! (`shoulderAngle`: 0 = hanging straight down, + = raised outward
//! from the body, range -20..170. `elbowBend`: 0 = straight,
//! + = forearm bends forward/inward, range 0..150. The shoulder in
//! local space is the origin (0, 0), so elbow = dirUpper *
//! upperLength here.)
//!
//! ------------------------------------------------------------------
//! TYPE MULTIPLIERS (spec): length / thickness multipliers applied
//! to the generic defaults (upperLength 78, foreLength 70,
//! thickness 9) when a spec is created from a type:
//!
//!   slim:       upper 1.00, fore 1.00, thickness 0.75
//!   regular:    upper 1.00, fore 1.00, thickness 1.00
//!   long:       upper 1.18, fore 1.15, thickness 0.90
//!   muscular:   upper 0.98, fore 0.95, thickness 1.45
//!   kid:        upper 0.68, fore 0.65, thickness 0.85
//!               (registry pins ABSOLUTE defaults upper 54, fore 46,
//!               overriding the multiplier products 53.04 / 45.5)
//!   elder-thin: upper 0.97, fore 0.95, thickness 0.65
//!
//! The multipliers are a CREATION-TIME default derivation only
//! (`ArmSpec::new`): `compute_joints` and `sample_arm_outline`
//! always use the authored `upper_length` / `fore_length` /
//! `thickness` fields exactly as given, never re-apply multipliers.
//!
//! ------------------------------------------------------------------
//! TAPER PROFILE (spec): width along the whole arm path
//! (shoulder -> elbow -> wrist, total path length
//! Lt = upperLength + foreLength):
//!
//!   halfWidth(s) = thickness * taper(s),   s in 0..1 over Lt
//!   taper(0) = 1.00, taper(sElbow) = 0.88, taper(1) = 0.62
//!   sElbow = upperLength / Lt
//!
//! piecewise-linear in arc length:
//!
//!   taper(s) = 1.00 + (0.88 - 1.00) * (s / sElbow)              s <= sElbow
//!            = 0.88 + (0.62 - 0.88) * ((s - sElbow) / (1 - sElbow))  s > sElbow
//!
//! ------------------------------------------------------------------
//! OUTLINE SAMPLING (spec): `sample_arm_outline(spec, segments = 64)`.
//!
//! perpLeft choice, documented verbatim from SPEC-ARMS.md: perpLeft
//! is the perpendicular of the local bone direction, "rotated -90
//! degrees in screen space: for dir (dx,dy), perpLeft = (dy, -dx)".
//! So in this file, for a bone direction `dir = (dx, dy)`:
//!
//!   perpLeft(dir) = (dy, -dx)
//!
//! and the opposite side of the path uses `-perpLeft(dir)`.
//!
//! Sampling procedure (spec): n = segments / 2 points per side;
//! path points at arc-length fractions s_i = i / (n - 1),
//! i in 0..n, mapped over the two bones (arc distance
//! d = s_i * Lt; d <= upperLength follows the upper bone from the
//! shoulder, otherwise the forearm bone from the elbow; a point at
//! exactly d == upperLength is the elbow and uses the UPPER bone's
//! direction for its perpendicular). Points are emitted in this
//! order:
//!
//!   1. left points, shoulder -> wrist:
//!        pathPoint(s_i) + perpLeft(dirBone(s_i)) * halfWidth(s_i)
//!   2. wrist cap point:  wrist + dirFore * halfWidth(1)
//!   3. right points, wrist -> shoulder (the same s_i in reverse):
//!        pathPoint(s_i) - perpLeft(dirBone(s_i)) * halfWidth(s_i)
//!   4. shoulder cap point: shoulder - dirUpper * halfWidth(0)
//!
//! Total emitted points = 2 * n + 2 = segments + 2 at the default
//! (64 + 2 = 66): `segments` counts the per-side sampling density,
//! and the two cap points are additional. The path closes
//! implicitly from the shoulder cap point back to the first left
//! point; no duplicated closing point is emitted.
//!
//! No crates beyond `serde`. No local builds/tests were run for
//! this file (workspace law: CI is the only judge).

use serde::{Deserialize, Serialize};

/// Default outline sample count (spec: `segments = 64`, per-side
/// density; the emitted outline has `segments + 2` points — see the
/// module header).
pub const DEFAULT_SEGMENTS: usize = 64;

/// Stub length past the wrist where the hand batch will attach
/// (spec: `handAnchor = wrist + dirFore * 6`).
pub const HAND_STUB: f32 = 6.0;

/// Generic default upper-arm length before type multipliers (spec).
pub const DEFAULT_UPPER_LENGTH: f32 = 78.0;
/// Generic default forearm length before type multipliers (spec).
pub const DEFAULT_FORE_LENGTH: f32 = 70.0;
/// Generic default base half-width at the shoulder (spec).
pub const DEFAULT_THICKNESS: f32 = 9.0;

/// Taper at the shoulder (s = 0).
pub const TAPER_SHOULDER: f32 = 1.00;
/// Taper at the elbow (s = sElbow).
pub const TAPER_ELBOW: f32 = 0.88;
/// Taper at the wrist (s = 1).
pub const TAPER_WRIST: f32 = 0.62;

// ---------------------------------------------------------------------------
// Registry ids
// ---------------------------------------------------------------------------

/// Arm type registry id (spec batch: six types). Serialises to the
/// exact kebab-case strings used by the TS model, e.g.
/// `"elder-thin"`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ArmType {
    Slim,
    Regular,
    Long,
    Muscular,
    Kid,
    ElderThin,
}

impl ArmType {
    /// Type multipliers `(upper, fore, thickness)` on the generic
    /// defaults, from the spec table. See the module header.
    pub fn multipliers(self) -> (f32, f32, f32) {
        match self {
            ArmType::Slim => (1.00, 1.00, 0.75),
            ArmType::Regular => (1.00, 1.00, 1.00),
            ArmType::Long => (1.18, 1.15, 0.90),
            ArmType::Muscular => (0.98, 0.95, 1.45),
            ArmType::Kid => (0.68, 0.65, 0.85),
            ArmType::ElderThin => (0.97, 0.95, 0.65),
        }
    }

    /// Spec default upper-arm length for the type: the multiplier
    /// product, EXCEPT `kid`, whose registry-pinned absolute
    /// default (54) wins over 78 * 0.68 = 53.04.
    pub fn default_upper_length(self) -> f32 {
        match self {
            ArmType::Kid => 54.0,
            _ => DEFAULT_UPPER_LENGTH * self.multipliers().0,
        }
    }

    /// Spec default forearm length for the type: the multiplier
    /// product, EXCEPT `kid`, whose registry-pinned absolute
    /// default (46) wins over 70 * 0.65 = 45.5.
    pub fn default_fore_length(self) -> f32 {
        match self {
            ArmType::Kid => 46.0,
            _ => DEFAULT_FORE_LENGTH * self.multipliers().1,
        }
    }

    /// Spec default thickness (base half-width at the shoulder)
    /// for the type: `DEFAULT_THICKNESS * thickness multiplier`.
    pub fn default_thickness(self) -> f32 {
        DEFAULT_THICKNESS * self.multipliers().2
    }
}

/// Which arm of the body this is. Stored on the spec for the
/// ATTACH step (which mirrors local +x-outward space into body
/// space); it does not affect local geometry. Serialises to the
/// TS strings `"left"` / `"right"`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ArmSide {
    Left,
    Right,
}

// ---------------------------------------------------------------------------
// Shared model (mirrors the TS interfaces in SPEC-ARMS.md field for field)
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

/// ArmSpec: the authored arm description (shoulder -> elbow ->
/// wrist). Mirrors the TS interface exactly. Joints are NOT part
/// of the spec; they are computed by [`compute_joints`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArmSpec {
    /// Registry id, e.g. `ArmType::ElderThin` <-> `"elder-thin"`.
    #[serde(rename = "type")]
    pub arm_type: ArmType,
    /// Body side; attach-step mirroring only (see [`ArmSide`]).
    pub side: ArmSide,
    /// Shoulder->elbow length in rig units, default 78 (kid: 54),
    /// range 45..110.
    pub upper_length: f32,
    /// Elbow->wrist length in rig units, default 70 (kid: 46),
    /// range 40..100.
    pub fore_length: f32,
    /// Base half-width at the shoulder, rig units, default 9,
    /// range 5..16 (before the type multiplier at creation time).
    pub thickness: f32,
    /// Degrees: 0 = hanging straight down, + = raised outward
    /// from the body, range -20..170. Default 0.
    pub shoulder_angle: f32,
    /// Degrees: 0 = straight, + = forearm bends forward/inward,
    /// range 0..150. Default 0.
    pub elbow_bend: f32,
    /// Hex colour.
    pub fill: String,
    /// Hex colour.
    pub outline: String,
    /// Rig units, default 5.
    pub outline_width: f32,
}

/// Computed joint positions in arm local space (origin = shoulder).
/// Computed, not authored (spec). `hand_anchor` is the stub point
/// where the later hand batch attaches.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArmJoints {
    pub shoulder: Point,
    pub elbow: Point,
    pub wrist: Point,
    pub hand_anchor: Point,
}

impl ArmSpec {
    /// An arm of `arm_type` on `side` with every other field at
    /// its spec default (lengths / thickness derived from the type
    /// multipliers; `kid` uses its pinned absolute lengths).
    /// Pose defaults to hanging straight (angles 0).
    pub fn new(arm_type: ArmType, side: ArmSide) -> Self {
        Self {
            arm_type,
            side,
            upper_length: arm_type.default_upper_length(),
            fore_length: arm_type.default_fore_length(),
            thickness: arm_type.default_thickness(),
            shoulder_angle: 0.0,
            elbow_bend: 0.0,
            fill: "#FFFFFF".to_string(),
            outline: "#111111".to_string(),
            outline_width: 5.0,
        }
    }

    /// Compute this arm's joints. See [`compute_joints`].
    pub fn joints(&self) -> ArmJoints {
        compute_joints(self)
    }
}

impl Default for ArmSpec {
    fn default() -> Self {
        Self::new(ArmType::Regular, ArmSide::Right)
    }
}

// ---------------------------------------------------------------------------
// Forward kinematics — THE parity contract maths
// ---------------------------------------------------------------------------

/// Degrees -> radians (spec: `rad = deg * PI / 180`).
fn rad(deg: f32) -> f32 {
    deg * std::f32::consts::PI / 180.0
}

/// Upper-arm bone direction: the +y axis rotated toward +x by
/// `shoulder_angle` — `(sin(a), cos(a))` with `a` in radians.
pub fn dir_upper(spec: &ArmSpec) -> [f32; 2] {
    let a = rad(spec.shoulder_angle);
    [a.sin(), a.cos()]
}

/// Forearm bone direction: same convention at the accumulated
/// angle `shoulder_angle + elbow_bend`.
pub fn dir_fore(spec: &ArmSpec) -> [f32; 2] {
    let a = rad(spec.shoulder_angle + spec.elbow_bend);
    [a.sin(), a.cos()]
}

/// perpLeft of a bone direction, exactly as pinned in the module
/// header (verbatim from SPEC-ARMS.md): for dir `(dx, dy)`,
/// `perpLeft = (dy, -dx)`.
pub fn perp_left(dir: [f32; 2]) -> [f32; 2] {
    [dir[1], -dir[0]]
}

/// Compute the arm's joints by canonical FK (see the module
/// header). The shoulder is the local origin (0, 0):
///
///   elbow      = dirUpper * upperLength
///   wrist      = elbow + dirFore * foreLength
///   handAnchor = wrist + dirFore * HAND_STUB (6)
pub fn compute_joints(spec: &ArmSpec) -> ArmJoints {
    let du = dir_upper(spec);
    let df = dir_fore(spec);
    let elbow = Point::new(du[0] * spec.upper_length, du[1] * spec.upper_length);
    let wrist = Point::new(
        elbow.x + df[0] * spec.fore_length,
        elbow.y + df[1] * spec.fore_length,
    );
    let hand_anchor = Point::new(
        wrist.x + df[0] * HAND_STUB,
        wrist.y + df[1] * HAND_STUB,
    );
    ArmJoints {
        shoulder: Point::new(0.0, 0.0),
        elbow,
        wrist,
        hand_anchor,
    }
}

// ---------------------------------------------------------------------------
// Path + taper profile — THE parity contract maths
// ---------------------------------------------------------------------------

/// Total path length along the two bones: `upperLength + foreLength`.
pub fn path_length(spec: &ArmSpec) -> f32 {
    spec.upper_length + spec.fore_length
}

/// Arc-length fraction of the elbow: `upperLength / Lt`
/// (0 when the total length is 0).
pub fn elbow_fraction(spec: &ArmSpec) -> f32 {
    let lt = path_length(spec);
    if lt > 0.0 {
        spec.upper_length / lt
    } else {
        0.0
    }
}

/// Taper multiplier at arc-length fraction `s` (clamped to 0..1):
/// piecewise-linear 1.00 (shoulder) -> 0.88 (elbow) -> 0.62
/// (wrist), as defined in the module header.
pub fn taper(spec: &ArmSpec, s: f32) -> f32 {
    let s = s.clamp(0.0, 1.0);
    let se = elbow_fraction(spec);
    if se <= 0.0 || se >= 1.0 {
        // Degenerate bone split: fall back to a straight
        // shoulder -> wrist interpolation.
        return TAPER_SHOULDER + (TAPER_WRIST - TAPER_SHOULDER) * s;
    }
    if s <= se {
        TAPER_SHOULDER + (TAPER_ELBOW - TAPER_SHOULDER) * (s / se)
    } else {
        TAPER_ELBOW + (TAPER_WRIST - TAPER_ELBOW) * ((s - se) / (1.0 - se))
    }
}

/// Half width in rig units at arc-length fraction `s`:
/// `thickness * taper(s)`.
pub fn half_width(spec: &ArmSpec, s: f32) -> f32 {
    spec.thickness * taper(spec, s)
}

/// Point on the arm path centreline at arc-length fraction `s`,
/// together with the local bone direction at that point (the
/// upper bone for arc distance `d <= upperLength` — including the
/// elbow point itself — otherwise the forearm bone).
fn path_point(spec: &ArmSpec, joints: &ArmJoints, s: f32) -> ([f32; 2], [f32; 2]) {
    let s = s.clamp(0.0, 1.0);
    let d = s * path_length(spec);
    if d <= spec.upper_length {
        let du = dir_upper(spec);
        ([du[0] * d, du[1] * d], du)
    } else {
        let df = dir_fore(spec);
        let past = d - spec.upper_length;
        (
            [joints.elbow.x + df[0] * past, joints.elbow.y + df[1] * past],
            df,
        )
    }
}

// ---------------------------------------------------------------------------
// Outline sampling — THE parity contract
// ---------------------------------------------------------------------------

/// Sample the outline of `spec` as defined in the module header:
/// `n = segments / 2` points per side at arc-length fractions
/// `s_i = i / (n - 1)`, left points (`+ perpLeft * halfWidth`),
/// then the wrist cap point, then the right points in reverse
/// (`- perpLeft * halfWidth`), then the shoulder cap point —
/// `segments + 2` points total, closed implicitly (no duplicated
/// closing point). Returns an empty vec for `segments < 4`.
///
/// This function is a pure function of the spec: same input, same
/// points, on both render backends.
pub fn sample_arm_outline(spec: &ArmSpec, segments: usize) -> Vec<[f32; 2]> {
    if segments < 4 {
        return Vec::new();
    }
    let n = segments / 2;
    let joints = compute_joints(spec);
    let du = dir_upper(spec);
    let df = dir_fore(spec);

    // Path centreline + per-point side offsets, shoulder -> wrist.
    let mut left = Vec::with_capacity(n);
    let mut right = Vec::with_capacity(n);
    for i in 0..n {
        let s = if n > 1 {
            (i as f32) / ((n - 1) as f32)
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
    // Wrist cap: wrist + dirFore * halfWidth(wrist).
    let hw_wrist = half_width(spec, 1.0);
    points.push([
        joints.wrist.x + df[0] * hw_wrist,
        joints.wrist.y + df[1] * hw_wrist,
    ]);
    // Right points reversed: wrist -> shoulder.
    for p in right.iter().rev() {
        points.push(*p);
    }
    // Shoulder cap: shoulder - dirUpper * halfWidth(0); the
    // shoulder is the local origin (0, 0).
    let hw_shoulder = half_width(spec, 0.0);
    points.push([-du[0] * hw_shoulder, -du[1] * hw_shoulder]);
    points
}

/// Sample the outline at the spec default of 64 segments
/// (66 emitted points including the two caps).
pub fn sample_arm_outline_default(spec: &ArmSpec) -> Vec<[f32; 2]> {
    sample_arm_outline(spec, DEFAULT_SEGMENTS)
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

/// Arithmetic mean of the outline points. For a mildly bent arm
/// the centroid lies inside the shape, which is what a triangle
/// fan requires; a strongly bent arm (large `elbowBend`) forms an
/// L / V silhouette whose centroid can fall OUTSIDE the outline,
/// in which case the renderer batch — not this data helper — must
/// triangulate differently.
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
pub fn arm_fill_fan(spec: &ArmSpec, segments: usize) -> TriangleFan {
    outline_to_triangle_fan(&sample_arm_outline(spec, segments))
}
