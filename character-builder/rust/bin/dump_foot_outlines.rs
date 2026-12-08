//! storyforge / character-builder — Rust foot outline dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Prints {type, soleY, clampedIndices, points:[[x, y] x48]} JSON to
//! stdout for the 6 golden fixture inputs (one per foot type), in the
//! shape scripts/compare_feet.py expects. Specs come from
//! `FootSpec::new` (creation-time defaults = the EFFECTIVE fixture
//! inputs, per SPEC-FEET.md: length 27 / height 12, boot height 26,
//! kid-shoe length 19).
//!
//! The clamped index set is derived from the produced points: a point
//! is clamped iff its y equals soleY exactly (the sole clamp assigns
//! the soleY constant itself, PARITY-FEET.md section 4).

use storyforge_head::foot::{sample_foot_outline, sole_y, FootSpec, FootType};

fn main() {
    let types = [
        FootType::RoundToe,
        FootType::Shoe,
        FootType::Sneaker,
        FootType::Boot,
        FootType::KidShoe,
        FootType::Sandal,
    ];
    let names = ["round-toe", "shoe", "sneaker", "boot", "kid-shoe", "sandal"];
    let mut out = String::from("[");
    for (i, foot_type) in types.iter().enumerate() {
        let spec = FootSpec::new(*foot_type);
        let points = sample_foot_outline(&spec, 48);
        let sole = sole_y(&spec);
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!(
            "{{\"type\":\"{}\",\"soleY\":{},\"clampedIndices\":[",
            names[i], sole
        ));
        let mut first = true;
        for (k, p) in points.iter().enumerate() {
            if p[1] == sole {
                if !first {
                    out.push(',');
                }
                first = false;
                out.push_str(&format!("{k}"));
            }
        }
        out.push_str("],\"points\":[");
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
