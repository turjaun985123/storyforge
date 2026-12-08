//! storyforge / character-builder — Rust arm outline + joint dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Prints {type, pose, joints, points:[[x, y] x66]} JSON to stdout for
//! the 12 golden fixture inputs (6 types x poses A/B), in the shape
//! scripts/compare_arms.py expects. Specs come from `ArmSpec::new`
//! (creation-time defaults = the EFFECTIVE fixture inputs, per
//! INTEGRATION-ARMS ruling 1) with the pose angles set per fixture:
//! pose A = 0/0, pose B = 25/35.

use storyforge_head::arm::{
    compute_joints, sample_arm_outline, ArmSide, ArmSpec, ArmType, Point,
};

fn point_json(p: Point) -> String {
    format!("{{\"x\":{},\"y\":{}}}", p.x, p.y)
}

fn main() {
    let types = [
        ArmType::Slim,
        ArmType::Regular,
        ArmType::Long,
        ArmType::Muscular,
        ArmType::Kid,
        ArmType::ElderThin,
    ];
    let names = ["slim", "regular", "long", "muscular", "kid", "elder-thin"];
    let poses = [("A", 0.0f32, 0.0f32), ("B", 25.0f32, 35.0f32)];
    let mut out = String::from("[");
    let mut first = true;
    for (i, arm_type) in types.iter().enumerate() {
        for (pose, shoulder_angle, elbow_bend) in poses {
            let mut spec = ArmSpec::new(*arm_type, ArmSide::Right);
            spec.shoulder_angle = shoulder_angle;
            spec.elbow_bend = elbow_bend;
            let points = sample_arm_outline(&spec, 64);
            let j = compute_joints(&spec);
            if !first {
                out.push(',');
            }
            first = false;
            out.push_str(&format!(
                "{{\"type\":\"{}\",\"pose\":\"{}\",\"joints\":{{",
                names[i], pose
            ));
            out.push_str(&format!(
                "\"shoulder\":{},\"elbow\":{},\"wrist\":{},\"handAnchor\":{}",
                point_json(j.shoulder),
                point_json(j.elbow),
                point_json(j.wrist),
                point_json(j.hand_anchor),
            ));
            out.push_str("},\"points\":[");
            for (k, p) in points.iter().enumerate() {
                if k > 0 {
                    out.push(',');
                }
                out.push_str(&format!("[{},{}]", p[0], p[1]));
            }
            out.push_str("]}");
        }
    }
    out.push(']');
    println!("{out}");
}
