//! storyforge / character-builder — Rust dialogue sampling dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_dialogue -- <script-file> <times-file>
//!
//! Implements the Rust half of the PARITY-DIALOGUE section 4
//! sampling gate: compiles <script-file> with the Rust DSL
//! compiler (src/wgpu/dsl.rs) and samples the compiled story's
//! active dialogue lines with story::active_dialogue at the times
//! listed in <times-file> (comma- or whitespace-separated seconds,
//! generated from the fixture by scripts/compare_dialogue.py
//! --gen), printing one JSON object to stdout in the same shape
//! as the TS dumper (scripts/dump_dialogue.mjs):
//!
//!   { "samples": [{ "t": <n>, "dialogue": [<DialogueLine>, ...] }, ...] }
//!
//! This crate depends on serde only (no serde_json), so the
//! output is written by the small hand-rolled writer below,
//! mirroring the dump_dsl.rs pattern. Compilation failure panics
//! (non-zero exit): the section 3 compile gate proper lives in
//! scripts/compare_dialogue.py over the dump_dsl outputs; this
//! dumper only feeds section 4.

use std::env;
use std::fs;

use storyforge_head::dsl::compile;
use storyforge_head::story::{active_dialogue, DialogueLine};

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

fn line_json(l: &DialogueLine) -> String {
    format!(
        "{{\"duration\":{},\"memberId\":{},\"start\":{},\"text\":{}}}",
        num64(l.duration),
        esc(&l.member_id),
        num64(l.start),
        esc(&l.text)
    )
}

fn main() {
    let script_path = env::args().nth(1).expect("usage: dump_dialogue <script-file> <times-file>");
    let times_path = env::args().nth(2).expect("usage: dump_dialogue <script-file> <times-file>");
    let source = fs::read_to_string(&script_path).expect("dump_dialogue: cannot read script file");
    let times_text = fs::read_to_string(&times_path).expect("dump_dialogue: cannot read times file");
    let times: Vec<f64> = times_text
        .split(|c: char| c == ',' || c.is_whitespace())
        .filter(|s| !s.is_empty())
        .map(|s| s.parse::<f64>().expect("dump_dialogue: bad time in times file"))
        .collect();

    let story = compile(&source)
        .unwrap_or_else(|diags| panic!("dump_dialogue: script failed to compile: {diags:?}"));

    let mut out = String::from("{\"samples\":[");
    for (i, t) in times.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let lines: Vec<String> = active_dialogue(&story, *t).iter().map(line_json).collect();
        out.push_str(&format!(
            "{{\"dialogue\":[{}],\"t\":{}}}",
            lines.join(","),
            num64(*t as f64)
        ));
    }
    out.push_str("]}");
    println!("{out}");
}
