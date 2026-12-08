//! storyforge / character-builder — Rust held-prop sampling + render-list dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_held -- <script-file> <times-file> <regression-file>
//!
//! Implements the Rust half of the PARITY-HELD gates (sections 4
//! and 5), mirroring scripts/dump_held.mjs: compiles <script-file>
//! (the-gift) with the Rust DSL compiler (src/wgpu/dsl.rs) and
//! prints one JSON object to stdout:
//!
//!   { "samples": [{ "t", "members": { <id>: { "holdPresent",
//!        "hold", "x" } } }],
//!     "renderList": { "<t>": { <id>: { "afterPart": "handRight",
//!        "entry": { "name", "kind", "primitives" } | null } } },
//!     "regression": { "t": 3, "members": { <id>:
//!        { "holdPresent" } } } }
//!
//! `samples` reads each member through story::sample_member_state
//! — the model's own hold STEP law (the three-state
//! Option<Option<String>>: outer None = field absent,
//! Some(None) = explicit null, Some(Some(kind)) = holding).
//! `renderList` is built at t = 2 and t = 6.5 from
//! story::sample_story's placed members via
//! svg::member_held_entry — the frame renderer's own hold
//! resolution + transform code. `afterPart` is the constant
//! "handRight": the entry's position (immediately after the
//! member's hand entries) is by construction in svg's
//! member_elements and is proven end-to-end by the byte-
//! identical adopted frame (PARITY-HELD section 7); the TS
//! dumper's full sequence check covers the position law on the
//! render-list surface itself. `regression` compiles
//! <regression-file> (the-wave) and samples it at t = 3: no
//! member may report a hold field (section 4's regression
//! probe).
//!
//! This crate depends on serde only (no serde_json), so the
//! output is written by the small hand-rolled writer below,
//! mirroring the dump_camera_follow.rs pattern. Compilation
//! failure panics (non-zero exit): the section 3 compile gate
//! proper lives in scripts/compare_held.py over the dump_dsl
//! outputs; this dumper only feeds sections 4 and 5.

use std::env;
use std::fs;

use storyforge_head::dsl::compile;
use storyforge_head::scene::StagePropPrimitive;
use storyforge_head::story::{sample_member_state, sample_story, StorySpec};
use storyforge_head::svg::member_held_entry;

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

fn esc(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            _ => out.push(c),
        }
    }
    out
}

fn prim_json(prim: &StagePropPrimitive) -> String {
    match prim {
        StagePropPrimitive::Rect {
            x,
            y,
            w,
            h,
            color,
        } => format!(
            "{{\"color\":\"{}\",\"h\":{},\"type\":\"rect\",\"w\":{},\"x\":{},\"y\":{}}}",
            esc(color),
            num64(*h),
            num64(*w),
            num64(*x),
            num64(*y)
        ),
        StagePropPrimitive::Circle { cx, cy, r, color } => format!(
            "{{\"color\":\"{}\",\"cx\":{},\"cy\":{},\"r\":{},\"type\":\"circle\"}}",
            esc(color),
            num64(*cx),
            num64(*cy),
            num64(*r)
        ),
        StagePropPrimitive::Poly { points, color } => {
            let pts: Vec<String> = points
                .iter()
                .map(|(x, y)| format!("[{},{}]", num64(*x), num64(*y)))
                .collect();
            format!(
                "{{\"color\":\"{}\",\"points\":[{}],\"type\":\"poly\"}}",
                esc(color),
                pts.join(",")
            )
        }
    }
}

fn member_sample_json(story: &StorySpec, member_id: &str, t: f64) -> String {
    let state = sample_member_state(story, member_id, t)
        .unwrap_or_else(|| panic!("dump_held: member '{member_id}' cannot be sampled"));
    let (present, hold) = match &state.hold {
        None => (false, "null".to_string()),
        Some(None) => (true, "null".to_string()),
        Some(Some(kind)) => (true, format!("\"{}\"", esc(kind))),
    };
    format!(
        "{{\"hold\":{},\"holdPresent\":{},\"x\":{}}}",
        hold,
        present,
        num64(state.x)
    )
}

fn compile_or_panic(path: &str, label: &str) -> StorySpec {
    let source = fs::read_to_string(path)
        .unwrap_or_else(|_| panic!("dump_held: cannot read {label} file {path}"));
    compile(&source)
        .unwrap_or_else(|diags| panic!("dump_held: {label} failed to compile: {diags:?}"))
}

fn main() {
    let script_path = env::args()
        .nth(1)
        .expect("usage: dump_held <script-file> <times-file> <regression-file>");
    let times_path = env::args()
        .nth(2)
        .expect("usage: dump_held <script-file> <times-file> <regression-file>");
    let regression_path = env::args()
        .nth(3)
        .expect("usage: dump_held <script-file> <times-file> <regression-file>");
    let times_text = fs::read_to_string(&times_path).expect("dump_held: cannot read times file");
    let times: Vec<f64> = times_text
        .split(|c: char| c == ',' || c.is_whitespace())
        .filter(|s| !s.is_empty())
        .map(|s| s.parse::<f64>().expect("dump_held: bad time in times file"))
        .collect();

    let story = compile_or_panic(&script_path, "the-gift");
    let member_ids: Vec<String> = story.scene.cast.iter().map(|m| m.id.clone()).collect();

    let mut out = String::from("{\"samples\":[");
    for (i, t) in times.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!("{{\"members\":{{", ));
        for (j, id) in member_ids.iter().enumerate() {
            if j > 0 {
                out.push(',');
            }
            out.push_str(&format!(
                "\"{}\":{}",
                esc(id),
                member_sample_json(&story, id, *t)
            ));
        }
        out.push_str(&format!("}},\"t\":{}}}", num64(*t)));
    }
    out.push_str("],\"renderList\":{");
    for (k, t) in [2.0_f64, 6.5].iter().enumerate() {
        if k > 0 {
            out.push(',');
        }
        let rig = sample_story(&story, *t);
        out.push_str(&format!("\"{}\":{{", num64(*t)));
        for (j, member) in rig.members.iter().enumerate() {
            if j > 0 {
                out.push(',');
            }
            let entry_json = match member_held_entry(&story, *t, member) {
                Some((kind, prims)) => {
                    let prims_json: Vec<String> = prims.iter().map(prim_json).collect();
                    format!(
                        "{{\"kind\":\"{}\",\"name\":\"held:{}\",\"primitives\":[{}]}}",
                        esc(&kind),
                        esc(&kind),
                        prims_json.join(",")
                    )
                }
                None => "null".to_string(),
            };
            out.push_str(&format!(
                "\"{}\":{{\"afterPart\":\"handRight\",\"entry\":{}}}",
                esc(&member.id),
                entry_json
            ));
        }
        out.push('}');
    }
    out.push_str("},\"regression\":{");
    let regression = compile_or_panic(&regression_path, "the-wave (regression)");
    out.push_str("\"members\":{");
    for (j, m) in regression.scene.cast.iter().enumerate() {
        if j > 0 {
            out.push(',');
        }
        let state = sample_member_state(&regression, &m.id, 3.0)
            .unwrap_or_else(|| panic!("dump_held: regression member '{}' cannot be sampled", m.id));
        out.push_str(&format!(
            "\"{}\":{{\"holdPresent\":{}}}",
            esc(&m.id),
            state.hold.is_some()
        ));
    }
    out.push_str("},\"t\":3}}");
    println!("{out}");
}
