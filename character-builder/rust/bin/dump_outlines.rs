//! storyforge / character-builder — Rust outline dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Prints {type, points:[[x, y] x64]} JSON to stdout for the 6 default
//! head specs (radius 60, squash 1.0/1.0 — the golden fixture inputs),
//! in the shape scripts/compare_outlines.py expects.

use storyforge_head::head::{sample_outline, HeadSpec, HeadType};

fn main() {
    let types = [
        HeadType::Round,
        HeadType::OvalTall,
        HeadType::WideFlat,
        HeadType::RoundSquare,
        HeadType::Pear,
        HeadType::Long,
    ];
    let names = ["round", "oval-tall", "wide-flat", "round-square", "pear", "long"];
    let mut out = String::from("[");
    for (i, head_type) in types.iter().enumerate() {
        let spec = HeadSpec::new(*head_type);
        let points = sample_outline(&spec, 64);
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
        out.push_str("]}");
    }
    out.push(']');
    println!("{out}");
}
