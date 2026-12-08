//! storyforge / character-builder — Rust assembly dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Assembles the 2 golden fixture characters (the regular-adult and
//! kid presets at REST) with `character::assemble_character` and
//! prints {preset, joints, headCentre, groundY, height, bbox,
//! outlinePointCounts, firstPoints, drawOrder} JSON to stdout, in the
//! shape scripts/compare_assembly.py expects (tests/PARITY-ASSEMBLY.md
//! section 3).
//!
//! Specs are built from the part modules' `::new` creation defaults —
//! the Rust registry defaults, i.e. the EFFECTIVE fixture inputs —
//! with ONE override, called out here rather than hidden: the kid
//! torso's `width_top`. `TorsoSpec::new` hardcodes 0.42 for every
//! type, which is the TORSO-batch fixture's authored kid input; the
//! ASSEMBLY preset is built from the registry, whose kid widthTop is
//! 0.40 (assembly fixture presetLaw, PARITY-ASSEMBLY.md section 5:
//! "fix the assembly input, never the fixture"). The dumper therefore
//! sets width_top = 0.40 on the kid torso so the assembled input is
//! the fixture's input verbatim.
//!
//! Round-trip gate (PARITY-ASSEMBLY.md section 4), Rust side: this
//! crate depends on serde only (no serde_json), so a JSON-TEXT
//! round-trip cannot run here — that half is covered by the TS gate
//! (scripts/check_assembly_roundtrip.mjs) and recorded as an open
//! item in INTEGRATION-ASSEMBLY.md. What DOES run here, per fixture,
//! and panics on failure: rig stability (two assemblies of the same
//! spec produce byte-identical rigs) and the mutation check (the
//! input spec is unchanged after assembly, compared via PartialEq).

use storyforge_head::arm::{ArmSide, ArmSpec, ArmType};
use storyforge_head::character::{
    assemble_character, rest_pose, CharacterRig, CharacterSpec, PartId, Point,
};
use storyforge_head::hand::{HandSpec, HandType};
use storyforge_head::head::{HeadSpec, HeadType};
use storyforge_head::leg::{LegSide, LegSpec, LegType};
use storyforge_head::torso::{TorsoSpec, TorsoType};

fn build_regular_adult() -> CharacterSpec {
    CharacterSpec {
        name: "regular-adult".to_string(),
        head: HeadSpec::new(HeadType::Round),
        torso: TorsoSpec::new(TorsoType::Regular),
        arm_left: ArmSpec::new(ArmType::Regular, ArmSide::Left),
        arm_right: ArmSpec::new(ArmType::Regular, ArmSide::Right),
        hand_left: Some(HandSpec::new(HandType::Round)),
        hand_right: Some(HandSpec::new(HandType::Round)),
        leg_left: LegSpec::new(LegType::Regular, LegSide::Left),
        leg_right: LegSpec::new(LegType::Regular, LegSide::Right),
        foot_left: None,
        foot_right: None,
        palette: None,
    }
}

fn build_kid() -> CharacterSpec {
    let mut torso = TorsoSpec::new(TorsoType::Kid);
    // Assembly-fixture canonical value (registry kid widthTop 0.40);
    // see the module header for why ::new's 0.42 is overridden here.
    torso.width_top = 0.40;
    CharacterSpec {
        name: "kid".to_string(),
        head: HeadSpec::new(HeadType::Round),
        torso,
        arm_left: ArmSpec::new(ArmType::Kid, ArmSide::Left),
        arm_right: ArmSpec::new(ArmType::Kid, ArmSide::Right),
        hand_left: Some(HandSpec::new(HandType::KidRound)),
        hand_right: Some(HandSpec::new(HandType::KidRound)),
        leg_left: LegSpec::new(LegType::Kid, LegSide::Left),
        leg_right: LegSpec::new(LegType::Kid, LegSide::Right),
        foot_left: None,
        foot_right: None,
        palette: None,
    }
}

fn point_json(p: Point) -> String {
    format!("{{\"x\":{},\"y\":{}}}", p.x, p.y)
}

/// PartId serialises kebab-case in the model; the comparator's shape
/// uses the TS camelCase part ids.
fn part_name(id: PartId) -> &'static str {
    match id {
        PartId::LegLeft => "legLeft",
        PartId::LegRight => "legRight",
        PartId::FootLeft => "footLeft",
        PartId::FootRight => "footRight",
        PartId::Torso => "torso",
        PartId::ArmLeft => "armLeft",
        PartId::ArmRight => "armRight",
        PartId::HandLeft => "handLeft",
        PartId::HandRight => "handRight",
        PartId::Head => "head",
    }
}

fn dump(preset: &str, spec: &CharacterSpec) -> String {
    // Section 4 (Rust side): mutation + stability checks.
    let before = spec.clone();
    let rig: CharacterRig = assemble_character(spec, &rest_pose());
    assert_eq!(
        *spec, before,
        "dump_assembly: assemble_character mutated the {preset} input spec"
    );
    let rig2: CharacterRig = assemble_character(spec, &rest_pose());
    assert_eq!(
        rig, rig2,
        "dump_assembly: re-assembly of {preset} is not stable"
    );
    eprintln!("dump_assembly: {preset}: mutation + stability checks OK");

    let j = &rig.joints;
    let mut out = String::new();
    out.push_str(&format!("{{\"preset\":\"{preset}\",\"joints\":{{"));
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

    // headCentre: midpoint of the head outline's bbox (rigid
    // translation of the local outline — same derivation as the TS
    // dumper).
    let head = &rig.outlines.head;
    let (mut min_x, mut min_y) = (f32::INFINITY, f32::INFINITY);
    let (mut max_x, mut max_y) = (f32::NEG_INFINITY, f32::NEG_INFINITY);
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
        "\"groundY\":{},\"height\":{},",
        rig.ground_y, rig.height
    ));
    out.push_str(&format!(
        "\"bbox\":{{\"minX\":{},\"minY\":{},\"maxX\":{},\"maxY\":{}}},",
        rig.bbox.min.x, rig.bbox.min.y, rig.bbox.max.x, rig.bbox.max.y
    ));

    let parts: [(&str, Option<&Vec<Point>>); 10] = [
        ("legLeft", Some(&rig.outlines.leg_left)),
        ("legRight", Some(&rig.outlines.leg_right)),
        ("footLeft", rig.outlines.foot_left.as_ref()),
        ("footRight", rig.outlines.foot_right.as_ref()),
        ("torso", Some(&rig.outlines.torso)),
        ("armLeft", Some(&rig.outlines.arm_left)),
        ("armRight", Some(&rig.outlines.arm_right)),
        ("handLeft", Some(&rig.outlines.hand_left)),
        ("handRight", Some(&rig.outlines.hand_right)),
        ("head", Some(&rig.outlines.head)),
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
    out.push_str("},\"firstPoints\":{");
    let mut first = true;
    for (name, outline) in &parts {
        if let Some(outline) = outline {
            if !first {
                out.push(',');
            }
            first = false;
            out.push_str(&format!("\"{name}\":{}", point_json(outline[0])));
        }
    }
    out.push_str("},\"drawOrder\":[");
    for (i, id) in rig.draw_order.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!("\"{}\"", part_name(*id)));
    }
    out.push_str("]}");
    out
}

fn main() {
    let adult = build_regular_adult();
    let kid = build_kid();
    println!(
        "[{},{}]",
        dump("regular-adult", &adult),
        dump("kid", &kid)
    );
}
