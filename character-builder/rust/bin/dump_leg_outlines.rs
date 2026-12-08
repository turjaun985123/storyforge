//! storyforge / character-builder — Rust leg outline + joint dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Prints {type, pose, joints, points:[[x, y] x66]} JSON to stdout for
//! the 12 golden fixture inputs (6 types x poses A/B), in the shape
//! scripts/compare_legs.py expects. Specs come from `LegSpec::new`
//! (creation-time defaults = the EFFECTIVE fixture inputs, per
//! SPEC-LEGS.md) with the pose angles set per fixture:
//! pose A = 8/0, pose B = 18/25.

use storyforge_head::leg::{
    compute_joints, sample_leg_outline, LegSide, LegSpec, LegType, Point,
};

fn point_json(p: Point) -> String {
    format!("{{\"x\":{},\"y\":{}}}", p.x, p.y)
}

fn main() {
    let types = [
        LegType::Slim,
        LegType::Regular,
        LegType::Long,
        LegType::Muscular,
        LegType::Kid,
        LegType::ElderThin,
    ];
    let names = ["slim", "regular", "long", "muscular", "kid", "elder-thin"];
    let poses = [("A", 8.0f64, 0.0f64), ("B", 18.0f64, 25.0f64)];
    let mut out = String::from("[");
    let mut first = true;
    for (i, leg_type) in types.iter().enumerate() {
        for (pose, hip_angle, knee_bend) in poses {
            let mut spec = LegSpec::new(*leg_type, LegSide::Right);
            spec.hip_angle = hip_angle;
            spec.knee_bend = knee_bend;
            let points = sample_leg_outline(&spec, 64);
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
                "\"hip\":{},\"knee\":{},\"ankle\":{},\"footAnchor\":{}",
                point_json(j.hip),
                point_json(j.knee),
                point_json(j.ankle),
                point_json(j.foot_anchor),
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
