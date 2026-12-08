//! storyforge / character-builder — Rust props dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Prints one JSON object to stdout for scripts/compare_props.py
//! (tests/PARITY-PROPS.md sections 3 and 5):
//!
//!   { "registryFromProp":  { "kindOrder": [...], "kinds": {id: [prims]} },
//!     "registryFromScene": { "kindOrder": [...], "kinds": {id: [prims]} },
//!     "placedProps": [ { "id", "kind", "layer", "primitives" } ],
//!     "drawOrder": [...] }
//!
//! BOTH Rust registry surfaces are dumped — `crate::prop`'s
//! registry (which delegates to the scene table, INTEGRATION-PROPS
//! ruling 1) and `crate::scene::prop_primitives` itself — and the
//! comparator checks each against the fixture independently, so a
//! divergence in either fails the gate.
//!
//! The placed props and draw order come from assembling the
//! homecoming scene, authored here exactly as the fixture's
//! expectedStory authors it (the same hardcoded-literal pattern as
//! dump_scene.rs): house `home` at (300, 1500) scale 2.2 back,
//! tree `tree1` at (820, 1500) back, lamp `lamp1` at (620, 1500)
//! front; cast adult (regular-adult, rest, x 500) and kid (kid,
//! rest, x 700, facing left) on ground line 1500.
//!
//! This crate depends on serde only (no serde_json), so the JSON
//! is hand-rolled, like the other dumpers. Numbers are pinned to
//! 6 decimals before printing (the canonical law's precision, as
//! in dump_dsl.rs's num64).

use storyforge_head::prop;
use storyforge_head::scene::{
    self, assemble_scene, BackgroundSpec, CastMember, CharacterRef, Facing, PoseRefOwned,
    PropLayer, PropPlacement, SceneSpec, StagePropPrimitive, StageSpec,
};

/// Pin to 6 decimals, then print integral values without a decimal
/// point and the rest as the shortest round-trip decimal.
fn num(v: f64) -> String {
    let r = (v as f64 * 1e6).round() / 1e6;
    if r == r.trunc() {
        format!("{}", r as i64)
    } else {
        format!("{r}")
    }
}

fn esc(s: &str) -> String {
    let mut out = String::from("\"");
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            _ => out.push(c),
        }
    }
    out.push('"');
    out
}

fn points_json(points: &[(f64, f64)]) -> String {
    let inner: Vec<String> = points
        .iter()
        .map(|(x, y)| format!("[{},{}]", num(*x), num(*y)))
        .collect();
    format!("[{}]", inner.join(","))
}

fn scene_prim_json(prim: &scene::PropPrimitive) -> String {
    match prim {
        scene::PropPrimitive::Rect {
            x,
            y,
            w,
            h,
            color,
        } => format!(
            "{{\"color\":{},\"h\":{},\"type\":\"rect\",\"w\":{},\"x\":{},\"y\":{}}}",
            esc(color),
            num(*h),
            num(*w),
            num(*x),
            num(*y)
        ),
        scene::PropPrimitive::Circle { cx, cy, r, color } => format!(
            "{{\"color\":{},\"cx\":{},\"cy\":{},\"r\":{},\"type\":\"circle\"}}",
            esc(color),
            num(*cx),
            num(*cy),
            num(*r)
        ),
        scene::PropPrimitive::Poly { points, color } => format!(
            "{{\"color\":{},\"points\":{},\"type\":\"poly\"}}",
            esc(color),
            points_json(points)
        ),
    }
}

fn prop_prim_json(prim: &prop::PropPrimitive) -> String {
    match prim {
        prop::PropPrimitive::Rect {
            x,
            y,
            w,
            h,
            color,
        } => format!(
            "{{\"color\":{},\"h\":{},\"type\":\"rect\",\"w\":{},\"x\":{},\"y\":{}}}",
            esc(color),
            num(*h),
            num(*w),
            num(*x),
            num(*y)
        ),
        prop::PropPrimitive::Circle { cx, cy, r, color } => format!(
            "{{\"color\":{},\"cx\":{},\"cy\":{},\"r\":{},\"type\":\"circle\"}}",
            esc(color),
            num(*cx),
            num(*cy),
            num(*r)
        ),
        prop::PropPrimitive::Poly { points, color } => format!(
            "{{\"color\":{},\"points\":{},\"type\":\"poly\"}}",
            esc(color),
            points_json(points)
        ),
    }
}

fn num64(v: f64) -> String {
    let r = (v * 1e6).round() / 1e6;
    if r == r.trunc() {
        format!("{}", r as i64)
    } else {
        format!("{r}")
    }
}

fn points_json_f64(points: &[(f64, f64)]) -> String {
    let inner: Vec<String> = points
        .iter()
        .map(|(x, y)| format!("[{},{}]", num64(*x), num64(*y)))
        .collect();
    format!("[{}]", inner.join(","))
}

fn stage_prim_json(prim: &StagePropPrimitive) -> String {
    match prim {
        StagePropPrimitive::Rect {
            x,
            y,
            w,
            h,
            color,
        } => format!(
            "{{\"color\":{},\"h\":{},\"type\":\"rect\",\"w\":{},\"x\":{},\"y\":{}}}",
            esc(color),
            num64(*h),
            num64(*w),
            num64(*x),
            num64(*y)
        ),
        StagePropPrimitive::Circle { cx, cy, r, color } => format!(
            "{{\"color\":{},\"cx\":{},\"cy\":{},\"r\":{},\"type\":\"circle\"}}",
            esc(color),
            num64(*cx),
            num64(*cy),
            num64(*r)
        ),
        StagePropPrimitive::Poly { points, color } => format!(
            "{{\"color\":{},\"points\":{},\"type\":\"poly\"}}",
            esc(color),
            points_json_f64(points)
        ),
    }
}

fn homecoming_scene() -> SceneSpec {
    SceneSpec {
        name: "home-yard".to_string(),
        stage: StageSpec {
            width: 1080.0,
            height: 1920.0,
        },
        ground_line_y: 1500.0,
        background: BackgroundSpec::Horizon {
            sky: "#BFE7FF".to_string(),
            ground: "#8ED081".to_string(),
            horizon_y: 1500.0,
            sun: None,
        },
        cast: vec![
            CastMember {
                id: "adult".to_string(),
                character: CharacterRef::Preset("regular-adult".to_string()),
                pose: Some(PoseRefOwned::Id("rest".to_string())),
                x: 500.0,
                scale: None,
                facing: None,
            },
            CastMember {
                id: "kid".to_string(),
                character: CharacterRef::Preset("kid".to_string()),
                pose: Some(PoseRefOwned::Id("rest".to_string())),
                x: 700.0,
                scale: None,
                facing: Some(Facing::Left),
            },
        ],
        props: Some(vec![
            PropPlacement {
                id: "home".to_string(),
                kind: scene::PropKind::House,
                x: 300.0,
                y: 1500.0,
                scale: Some(2.2),
                layer: Some(PropLayer::Back),
            },
            PropPlacement {
                id: "tree1".to_string(),
                kind: scene::PropKind::Tree,
                x: 820.0,
                y: 1500.0,
                scale: None,
                layer: None,
            },
            PropPlacement {
                id: "lamp1".to_string(),
                kind: scene::PropKind::Lamp,
                x: 620.0,
                y: 1500.0,
                scale: None,
                layer: Some(PropLayer::Front),
            },
        ]),
        weather: None,
    }
}

fn main() {
    // Registry surface 1: crate::prop (delegates to scene).
    let mut from_prop = String::from("{\"kindOrder\":[");
    let mut kinds_prop = String::new();
    for (i, kind) in prop::PropKind::ALL.iter().enumerate() {
        if i > 0 {
            from_prop.push(',');
            kinds_prop.push(',');
        }
        from_prop.push_str(&esc(kind.name()));
        let prims: Vec<String> = prop::prop_primitives(*kind)
            .iter()
            .map(prop_prim_json)
            .collect();
        kinds_prop.push_str(&format!(
            "{}:[{}]",
            esc(kind.name()),
            prims.join(",")
        ));
    }
    from_prop.push_str(&format!("],\"kinds\":{{{kinds_prop}}}}}"));

    // Registry surface 2: crate::scene::prop_primitives directly.
    let scene_kinds = [
        scene::PropKind::Tree,
        scene::PropKind::House,
        scene::PropKind::Rock,
        scene::PropKind::Bush,
        scene::PropKind::Table,
        scene::PropKind::Chair,
        scene::PropKind::Lamp,
        scene::PropKind::Box,
        scene::PropKind::Fence,
        scene::PropKind::Kite,
        scene::PropKind::Ball,
        scene::PropKind::Book,
        scene::PropKind::Flower,
        scene::PropKind::Umbrella,
        scene::PropKind::WateringCan,
        scene::PropKind::Window,
        scene::PropKind::Door,
        scene::PropKind::Rug,
    ];
    let mut from_scene = String::from("{\"kindOrder\":[");
    let mut kinds_scene = String::new();
    for (i, kind) in scene_kinds.iter().enumerate() {
        if i > 0 {
            from_scene.push(',');
            kinds_scene.push(',');
        }
        from_scene.push_str(&esc(kind.id()));
        let prims: Vec<String> = scene::prop_primitives(*kind)
            .iter()
            .map(scene_prim_json)
            .collect();
        kinds_scene.push_str(&format!("{}:[{}]", esc(kind.id()), prims.join(",")));
    }
    from_scene.push_str(&format!("],\"kinds\":{{{kinds_scene}}}}}"));

    // Placed props + draw order from assembling the homecoming scene.
    let rig = assemble_scene(&homecoming_scene());
    let placed: Vec<String> = rig
        .props
        .iter()
        .map(|p| {
            let prims: Vec<String> = p.primitives.iter().map(stage_prim_json).collect();
            let layer = match p.layer {
                PropLayer::Back => "back",
                PropLayer::Front => "front",
            };
            format!(
                "{{\"id\":{},\"kind\":{},\"layer\":{},\"primitives\":[{}]}}",
                esc(&p.id),
                esc(p.kind.id()),
                esc(layer),
                prims.join(",")
            )
        })
        .collect();
    let draw_order: Vec<String> = rig.draw_order.iter().map(|d| esc(d)).collect();

    // Batch 23 (PARITY-PROPS-PLUS section 3): the extension
    // placement — kite `kite1` at (620, 1500), scale 1, layer back —
    // assembled through the same scene path and dumped under
    // placedPropsPlus.
    let kite_scene = SceneSpec {
        name: "kite-spot".to_string(),
        stage: StageSpec {
            width: 1080.0,
            height: 1920.0,
        },
        ground_line_y: 1500.0,
        background: BackgroundSpec::Horizon {
            sky: "#BFE7FF".to_string(),
            ground: "#8ED081".to_string(),
            horizon_y: 1500.0,
            sun: None,
        },
        cast: vec![],
        props: Some(vec![PropPlacement {
            id: "kite1".to_string(),
            kind: scene::PropKind::Kite,
            x: 620.0,
            y: 1500.0,
            scale: Some(1.0),
            layer: Some(PropLayer::Back),
        }]),
        weather: None,
    };
    let kite_rig = assemble_scene(&kite_scene);
    let placed_plus: Vec<String> = kite_rig
        .props
        .iter()
        .map(|p| {
            let prims: Vec<String> = p.primitives.iter().map(stage_prim_json).collect();
            let layer = match p.layer {
                PropLayer::Back => "back",
                PropLayer::Front => "front",
            };
            format!(
                "{{\"id\":{},\"kind\":{},\"layer\":{},\"primitives\":[{}]}}",
                esc(&p.id),
                esc(p.kind.id()),
                esc(layer),
                prims.join(",")
            )
        })
        .collect();

    println!(
        "{{\"registryFromProp\":{from_prop},\"registryFromScene\":{from_scene},\"placedProps\":[{}],\"placedPropsPlus\":[{}],\"drawOrder\":[{}]}}",
        placed.join(","),
        placed_plus.join(","),
        draw_order.join(",")
    );
}
