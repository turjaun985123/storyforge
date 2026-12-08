//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — SCENE (Batch 8), wgpu (Rust) mirror.
//!
//! This file is the Rust half of the shared scene model defined in
//! `SPEC-SCENE.md`. It contains DATA ONLY: serde structs mirroring
//! the TypeScript `SceneSpec` / `BackgroundSpec` / `CastMember`, and
//! [`assemble_scene`], which turns ONE scene spec into a complete
//! STAGE-SPACE rig — background shapes plus every cast member
//! assembled by `character::assemble_character` and placed by the
//! canonical placement law. There is deliberately NO wgpu device,
//! queue, pipeline, or shader code in this batch, and NO timeline,
//! dialogue, or camera work (out of scope for the scene batch).
//!
//! Charter: 2D stickman characters on a dimensional-feeling stage;
//! 9:16 portrait first (default stage 1080 x 1920).
//!
//! Coordinate law (spec): STAGE space — origin TOP-LEFT, +x right,
//! +y DOWN, units = rig units. `ground_line_y` is AUTHORED per
//! scene; every member's own derived ground is snapped onto it
//! EXACTLY (see PLACEMENT).
//!
//! PLACEMENT LAW (canonical, SPEC-SCENE.md): for a member with
//! body-space rig `rig`, scale `s` (default 1), mirror
//! `m = -1` when facing left else `+1`, and translate
//! `T = (x, ground_line_y - s * rig.ground_y)`:
//!     stagePoint = (T.x + m * s * p.x, T.y + s * p.y)
//! applied to EVERY outline point and EVERY joint. The member's
//! ground therefore lands exactly on `ground_line_y` at stage `x`,
//! whatever its pose or footwear. The placed member's `ground_y`
//! is the scene's `ground_line_y` by construction.
//!
//! BACKGROUND SHAPES (spec): `flat` -> one full-stage rect;
//! `horizon` -> a sky rect (0, 0, width, horizonY), a ground rect
//! (0, horizonY, width, height - horizonY), and the optional sun
//! as a circle. Shapes are emitted in paint order.
//!
//! INTERIORS (Batch 27, SPEC-INTERIORS.md §1): `horizon` gains a
//! sibling kind, `room` — a wall rect (0, 0, width, horizonY,
//! role "wall") and a floor rect (0, horizonY, width,
//! height - horizonY, role "floor"), the same two-band geometry
//! as horizon but a room NEVER carries a sun (the variant has no
//! sun field at all, so an indoor sun is unrepresentable in the
//! model; the DSL layer rejects a `sun` line beside a `wall`
//! line). Renderers emit the two bands exactly like horizon's —
//! the SVG element writer ignores `role`, so room frames are
//! byte-identical in form to horizon frames.
//!
//! DRAW ORDER (spec): background first, then cast members in
//! authored order (later members in front). [`SceneRig::draw_order`]
//! is `"background"` followed by the member ids in authored order.
//!
//! PROPS (Batch 15, SPEC-PROPS.md; Batch 23, SPEC-PROPS-PLUS.md;
//! Batch 27, SPEC-INTERIORS.md):
//! a scene may carry
//! [`PropPlacement`]s — instances of the eighteen canonical prop kinds
//! ([`PropKind`]) placed by their ground contact point. Each kind
//! is a list of LOCAL primitives ([`PropPrimitive`]) in a box with
//! origin at bottom-centre, x in [-50, 50], y in [0, 100] pointing
//! UP; [`prop_primitives`] is that registry, and it must stay
//! identical to the TS registry (the props fixture is the registry
//! dump itself, compared canonically — if the TS registry lands
//! with different shape values, THIS table is aligned to the
//! fixture in the integration round, never the other way round).
//! Placement maps a local point to stage space as
//! `(x + lx * scale, y - ly * scale)`; placed primitives are
//! emitted as [`StagePropPrimitive`]s (rects converted to
//! top-left / y-down stage form). Draw order becomes: background
//! -> BACK props (authored order, as `"prop:<id>"`) -> cast ->
//! FRONT props. `SceneSpec.props` is an Option: absent stays
//! absent through serde, and the example scenes author none.
//! [`validate_scene_props`] is the validation mirror (duplicate
//! ids, scale range 0.25..=4, finite placement; kind and layer
//! validity are enforced by the serde enums themselves).
//!
//! WEATHER (Batch 25, SPEC-WEATHER.md §1): a scene may carry a
//! [`WeatherKind`] (`rain` / `snow`) in `SceneSpec.weather` —
//! absent stays absent through serde, and the two built-in
//! example scenes author none. The elements are a PURE function
//! of (kind, t) with no RNG state — [`weather_elements`] is that
//! function, integer math identical to the TS `weatherElements`
//! helper, so every backend and player draws the same streaks /
//! flakes at the same instant. Weather paints in SCREEN space:
//! renderers emit it after the world group, before the fade
//! overlay and the caption group (see `svg.rs`).
//!
//! INTENSITY (Batch 31, SPEC-REFINEMENTS §1): a scene may also
//! carry a [`WeatherIntensity`] (`light` / `heavy`) in
//! `SceneSpec.weather_intensity` — absent = normal (the
//! Batch-25 counts and fall speeds exactly), absent stays
//! absent through serde. Only the element COUNT and the fall
//! speed change; the per-element formulas are the Batch-25
//! ones, so the function is a pure function of (kind,
//! intensity, t) in every backend.
//!
//! ------------------------------------------------------------------
//! PRESET RESOLUTION — LIMITS (read before relying on this file):
//!
//! A `CastMember.character` may be a preset-id STRING or an inline
//! `CharacterSpec`; both are supported. Preset ids are resolved by
//! [`resolve_preset`], a MINIMAL constructor mirroring the TS
//! preset registry (`src/character/presets.ts`) for exactly the
//! seven built-in ids: `regular-adult`, `kid`, `elder`,
//! `broad-worker`, `round-belly-dad`, `tall-slim`, `youngster`
//! (the last added by SPEC-PROPS-PLUS §2, Batch 23, with a
//! preset-level default-face override — see its match arm in
//! [`resolve_preset`]). Each preset is built from the
//! part modules' `::new` defaults — which for arm/leg/head/hand
//! ARE the TS registry effective values — plus, for the TORSO,
//! the TS registry's creation dims applied per type (see
//! `registry_torso_dims`): `TorsoSpec::new` carries the type-file
//! SPECIMEN defaults (130 / 0.42 / 0.34, kid 85) that the
//! TORSO-batch fixtures are authored on, not the registry's
//! per-type preset dims (broad 132 / 0.52 / 0.40, kid width_top
//! 0.40, ...). Limits that follow:
//!   * NO runtime registry: presets registered on the TS side at
//!     runtime (project-specific casts) do NOT exist here; an
//!     unknown preset id PANICS with a named error (mirroring the
//!     TS `getPreset`, which throws) rather than silently falling
//!     back to another character.
//!   * If a TS preset's part combination changes, this table must
//!     change in the same commit or the backends fork.
//!
//! POSE RESOLUTION: a `CastMember.pose` may be a pose-id string or
//! an inline `CharacterPose`; absent means REST. Ids are resolved
//! by [`resolve_pose`] mirroring the TS pose library
//! (`src/character/poses.ts`): `rest`, `wave-right`, `step`,
//! `sit-prep`, `think`, Batch 19's `sit`, `kneel`,
//! `crouch`, `point-right`, `run`, `jump`, and Batch 28's
//! `bow`, `clap`, `shrug`, `wave-left`, `dance-a`, `dance-b`.
//! The SCREAMING_SNAKE
//! spellings used in
//! SPEC-SCENE's prose (`WAVE_RIGHT`, `STEP`, ...) are accepted as
//! aliases. An unknown pose id likewise panics with a named error.
//!
//! No crates beyond `serde`. No local builds/tests were run for
//! this file (workspace law: CI is the only judge).

use serde::{Deserialize, Serialize};

use crate::arm::{ArmSide, ArmSpec, ArmType};
use crate::character::{
    assemble_character, rest_pose, BBox, CharacterPose, CharacterRig, CharacterSpec, Point,
    ArmPose, LegPose,
};
use crate::foot::{FootSpec, FootType};
use crate::hand::{HandSpec, HandType};
use crate::head::{HeadSpec, HeadType};
use crate::leg::{LegSide, LegSpec, LegType};
use crate::torso::{TorsoSpec, TorsoType};

// ---------------------------------------------------------------------------
// Shared model (mirrors the TS interfaces in SPEC-SCENE.md)
// ---------------------------------------------------------------------------

/// Stage size in rig units. The default stage is 1080 x 1920
/// (9:16 portrait); a scene carries its own size.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct StageSpec {
    pub width: f64,
    pub height: f64,
}

/// Optional sun for a horizon background (stage-space disc).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SunSpec {
    pub x: f64,
    pub y: f64,
    pub r: f64,
    pub colour: String,
}

/// BackgroundSpec (spec union, tagged by `kind`):
/// `flat` — one colour over the whole stage;
/// `horizon` — sky above `horizon_y`, ground below, optional sun;
/// `room` — wall above `horizon_y`, floor below, NO sun ever
/// (SPEC-INTERIORS §1: the field is absent from the variant, so
/// an indoor sun cannot be authored in the model).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum BackgroundSpec {
    Flat {
        colour: String,
    },
    #[serde(rename_all = "camelCase")]
    Horizon {
        sky: String,
        ground: String,
        horizon_y: f64,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        sun: Option<SunSpec>,
    },
    #[serde(rename_all = "camelCase")]
    Room {
        wall: String,
        floor: String,
        horizon_y: f64,
    },
}

/// A character reference (spec union): a preset-id string resolved
/// by [`resolve_preset`], or a full inline [`CharacterSpec`].
/// Untagged serde: a JSON string selects the preset arm, a JSON
/// object the inline arm.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum CharacterRef {
    Preset(String),
    Inline(Box<CharacterSpec>),
}

/// Which way a cast member faces. `left` mirrors the whole rig in
/// x at placement time (outlines AND joints); default `right`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Facing {
    #[default]
    Right,
    Left,
}

/// One cast member (spec): who it is, how it is posed, and where
/// its ground point stands on the stage.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CastMember {
    /// Unique within the scene, e.g. `"hero"`.
    pub id: String,
    pub character: CharacterRef,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pose: Option<PoseRefOwned>,
    /// Stage x of the character's ground point.
    pub x: f64,
    /// Default 1; authored range 0.3..=3 (range is a validation
    /// concern, not enforced here — the model stays permissive).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scale: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub facing: Option<Facing>,
}

/// A pose reference (spec union): a pose-id string resolved by
/// [`resolve_pose`], or a full inline [`CharacterPose`]. The id
/// string keeps its authored spelling through serde; resolution
/// accepts the kebab-case library ids and the SCREAMING_SNAKE
/// aliases from SPEC-SCENE's prose alike.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum PoseRefOwned {
    Id(String),
    Inline(CharacterPose),
}

/// Which side of the cast a prop paints on: `back` (default)
/// paints after the background and before the cast; `front`
/// paints after the cast.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PropLayer {
    #[default]
    Back,
    Front,
}

/// The eighteen canonical prop kinds (SPEC-PROPS.md; six added
/// in Batch 23, SPEC-PROPS-PLUS.md; the last three in Batch 27,
/// SPEC-INTERIORS.md). Serde names are
/// the authored ids; an unknown kind id fails deserialisation,
/// which is the Rust form of the "kind known" validation rule.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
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
    /// The authored id string, e.g. `"tree"`.
    pub fn id(self) -> &'static str {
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

    /// All kinds, in canonical registry order — THE kind table
    /// every other Rust surface derives its prop-kind list from
    /// (Batch 28 derivation cleanup: the DSL compiler's
    /// membership list and error text, `validate_holds`, the
    /// SVG renderer's held-kind lookup, and the props dumper
    /// all read this const instead of hand-keeping copies, so a
    /// registry addition reaches them automatically).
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

    /// Resolve an authored id to its kind, or `None` when the
    /// id names no kind. Derived from [`PropKind::ALL`] +
    /// [`PropKind::id`], so it can never drift from the table.
    pub fn from_id(id: &str) -> Option<PropKind> {
        PropKind::ALL.iter().copied().find(|kind| kind.id() == id)
    }
}

/// One LOCAL prop primitive (SPEC-PROPS.md), in the prop box:
/// origin bottom-centre, x in [-50, 50], y in [0, 100] UP.
/// `rect`: (x, y) is the BOTTOM-LEFT corner. `circle`: (cx, cy)
/// is the centre. `poly`: points are [x, y] pairs.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum PropPrimitive {
    #[serde(rename_all = "camelCase")]
    Rect {
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        color: String,
    },
    #[serde(rename_all = "camelCase")]
    Circle {
        cx: f64,
        cy: f64,
        r: f64,
        color: String,
    },
    #[serde(rename_all = "camelCase")]
    Poly {
        points: Vec<(f64, f64)>,
        color: String,
    },
}

/// One placed prop instance (SPEC-PROPS.md): which kind, and
/// where its ground contact point stands on the stage.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PropPlacement {
    /// Unique among the scene's props (props and cast members
    /// live in SEPARATE id namespaces).
    pub id: String,
    pub kind: PropKind,
    /// Stage x of the prop's ground contact point.
    pub x: f64,
    /// Stage y of the prop's ground contact point (authors
    /// normally use the scene's ground line).
    pub y: f64,
    /// Default 1; authored range 0.25..=4 (range is a validation
    /// concern — see [`validate_scene_props`]).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scale: Option<f64>,
    /// Default `back`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub layer: Option<PropLayer>,
}

/// The scene's weather (SPEC-WEATHER.md §1): `rain` or `snow`.
/// Serde names are the authored ids; an unknown id fails
/// deserialisation, which is the Rust form of the "weather value
/// known" validation rule. The elements a kind produces at a
/// given instant come from [`weather_elements`] — a pure
/// function, identical in every backend.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum WeatherKind {
    Rain,
    Snow,
}

impl WeatherKind {
    /// The authored id string, e.g. `"rain"`.
    pub fn id(self) -> &'static str {
        match self {
            WeatherKind::Rain => "rain",
            WeatherKind::Snow => "snow",
        }
    }
}

/// The weather's intensity (SPEC-REFINEMENTS §1): `light` or
/// `heavy`. Absence on `SceneSpec.weather_intensity` = normal —
/// the Batch-25 field exactly. Serde names are the authored
/// ids; an unknown id fails deserialisation, which is the Rust
/// form of the "intensity value known" validation rule, like
/// the kind. What an intensity changes (element count, fall
/// speed) lives in [`weather_elements`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum WeatherIntensity {
    Light,
    Heavy,
}

impl WeatherIntensity {
    /// The authored id string, e.g. `"light"`.
    pub fn id(self) -> &'static str {
        match self {
            WeatherIntensity::Light => "light",
            WeatherIntensity::Heavy => "heavy",
        }
    }
}

/// SceneSpec: ONE complete scene — stage, background, cast.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SceneSpec {
    pub name: String,
    pub stage: StageSpec,
    /// Authored stage-space ground line; every member's ground is
    /// snapped onto it exactly (see PLACEMENT in the header).
    pub ground_line_y: f64,
    pub background: BackgroundSpec,
    pub cast: Vec<CastMember>,
    /// Placed props (SPEC-PROPS.md). Absent = no props, and
    /// absent stays absent through serde (the example scenes
    /// author none).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub props: Option<Vec<PropPlacement>>,
    /// Weather over the scene (SPEC-WEATHER.md §1). Absent = no
    /// weather, and absent stays absent through serde (the
    /// example scenes author none). Only custom (DSL-built)
    /// scenes author it in v1.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub weather: Option<WeatherKind>,
    /// Weather intensity (Batch 31, SPEC-REFINEMENTS §1):
    /// `light` / `heavy`; absent = normal weight, and absent
    /// stays absent through serde (scenes compiled from a
    /// `weather` line with no intensity token serialize
    /// byte-identically to Batch 25). Meaningful only beside
    /// `weather`; the DSL compiler writes it only there.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub weather_intensity: Option<WeatherIntensity>,
}

// ---------------------------------------------------------------------------
// Scene output (canonical, per SPEC-SCENE.md)
// ---------------------------------------------------------------------------

/// One background shape in STAGE space, emitted in paint order.
/// Mirrors the canonical TS `SceneShape` (scene/types.ts —
/// INTEGRATION-SCENE ruling 1): rects carry `width` / `height` and
/// a `role` (`"flat"` / `"sky"` / `"ground"`; a room background's
/// two bands carry `"wall"` / `"floor"` — SPEC-INTERIORS §1), the
/// sun circle carries role `"sun"`, and the colour field is
/// `fill`.
/// `rect`: (x, y) is the top-left corner. `circle`: (cx, cy) is
/// the centre.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum BackgroundShape {
    #[serde(rename_all = "camelCase")]
    Rect {
        role: String,
        x: f64,
        y: f64,
        width: f64,
        height: f64,
        fill: String,
    },
    #[serde(rename_all = "camelCase")]
    Circle {
        role: String,
        cx: f64,
        cy: f64,
        r: f64,
        fill: String,
    },
}

/// One cast member after placement: stage-space outlines and
/// joints (the body-space [`CharacterRig`] fields, transformed by
/// the placement law), the scene ground line, and the member's
/// stage-space bbox. `character` is the RESOLVED spec the member
/// was assembled from (INTEGRATION-SCENE ruling 2 — the TS
/// `PlacedCharacter.character` mirror): renderers use it as the
/// paint source; placement never writes stage coordinates into it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlacedMember {
    pub id: String,
    pub character: CharacterSpec,
    pub outlines: crate::character::CharacterOutlines,
    pub joints: crate::character::CharacterJoints,
    /// Always the scene's `ground_line_y` (placement law).
    pub ground_y: f64,
    pub bbox: BBox,
}

/// One prop primitive after placement, in STAGE space (+y down).
/// `rect`: (x, y) is the TOP-LEFT corner (converted from the
/// local bottom-left / y-up form). `circle`: (cx, cy) centre.
/// `poly`: stage-space points in authored order. Coordinates are
/// f64: an f64 round-trip cannot represent e.g. 216.4 to the
/// canonical 6 decimal places the cross-backend dumps pin at.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum StagePropPrimitive {
    #[serde(rename_all = "camelCase")]
    Rect {
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        color: String,
    },
    #[serde(rename_all = "camelCase")]
    Circle {
        cx: f64,
        cy: f64,
        r: f64,
        color: String,
    },
    #[serde(rename_all = "camelCase")]
    Poly {
        points: Vec<(f64, f64)>,
        color: String,
    },
}

/// One prop after placement: its stage-space primitives, in the
/// registry's authored primitive order.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlacedProp {
    pub id: String,
    pub kind: PropKind,
    pub layer: PropLayer,
    pub primitives: Vec<StagePropPrimitive>,
}

/// The assembled scene: everything a renderer needs, in stage
/// space.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SceneRig {
    pub name: String,
    pub stage: StageSpec,
    pub ground_line_y: f64,
    /// Background geometry in paint order (see header).
    pub background: Vec<BackgroundShape>,
    /// Cast members in authored order (later = in front).
    pub members: Vec<PlacedMember>,
    /// Placed props in AUTHORED order (each carries its layer;
    /// paint order is [`SceneRig::draw_order`]).
    pub props: Vec<PlacedProp>,
    /// `"background"` first, then back props as `"prop:<id>"`,
    /// then member ids in authored order, then front props as
    /// `"prop:<id>"`.
    pub draw_order: Vec<String>,
}

// ---------------------------------------------------------------------------
// Preset + pose resolution (see the LIMITS section in the header)
// ---------------------------------------------------------------------------

/// The TS torso registry's CREATION defaults per type —
/// `(length, width_top, width_bottom)` from
/// `src/parts/torso/registry.ts` (descriptor defaults over
/// BASE_DEFAULTS 130 / 0.42 / 0.34). These are NOT the values
/// `TorsoSpec::new` carries: `::new` mirrors the type-file
/// SPECIMEN defaults (130 / 0.42 / 0.34 for every type, kid length
/// 85) that the TORSO batch's golden fixtures are authored on, so
/// the torso gate can isolate profile-multiplier behaviour on
/// identical inputs. Presets, however, are built from the
/// registries (SPEC-ASSEMBLY), so preset construction must apply
/// the registry dims on top of `::new` — for every type, not just
/// kid. (Arm/leg/hand `::new` defaults already ARE the registry
/// effective values — multiplier products and pinned absolutes.
/// The head was believed to be in that group until the FACES
/// batch proved otherwise; it has its own table now —
/// `registry_head_spec` below. The broad row is the one the
/// SCENE worker gate caught: ::new's 130 / 0.42 / 0.34 vs the
/// registry's 132 / 0.52 / 0.40 moved the worker's shoulders by
/// 8.775 and its ground by 2.)
fn registry_torso_dims(torso: TorsoType) -> (f64, f64, f64) {
    match torso {
        TorsoType::Slim => (135.0, 0.38, 0.30),
        TorsoType::Regular => (130.0, 0.42, 0.34),
        TorsoType::Broad => (132.0, 0.52, 0.40),
        TorsoType::RoundBelly => (130.0, 0.40, 0.36),
        TorsoType::Athletic => (138.0, 0.50, 0.32),
        TorsoType::Kid => (85.0, 0.40, 0.34),
    }
}

/// The TS head registry's CREATION values per type —
/// `(squash_x, squash_y)` descriptor defaults and the face hints
/// `createDefaultHeadSpec` folds into the default face
/// (`src/parts/head/registry.ts`: BASE_DEFAULTS squash 1/1,
/// BASE_FACE_HINTS eyes { spacing 0.38, y -0.10 }, mouth
/// { width 0.42, y 0.38 }, brows { y -0.38 }, with per-type
/// overrides). These are NOT the values `HeadSpec::new` carries:
/// `::new` mirrors the SPECIMEN defaults the HEAD batch's golden
/// fixtures are authored on (squash 1/1 for every type, one
/// uniform face: eyes.y -0.08, brows.y -0.34, mouth openness
/// 0.35). Presets, however, are built from the registry
/// (SPEC-ASSEMBLY), so preset construction must apply the
/// registry values on top of `::new` — the exact disease the
/// torso table above was written for, one part over. It stayed
/// invisible until the FACES batch (Batch 17): no earlier gate
/// consumed `head.face` or `head.squash` for a preset (the HEAD
/// gate's specimens author squash 1/1 explicitly, and the
/// ASSEMBLY gate's fixtured presets are both round heads, whose
/// registry squash IS 1/1). The face dump gate caught both
/// halves: round faces sat at the specimen y-values (eyes -1.2,
/// brows -2.4 at radius 60, smile depth from openness 0.35 vs
/// the registry's 0), and elder/tall-slim heads were the wrong
/// SHAPE (squash 1/1 vs 0.9/1.1 and 0.85/1.1), which also moved
/// their assembled placement (neck anchor = outline maxY).
/// Anchors are recomputed after the squash is applied, as
/// `HeadSpec::new` itself does — TS assembly derives the neck
/// from the sampled outline, never from the spec's seeded
/// anchors, and `character::assemble_character` reads
/// `spec.anchors.neck`, so the recomputation is what makes the
/// two agree.
fn registry_head_spec(head: HeadType) -> HeadSpec {
    let mut spec = HeadSpec::new(head);
    let (squash_x, squash_y) = match head {
        HeadType::Round => (1.0, 1.0),
        HeadType::OvalTall => (0.9, 1.1),
        HeadType::WideFlat => (1.15, 0.8),
        HeadType::RoundSquare => (1.05, 0.95),
        HeadType::Pear => (0.95, 1.05),
        HeadType::Long => (0.85, 1.1),
    };
    spec.squash_x = squash_x;
    spec.squash_y = squash_y;
    // Registry face hints over BASE_FACE_HINTS (mouth openness
    // is 0 in `createDefaultHeadSpec`; styles stay dot / smile /
    // neutral, gaze and raise 0 — already `::new`'s values).
    spec.face.mouth.openness = 0.0;
    spec.face.eyes.y = -0.10;
    spec.face.brows.y = -0.38;
    match head {
        HeadType::Round => {}
        HeadType::OvalTall => {
            spec.face.eyes.y = -0.14;
            spec.face.mouth.y = 0.42;
            spec.face.brows.y = -0.42;
        }
        HeadType::WideFlat => {
            spec.face.eyes.spacing = 0.42;
            spec.face.eyes.y = -0.06;
            spec.face.mouth.y = 0.32;
            spec.face.brows.y = -0.32;
        }
        HeadType::RoundSquare => {
            spec.face.eyes.spacing = 0.40;
            spec.face.mouth.width = 0.46;
        }
        HeadType::Pear => {
            spec.face.eyes.y = -0.18;
            spec.face.mouth.y = 0.34;
            spec.face.brows.y = -0.44;
        }
        HeadType::Long => {
            spec.face.eyes.spacing = 0.34;
            spec.face.eyes.y = -0.18;
            spec.face.mouth.y = 0.46;
            spec.face.brows.y = -0.46;
        }
    }
    spec.anchors = crate::head::compute_anchors(&spec);
    spec
}

/// Build the `CharacterSpec` for one of the seven built-in preset
/// ids, mirroring the TS preset registry's part combinations.
/// Returns `None` for an unknown id. The torso is built with the
/// TS registry's creation dims (see `registry_torso_dims`) and
/// the head with the TS registry's creation values (see
/// `registry_head_spec`).
pub fn resolve_preset(id: &str) -> Option<CharacterSpec> {
    fn spec(
        name: &str,
        head: HeadType,
        torso: TorsoType,
        arm: ArmType,
        hand: HandType,
        leg: LegType,
        foot: Option<FootType>,
    ) -> CharacterSpec {
        let mut torso_spec = TorsoSpec::new(torso);
        let (length, width_top, width_bottom) = registry_torso_dims(torso);
        torso_spec.length = length;
        torso_spec.width_top = width_top;
        torso_spec.width_bottom = width_bottom;
        CharacterSpec {
            name: name.to_string(),
            head: registry_head_spec(head),
            torso: torso_spec,
            arm_left: ArmSpec::new(arm, ArmSide::Left),
            arm_right: ArmSpec::new(arm, ArmSide::Right),
            hand_left: Some(HandSpec::new(hand)),
            hand_right: Some(HandSpec::new(hand)),
            leg_left: LegSpec::new(leg, LegSide::Left),
            leg_right: LegSpec::new(leg, LegSide::Right),
            foot_left: foot.map(FootSpec::new),
            foot_right: foot.map(FootSpec::new),
            palette: None,
        }
    }

    match id {
        "regular-adult" => Some(spec(
            id,
            HeadType::Round,
            TorsoType::Regular,
            ArmType::Regular,
            HandType::Round,
            LegType::Regular,
            None,
        )),
        "kid" => Some(spec(
            id,
            HeadType::Round,
            TorsoType::Kid,
            ArmType::Kid,
            HandType::KidRound,
            LegType::Kid,
            None,
        )),
        "elder" => Some(spec(
            id,
            HeadType::OvalTall,
            TorsoType::Slim,
            ArmType::ElderThin,
            HandType::Round,
            LegType::ElderThin,
            None,
        )),
        "broad-worker" => Some(spec(
            id,
            HeadType::Round,
            TorsoType::Broad,
            ArmType::Muscular,
            HandType::Round,
            LegType::Muscular,
            Some(FootType::Shoe),
        )),
        "round-belly-dad" => Some(spec(
            id,
            HeadType::Round,
            TorsoType::RoundBelly,
            ArmType::Regular,
            HandType::Round,
            LegType::Regular,
            None,
        )),
        "tall-slim" => Some(spec(
            id,
            HeadType::Long,
            TorsoType::Slim,
            ArmType::Long,
            HandType::Long,
            LegType::Long,
            None,
        )),
        // SPEC-PROPS-PLUS §2 (Batch 23): the second child — kid
        // family parts on an oval-tall head, footless, carrying the
        // TS descriptor's preset-level default face: happy-arc eyes
        // / smile mouth / raised brows at raise 0.5 over the
        // oval-tall registry face. Only the three expressive fields
        // change; every placement field stays at the oval-tall
        // values `registry_head_spec` already applied (eyes spacing
        // 0.38 / y -0.14, mouth width 0.42 / y 0.42, brows
        // y -0.42), and eyes openness 1 / mouth openness 0 / gaze
        // 0/0 already match the TS face.
        "youngster" => {
            let mut built = spec(
                id,
                HeadType::OvalTall,
                TorsoType::Kid,
                ArmType::Kid,
                HandType::KidRound,
                LegType::Kid,
                None,
            );
            built.head.face.eyes.style = "happy-arc".to_string();
            built.head.face.brows.style = "raised".to_string();
            built.head.face.brows.raise = 0.5;
            Some(built)
        }
        _ => None,
    }
}

/// Build the `CharacterPose` for a pose id, mirroring the TS pose
/// library (`rest`, `wave-right`, `step`, `sit-prep`, `think`,
/// plus Batch 19's `sit`, `kneel`, `crouch`, `point-right`,
/// `run`, `jump`, plus Batch 28's `bow`, `clap`, `shrug`,
/// `wave-left`, `dance-a`, `dance-b`; SCREAMING_SNAKE aliases
/// accepted). Returns `None` for an unknown id.
pub fn resolve_pose(id: &str) -> Option<CharacterPose> {
    fn pose(
        arm_left: (f64, f64),
        arm_right: (f64, f64),
        leg_left: (f64, f64),
        leg_right: (f64, f64),
        torso_bend: f64,
        torso_lean: f64,
    ) -> CharacterPose {
        CharacterPose {
            arm_left: ArmPose {
                shoulder_angle: arm_left.0,
                elbow_bend: arm_left.1,
            },
            arm_right: ArmPose {
                shoulder_angle: arm_right.0,
                elbow_bend: arm_right.1,
            },
            leg_left: LegPose {
                hip_angle: leg_left.0,
                knee_bend: leg_left.1,
            },
            leg_right: LegPose {
                hip_angle: leg_right.0,
                knee_bend: leg_right.1,
            },
            torso_bend,
            torso_lean,
        }
    }

    match id {
        "rest" | "REST" => Some(rest_pose()),
        // TS poses.ts WAVE_RIGHT_POSE: right arm -150 / -15.
        "wave-right" | "WAVE_RIGHT" => Some(pose(
            (10.0, 8.0),
            (-150.0, -15.0),
            (8.0, 0.0),
            (8.0, 0.0),
            0.0,
            0.0,
        )),
        // TS poses.ts STEP_POSE: left leg 18/25, right leg -6/10,
        // arms counter-swung, torso bend 0.04.
        "step" | "STEP" => Some(pose(
            (2.0, 6.0),
            (26.0, 14.0),
            (18.0, 25.0),
            (-6.0, 10.0),
            0.04,
            0.0,
        )),
        "sit-prep" | "SIT_PREP" => Some(pose(
            (18.0, 12.0),
            (18.0, 12.0),
            (80.0, 85.0),
            (80.0, 85.0),
            0.1,
            0.0,
        )),
        "think" | "THINK" => Some(pose(
            (12.0, 30.0),
            (40.0, 105.0),
            (8.0, 0.0),
            (8.0, 0.0),
            0.05,
            0.0,
        )),
        // Batch 19 (SPEC-POSES-PLUS): six poses appended; the
        // existing five above do not move. Values are the spec
        // table verbatim (the TS poses.ts additions land with the
        // same numbers).
        // sit: thighs near-horizontal (85), shins straight down
        // (kneeBend 90 -> shin angle -5 by the sign law), arms
        // resting forward (20/15), torso bend 0.02.
        "sit" | "SIT" => Some(pose(
            (20.0, 15.0),
            (20.0, 15.0),
            (85.0, 90.0),
            (85.0, 90.0),
            0.02,
            0.0,
        )),
        // kneel: thighs near-vertical (10), shins folded back
        // along the ground (kneeBend 100 -> shin angle -90, so
        // ankle y == knee y and the ground law holds), arms at
        // rest hang (10/8), torso bend 0.05.
        "kneel" | "KNEEL" => Some(pose(
            (10.0, 8.0),
            (10.0, 8.0),
            (10.0, 100.0),
            (10.0, 100.0),
            0.05,
            0.0,
        )),
        // crouch: legs folded (55/75), arms reaching down-forward
        // (30/20), torso hunched (bend 0.18).
        "crouch" | "CROUCH" => Some(pose(
            (30.0, 20.0),
            (30.0, 20.0),
            (55.0, 75.0),
            (55.0, 75.0),
            0.18,
            0.0,
        )),
        // point-right: right arm horizontal, pointing forward
        // (-90/0); left arm and legs at rest, torso upright.
        "point-right" | "POINT_RIGHT" => Some(pose(
            (10.0, 8.0),
            (-90.0, 0.0),
            (8.0, 0.0),
            (8.0, 0.0),
            0.0,
            0.0,
        )),
        // run: legs split (35/10 fwd, -30/60 back), arms
        // counter-swung (-25/40, 30/35), torso leaning in
        // (bend 0.12).
        "run" | "RUN" => Some(pose(
            (-25.0, 40.0),
            (30.0, 35.0),
            (35.0, 10.0),
            (-30.0, 60.0),
            0.12,
            0.0,
        )),
        // jump: legs tucked (-15/35, -5/50), both arms thrown up
        // (-140/-10), torso bend -0.02. The pose alone carries no
        // vertical offset — yOff is a separate keyframe field.
        "jump" | "JUMP" => Some(pose(
            (-140.0, -10.0),
            (-140.0, -10.0),
            (-15.0, 35.0),
            (-5.0, 50.0),
            -0.02,
            0.0,
        )),
        // Batch 28 (SPEC-POSES2): six more poses appended; the
        // existing eleven above do not move. Values are the spec
        // table verbatim (the TS poses.ts additions land with the
        // same numbers).
        // bow: legs at rest (8/0), arms hanging slightly forward
        // (15/10), torso bent well forward in deference (bend 0.35).
        "bow" | "BOW" => Some(pose(
            (15.0, 10.0),
            (15.0, 10.0),
            (8.0, 0.0),
            (8.0, 0.0),
            0.35,
            0.0,
        )),
        // clap: both arms raised inward and bent (-65/55) so the
        // hands meet in front of the chest; legs at rest, torso
        // bend 0.03.
        "clap" | "CLAP" => Some(pose(
            (-65.0, 55.0),
            (-65.0, 55.0),
            (8.0, 0.0),
            (8.0, 0.0),
            0.03,
            0.0,
        )),
        // shrug: upper arms out (38) with elbows bent hard up
        // (118) — palms-up "who knows"; legs at rest, torso upright.
        "shrug" | "SHRUG" => Some(pose(
            (38.0, 118.0),
            (38.0, 118.0),
            (8.0, 0.0),
            (8.0, 0.0),
            0.0,
            0.0,
        )),
        // wave-left: mirror of wave-right — left arm raised
        // up-inward (-150/-15), right arm and legs at rest.
        "wave-left" | "WAVE_LEFT" => Some(pose(
            (-150.0, -15.0),
            (10.0, 8.0),
            (8.0, 0.0),
            (8.0, 0.0),
            0.0,
            0.0,
        )),
        // dance-a: left leg forward (20/10), right leg back
        // (-15/40), left arm thrown up (-160/-20), right arm swung
        // (-30/30), torso bend 0.06. Like jump/wave, the raised-arm
        // values sit outside the authored ArmSpec ranges by design.
        "dance-a" | "DANCE_A" => Some(pose(
            (-160.0, -20.0),
            (-30.0, 30.0),
            (20.0, 10.0),
            (-15.0, 40.0),
            0.06,
            0.0,
        )),
        // dance-b: dance-a mirrored — right leg forward (20/10),
        // left leg back (-15/40), right arm thrown up (-160/-20),
        // left arm swung (-30/30), torso bend 0.06.
        "dance-b" | "DANCE_B" => Some(pose(
            (-30.0, 30.0),
            (-160.0, -20.0),
            (-15.0, 40.0),
            (20.0, 10.0),
            0.06,
            0.0,
        )),
        _ => None,
    }
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

/// Background shapes for a scene, in paint order (see header).
fn background_shapes(spec: &SceneSpec) -> Vec<BackgroundShape> {
    let w = spec.stage.width;
    let h = spec.stage.height;
    match &spec.background {
        BackgroundSpec::Flat { colour } => vec![BackgroundShape::Rect {
            role: "flat".to_string(),
            x: 0.0,
            y: 0.0,
            width: w,
            height: h,
            fill: colour.clone(),
        }],
        BackgroundSpec::Horizon {
            sky,
            ground,
            horizon_y,
            sun,
        } => {
            let mut shapes = vec![
                BackgroundShape::Rect {
                    role: "sky".to_string(),
                    x: 0.0,
                    y: 0.0,
                    width: w,
                    height: *horizon_y,
                    fill: sky.clone(),
                },
                BackgroundShape::Rect {
                    role: "ground".to_string(),
                    x: 0.0,
                    y: *horizon_y,
                    width: w,
                    height: h - *horizon_y,
                    fill: ground.clone(),
                },
            ];
            if let Some(sun) = sun {
                shapes.push(BackgroundShape::Circle {
                    role: "sun".to_string(),
                    cx: sun.x,
                    cy: sun.y,
                    r: sun.r,
                    fill: sun.colour.clone(),
                });
            }
            shapes
        }
        // Room (SPEC-INTERIORS §1): the same two bands as horizon
        // — wall above the horizon line, floor below — and no sun,
        // ever: the variant carries no sun field.
        BackgroundSpec::Room {
            wall,
            floor,
            horizon_y,
        } => vec![
            BackgroundShape::Rect {
                role: "wall".to_string(),
                x: 0.0,
                y: 0.0,
                width: w,
                height: *horizon_y,
                fill: wall.clone(),
            },
            BackgroundShape::Rect {
                role: "floor".to_string(),
                x: 0.0,
                y: *horizon_y,
                width: w,
                height: h - *horizon_y,
                fill: floor.clone(),
            },
        ],
    }
}

/// The canonical prop registry (SPEC-PROPS.md; Batch 23 kinds
/// from SPEC-PROPS-PLUS.md; Batch 27 kinds from
/// SPEC-INTERIORS.md): each kind's
/// LOCAL primitives, in authored order. This table must stay
/// identical to the TS registry — the props fixture is a dump of
/// it, compared canonically.
pub fn prop_primitives(kind: PropKind) -> Vec<PropPrimitive> {
    fn rect(x: f64, y: f64, w: f64, h: f64, color: &str) -> PropPrimitive {
        PropPrimitive::Rect {
            x,
            y,
            w,
            h,
            color: color.to_string(),
        }
    }
    fn circle(cx: f64, cy: f64, r: f64, color: &str) -> PropPrimitive {
        PropPrimitive::Circle {
            cx,
            cy,
            r,
            color: color.to_string(),
        }
    }
    fn poly(points: &[(f64, f64)], color: &str) -> PropPrimitive {
        PropPrimitive::Poly {
            points: points.to_vec(),
            color: color.to_string(),
        }
    }

    match kind {
        // Trunk + two foliage circles.
        PropKind::Tree => vec![
            rect(-6.0, 0.0, 12.0, 45.0, "#8B5A2B"),
            circle(-16.0, 62.0, 24.0, "#2F9E44"),
            circle(14.0, 74.0, 28.0, "#37B24D"),
        ],
        // Body + roof + door.
        PropKind::House => vec![
            rect(-38.0, 0.0, 76.0, 52.0, "#F2E3C6"),
            poly(&[(-46.0, 52.0), (46.0, 52.0), (0.0, 84.0)], "#C0392B"),
            rect(-9.0, 0.0, 18.0, 30.0, "#7B4B2A"),
        ],
        PropKind::Rock => vec![poly(
            &[
                (-40.0, 0.0),
                (-30.0, 22.0),
                (-8.0, 34.0),
                (18.0, 28.0),
                (38.0, 10.0),
                (42.0, 0.0),
            ],
            "#95A5A6",
        )],
        PropKind::Bush => vec![
            circle(-20.0, 14.0, 16.0, "#2F9E44"),
            circle(0.0, 22.0, 20.0, "#37B24D"),
            circle(20.0, 14.0, 16.0, "#2F9E44"),
        ],
        // Two legs + top slab.
        PropKind::Table => vec![
            rect(-38.0, 0.0, 7.0, 52.0, "#9C6B43"),
            rect(31.0, 0.0, 7.0, 52.0, "#9C6B43"),
            rect(-45.0, 52.0, 90.0, 8.0, "#B07D4F"),
        ],
        // Two legs + seat + backrest (side view, facing right).
        PropKind::Chair => vec![
            rect(-22.0, 0.0, 6.0, 28.0, "#8A5A2B"),
            rect(14.0, 0.0, 6.0, 28.0, "#8A5A2B"),
            rect(-24.0, 28.0, 46.0, 6.0, "#A9713F"),
            rect(-24.0, 34.0, 6.0, 44.0, "#8A5A2B"),
        ],
        // Pole + head.
        PropKind::Lamp => vec![
            rect(-3.0, 0.0, 6.0, 78.0, "#5D6D7E"),
            circle(0.0, 86.0, 11.0, "#F9E04B"),
        ],
        // Body + lid strip.
        PropKind::Box => vec![
            rect(-30.0, 0.0, 60.0, 38.0, "#C68B4E"),
            rect(-32.0, 38.0, 64.0, 7.0, "#A9713F"),
        ],
        // Two rails (drawn first) + three posts.
        PropKind::Fence => vec![
            rect(-46.0, 30.0, 92.0, 6.0, "#C09A63"),
            rect(-46.0, 12.0, 92.0, 6.0, "#C09A63"),
            rect(-42.0, 0.0, 8.0, 46.0, "#B08954"),
            rect(-4.0, 0.0, 8.0, 46.0, "#B08954"),
            rect(34.0, 0.0, 8.0, 46.0, "#B08954"),
        ],
        // Batch 23 (SPEC-PROPS-PLUS.md): diamond + three tail
        // triangles down the centre line. A kite resting/displayed
        // at its anchor — no held-height illusion is modelled.
        PropKind::Kite => vec![
            poly(
                &[(0.0, 100.0), (38.0, 62.0), (0.0, 14.0), (-38.0, 62.0)],
                "#E03131",
            ),
            poly(&[(0.0, 14.0), (-8.0, 10.0), (8.0, 10.0)], "#9B2226"),
            poly(&[(0.0, 10.0), (-8.0, 6.0), (8.0, 6.0)], "#9B2226"),
            poly(&[(0.0, 6.0), (-8.0, 2.0), (8.0, 2.0)], "#9B2226"),
        ],
        // Batch 23: ball + one stripe band across the middle (the
        // band's ends are cut to the circle's chord).
        PropKind::Ball => vec![
            circle(0.0, 22.0, 22.0, "#1971C2"),
            poly(
                &[(-21.0, 16.0), (21.0, 16.0), (21.0, 28.0), (-21.0, 28.0)],
                "#F8F9FA",
            ),
        ],
        // Batch 23: cover + inset pages, standing.
        PropKind::Book => vec![
            rect(-26.0, 0.0, 52.0, 64.0, "#6741D9"),
            rect(-21.0, 5.0, 42.0, 54.0, "#FFF4E6"),
        ],
        // Batch 23: stem + five petals around a centre at the top
        // (aligned point-for-point to the TS registry, the
        // canonical source — INTEGRATION-PROPS-PLUS reconciliation).
        PropKind::Flower => vec![
            rect(-2.0, 0.0, 4.0, 62.0, "#2F9E44"),
            circle(0.0, 89.0, 9.0, "#E64980"),
            circle(10.5, 81.5, 9.0, "#E64980"),
            circle(6.5, 69.0, 9.0, "#E64980"),
            circle(-6.5, 69.0, 9.0, "#E64980"),
            circle(-10.5, 81.5, 9.0, "#E64980"),
            circle(0.0, 78.0, 7.0, "#FFD43B"),
        ],
        // Batch 23: canopy half-disc (13-point arc) + shaft + hook
        // (aligned point-for-point to the TS registry).
        PropKind::Umbrella => vec![
            poly(
                &[
                    (-44.0, 56.0),
                    (-42.5, 67.4),
                    (-38.1, 78.0),
                    (-31.1, 87.1),
                    (-22.0, 94.1),
                    (-11.4, 98.5),
                    (0.0, 100.0),
                    (11.4, 98.5),
                    (22.0, 94.1),
                    (31.1, 87.1),
                    (38.1, 78.0),
                    (42.5, 67.4),
                    (44.0, 56.0),
                ],
                "#E03131",
            ),
            rect(-2.0, 14.0, 4.0, 44.0, "#5D6D7E"),
            poly(
                &[
                    (-2.0, 16.0),
                    (2.0, 16.0),
                    (2.0, 8.0),
                    (4.0, 5.5),
                    (6.5, 8.0),
                    (6.5, 13.0),
                    (10.0, 13.0),
                    (10.0, 8.0),
                    (7.0, 3.5),
                    (4.0, 2.0),
                    (1.0, 3.5),
                    (-2.0, 8.0),
                ],
                "#5D6D7E",
            ),
        ],
        // Batch 23: handle band (drawn first) + body + spout +
        // rose head (aligned point-for-point to the TS registry).
        PropKind::WateringCan => vec![
            poly(
                &[
                    (-16.0, 40.0),
                    (-16.0, 50.0),
                    (-9.0, 58.0),
                    (5.0, 58.0),
                    (12.0, 50.0),
                    (12.0, 40.0),
                    (6.0, 40.0),
                    (6.0, 47.0),
                    (2.0, 52.0),
                    (-4.0, 52.0),
                    (-10.0, 47.0),
                    (-10.0, 40.0),
                ],
                "#5B8DB8",
            ),
            rect(-22.0, 0.0, 40.0, 40.0, "#5B8DB8"),
            poly(
                &[
                    (-22.0, 34.0),
                    (-42.0, 16.0),
                    (-42.0, 6.0),
                    (-34.0, 6.0),
                    (-34.0, 12.0),
                    (-14.0, 24.0),
                ],
                "#5B8DB8",
            ),
            rect(-47.0, 1.0, 14.0, 6.0, "#3D6A8F"),
        ],
        // Batch 27 (SPEC-INTERIORS.md §2): frame + two panes +
        // vertical and horizontal muntin bars (aligned
        // point-for-point to the TS registry, the canonical
        // source).
        PropKind::Window => vec![
            rect(-34.0, 18.0, 68.0, 78.0, "#8A5A2B"),
            rect(-28.0, 24.0, 25.0, 66.0, "#BFE7FF"),
            rect(3.0, 24.0, 25.0, 66.0, "#BFE7FF"),
            rect(-3.0, 18.0, 6.0, 78.0, "#8A5A2B"),
            rect(-34.0, 54.0, 68.0, 6.0, "#8A5A2B"),
        ],
        // Batch 27: slab + darker inset panel + knob (aligned
        // point-for-point to the TS registry).
        PropKind::Door => vec![
            rect(-26.0, 0.0, 52.0, 92.0, "#A0522D"),
            rect(-18.0, 12.0, 36.0, 68.0, "#7C3A1D"),
            circle(17.0, 46.0, 3.5, "#FFD43B"),
        ],
        // Batch 27: flat 16-point ellipse (rx 46, ry 9, centre
        // (0, 9)) + inner ellipse scaled 0.62 about the centre
        // (aligned point-for-point to the TS registry).
        PropKind::Rug => vec![
            poly(
                &[
                    (46.0, 9.0),
                    (42.5, 12.44),
                    (32.53, 15.36),
                    (17.6, 17.31),
                    (0.0, 18.0),
                    (-17.6, 17.31),
                    (-32.53, 15.36),
                    (-42.5, 12.44),
                    (-46.0, 9.0),
                    (-42.5, 5.56),
                    (-32.53, 2.64),
                    (-17.6, 0.69),
                    (0.0, 0.0),
                    (17.6, 0.69),
                    (32.53, 2.64),
                    (42.5, 5.56),
                ],
                "#A93226",
            ),
            poly(
                &[
                    (28.52, 9.0),
                    (26.35, 11.14),
                    (20.17, 12.95),
                    (10.91, 14.16),
                    (0.0, 14.58),
                    (-10.91, 14.16),
                    (-20.17, 12.95),
                    (-26.35, 11.14),
                    (-28.52, 9.0),
                    (-26.35, 6.86),
                    (-20.17, 5.05),
                    (-10.91, 3.84),
                    (0.0, 3.42),
                    (10.91, 3.84),
                    (20.17, 5.05),
                    (26.35, 6.86),
                ],
                "#F0D9A8",
            ),
        ],
    }
}

/// Validation mirror for a scene's props (SPEC-PROPS.md):
/// duplicate prop ids, scale outside 0.25..=4 (or non-finite),
/// and non-finite placement coordinates. Kind and layer validity
/// are enforced by the [`PropKind`] / [`PropLayer`] serde enums
/// at parse time, so they cannot appear here. Returns one message
/// per problem, in authored order; never panics. A scene with no
/// props is valid.
pub fn validate_scene_props(spec: &SceneSpec) -> Vec<String> {
    let mut errors = Vec::new();
    let Some(props) = &spec.props else {
        return errors;
    };
    for (i, prop) in props.iter().enumerate() {
        if props[..i].iter().any(|p| p.id == prop.id) {
            errors.push(format!(
                "scene '{}': duplicate prop id '{}'",
                spec.name, prop.id
            ));
        }
        if !prop.x.is_finite() || !prop.y.is_finite() {
            errors.push(format!(
                "scene '{}': prop '{}' has a non-finite placement ({}, {})",
                spec.name, prop.id, prop.x, prop.y
            ));
        }
        if let Some(scale) = prop.scale {
            if !scale.is_finite() || !(0.25..=4.0).contains(&scale) {
                errors.push(format!(
                    "scene '{}': prop '{}' scale {scale} is outside 0.25..=4",
                    spec.name, prop.id
                ));
            }
        }
    }
    errors
}

/// One weather element in SCREEN space (stage-sized 1080 x 1920
/// frame, +y down), as produced by [`weather_elements`]. `line`
/// is one rain streak from (x1, y1) to (x2, y2); `circle` is one
/// snow flake by centre and radius. Paint attributes are NOT
/// carried here — they are fixed by kind in the renderers
/// (SPEC-WEATHER.md §1: rain lines stroke #FFFFFF, opacity 0.35,
/// width 3; snow circles fill #FFFFFF, opacity 0.85).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum WeatherElement {
    #[serde(rename_all = "camelCase")]
    Line { x1: f64, y1: f64, x2: f64, y2: f64 },
    #[serde(rename_all = "camelCase")]
    Circle { cx: f64, cy: f64, r: f64 },
}

/// `Math.round` semantics for one f64: round half UP (toward
/// +infinity on the .5 boundary) — `(v + 0.5).floor()`. This is
/// NOT `f64::round` (round half AWAY from zero): the two differ
/// exactly on negative half values (Math.round(-2.5) = -2,
/// (-2.5f64).round() = -3), and the snow drift below takes
/// negative values, so the mirror uses the JS spelling.
fn js_round(v: f64) -> i64 {
    (v + 0.5).floor() as i64
}

/// Mathematical modulo (non-negative result for m > 0) — the
/// TS helper's `mod`, NOT Rust's `%` (a remainder, negative for
/// negative dividends). The two coincide on the non-negative
/// operands that pinned times produce; the mathematical form
/// keeps the mirror exact for every input, as in TS.
fn mod_i64(n: i64, m: i64) -> i64 {
    ((n % m) + m) % m
}

/// The weather elements for `weather` at time `t` (seconds) —
/// the Rust mirror of the TS `weatherElements(weather,
/// intensity, t)` helper (SPEC-WEATHER.md §1, SPEC-REFINEMENTS
/// §1). A PURE function of (kind, intensity, t): no RNG state,
/// so every backend and player produces the same list at the
/// same instant, and the parity gate can dump it at pinned
/// times and compare exactly. `None` weather (and only `None`)
/// yields an empty list.
///
/// INTENSITY (Batch 31): `intensity` scales ONLY the element
/// count and the fall speed; every per-element formula is the
/// Batch-25 one. `None` intensity = normal — the Batch-25
/// counts/speeds, so a scene with no intensity field produces
/// the identical field to before this batch.
///
///   kind   light        normal        heavy
///   rain   N=45, 600    N=90, 900     N=140, 1200   (fall speed)
///   snow   N=40, 90     N=70, 140     N=110, 200    (fall speed)
///
/// The stage constants 1080 / 1920 in the formulas are the
/// SPEC's pinned frame size (weather is defined over the
/// 1080 x 1920 screen, independent of any scene's authored
/// stage size — the renderers draw it in screen space).
///
/// RAIN — N streaks, integer math throughout. For i in 0..N:
///   x    = (i*173 + 41) mod 1080
///   baseY = (i*389 + 97) mod 1920
///   y    = (baseY + floor(t*speed)) mod 1920
///   segment from (x, y) to (x - 12, y + 54)
/// (`mod` is the mathematical modulo — see [`mod_i64`].)
///
/// SNOW — N flakes. For i in 0..N:
///   x = (i*149 + 23) mod 1080 + js_round(30 * sin(t*0.9 + i))
///   y = (i*271 + 53 + floor(t*fall)) mod 1920
///   r = 3 + (i mod 4)
/// The drift term is the one float in the system: `sin` is
/// f64 libm on both sides, and the round is `js_round` above
/// (Math.round semantics), so a flake lands on the same pixel
/// in both backends except for a value sitting EXACTLY on a
/// rounding boundary under differing libm last-ulp results —
/// the SPEC's recorded boundary-flake caveat, aligned at the
/// formula level by the coordinator if the gate ever hits it,
/// never tolerated silently.
pub fn weather_elements(
    weather: Option<WeatherKind>,
    intensity: Option<WeatherIntensity>,
    t: f64,
) -> Vec<WeatherElement> {
    match weather {
        None => Vec::new(),
        Some(WeatherKind::Rain) => {
            let (count, speed) = match intensity {
                Some(WeatherIntensity::Light) => (45i64, 600.0f64),
                None => (90, 900.0),
                Some(WeatherIntensity::Heavy) => (140, 1200.0),
            };
            let fall = (t * speed).floor() as i64;
            (0..count)
                .map(|i| {
                    let x = mod_i64(i * 173 + 41, 1080);
                    let base_y = mod_i64(i * 389 + 97, 1920);
                    let y = mod_i64(base_y + fall, 1920);
                    WeatherElement::Line {
                        x1: x as f64,
                        y1: y as f64,
                        x2: (x - 12) as f64,
                        y2: (y + 54) as f64,
                    }
                })
                .collect()
        }
        Some(WeatherKind::Snow) => {
            let (count, fall_speed) = match intensity {
                Some(WeatherIntensity::Light) => (40i64, 90.0f64),
                None => (70, 140.0),
                Some(WeatherIntensity::Heavy) => (110, 200.0),
            };
            let fall = (t * fall_speed).floor() as i64;
            (0..count)
                .map(|i| {
                    let drift = js_round(30.0 * (t * 0.9 + i as f64).sin());
                    let x = mod_i64(i * 149 + 23, 1080) + drift;
                    let y = mod_i64(i * 271 + 53 + fall, 1920);
                    let r = 3 + mod_i64(i, 4);
                    WeatherElement::Circle {
                        cx: x as f64,
                        cy: y as f64,
                        r: r as f64,
                    }
                })
                .collect()
        }
    }
}

/// Place one prop: map every local primitive of its kind into
/// stage space by `(x + lx * scale, y - ly * scale)`. Rects are
/// converted from local bottom-left / y-up to stage top-left /
/// y-down: the stage top edge is the image of the local TOP edge
/// (`y + h`), so stage y = `py - (y + h) * scale`.
fn place_prop(placement: &PropPlacement) -> PlacedProp {
    // Authored f64 values are pinned to 6 decimal places as they
    // widen to f64 (the same doctrine as the DSL compiler's
    // cam_num): 2.2f64 widens to 2.20000004768…, which would put
    // placed coordinates ~2e-6 off the TS/fixture values — beyond
    // the canonical 6dp pinning the dumps compare at.
    let pin6 = |v: f64| (v as f64 * 1e6).round() / 1e6;
    let scale = pin6(placement.scale.unwrap_or(1.0));
    let px = pin6(placement.x);
    let py = pin6(placement.y);
    // Stage coordinates stay in f64 (StagePropPrimitive fields):
    // an f64 round-trip cannot represent e.g. 216.4 to the
    // canonical 6 decimal places the cross-backend dumps pin at
    // (216.4f64 = 216.39999389648…), the same reason the DSL
    // compiler's keyframe numbers are f64.
    let sx = |lx: f64| px + lx as f64 * scale;
    let sy = |ly: f64| py - ly as f64 * scale;
    let primitives = prop_primitives(placement.kind)
        .into_iter()
        .map(|prim| match prim {
            PropPrimitive::Rect {
                x,
                y,
                w,
                h,
                color,
            } => StagePropPrimitive::Rect {
                x: sx(x),
                y: sy(y + h),
                w: w as f64 * scale,
                h: h as f64 * scale,
                color,
            },
            PropPrimitive::Circle { cx, cy, r, color } => StagePropPrimitive::Circle {
                cx: sx(cx),
                cy: sy(cy),
                r: r as f64 * scale,
                color,
            },
            PropPrimitive::Poly { points, color } => StagePropPrimitive::Poly {
                points: points.iter().map(|&(lx, ly)| (sx(lx), sy(ly))).collect(),
                color,
            },
        })
        .collect();
    PlacedProp {
        id: placement.id.clone(),
        kind: placement.kind,
        layer: placement.layer.unwrap_or_default(),
        primitives,
    }
}

/// Place one body-space point by the placement law.
///
/// The translation is computed in f64 and only the RESULT is
/// stored as f64: the ground snap is exact by construction
/// (`ty = ground_line_y - s * rig.ground_y`, so the ground point's
/// placed y IS `ground_line_y`), and computing `ty` in f64 would
/// round it off the line by up to an f64 ulp at stage magnitudes
/// (~1.2e-4 at 1500) — larger than the 1e-6 ground-contact gate
/// (PARITY-SCENE section 4). With the f64 translation, a body point
/// whose y equals `rig.ground_y` lands on the line exactly.
fn place_point(p: Point, tx: f64, ty: f64, mirror: f64, scale: f64) -> Point {
    Point::new(
        (tx + mirror * scale * p.x as f64) as f64,
        (ty + scale * p.y as f64) as f64,
    )
}

fn place_outline(outline: &[Point], tx: f64, ty: f64, mirror: f64, scale: f64) -> Vec<Point> {
    outline
        .iter()
        .map(|p| place_point(*p, tx, ty, mirror, scale))
        .collect()
}

/// Resolve + assemble + place one cast member.
fn place_member(spec: &SceneSpec, member: &CastMember) -> PlacedMember {
    let character = match &member.character {
        CharacterRef::Preset(id) => resolve_preset(id).unwrap_or_else(|| {
            panic!("scene '{}': unknown character preset id '{id}'", spec.name)
        }),
        CharacterRef::Inline(inline) => (**inline).clone(),
    };
    let pose = match &member.pose {
        None => rest_pose(),
        Some(PoseRefOwned::Inline(inline)) => *inline,
        Some(PoseRefOwned::Id(id)) => resolve_pose(id).unwrap_or_else(|| {
            panic!("scene '{}': unknown pose id '{id}'", spec.name)
        }),
    };

    let rig: CharacterRig = assemble_character(&character, &pose);
    let scale = member.scale.unwrap_or(1.0) as f64;
    let mirror = match member.facing.unwrap_or_default() {
        Facing::Left => -1.0,
        Facing::Right => 1.0,
    };
    // f64 translation (see place_point): the snap stays exact.
    let tx = member.x as f64;
    let ty = spec.ground_line_y as f64 - scale * rig.ground_y as f64;
    let place = |outline: &[Point]| place_outline(outline, tx, ty, mirror, scale);
    let place_opt = |outline: &Option<Vec<Point>>| {
        outline.as_ref().map(|o| place(o))
    };
    let jp = |p: Point| place_point(p, tx, ty, mirror, scale);
    let j = rig.joints;

    let outlines = crate::character::CharacterOutlines {
        torso: place(&rig.outlines.torso),
        head: place(&rig.outlines.head),
        arm_left: place(&rig.outlines.arm_left),
        arm_right: place(&rig.outlines.arm_right),
        hand_left: place(&rig.outlines.hand_left),
        hand_right: place(&rig.outlines.hand_right),
        leg_left: place(&rig.outlines.leg_left),
        leg_right: place(&rig.outlines.leg_right),
        foot_left: place_opt(&rig.outlines.foot_left),
        foot_right: place_opt(&rig.outlines.foot_right),
    };

    // Stage-space bbox over all placed outlines.
    let mut min_x = f64::INFINITY;
    let mut min_y = f64::INFINITY;
    let mut max_x = f64::NEG_INFINITY;
    let mut max_y = f64::NEG_INFINITY;
    let mut absorb = |outline: &[Point]| {
        for p in outline {
            min_x = min_x.min(p.x);
            min_y = min_y.min(p.y);
            max_x = max_x.max(p.x);
            max_y = max_y.max(p.y);
        }
    };
    absorb(&outlines.torso);
    absorb(&outlines.head);
    absorb(&outlines.arm_left);
    absorb(&outlines.arm_right);
    absorb(&outlines.hand_left);
    absorb(&outlines.hand_right);
    absorb(&outlines.leg_left);
    absorb(&outlines.leg_right);
    if let Some(foot) = &outlines.foot_left {
        absorb(foot);
    }
    if let Some(foot) = &outlines.foot_right {
        absorb(foot);
    }

    PlacedMember {
        id: member.id.clone(),
        character,
        outlines,
        joints: crate::character::CharacterJoints {
            neck: jp(j.neck),
            shoulder_l: jp(j.shoulder_l),
            shoulder_r: jp(j.shoulder_r),
            elbow_l: jp(j.elbow_l),
            elbow_r: jp(j.elbow_r),
            wrist_l: jp(j.wrist_l),
            wrist_r: jp(j.wrist_r),
            hand_anchor_l: jp(j.hand_anchor_l),
            hand_anchor_r: jp(j.hand_anchor_r),
            hip_l: jp(j.hip_l),
            hip_r: jp(j.hip_r),
            knee_l: jp(j.knee_l),
            knee_r: jp(j.knee_r),
            ankle_l: jp(j.ankle_l),
            ankle_r: jp(j.ankle_r),
            foot_anchor_l: jp(j.foot_anchor_l),
            foot_anchor_r: jp(j.foot_anchor_r),
        },
        ground_y: spec.ground_line_y,
        bbox: BBox {
            min: Point::new(min_x, min_y),
            max: Point::new(max_x, max_y),
        },
    }
}

/// Assemble a complete scene rig from `spec`.
///
/// Pure composition: background shapes from the background spec,
/// and each cast member resolved (preset id or inline spec; pose
/// id or inline pose), assembled in body space by
/// `character::assemble_character`, then placed by the canonical
/// placement law (see the module header). Panics with a named
/// error on an unknown preset or pose id (mirroring the TS
/// registries, which throw).
pub fn assemble_scene(spec: &SceneSpec) -> SceneRig {
    let members: Vec<PlacedMember> =
        spec.cast.iter().map(|m| place_member(spec, m)).collect();
    let props: Vec<PlacedProp> = spec
        .props
        .as_deref()
        .unwrap_or(&[])
        .iter()
        .map(place_prop)
        .collect();

    // Draw order (SPEC-PROPS.md): background -> back props ->
    // cast -> front props, each in authored order.
    let mut draw_order = vec!["background".to_string()];
    draw_order.extend(
        props
            .iter()
            .filter(|p| p.layer == PropLayer::Back)
            .map(|p| format!("prop:{}", p.id)),
    );
    draw_order.extend(spec.cast.iter().map(|m| m.id.clone()));
    draw_order.extend(
        props
            .iter()
            .filter(|p| p.layer == PropLayer::Front)
            .map(|p| format!("prop:{}", p.id)),
    );

    SceneRig {
        name: spec.name.clone(),
        stage: spec.stage,
        ground_line_y: spec.ground_line_y,
        background: background_shapes(spec),
        members,
        props,
        draw_order,
    }
}
