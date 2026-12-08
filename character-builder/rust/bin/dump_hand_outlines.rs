//! storyforge / character-builder — Rust hand outline + centre/tip dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Prints {type, centre, tip, points:[[x, y] x48]} JSON to stdout for
//! the 6 golden fixture inputs, in the shape scripts/compare_hands.py
//! expects. Specs come from `HandSpec::new` (creation-time defaults =
//! the EFFECTIVE fixture inputs; fixture fill is paint and does not
//! affect points). centre is the module's own `hand_centre` law
//! (0, size * 0.72); tip is the outline-derived tip, outline point 12
//! (PARITY-HANDS.md section 3; anchors with no intrinsic type factor
//! must not be used for the gate).

use storyforge_head::hand::{hand_centre, sample_hand_outline, HandSpec, HandType, Point};

fn point_json(p: Point) -> String {
    format!("{{\"x\":{},\"y\":{}}}", p.x, p.y)
}

fn main() {
    let types = [
        HandType::Round,
        HandType::Oval,
        HandType::Mitten,
        HandType::SoftSquare,
        HandType::KidRound,
        HandType::Long,
    ];
    let names = ["round", "oval", "mitten", "soft-square", "kid-round", "long"];
    let mut out = String::from("[");
    let mut first = true;
    for (i, hand_type) in types.iter().enumerate() {
        let spec = HandSpec::new(*hand_type);
        let points = sample_hand_outline(&spec, 48);
        let centre = hand_centre(&spec);
        let tip = points[12];
        if !first {
            out.push(',');
        }
        first = false;
        out.push_str(&format!(
            "{{\"type\":\"{}\",\"centre\":{},\"tip\":{},\"points\":[",
            names[i],
            point_json(centre),
            point_json(Point::new(tip[0], tip[1])),
        ));
        for (k, p) in points.iter().enumerate() {
            if k > 0 {
                out.push(',');
            }
            out.push_str(&format!("[{},{}]", p[0], p[1]));
        }
        out.push_str("]}");
    }
    out.push(']');
    println!("{out}");
}
