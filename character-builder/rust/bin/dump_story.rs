//! storyforge / character-builder — Rust story dumper (CI harness).
//! UNVERIFIED — CI pending
//!
//! Samples the authored example story `the-wave` at the 7 sample
//! times pinned by tests/fixtures/story-golden.json and prints
//! JSON to stdout in the shape scripts/compare_story.py expects
//! (tests/PARITY-STORY.md sections 3-4):
//!
//!   { samples: [{ t, members: { <id>: { segment, pose, x, scale,
//!       facing, rigGroundY, placedGroundY, joints,
//!       supportAnkleY } } }], walkKeys: [...],
//!     walkPosePins: { "0": pose, "0.25": pose, ... } }
//!
//! The story is authored here exactly as the TS story registry
//! authors it (src/story/exampleStories.ts): the first-meeting
//! scene by id reference (resolved through scene.rs's preset/pose
//! resolution — the Rust registry mirror), the adult's 4 keys with
//! the eases on the STARTING keys of the eased segments
//! (INTEGRATION-STORY ruling 1), and the kid's 11 keys — the t=0
//! hold key (ruling 2), the 9 keys from `story::generate_walk_keys`
//! with facing left (ruling 3), and the final rest key — so a
//! resolution or generator drift fails the gate.
//!
//! Round-trip gate (PARITY-STORY.md section 5), Rust side: this
//! crate depends on serde only (no serde_json), so a JSON-TEXT
//! round-trip cannot run here — that half is covered by the TS
//! gate (scripts/check_story_roundtrip.mjs). What DOES run here,
//! and panics on failure: the mutation check (the input StorySpec
//! is unchanged after sampling at all 7 times) and sample
//! stability (sampling the same times twice produces identical
//! member states and identical rigs — sampling t=6 then t=0 is
//! the classic mutation tell, section 5.4).

use storyforge_head::character::{assemble_character, CharacterPose, Point};
use storyforge_head::scene::{
    BackgroundSpec, CastMember, CharacterRef, Facing, PoseRefOwned, SceneSpec, StageSpec, SunSpec,
};
use storyforge_head::story::{
    generate_walk_keys, sample_member_state, sample_segment, sample_story, walk_pose, Ease,
    Keyframe, MemberTrack, StorySpec, WalkKeyParams,
};

const SAMPLE_TIMES: [f64; 7] = [0.0, 0.75, 1.5, 2.0, 3.5, 5.25, 6.0];
const MEMBER_IDS: [&str; 2] = ["adult", "kid"];

fn first_meeting() -> SceneSpec {
    SceneSpec {
        name: "first-meeting".to_string(),
        stage: StageSpec {
            width: 1080.0,
            height: 1920.0,
        },
        ground_line_y: 1500.0,
        background: BackgroundSpec::Horizon {
            sky: "#BFE7FF".to_string(),
            ground: "#8ED081".to_string(),
            horizon_y: 1500.0,
            sun: Some(SunSpec {
                x: 880.0,
                y: 260.0,
                r: 90.0,
                colour: "#FFD93D".to_string(),
            }),
        },
        cast: vec![
            CastMember {
                id: "adult".to_string(),
                character: CharacterRef::Preset("regular-adult".to_string()),
                pose: Some(PoseRefOwned::Id("wave-right".to_string())),
                x: 340.0,
                scale: None,
                facing: None,
            },
            CastMember {
                id: "kid".to_string(),
                character: CharacterRef::Preset("kid".to_string()),
                pose: Some(PoseRefOwned::Id("rest".to_string())),
                x: 700.0,
                scale: None,
                facing: Some(Facing::Left),
            },
        ],
        props: None,
        weather: None,
        weather_intensity: None,
    }
}

fn key(
    t: f64,
    pose: Option<&str>,
    x: Option<f64>,
    facing: Option<Facing>,
    ease: Option<Ease>,
) -> Keyframe {
    Keyframe {
        t,
        pose: pose.map(|id| PoseRefOwned::Id(id.to_string())),
        x,
        y_off: None,
        scale: None,
        facing,
        face: None,
        face_blend: None,
        hold: None,
        hold_flip: None,
        ease,
    }
}

fn the_wave() -> StorySpec {
    let walk = generate_walk_keys(
        "kid",
        WalkKeyParams {
            from_x: 940.0,
            to_x: 700.0,
            start_t: 0.5,
            duration: 3.0,
            cycles: 2.0,
            facing: Some(Facing::Left),
        },
    );
    let mut kid_keys = vec![key(
        0.0,
        Some("rest"),
        Some(940.0),
        Some(Facing::Left),
        None,
    )];
    kid_keys.extend(walk.keys.iter().cloned());
    kid_keys.push(key(6.0, Some("rest"), None, Some(Facing::Left), None));

    StorySpec {
        name: "the-wave".to_string(),
        scene: first_meeting(),
        duration: 6.0,
        tracks: vec![
            MemberTrack {
                member_id: "adult".to_string(),
                keys: vec![
                    key(0.0, Some("rest"), Some(340.0), None, Some(Ease::Smooth)),
                    key(1.5, Some("wave-right"), None, None, None),
                    key(4.5, Some("wave-right"), None, None, Some(Ease::Smooth)),
                    key(6.0, Some("rest"), None, None, None),
                ],
            },
            MemberTrack {
                member_id: "kid".to_string(),
                keys: kid_keys,
            },
        ],
        // SPEC-DIALOGUE: the-wave predates speech; nobody says anything.
        dialogue: vec![],
        // SPEC-CAMERA: the-wave predates the camera; absent stays absent.
        camera: None,
        // SPEC-SCENES: the-wave predates scene cuts; absent stays absent.
        scenes: None,
    }
}

fn pose_json(p: &CharacterPose) -> String {
    format!(
        "{{\"armLeft\":{{\"shoulderAngle\":{},\"elbowBend\":{}}},\
         \"armRight\":{{\"shoulderAngle\":{},\"elbowBend\":{}}},\
         \"legLeft\":{{\"hipAngle\":{},\"kneeBend\":{}}},\
         \"legRight\":{{\"hipAngle\":{},\"kneeBend\":{}}},\
         \"torsoBend\":{},\"torsoLean\":{}}}",
        p.arm_left.shoulder_angle,
        p.arm_left.elbow_bend,
        p.arm_right.shoulder_angle,
        p.arm_right.elbow_bend,
        p.leg_left.hip_angle,
        p.leg_left.knee_bend,
        p.leg_right.hip_angle,
        p.leg_right.knee_bend,
        p.torso_bend,
        p.torso_lean,
    )
}

fn point_json(p: Point) -> String {
    format!("{{\"x\":{},\"y\":{}}}", p.x, p.y)
}

fn facing_str(f: Facing) -> &'static str {
    match f {
        Facing::Left => "left",
        Facing::Right => "right",
    }
}

fn ease_str(e: Ease) -> &'static str {
    match e {
        Ease::Linear => "linear",
        Ease::Smooth => "smooth",
    }
}

fn main() {
    let story = the_wave();

    // Section 5 (Rust side): mutation + stability checks.
    let before = story.clone();
    let mut first_pass = Vec::new();
    for t in SAMPLE_TIMES {
        let rig = sample_story(&story, t);
        first_pass.push(rig);
    }
    assert_eq!(
        story, before,
        "dump_story: sampling mutated the input story"
    );
    for (i, t) in SAMPLE_TIMES.iter().enumerate() {
        let rig = sample_story(&story, *t);
        assert_eq!(
            rig, first_pass[i],
            "dump_story: re-sampling t={t} is not stable"
        );
    }
    eprintln!("dump_story: mutation + stability checks OK");

    let mut out = String::from("{\"samples\":[");
    for (si, t) in SAMPLE_TIMES.iter().enumerate() {
        if si > 0 {
            out.push(',');
        }
        let rig = &first_pass[si];
        out.push_str(&format!("{{\"t\":{t},\"members\":{{"));
        for (mi, id) in MEMBER_IDS.iter().enumerate() {
            if mi > 0 {
                out.push(',');
            }
            let state = sample_member_state(&story, id, *t)
                .unwrap_or_else(|| panic!("dump_story: no state for member '{id}'"));
            let seg = sample_segment(&story, id, *t)
                .unwrap_or_else(|| panic!("dump_story: no segment for member '{id}'"));
            let placed = rig
                .members
                .iter()
                .find(|m| &m.id == id)
                .unwrap_or_else(|| panic!("dump_story: member '{id}' missing from rig"));
            // The sampled rig's own ground line, before placement.
            let rig_ground_y = assemble_character(&placed.character, &state.pose).ground_y;
            let j = &placed.joints;
            out.push_str(&format!(
                "\"{id}\":{{\"segment\":{{\"fromKeyT\":{},\"toKeyT\":{},\"u\":{},\"easedU\":{},\"ease\":\"{}\"}},\
                 \"pose\":{},\"x\":{},\"scale\":{},\"facing\":\"{}\",\"rigGroundY\":{},\"placedGroundY\":{},\
                 \"joints\":{{\"handAnchorR\":{},\"ankleL\":{},\"ankleR\":{}}},\"supportAnkleY\":{}}}",
                seg.from_key_t,
                seg.to_key_t,
                seg.u,
                seg.eased_u,
                ease_str(seg.ease),
                pose_json(&state.pose),
                state.x,
                state.scale,
                facing_str(state.facing),
                rig_ground_y,
                placed.ground_y,
                point_json(j.hand_anchor_r),
                point_json(j.ankle_l),
                point_json(j.ankle_r),
                j.ankle_l.y.max(j.ankle_r.y),
            ));
        }
        out.push_str("}}");
    }
    out.push_str("],\"walkKeys\":[");
    let walk = generate_walk_keys(
        "kid",
        WalkKeyParams {
            from_x: 940.0,
            to_x: 700.0,
            start_t: 0.5,
            duration: 3.0,
            cycles: 2.0,
            facing: Some(Facing::Left),
        },
    );
    for (i, k) in walk.keys.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let pose = match &k.pose {
            Some(PoseRefOwned::Inline(p)) => pose_json(p),
            other => panic!("dump_story: walk key pose is not inline: {other:?}"),
        };
        out.push_str(&format!(
            "{{\"t\":{},\"pose\":{},\"x\":{},\"facing\":\"{}\",\"ease\":\"{}\"}}",
            k.t,
            pose,
            k.x.unwrap_or(f64::NAN),
            facing_str(k.facing.unwrap_or_default()),
            ease_str(k.ease.unwrap_or_default()),
        ));
    }
    out.push_str("],\"walkPosePins\":{");
    for (i, phase) in [0.0f64, 0.25, 0.5, 1.25].iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!("\"{phase}\":{}", pose_json(&walk_pose(*phase))));
    }
    out.push_str("}}");
    println!("{out}");
}
