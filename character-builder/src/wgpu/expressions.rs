//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — EXPRESSIONS (Batch 18),
//! wgpu (Rust) mirror.
//!
//! This file is the Rust half of the expression registry defined
//! in `SPEC-EXPRESSIONS.md`: the named expressions an author can
//! put on a member with a DSL `face` statement, each resolving to
//! a FULL [`FaceSpec`] that a [`crate::story::Keyframe`] carries
//! in its `face` field. It contains DATA ONLY: the id list and
//! the id -> face table. Resolution into keyframes belongs to
//! the DSL compiler; applying the active face at sample time
//! belongs to the story sampler.
//!
//! THE TABLE (one registry, both backends — parity-gated by the
//! expressions fixture). Every expression is the head registry's
//! BASE face with its three styles and the fields those styles
//! use overridden. The base face is `createDefaultHeadSpec`'s
//! face over `BASE_FACE_HINTS` (`src/parts/head/registry.ts`),
//! the same values `scene::registry_head_spec` builds preset
//! heads from:
//!
//!     eyes  { spacing 0.38, y -0.10 }   (openness 1, gaze 0 / 0)
//!     mouth { width 0.42, y 0.38 }      (openness 0)
//!     brows { y -0.38 }                 (raise 0)
//!
//! Those positional fields are IDENTICAL for every expression —
//! an expression changes how a face reads, never where its
//! features sit — so the table below pins only what varies:
//!
//!     id         eyes style   openness  gaze       mouth style  openness  brows style  raise
//!     neutral    dot          1         (0, 0)     smile        0         neutral      0
//!     happy      happy-arc    1         (0, 0)     grin         0.5       raised       0.5
//!     joyful     happy-arc    1         (0, 0)     grin         1         raised       0.8
//!     sad        dot          1         (0, 0)     sad          0         worried      0
//!     surprised  surprised-o  1         (0, 0)     open-o       0.8       raised       1
//!     angry      dot          1         (0, 0)     flat         0         angry        -0.5
//!     worried    dot          1         (0, 0)     flat         0         worried      0.3
//!     sleepy     closed       0         (0, 0)     flat         0         neutral      -0.3
//!     thinking   dot          1         (0.6, -0.4) flat        0         neutral      0
//!     bored      tired-half   1         (0, 0)     flat         0         neutral      -0.2
//!
//! Notes on the values the spec leaves to the registry:
//!   * `neutral` IS the base face, field for field — it is the
//!     registry default a fresh character wears.
//!   * `joyful` is INCLUDED: the spec makes it conditional on
//!     the mouth openness field supporting a "high" reading
//!     cleanly, and `MouthSpec.openness` is a plain fraction —
//!     `joyful` is `happy` with the grin opened fully (1 vs 0.5)
//!     and the brow raise lifted further (0.8 vs 0.5).
//!   * `surprised` mouth openness 0.8: the open-o height grows
//!     with openness; 0.8 reads as a full "O" without maxing
//!     the field. Brow raise 1 is the full lift.
//!   * `angry` brow raise -0.5: the `angry` style already slants
//!     the inner ends down; the negative raise lowers the whole
//!     brow on top of that slant. `worried` raise 0.3 lifts its
//!     slanted brows slightly; `sleepy` raise -0.3 is the droop.
//!   * `sleepy` pairs the `closed` eye STYLE with openness 0:
//!     the style draws the shut lid, and openness 0 is its
//!     semantic value (0 = closed, per `EyesSpec`).
//!   * `thinking` is the only gaze-bearing expression: gaze
//!     (0.6, -0.4) — sideways and up (+y is DOWN in head space,
//!     so a negative gaze y looks up), the classic thinking
//!     glance; every other expression gazes straight ahead.
//!   * `bored` (Batch 23, SPEC-PROPS-PLUS §3) pairs the
//!     `tired-half` half-lidded eye style with a flat mouth and
//!     neutral brows lowered slightly (raise -0.2) — distinct
//!     from `sleepy`'s closed eyes and deeper droop (-0.3).
//!
//! ALIGNMENT (Batch 18 coordinator): this table was authored
//! from the SPEC-EXPRESSIONS combos before the TS registry
//! landed; the coordinator aligned the six fields where the
//! landed TS table (`src/story/expressions.ts`, canonical)
//! differs — joyful raise 0.8, surprised mouth openness 0.8,
//! angry raise -0.5, worried raise 0.3, sleepy raise -0.3,
//! thinking gaze (0.6, -0.4) — and verified every other field
//! of all nine combos against it. The expressions fixture
//! parity-gates the result.
//!
//! Registered by the Batch 18 coordinator in `rust/lib.rs`:
//! `#[path = "../src/wgpu/expressions.rs"] pub mod expressions;`.
//!
//! No crates beyond `serde` (via `crate::head`). No local
//! builds/tests were run for this file (workspace law: CI is
//! the only judge).

use crate::head::{BrowsSpec, EyesSpec, FaceSpec, MouthSpec};

// ---------------------------------------------------------------------------
// The base face (registry default — see the header)
// ---------------------------------------------------------------------------

/// Eyes spacing of the base face (radius fraction).
const BASE_EYES_SPACING: f64 = 0.38;
/// Eyes vertical position of the base face (radius fraction).
const BASE_EYES_Y: f64 = -0.10;
/// Mouth width of the base face (radius fraction).
const BASE_MOUTH_WIDTH: f64 = 0.42;
/// Mouth vertical position of the base face (radius fraction).
const BASE_MOUTH_Y: f64 = 0.38;
/// Brows vertical position of the base face (radius fraction).
const BASE_BROWS_Y: f64 = -0.38;

/// An eyes sub-spec on the base face's placement: only the
/// style-bearing fields vary between expressions.
fn eyes(style: &str, openness: f64, gaze_x: f64, gaze_y: f64) -> EyesSpec {
    EyesSpec {
        style: style.to_string(),
        openness,
        gaze_x,
        gaze_y,
        spacing: BASE_EYES_SPACING,
        y: BASE_EYES_Y,
    }
}

/// A mouth sub-spec on the base face's placement.
fn mouth(style: &str, openness: f64) -> MouthSpec {
    MouthSpec {
        style: style.to_string(),
        openness,
        width: BASE_MOUTH_WIDTH,
        y: BASE_MOUTH_Y,
    }
}

/// A brows sub-spec on the base face's placement.
fn brows(style: &str, raise: f64) -> BrowsSpec {
    BrowsSpec {
        style: style.to_string(),
        raise,
        y: BASE_BROWS_Y,
    }
}

/// The registry base face: the face a fresh character wears
/// before any expression is applied, and the face the `neutral`
/// expression resolves to. Mirrors `createDefaultHeadSpec`'s
/// face over `BASE_FACE_HINTS` for a base-hinted head.
pub fn base_face() -> FaceSpec {
    FaceSpec {
        eyes: eyes("dot", 1.0, 0.0, 0.0),
        mouth: mouth("smile", 0.0),
        brows: brows("neutral", 0.0),
    }
}

// ---------------------------------------------------------------------------
// The registry (SPEC-EXPRESSIONS — see the table in the header)
// ---------------------------------------------------------------------------

/// The expression ids, in registry order. This is the list the
/// DSL compiler names in its unknown-expression error.
/// MUST STAY A COPY (Batch 28 sweep): the registry's
/// construction surface is the [`expression_face`] match
/// below, which has no id table to derive from — this list
/// mirrors its arm set by hand, so adding an expression means
/// adding a match arm AND an entry here.
pub const EXPRESSION_IDS: [&str; 10] = [
    "neutral",
    "happy",
    "joyful",
    "sad",
    "surprised",
    "angry",
    "worried",
    "sleepy",
    "thinking",
    "bored",
];

/// Resolve an expression id to its full face, or `None` for an
/// unknown id (the DSL compiler turns that into its
/// unknown-expression error, listing [`EXPRESSION_IDS`]).
pub fn expression_face(id: &str) -> Option<FaceSpec> {
    let face = match id {
        "neutral" => base_face(),
        "happy" => FaceSpec {
            eyes: eyes("happy-arc", 1.0, 0.0, 0.0),
            mouth: mouth("grin", 0.5),
            brows: brows("raised", 0.5),
        },
        "joyful" => FaceSpec {
            eyes: eyes("happy-arc", 1.0, 0.0, 0.0),
            mouth: mouth("grin", 1.0),
            brows: brows("raised", 0.8),
        },
        "sad" => FaceSpec {
            eyes: eyes("dot", 1.0, 0.0, 0.0),
            mouth: mouth("sad", 0.0),
            brows: brows("worried", 0.0),
        },
        "surprised" => FaceSpec {
            eyes: eyes("surprised-o", 1.0, 0.0, 0.0),
            mouth: mouth("open-o", 0.8),
            brows: brows("raised", 1.0),
        },
        "angry" => FaceSpec {
            eyes: eyes("dot", 1.0, 0.0, 0.0),
            mouth: mouth("flat", 0.0),
            brows: brows("angry", -0.5),
        },
        "worried" => FaceSpec {
            eyes: eyes("dot", 1.0, 0.0, 0.0),
            mouth: mouth("flat", 0.0),
            brows: brows("worried", 0.3),
        },
        "sleepy" => FaceSpec {
            eyes: eyes("closed", 0.0, 0.0, 0.0),
            mouth: mouth("flat", 0.0),
            brows: brows("neutral", -0.3),
        },
        "thinking" => FaceSpec {
            eyes: eyes("dot", 1.0, 0.6, -0.4),
            mouth: mouth("flat", 0.0),
            brows: brows("neutral", 0.0),
        },
        "bored" => FaceSpec {
            eyes: eyes("tired-half", 1.0, 0.0, 0.0),
            mouth: mouth("flat", 0.0),
            brows: brows("neutral", -0.2),
        },
        _ => return None,
    };
    Some(face)
}

/// Whether `id` names a registered expression.
pub fn is_expression_id(id: &str) -> bool {
    EXPRESSION_IDS.contains(&id)
}
