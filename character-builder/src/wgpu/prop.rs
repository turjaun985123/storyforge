//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — PROPS (Batch 15), wgpu (Rust) mirror.
//!
//! This file is the Rust half of the shared prop model defined in
//! `SPEC-PROPS.md`. It contains DATA ONLY: serde types mirroring the
//! TypeScript prop registry (`src/props/registry.ts`), the canonical
//! registry itself (kind -> primitives), and the placement transform
//! that turns a placed prop's local primitives into stage-space shapes.
//! There is deliberately NO wgpu device, queue, pipeline, or shader
//! code in this batch, and NO scene/story wiring here (the scene model
//! gains `props` in its own module).
//!
//! Charter: 2D stickman characters on a dimensional-feeling stage;
//! props are flat-colour, simply-shaped set dressing in the same
//! visual language — never modelled 3D objects.
//!
//! ------------------------------------------------------------------
//! LOCAL BOX LAW (spec): every prop kind is authored in a local box
//! with origin at BOTTOM-CENTRE, x in [-50, 50], y in [0, 100]
//! pointing UP. Primitives:
//!   rect   — (x, y) is the BOTTOM-LEFT corner, w/h extend right/up;
//!   circle — (cx, cy) is the centre, r the radius;
//!   poly   — a closed point list, points are (x, y) pairs.
//! All primitives carry a flat `color`.
//!
//! PLACEMENT LAW (spec): a [`PropPlacement`] anchors the prop's
//! ground contact point at stage (x, y); scale defaults to 1
//! (authored range 0.25..=4, a validation concern). A local point
//! (lx, ly) maps to stage space as:
//!     stage = (x + lx * scale, y - ly * scale)
//! (stage y points DOWN, local y points UP — hence the minus.)
//! Layer `back` (default) paints after the background, before the
//! cast; `front` paints after the cast.
//!
//! REGISTRY PARITY: the fixture for this batch is the registry dump
//! itself, compared canonically against the TS registry. The kind
//! order below (tree, house, rock, bush, table, chair, lamp, box,
//! fence, kite, ball, book, flower, umbrella, watering-can,
//! window, door, rug) and
//! every number in every primitive are part of that canonical
//! surface.
//!
//! NOTE — ONE CANONICAL RUST REGISTRY (INTEGRATION-PROPS ruling 1):
//! this module originally carried its own hand-authored table,
//! written from SPEC-PROPS.md before the TS registry landed; its
//! numbers diverged from the canonical registry. The Rust registry
//! now lives in ONE place — `crate::scene::prop_primitives`, aligned
//! to `tests/fixtures/props-golden.json` (which transcribes the TS
//! registry) — and [`prop_primitives`] here DELEGATES to it,
//! converting between this module's serde types and the scene
//! module's. The CI props gate dumps BOTH surfaces and compares
//! each against the fixture, so a future divergence fails loudly.
//! The field NAME `color` follows SPEC-PROPS.md and the TS registry
//! exactly.
//!
//! No crates beyond `serde`. No local builds/tests were run for
//! this file (workspace law: CI is the only judge).

use serde::{Deserialize, Serialize};

// ---------------------------------------------------------------------------
// Shared model (mirrors the TS interfaces in SPEC-PROPS.md)
// ---------------------------------------------------------------------------

/// The eighteen prop kinds (Batch 15's nine + Batch 23's six +
/// Batch 27's three).
/// Serde spellings are the authored ids.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PropKind {
    Tree,
    House,
    Rock,
    Bush,
    Table,
    Chair,
    Lamp,
    Box,
    Fence,
    Kite,
    Ball,
    Book,
    Flower,
    Umbrella,
    WateringCan,
    Window,
    Door,
    Rug,
}

impl PropKind {
    /// All kinds, in canonical registry order (the fixture dump order).
    pub const ALL: [PropKind; 18] = [
        PropKind::Tree,
        PropKind::House,
        PropKind::Rock,
        PropKind::Bush,
        PropKind::Table,
        PropKind::Chair,
        PropKind::Lamp,
        PropKind::Box,
        PropKind::Fence,
        PropKind::Kite,
        PropKind::Ball,
        PropKind::Book,
        PropKind::Flower,
        PropKind::Umbrella,
        PropKind::WateringCan,
        PropKind::Window,
        PropKind::Door,
        PropKind::Rug,
    ];

    /// The authored id string, e.g. `"tree"`.
    pub fn name(self) -> &'static str {
        match self {
            PropKind::Tree => "tree",
            PropKind::House => "house",
            PropKind::Rock => "rock",
            PropKind::Bush => "bush",
            PropKind::Table => "table",
            PropKind::Chair => "chair",
            PropKind::Lamp => "lamp",
            PropKind::Box => "box",
            PropKind::Fence => "fence",
            PropKind::Kite => "kite",
            PropKind::Ball => "ball",
            PropKind::Book => "book",
            PropKind::Flower => "flower",
            PropKind::Umbrella => "umbrella",
            PropKind::WateringCan => "watering-can",
            PropKind::Window => "window",
            PropKind::Door => "door",
            PropKind::Rug => "rug",
        }
    }
}

/// One flat shape in the local box (see LOCAL BOX LAW in the header).
/// Tagged by `type`, mirroring the TS union exactly.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum PropPrimitive {
    /// (x, y) = bottom-left corner; w/h extend right/up.
    Rect {
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        color: String,
    },
    /// (cx, cy) = centre.
    Circle {
        cx: f64,
        cy: f64,
        r: f64,
        color: String,
    },
    /// Closed polygon; points are (x, y) pairs in local coords.
    Poly {
        points: Vec<(f64, f64)>,
        color: String,
    },
}

/// Paint layer of a placed prop relative to the cast.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PropLayer {
    /// After the background, before the cast (default).
    #[default]
    Back,
    /// After the cast.
    Front,
}

/// One prop placed in a scene (spec): `SceneSpec.props` entries.
/// (x, y) is the prop's ground contact point in stage coords.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PropPlacement {
    /// Unique within the scene's prop list, e.g. `"house-1"`.
    pub id: String,
    pub kind: PropKind,
    /// Stage x of the ground contact point.
    pub x: f64,
    /// Stage y of the ground contact point (normally the ground line).
    pub y: f64,
    /// Default 1; authored range 0.25..=4 (range is a validation
    /// concern, not enforced here — the model stays permissive).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scale: Option<f64>,
    /// Default `back`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub layer: Option<PropLayer>,
}

impl PropPlacement {
    /// Effective scale (authored value or the default 1).
    pub fn scale(&self) -> f64 {
        self.scale.unwrap_or(1.0)
    }

    /// Effective layer (authored value or the default `back`).
    pub fn layer(&self) -> PropLayer {
        self.layer.unwrap_or_default()
    }
}

// ---------------------------------------------------------------------------
// Registry (canonical — the fixture is a dump of this data)
// ---------------------------------------------------------------------------

/// The scene module's kind id for one of this module's kinds (the
/// two enums carry the same eighteen ids; the mapping is by name).
fn scene_kind(kind: PropKind) -> crate::scene::PropKind {
    match kind {
        PropKind::Tree => crate::scene::PropKind::Tree,
        PropKind::House => crate::scene::PropKind::House,
        PropKind::Rock => crate::scene::PropKind::Rock,
        PropKind::Bush => crate::scene::PropKind::Bush,
        PropKind::Table => crate::scene::PropKind::Table,
        PropKind::Chair => crate::scene::PropKind::Chair,
        PropKind::Lamp => crate::scene::PropKind::Lamp,
        PropKind::Box => crate::scene::PropKind::Box,
        PropKind::Fence => crate::scene::PropKind::Fence,
        PropKind::Kite => crate::scene::PropKind::Kite,
        PropKind::Ball => crate::scene::PropKind::Ball,
        PropKind::Book => crate::scene::PropKind::Book,
        PropKind::Flower => crate::scene::PropKind::Flower,
        PropKind::Umbrella => crate::scene::PropKind::Umbrella,
        PropKind::WateringCan => crate::scene::PropKind::WateringCan,
        PropKind::Window => crate::scene::PropKind::Window,
        PropKind::Door => crate::scene::PropKind::Door,
        PropKind::Rug => crate::scene::PropKind::Rug,
    }
}

/// The primitives of one prop kind, in paint order (later = in front).
///
/// Delegates to the ONE canonical Rust registry,
/// `crate::scene::prop_primitives` (INTEGRATION-PROPS ruling 1),
/// converting the scene module's primitives into this module's
/// serde shapes field for field.
pub fn prop_primitives(kind: PropKind) -> Vec<PropPrimitive> {
    crate::scene::prop_primitives(scene_kind(kind))
        .into_iter()
        .map(|prim| match prim {
            crate::scene::PropPrimitive::Rect {
                x,
                y,
                w,
                h,
                color,
            } => PropPrimitive::Rect {
                x,
                y,
                w,
                h,
                color,
            },
            crate::scene::PropPrimitive::Circle { cx, cy, r, color } => {
                PropPrimitive::Circle { cx, cy, r, color }
            }
            crate::scene::PropPrimitive::Poly { points, color } => {
                PropPrimitive::Poly { points, color }
            }
        })
        .collect()
}

/// The whole registry, in canonical kind order — the surface the
/// props-golden fixture dumps and compares.
pub fn prop_registry() -> Vec<(PropKind, Vec<PropPrimitive>)> {
    PropKind::ALL
        .iter()
        .map(|&kind| (kind, prop_primitives(kind)))
        .collect()
}

// ---------------------------------------------------------------------------
// Placement transform (spec): local point -> stage point
// ---------------------------------------------------------------------------

/// Map one local-box point to stage space under a placement:
/// `(x + lx * scale, y - ly * scale)`.
pub fn place_point(placement: &PropPlacement, lx: f64, ly: f64) -> (f64, f64) {
    let s = placement.scale();
    (placement.x + lx * s, placement.y - ly * s)
}

/// One primitive after placement, in stage coords — the SAME
/// placed shape the TS model uses (`src/props/place.ts`): a rect
/// stays a rect, converted to its stage TOP-LEFT corner (stage y
/// is down, so the local rect's top edge lands highest); a circle's
/// centre transforms as a point and its radius scales; a poly's
/// vertices transform as points, order preserved.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum PlacedPrimitive {
    Rect {
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        color: String,
    },
    Poly {
        points: Vec<(f64, f64)>,
        color: String,
    },
    Circle {
        cx: f64,
        cy: f64,
        r: f64,
        color: String,
    },
}

/// Place one local primitive under a placement.
pub fn place_primitive(placement: &PropPlacement, primitive: &PropPrimitive) -> PlacedPrimitive {
    let s = placement.scale();
    match primitive {
        PropPrimitive::Rect {
            x,
            y,
            w,
            h,
            color,
        } => {
            // Stage top-left = image of the local TOP-left corner.
            let (tx, ty) = place_point(placement, *x, y + h);
            PlacedPrimitive::Rect {
                x: tx,
                y: ty,
                w: w * s,
                h: h * s,
                color: color.clone(),
            }
        }
        PropPrimitive::Circle { cx, cy, r, color } => {
            let (scx, scy) = place_point(placement, *cx, *cy);
            PlacedPrimitive::Circle {
                cx: scx,
                cy: scy,
                r: r * s,
                color: color.clone(),
            }
        }
        PropPrimitive::Poly { points, color } => PlacedPrimitive::Poly {
            points: points
                .iter()
                .map(|&(lx, ly)| place_point(placement, lx, ly))
                .collect(),
            color: color.clone(),
        },
    }
}

/// All placed primitives of a placement, in the kind's paint order —
/// the per-prop surface the fixture's transform proof dumps.
pub fn placed_primitives(placement: &PropPlacement) -> Vec<PlacedPrimitive> {
    prop_primitives(placement.kind)
        .iter()
        .map(|primitive| place_primitive(placement, primitive))
        .collect()
}
