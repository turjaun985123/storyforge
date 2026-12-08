//! storyforge / character-builder — Rust SVG frame dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_svg -- <script-file> <times-file> <out-pattern>
//!
//!   <script-file>  a .story script, compiled here with the Rust
//!                  DSL compiler (src/wgpu/dsl.rs) — the same input
//!                  contract as dump_dialogue.rs / dump_camera.rs.
//!   <times-file>   comma- or whitespace-separated sample times in
//!                  seconds (generated from the fixture by the
//!                  render comparator, mirroring compare_dialogue.py
//!                  --gen's times file).
//!   <out-pattern>  output filename pattern; MUST contain `{t}`
//!                  (replaced by the canonical 6dp-pinned time, the
//!                  num64 law below) and/or `{i}` (replaced by the
//!                  zero-based frame index, zero-padded to 4). One
//!                  SVG file is written per time, byte-for-byte the
//!                  string returned by the model-layer renderer.
//!                  Parent directories are created as needed.
//!
//! Prints one JSON object to stdout (hand-rolled writer — this
//! crate depends on serde only, no serde_json, mirroring the
//! other dumpers):
//!
//!   { "frames": [{ "t": <n>, "file": "<path written>" }, ...] }
//!
//! Implements the Rust half of the SPEC-RENDER fixture gate
//! (tests/fixtures/render-golden.json): the pinned story
//! (homecoming) is rendered at the pinned times (t = 0, 3, 7) and
//! the comparator byte-compares the written files against
//! tests/fixtures/render/homecoming-t*.svg. Compilation failure
//! panics (non-zero exit): the compile gate proper lives in the
//! comparator over the dump_dsl outputs; this dumper only feeds
//! the render gate.
//!
//! DEPENDENCY / WIRING (coordinator): the renderer itself is the
//! model-layer sibling src/wgpu/svg.rs, called here as
//! `storyforge_head::svg::render_frame_svg(&story, t) -> String`
//! (the Rust mirror of the TS `renderFrameSvg(story, t)` in
//! SPEC-RENDER). This bin needs the usual two registrations the
//! other dumpers have: `pub mod svg;` in rust/lib.rs and a
//! `[[bin]] name = "dump_svg"` entry in rust/Cargo.toml.

use std::env;
use std::fs;
use std::path::Path;

use storyforge_head::dsl::compile;
use storyforge_head::svg::render_frame_svg;

fn esc(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

fn num64(v: f64) -> String {
    // Pin to 6 decimals before printing (the canonical law's
    // precision), mirroring dump_dsl.rs's num64.
    let r = (v * 1e6).round() / 1e6;
    if r == r.trunc() && r.abs() < 1e15 {
        format!("{}", r as i64)
    } else {
        format!("{}", r)
    }
}

fn main() {
    let script_path = env::args()
        .nth(1)
        .expect("usage: dump_svg <script-file> <times-file> <out-pattern>");
    let times_path = env::args()
        .nth(2)
        .expect("usage: dump_svg <script-file> <times-file> <out-pattern>");
    let pattern = env::args()
        .nth(3)
        .expect("usage: dump_svg <script-file> <times-file> <out-pattern>");
    if !pattern.contains("{t}") && !pattern.contains("{i}") {
        panic!("dump_svg: out-pattern must contain {{t}} and/or {{i}}: {pattern}");
    }

    let source = fs::read_to_string(&script_path).expect("dump_svg: cannot read script file");
    let times_text = fs::read_to_string(&times_path).expect("dump_svg: cannot read times file");
    let times: Vec<f32> = times_text
        .split(|c: char| c == ',' || c.is_whitespace())
        .filter(|s| !s.is_empty())
        .map(|s| s.parse::<f32>().expect("dump_svg: bad time in times file"))
        .collect();

    let story = compile(&source)
        .unwrap_or_else(|diags| panic!("dump_svg: script failed to compile: {diags:?}"));

    let mut out = String::from("{\"frames\":[");
    for (i, t) in times.iter().enumerate() {
        let svg = render_frame_svg(&story, *t);
        let file = pattern
            .replace("{t}", &num64(*t as f64))
            .replace("{i}", &format!("{i:04}"));
        if let Some(parent) = Path::new(&file).parent() {
            if !parent.as_os_str().is_empty() {
                fs::create_dir_all(parent).expect("dump_svg: cannot create output directory");
            }
        }
        fs::write(&file, &svg).expect("dump_svg: cannot write frame file");
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!(
            "{{\"file\":{},\"t\":{}}}",
            esc(&file),
            num64(*t as f64)
        ));
    }
    out.push_str("]}");
    println!("{out}");
}
