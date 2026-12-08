//! storyforge / character-builder — Rust DSL dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Usage: cargo run --bin dump_dsl -- <inputs-dir>
//!
//! Compiles every *.story file in <inputs-dir> (sorted by file
//! name) with the Rust DSL compiler (src/wgpu/dsl.rs) and prints
//! one JSON object to stdout in the same shape as the TS dumper
//! (scripts/dump_dsl.mjs):
//!
//!   { "<stem>": { "story": <StorySpec|null>,
//!                 "diagnostics": [{ "line", "message" }] }, ... }
//!
//! Each script is compiled TWICE and the two serialized results
//! must be byte-identical — the determinism half of PARITY-DSL
//! section 6 lives here; a mismatch panics (non-zero exit).
//!
//! This crate depends on serde only (no serde_json), so the story
//! is serialized by the small hand-rolled writer below, mirroring
//! the dump_story.rs pattern. It covers exactly the shapes the
//! DSL v0.1 compiler can emit: scenes are example scenes, whose
//! cast members reference characters by preset id and poses by id;
//! keyframe poses may additionally be inline CharacterPoses (the
//! walk expansion). An inline CharacterSpec in a cast member is
//! unreachable from example scenes and panics loudly if met.

use std::env;
use std::fs;
use std::path::PathBuf;

use storyforge_head::character::CharacterPose;
use storyforge_head::dsl::compile;
use storyforge_head::scene::{
    BackgroundSpec, CastMember, CharacterRef, Facing, PoseRefOwned, SceneSpec,
};
use storyforge_head::story::{CameraKey, DialogueLine, Ease, Keyframe, StorySpec};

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

fn num(v: f64) -> String {
    num64(v as f64)
}

fn num64(v: f64) -> String {
    // Pin to 6 decimals (the canonical law's precision) BEFORE
    // printing. The shortest-round-trip text of a float can sit
    // exactly on a 6dp rounding boundary — e.g. the f64 nearest
    // 5.0833333… is 5.083333492279053, whose shortest text is
    // "5.0833335", which the canonical pin then rounds UP to
    // 5.083334 while the f64 backend pins the true value DOWN
    // to 5.083333 (AGENT-TEST fix round: hide-and-seek's walk
    // keys at twelfths of a cycle). Rounding the stored value
    // itself to 6dp first emits the value the law intends.
    let r = (v * 1e6).round() / 1e6;
    if r == r.trunc() && r.abs() < 1e15 {
        format!("{}", r as i64)
    } else {
        format!("{}", r)
    }
}

fn facing_json(f: Facing) -> &'static str {
    match f {
        Facing::Left => "\"left\"",
        Facing::Right => "\"right\"",
    }
}

fn pose_json(p: &CharacterPose) -> String {
    format!(
        "{{\"armLeft\":{{\"elbowBend\":{},\"shoulderAngle\":{}}},\"armRight\":{{\"elbowBend\":{},\"shoulderAngle\":{}}},\"legLeft\":{{\"hipAngle\":{},\"kneeBend\":{}}},\"legRight\":{{\"hipAngle\":{},\"kneeBend\":{}}},\"torsoBend\":{},\"torsoLean\":{}}}",
        num(p.arm_left.elbow_bend),
        num(p.arm_left.shoulder_angle),
        num(p.arm_right.elbow_bend),
        num(p.arm_right.shoulder_angle),
        num(p.leg_left.hip_angle),
        num(p.leg_left.knee_bend),
        num(p.leg_right.hip_angle),
        num(p.leg_right.knee_bend),
        num(p.torso_bend),
        num(p.torso_lean),
    )
}

fn pose_ref_json(p: &PoseRefOwned) -> String {
    match p {
        PoseRefOwned::Id(id) => esc(id),
        PoseRefOwned::Inline(pose) => pose_json(pose),
    }
}

fn background_json(b: &BackgroundSpec) -> String {
    match b {
        BackgroundSpec::Flat { colour } => {
            format!("{{\"colour\":{},\"kind\":\"flat\"}}", esc(colour))
        }
        BackgroundSpec::Horizon {
            sky,
            ground,
            horizon_y,
            sun,
        } => {
            let sun_json = match sun {
                Some(s) => format!(
                    ",\"sun\":{{\"colour\":{},\"r\":{},\"x\":{},\"y\":{}}}",
                    esc(&s.colour),
                    num(s.r),
                    num(s.x),
                    num(s.y)
                ),
                None => String::new(),
            };
            format!(
                "{{\"ground\":{},\"horizonY\":{},\"kind\":\"horizon\",\"sky\":{}{}}}",
                esc(ground),
                num(*horizon_y),
                esc(sky),
                sun_json
            )
        }
        BackgroundSpec::Room {
            wall,
            floor,
            horizon_y,
        } => format!(
            "{{\"floor\":{},\"horizonY\":{},\"kind\":\"room\",\"wall\":{}}}",
            esc(floor),
            num(*horizon_y),
            esc(wall)
        ),
    }
}

fn member_json(m: &CastMember) -> String {
    let character = match &m.character {
        CharacterRef::Preset(id) => esc(id),
        CharacterRef::Inline(_) => {
            panic!("dump_dsl: inline CharacterSpec in a cast member is unreachable from example scenes")
        }
    };
    let mut out = format!("{{\"character\":{},\"id\":{}", character, esc(&m.id));
    if let Some(pose) = &m.pose {
        out.push_str(&format!(",\"pose\":{}", pose_ref_json(pose)));
    }
    out.push_str(&format!(",\"x\":{}", num(m.x)));
    if let Some(scale) = m.scale {
        out.push_str(&format!(",\"scale\":{}", num(scale)));
    }
    if let Some(facing) = m.facing {
        out.push_str(&format!(",\"facing\":{}", facing_json(facing)));
    }
    out.push('}');
    out
}

fn prop_placement_json(p: &storyforge_head::scene::PropPlacement) -> String {
    let mut out = format!(
        "{{\"id\":{},\"kind\":{},\"x\":{},\"y\":{}",
        esc(&p.id),
        esc(p.kind.id()),
        num(p.x),
        num(p.y),
    );
    if let Some(scale) = p.scale {
        out.push_str(&format!(",\"scale\":{}", num(scale)));
    }
    if let Some(layer) = p.layer {
        let layer = match layer {
            storyforge_head::scene::PropLayer::Back => "back",
            storyforge_head::scene::PropLayer::Front => "front",
        };
        out.push_str(&format!(",\"layer\":{}", esc(layer)));
    }
    out.push('}');
    out
}

fn scene_json(s: &SceneSpec) -> String {
    let cast: Vec<String> = s.cast.iter().map(member_json).collect();
    // Props (Batch 15): emitted only when the scene carries the
    // field — absent stays absent, exactly like the TS compiler's
    // StorySpec serialization.
    let props_json = match &s.props {
        Some(props) => {
            let entries: Vec<String> = props.iter().map(prop_placement_json).collect();
            format!(",\"props\":[{}]", entries.join(","))
        }
        None => String::new(),
    };
    // Weather (Batch 25, SPEC-WEATHER): emitted only when the
    // scene carries the field — absent stays absent, exactly
    // like props (a backend that drops it, or synthesizes it on
    // weather-free scenes, fails byte equality on weather
    // stories and the regression corpus alike).
    let weather_json = match &s.weather {
        Some(w) => format!(",\"weather\":{}", esc(w.id())),
        None => String::new(),
    };
    // Weather intensity (Batch 31, SPEC-REFINEMENTS §1):
    // emitted only when the scene carries the field — absent
    // stays absent, exactly like weather (a `weather` line
    // with no intensity token compiles byte-identically to
    // Batch 25).
    let intensity_json = match &s.weather_intensity {
        Some(i) => format!(",\"weatherIntensity\":{}", esc(i.id())),
        None => String::new(),
    };
    format!(
        "{{\"background\":{},\"cast\":[{}],\"groundLineY\":{},\"name\":{},\"stage\":{{\"height\":{},\"width\":{}}}{}{}{}}}",
        background_json(&s.background),
        cast.join(","),
        num(s.ground_line_y),
        esc(&s.name),
        num(s.stage.height),
        num(s.stage.width),
        props_json,
        weather_json,
        intensity_json,
    )
}

/// Serialize a keyframe's `face` (Batch 18, SPEC-EXPRESSIONS): the
/// complete FaceSpec in the TS type's field shape (eyes {style,
/// openness, gazeX, gazeY, spacing, y}, mouth {style, openness,
/// width, y}, brows {style, raise, y}) — the canonical comparator
/// re-sorts keys, so emission order here only needs to be complete.
fn face_json(face: &storyforge_head::head::FaceSpec) -> String {
    format!(
        "{{\"brows\":{{\"raise\":{},\"style\":{},\"y\":{}}},\
         \"eyes\":{{\"gazeX\":{},\"gazeY\":{},\"openness\":{},\"spacing\":{},\"style\":{},\"y\":{}}},\
         \"mouth\":{{\"openness\":{},\"style\":{},\"width\":{},\"y\":{}}}}}",
        num64(face.brows.raise),
        esc(&face.brows.style),
        num64(face.brows.y),
        num64(face.eyes.gaze_x),
        num64(face.eyes.gaze_y),
        num64(face.eyes.openness),
        num64(face.eyes.spacing),
        esc(&face.eyes.style),
        num64(face.eyes.y),
        num64(face.mouth.openness),
        esc(&face.mouth.style),
        num64(face.mouth.width),
        num64(face.mouth.y),
    )
}

fn key_json(k: &Keyframe) -> String {
    let mut out = String::from("{");
    let mut first = true;
    let mut push = |out: &mut String, field: &str, value: String| {
        if !first {
            out.push(',');
        }
        first = false;
        out.push_str(&format!("\"{}\":{}", field, value));
    };
    push(&mut out, "t", num64(k.t));
    if let Some(pose) = &k.pose {
        push(&mut out, "pose", pose_ref_json(pose));
    }
    if let Some(x) = k.x {
        push(&mut out, "x", num64(x));
    }
    if let Some(y_off) = k.y_off {
        push(&mut out, "yOff", num64(y_off));
    }
    if let Some(scale) = k.scale {
        push(&mut out, "scale", num(scale));
    }
    if let Some(facing) = k.facing {
        push(&mut out, "facing", facing_json(facing).to_string());
    }
    if let Some(face) = &k.face {
        push(&mut out, "face", face_json(face));
    }
    // Batch 30 (SPEC-TRANSITIONS): the face key's blend
    // seconds — a plain number field beside `face`, emitted
    // only when authored (absence = the Batch-18 step law);
    // a backend that drops it fails byte equality on blend
    // stories.
    if let Some(face_blend) = k.face_blend {
        push(&mut out, "faceBlend", num64(face_blend));
    }
    // Batch 26 (SPEC-HELD): the three-state `hold` field —
    // a kind id string, or JSON null for `hold none`
    // (explicitly empty-handed); an absent field stays absent.
    if let Some(hold) = &k.hold {
        match hold {
            Some(kind) => push(&mut out, "hold", esc(kind)),
            None => push(&mut out, "hold", "null".to_string()),
        }
    }
    // Batch 31 (SPEC-REFINEMENTS §2): the companion
    // `holdFlip` boolean — written beside `hold` by every
    // prop-hold statement (true only for `hold <kind> flip`);
    // an absent field stays absent.
    if let Some(flip) = k.hold_flip {
        push(&mut out, "holdFlip", flip.to_string());
    }
    if let Some(ease) = k.ease {
        push(
            &mut out,
            "ease",
            match ease {
                Ease::Linear => "\"linear\"".to_string(),
                Ease::Smooth => "\"smooth\"".to_string(),
            },
        );
    }
    out.push('}');
    out
}

fn dialogue_json(lines: &[DialogueLine]) -> String {
    // SPEC-DIALOGUE: the dialogue array is part of the compiled
    // story's canonical bytes (sorted by (start, memberId) by the
    // compiler); a backend that omits it fails byte equality
    // against the TS compiler, which always emits it ([] when no
    // `say` statements ran).
    let lines: Vec<String> = lines
        .iter()
        .map(|l| {
            format!(
                "{{\"duration\":{},\"memberId\":{},\"start\":{},\"text\":{}}}",
                num64(l.duration),
                esc(&l.member_id),
                num64(l.start),
                esc(&l.text)
            )
        })
        .collect();
    format!("[{}]", lines.join(","))
}

fn camera_json(keys: &[CameraKey]) -> String {
    // SPEC-CAMERA: the camera array is part of the compiled story's
    // canonical bytes when authored; the field itself is emitted by
    // story_json ONLY when the story carries one (absent stays
    // absent — the TS compiler omits the field for camera-less
    // scripts, and a backend that emits `camera: []` for them fails
    // the PARITY-CAMERA section 8 regression gate). `ease` is
    // emitted only when authored (absence = linear), exactly as on
    // member keyframes.
    let keys: Vec<String> = keys
        .iter()
        .map(|k| {
            let mut out = format!(
                "{{\"t\":{},\"x\":{},\"y\":{},\"zoom\":{}",
                num64(k.t),
                num64(k.x),
                num64(k.y),
                num64(k.zoom)
            );
            if let Some(ease) = k.ease {
                out.push_str(match ease {
                    Ease::Linear => ",\"ease\":\"linear\"",
                    Ease::Smooth => ",\"ease\":\"smooth\"",
                });
            }
            // SPEC-CAMERA-FOLLOW (Batch 24): a follow key carries
            // `follow: memberId` in the canonical bytes (the TS
            // compiler emits the field from the same key object);
            // absent stays absent on static keys — a backend that
            // drops it fails byte equality on follow stories.
            if let Some(follow) = &k.follow {
                out.push_str(&format!(",\"follow\":{}", esc(follow)));
            }
            // SPEC-TRANSITIONS (Batch 30): a cut key carries
            // `cut: true` in the canonical bytes — serialized
            // ONLY when true (the TS model's law), so static
            // keys stay byte-identical to before this batch.
            if k.cut == Some(true) {
                out.push_str(",\"cut\":true");
            }
            out.push('}');
            out
        })
        .collect();
    format!("[{}]", keys.join(","))
}

fn story_json(s: &StorySpec) -> String {
    let tracks: Vec<String> = s
        .tracks
        .iter()
        .map(|t| {
            let keys: Vec<String> = t.keys.iter().map(key_json).collect();
            format!(
                "{{\"keys\":[{}],\"memberId\":{}}}",
                keys.join(","),
                esc(&t.member_id)
            )
        })
        .collect();
    // "camera" sorts before "dialogue" in the canonical key order;
    // emit it first, and only when the story carries a camera track.
    let camera_field = match &s.camera {
        Some(keys) => format!("\"camera\":{},", camera_json(keys)),
        None => String::new(),
    };
    // "scenes" (Batch 20, SPEC-SCENES) sorts after "scene" and
    // before "tracks" in the canonical key order; emit it only when
    // the story carries a cut list — a single-scene story keeps the
    // field absent, byte-identical to before this batch. Each cut
    // reuses scene_json for its SceneSpec.
    let scenes_field = match &s.scenes {
        Some(cuts) => {
            let entries: Vec<String> = cuts
                .iter()
                .map(|c| {
                    // Fade (Batch 25, SPEC-WEATHER): emitted only
                    // when the cut carries one — the opening t=0
                    // entry never does, and hard-cut stories stay
                    // byte-identical to their pre-Batch-25 form.
                    let fade_json = match c.fade {
                        Some(f) => format!(",\"fade\":{}", num64(f)),
                        None => String::new(),
                    };
                    format!(
                        "{{\"scene\":{},\"t\":{}{}}}",
                        scene_json(&c.scene),
                        num64(c.t),
                        fade_json
                    )
                })
                .collect();
            format!(",\"scenes\":[{}]", entries.join(","))
        }
        None => String::new(),
    };
    format!(
        "{{{}\"dialogue\":{},\"duration\":{},\"name\":{},\"scene\":{}{},\"tracks\":[{}]}}",
        camera_field,
        dialogue_json(&s.dialogue),
        num(s.duration),
        esc(&s.name),
        scene_json(&s.scene),
        scenes_field,
        tracks.join(",")
    )
}

/// Parse a `line N: message` diagnostic string into (line, message).
fn diag_json(d: &str) -> String {
    if let Some(rest) = d.strip_prefix("line ") {
        if let Some((line, message)) = rest.split_once(": ") {
            return format!("{{\"line\":{},\"message\":{}}}", line, esc(message));
        }
    }
    format!("{{\"line\":0,\"message\":{}}}", esc(d))
}

fn main() {
    let dir = env::args().nth(1).expect("usage: dump_dsl <inputs-dir>");
    let mut paths: Vec<PathBuf> = fs::read_dir(&dir)
        .expect("dump_dsl: cannot read inputs dir")
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.extension().map(|x| x == "story").unwrap_or(false))
        .collect();
    paths.sort();

    let mut entries: Vec<String> = Vec::new();
    for path in &paths {
        let stem = path
            .file_stem()
            .expect("story file stem")
            .to_string_lossy()
            .into_owned();
        let source = fs::read_to_string(path).expect("dump_dsl: cannot read story file");
        let render = |result: &Result<StorySpec, Vec<String>>| -> String {
            match result {
                Ok(story) => format!(
                    "{{\"diagnostics\":[],\"story\":{}}}",
                    story_json(story)
                ),
                Err(diags) => {
                    let ds: Vec<String> = diags.iter().map(|d| diag_json(d)).collect();
                    format!("{{\"diagnostics\":[{}],\"story\":null}}", ds.join(","))
                }
            }
        };
        let first = render(&compile(&source));
        let second = render(&compile(&source));
        assert_eq!(first, second, "dump_dsl: nondeterministic compile for {stem}");
        entries.push(format!("{}:{}", esc(&stem), first));
    }
    println!("{{{}}}", entries.join(","));
}
