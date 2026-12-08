//! storyforge / character-builder — Rust scene dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Assembles BOTH authored example scenes with `scene::assemble_scene`
//! and prints {sceneId: {members, backgroundShapes, drawOrder}} JSON
//! to stdout, in the shape scripts/compare_scene.py expects
//! (tests/PARITY-SCENE.md sections 3-5). The scenes are authored here
//! exactly as the TS example-scene registry authors them
//! (src/scene/exampleScenes.ts): characters and poses are referenced
//! BY ID and resolved through scene.rs's preset/pose resolution —
//! the Rust registry mirror — so a resolution drift fails the gate.
//!
//! Round-trip gate (PARITY-SCENE.md section 5), Rust side: this
//! crate depends on serde only (no serde_json), so a JSON-TEXT
//! round-trip cannot run here — that half is covered by the TS gate
//! (scripts/check_scene_roundtrip.mjs). What DOES run here, per
//! scene, and panics on failure: rig stability (two assemblies of
//! the same spec produce identical rigs, PartialEq) and the
//! mutation check (the input SceneSpec is unchanged after
//! assembly). The worker's drawn-sole contact is emitted as
//! `soleContactY`, read from the placed foot outlines themselves
//! (their lowest points), and the comparator checks it against
//! 1450 exactly (section 5.3).
//!
//! headCentre is the midpoint of the placed head outline's bbox —
//! the same derivation as the TS dumper.

use storyforge_head::character::Point;
use storyforge_head::scene::{
    assemble_scene, BackgroundShape, BackgroundSpec, CastMember, CharacterRef, Facing,
    PoseRefOwned, SceneRig, SceneSpec, StageSpec, SunSpec,
};

fn first_meeting() -> SceneSpec {
    SceneSpec {
        name: "first-meeting".to_string(),
        stage: StageSpec {
            width: 1080.0,
            height: 1920.0,
        },
        ground_line_y: 1500.0,
        background: BackgroundSpec::Horizon {
            sky: "#BFE7FF".to_string(),
            ground: "#8ED081".to_string(),
            horizon_y: 1500.0,
            sun: Some(SunSpec {
                x: 880.0,
                y: 260.0,
                r: 90.0,
                colour: "#FFD93D".to_string(),
            }),
        },
        cast: vec![
            CastMember {
                id: "adult".to_string(),
                character: CharacterRef::Preset("regular-adult".to_string()),
                pose: Some(PoseRefOwned::Id("wave-right".to_string())),
                x: 340.0,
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
        props: None,
        weather: None,
        weather_intensity: None,
    }
}

fn worker_at_dawn() -> SceneSpec {
    SceneSpec {
        name: "worker-at-dawn".to_string(),
        stage: StageSpec {
            width: 1080.0,
            height: 1920.0,
        },
        ground_line_y: 1450.0,
        background: BackgroundSpec::Horizon {
            sky: "#FFE3B3".to_string(),
            ground: "#B08968".to_string(),
            horizon_y: 1450.0,
            sun: None,
        },
        cast: vec![CastMember {
            id: "worker".to_string(),
            character: CharacterRef::Preset("broad-worker".to_string()),
            pose: Some(PoseRefOwned::Id("step".to_string())),
            x: 540.0,
            scale: None,
            facing: None,
        }],
        props: None,
        weather: None,
        weather_intensity: None,
    }
}

fn point_json(p: Point) -> String {
    format!("{{\"x\":{},\"y\":{}}}", p.x, p.y)
}

fn shape_json(shape: &BackgroundShape) -> String {
    match shape {
        BackgroundShape::Rect {
            role,
            x,
            y,
            width,
            height,
            fill,
        } => format!(
            "{{\"kind\":\"rect\",\"role\":\"{role}\",\"x\":{x},\"y\":{y},\"width\":{width},\"height\":{height},\"fill\":\"{fill}\"}}"
        ),
        BackgroundShape::Circle {
            role,
            cx,
            cy,
            r,
            fill,
        } => format!(
            "{{\"kind\":\"circle\",\"role\":\"{role}\",\"cx\":{cx},\"cy\":{cy},\"r\":{r},\"fill\":\"{fill}\"}}"
        ),
    }
}

fn rig_json(rig: &SceneRig) -> String {
    let mut out = String::from("{\"members\":[");
    for (i, m) in rig.members.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let j = &m.joints;
        out.push_str(&format!("{{\"id\":\"{}\",\"joints\":{{", m.id));
        out.push_str(&format!(
            "\"neck\":{},\"shoulderL\":{},\"shoulderR\":{},\"elbowL\":{},\"elbowR\":{},\
             \"wristL\":{},\"wristR\":{},\"handAnchorL\":{},\"handAnchorR\":{},\
             \"hipL\":{},\"hipR\":{},\"kneeL\":{},\"kneeR\":{},\"ankleL\":{},\"ankleR\":{},\
             \"footAnchorL\":{},\"footAnchorR\":{}",
            point_json(j.neck),
            point_json(j.shoulder_l),
            point_json(j.shoulder_r),
            point_json(j.elbow_l),
            point_json(j.elbow_r),
            point_json(j.wrist_l),
            point_json(j.wrist_r),
            point_json(j.hand_anchor_l),
            point_json(j.hand_anchor_r),
            point_json(j.hip_l),
            point_json(j.hip_r),
            point_json(j.knee_l),
            point_json(j.knee_r),
            point_json(j.ankle_l),
            point_json(j.ankle_r),
            point_json(j.foot_anchor_l),
            point_json(j.foot_anchor_r),
        ));
        out.push_str("},");

        // headCentre: midpoint of the placed head outline's bbox
        // (same derivation as the TS dumper).
        let head = &m.outlines.head;
        let (mut min_x, mut min_y) = (f64::INFINITY, f64::INFINITY);
        let (mut max_x, mut max_y) = (f64::NEG_INFINITY, f64::NEG_INFINITY);
        for p in head {
            min_x = min_x.min(p.x);
            min_y = min_y.min(p.y);
            max_x = max_x.max(p.x);
            max_y = max_y.max(p.y);
        }
        out.push_str(&format!(
            "\"headCentre\":{},",
            point_json(Point::new((min_x + max_x) / 2.0, (min_y + max_y) / 2.0))
        ));
        out.push_str(&format!(
            "\"groundY\":{},\"bbox\":{{\"minX\":{},\"minY\":{},\"maxX\":{},\"maxY\":{}}},",
            m.ground_y, m.bbox.min.x, m.bbox.min.y, m.bbox.max.x, m.bbox.max.y
        ));

        let parts: [(&str, Option<&Vec<Point>>); 10] = [
            ("legLeft", Some(&m.outlines.leg_left)),
            ("legRight", Some(&m.outlines.leg_right)),
            ("footLeft", m.outlines.foot_left.as_ref()),
            ("footRight", m.outlines.foot_right.as_ref()),
            ("torso", Some(&m.outlines.torso)),
            ("armLeft", Some(&m.outlines.arm_left)),
            ("armRight", Some(&m.outlines.arm_right)),
            ("handLeft", Some(&m.outlines.hand_left)),
            ("handRight", Some(&m.outlines.hand_right)),
            ("head", Some(&m.outlines.head)),
        ];
        out.push_str("\"outlinePointCounts\":{");
        let mut first = true;
        for (name, outline) in &parts {
            if let Some(outline) = outline {
                if !first {
                    out.push(',');
                }
                first = false;
                out.push_str(&format!("\"{name}\":{}", outline.len()));
            }
        }
        out.push('}');

        // Drawn sole line, read from the placed foot outlines (their
        // lowest points). Footless members omit the field.
        let mut sole: Option<f64> = None;
        for outline in [&m.outlines.foot_left, &m.outlines.foot_right]
            .into_iter()
            .flatten()
        {
            for p in outline {
                sole = Some(sole.map_or(p.y, |s: f64| s.max(p.y)));
            }
        }
        if let Some(sole) = sole {
            out.push_str(&format!(",\"soleContactY\":{sole}"));
        }
        out.push('}');
    }
    out.push_str("],\"backgroundShapes\":[");
    for (i, shape) in rig.background.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&shape_json(shape));
    }
    out.push_str("],\"drawOrder\":[");
    for (i, id) in rig.draw_order.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!("\"{id}\""));
    }
    out.push_str("]}");
    out
}

fn dump(id: &str, spec: &SceneSpec) -> String {
    // Section 5 (Rust side): mutation + stability checks.
    let before = spec.clone();
    let rig = assemble_scene(spec);
    assert_eq!(
        *spec, before,
        "dump_scene: assemble_scene mutated the {id} input spec"
    );
    let rig2 = assemble_scene(spec);
    assert_eq!(rig, rig2, "dump_scene: re-assembly of {id} is not stable");
    eprintln!("dump_scene: {id}: mutation + stability checks OK");
    rig_json(&rig)
}

fn main() {
    let fm = first_meeting();
    let wd = worker_at_dawn();
    println!(
        "{{\"first-meeting\":{},\"worker-at-dawn\":{}}}",
        dump("first-meeting", &fm),
        dump("worker-at-dawn", &wd)
    );
}
