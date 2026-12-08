//! storyforge / character-builder — Rust torso outline + anchor dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Prints {type, points:[[x, y] x64], anchors:{...}} JSON to stdout for
//! the 6 default torso specs (the golden fixture inputs: length 130,
//! kid 85; widthTop 0.42, widthBottom 0.34, bend/lean 0), in the shape
//! scripts/compare_torso.py expects.

use storyforge_head::torso::{compute_anchors, sample_torso_outline, Point, TorsoSpec, TorsoType};

fn point_json(p: Point) -> String {
    format!("{{\"x\":{},\"y\":{}}}", p.x, p.y)
}

fn main() {
    let types = [
        TorsoType::Slim,
        TorsoType::Regular,
        TorsoType::Broad,
        TorsoType::RoundBelly,
        TorsoType::Athletic,
        TorsoType::Kid,
    ];
    let names = ["slim", "regular", "broad", "round-belly", "athletic", "kid"];
    let mut out = String::from("[");
    for (i, torso_type) in types.iter().enumerate() {
        let spec = TorsoSpec::new(*torso_type);
        let points = sample_torso_outline(&spec, 64);
        let a = compute_anchors(&spec);
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!("{{\"type\":\"{}\",\"points\":[", names[i]));
        for (j, p) in points.iter().enumerate() {
            if j > 0 {
                out.push(',');
            }
            out.push_str(&format!("[{},{}]", p[0], p[1]));
        }
        out.push_str("],\"anchors\":{");
        out.push_str(&format!(
            "\"neck\":{},\"shoulderL\":{},\"shoulderR\":{},\"hipL\":{},\"hipR\":{},\"hipCentre\":{},\"waistL\":{},\"waistR\":{},\"chest\":{}",
            point_json(a.neck),
            point_json(a.shoulder_l),
            point_json(a.shoulder_r),
            point_json(a.hip_l),
            point_json(a.hip_r),
            point_json(a.hip_centre),
            point_json(a.waist_l),
            point_json(a.waist_r),
            point_json(a.chest),
        ));
        out.push_str("}}");
    }
    out.push(']');
    println!("{out}");
}
