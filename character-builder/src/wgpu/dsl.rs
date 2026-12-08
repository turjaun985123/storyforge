//! UNVERIFIED — CI pending
//!
//! storyforge / character-builder — STORY DSL (Batch 10),
//! wgpu (Rust) mirror.
//!
//! This file is the Rust half of the `.story` script compiler
//! defined in `SPEC-DSL.md`: it lexes, parses, and compiles a
//! tiny line-based script into the crate's [`StorySpec`]
//! (`story::StorySpec`), mirroring the TypeScript compiler. The
//! agent writes scripts, not JSON. There is NO rendering, device,
//! or playback code here — data in, data out.
//!
//! PUBLIC ENTRY: [`compile`]`(script) -> Result<StorySpec,
//! Vec<String>>`. Diagnostics are human-readable strings, each
//! prefixed `line N:` (1-based physical line), NEVER stack
//! traces; compilation collects ALL errors it can (it does not
//! fail fast) and returns NO partial story — any diagnostic at
//! all means `Err`.
//!
//! GRAMMAR (line-based; `#` starts a comment — except inside a
//! quoted string; blank lines are ignored; indentation is
//! insignificant; tokens are separated by whitespace, with a
//! double-quoted string counting as one token; the colon after
//! the time may be attached to the time token — `at 0:` — or
//! stand alone — `at 0 :`):
//!
//! ```text
//! story <name> duration <seconds>     exactly one, first statement
//! scene <example-scene-id>            exactly one, before any `at`
//!
//! at <t>: <member> pose <pose-id> [in <dur>] [smooth] [facing <dir>]
//! at <t>: <member> hold <dur>
//! at <t>: <member> place <x> [facing <dir>]
//! at <t>: <member> move to <x> over <dur> [smooth]
//! at <t>: <member> walk to <x> over <dur> cycles <n> [facing <dir>]
//! at <t>: <member> face left|right
//! at <t>: <member> scale <s>
//! at <t>: <member> say "<text>" for <dur>
//! ```
//!
//! v0.2 (SPEC-DSL-V02) adds the `pose ... in <dur>` transition
//! sugar, the `hold` verb, and walk auto-facing with an explicit
//! `facing` suffix on `walk` — rules 13–15 below. All v0.2
//! changes are additive: v0.1 scripts compile to identical
//! output (the regression law).
//!
//! The DIALOGUE batch (SPEC-DIALOGUE) adds the `say` verb —
//! rule 16 below. It is likewise additive: scripts without
//! `say` compile to the same story as before, with an empty
//! `dialogue` list.
//!
//! COMPILATION RULES AS IMPLEMENTED (numbered; the story golden
//! fixture — `tests/fixtures/story-golden.json`, the-wave — is
//! the ground truth wherever SPEC-DSL's prose is ambiguous, and
//! each such case is flagged below):
//!
//!  1. HEADERS. `story` must be the first statement and `scene`
//!     must precede every `at`. Duplicates are diagnostics; the
//!     first header wins. If either header is missing or broken,
//!     the semantic phase is skipped and the collected
//!     diagnostics are returned.
//!  2. SCENES. v0.1 resolves example scenes by id only, via
//!     [`resolve_example_scene`]: `first-meeting` and
//!     `worker-at-dawn`, mirroring the TS example-scene registry
//!     field for field (ids, colours, cast, poses, facings).
//!     An unknown id is a diagnostic, never a fallback scene.
//!  3. TRACKED STATE (file order). Compilation walks statements
//!     in FILE order (not time order) maintaining, per member,
//!     a tracked `x` (seeded from the member's scene `x`) and a
//!     tracked facing (seeded from the member's AUTHORED scene
//!     facing — `None` when the scene omits it). `place`, `move`,
//!     and `walk` update the tracked x to their target; `face`,
//!     `place ... facing`, and `pose ... facing` update the
//!     tracked facing. A separate `facing_authored` flag records
//!     whether any STATEMENT authored a facing (rule 7), and the
//!     member's FIRST CREATED key (file order), if it carries no
//!     x, is completed with the tracked x at that moment (the TS
//!     compiler's R2 — the fixture's adult t=0 key carries the
//!     scene x 340 because it is the first key created, not
//!     because of any t=0 seeding).
//!  4. POSE. `pose <id>` authors `{ t, pose: id }`. The id must
//!     resolve via `scene::resolve_pose` (unknown id =
//!     diagnostic). A `facing <dir>` suffix adds `facing` to the
//!     same key. `smooth` adds `ease: smooth` TO THE KEY THE
//!     STATEMENT CREATES — FIXTURE WINS: SPEC-DSL's prose says
//!     the ease lands on the previous key, but the golden story
//!     carries it on the created key (the-wave adult: ease on
//!     t=0 and t=4.5, the keys the `smooth` statements create;
//!     there is no previous key at t=0 at all). Semantically:
//!     the motion STARTING at the created key is smooth, which
//!     is exactly the story model's starting-key ease law.
//!  5. PLACE. `place <x>` authors an instant key
//!     `{ t, x, facing? }` at the member's current position
//!     change — no motion segment. Per the SPEC-DSL pin, a place
//!     key also carries the member's scene pose WHEN that pose
//!     is a plain id (the-wave kid: scene pose `rest`, so the
//!     hold key is `{0, pose: rest, x: 940, facing: left}`,
//!     exactly the fixture's hold key). When the scene pose is
//!     absent or inline, no pose field is written (resolution
//!     falls back to the scene state). The carried pose is a
//!     DEFAULT, not an authored field: an explicit `pose`
//!     statement at the same t overrides it instead of
//!     conflicting (rule 9; AGENT-TEST fix round).
//!  6. MOVE. `move to <x> over <dur>` authors TWO keys: a start
//!     key `{ t, x: tracked x }` and an end key `{ t+dur, x }`.
//!     `smooth` writes `ease: smooth` onto the START key (the
//!     segment the move spans starts there — both readings of
//!     the spec agree here). The tracked x becomes the target.
//!  7. WALK. `walk to <x> over <dur> cycles <n>` compiles via
//!     `story::generate_walk_keys` with `fromX` = the tracked
//!     x, `startT` = t, and `facing` = the tracked facing ONLY
//!     when a STATEMENT authored one earlier in the file
//!     (`facing_authored`, rule 3 — the TS compiler's R4; the
//!     scene facing alone does NOT put facing on walk keys).
//!     When the generator receives a facing, EVERY generated
//!     key carries it (the story batch's ruling 3); otherwise
//!     no key does. `cycles` must be a whole number >= 1. The
//!     tracked x becomes the target; the tracked facing is
//!     unchanged.
//!  8. FACE / SCALE. `face <dir>` authors `{ t, facing }`;
//!     `scale <s>` authors `{ t, scale }`. Scale must lie in the
//!     scene model's authored range 0.3..=3 (the TS validator's
//!     error, mirrored here as a diagnostic).
//!  9. MERGING. Keys are collected per member, then sorted by t.
//!     Two keys at the SAME t for the same member MERGE
//!     field-by-field when they set disjoint fields, or the same
//!     field to the SAME value; the same field set to DIFFERENT
//!     values at the same t is a diagnostic naming both lines.
//!     Exception: a compiler-carried pose (rule 5's place
//!     default) is not an authored set — an explicit pose at
//!     the same t overrides it silently, in either order.
//! 10. THE t=0 KEY. After merging and sorting, every tracked
//!     member's first key sits at t=0: if none was authored, a
//!     hold key is INSERTED — plain `{ t: 0 }` normally (the TS
//!     compiler's R5; resolution fills it from the scene state).
//!     Only when the member's FIRST statement (file order) is a
//!     walk whose start t is the track's earliest key does the
//!     hold additionally carry the scene pose id (when plain),
//!     the walk's fromX, and the walk's facing when one was
//!     used. No x is ever seeded onto the t=0 key itself: the
//!     fixture's adult `x: 340` comes from rule 3's first-key
//!     completion (the adult's first created key IS the t=0
//!     key), and a member whose first created key is later
//!     (the-farewell's kid) carries the completion THERE, with
//!     a plain hold at t=0.
//! 11. TRACK ORDER. Tracks are emitted in SCENE CAST ORDER (not
//!     file-mention order — the canonical script mentions the kid
//!     first, yet the golden story's tracks are [adult, kid]),
//!     and only for members that received at least one key.
//!     Members with no statements get no track and hold their
//!     scene state for the whole story.
//! 12. VALIDATION (structural, mirroring the story validator's
//!     error set): duration finite and > 0; every `at` time and
//!     every move/walk end within [0, duration]; durations of
//!     move/walk > 0; member ids must exist in the scene cast;
//!     pose ids must resolve; scale in range (rule 8). The
//!     remaining validator invariants (keys sorted, first key at
//!     t=0, one track per member) hold by construction.
//! 13. POSE TRANSITION (v0.2, SPEC-DSL-V02 §1). `pose <id> in
//!     <dur>` makes the member ARRIVE at the pose at t; the
//!     transition starts at t − dur. Compilation authors TWO
//!     keys: a start key at t - dur carrying the member's
//!     TRACKED pose (the pose in effect before this statement -
//!     seeded from the scene pose, updated by pose/walk/place
//!     statements in file order) with `ease: smooth` when
//!     `smooth` is authored, and the arrival key at t carrying
//!     the new pose with NO ease. When a key already exists at
//!     t - dur the start key merges BESPOKE (the TS compiler's
//!     insertTransitionStartKey): a different AUTHORED pose
//!     there is the rule 9 conflict, but a carried (implicit)
//!     pose yields to the tracked pose (rule 9's default
//!     doctrine), and a given ease OVERWRITES the existing
//!     key's ease — the `in` owns the segment it creates —
//!     while no ease given leaves the existing ease alone.
//!     Diagnostics specific to the transition: a non-positive
//!     duration, t - dur < 0, and t - dur landing exactly on a
//!     GENERATED key (a move/walk key - v0.2 does not rewrite
//!     generated keys). A transition whose start errors is
//!     dropped as a whole: no arrival key, no tracked-state
//!     change. Without `in`, pose statements behave exactly
//!     as rule 4.
//! 14. HOLD (v0.2, SPEC-DSL-V02 §2). `hold <dur>` authors ONE
//!     key at t + dur carrying ONLY the member's tracked pose
//!     (an id when the tracked pose is a plain id, the inline
//!     pose otherwise) — x and facing are never written, so
//!     carry-forward keeps the state at t unchanged until
//!     t + dur. A key already at t + dur must agree on pose
//!     (rule 9 conflict otherwise). Diagnostics: `hold` with
//!     nothing to hold, a non-positive duration, and t + dur
//!     beyond the story duration. "Nothing to hold" is pinned
//!     by tests/fixtures/dsl-v02-golden.json (case
//!     hold-with-no-prior-state): the state a hold repeats is
//!     established by the member's prior AUTHORED statements
//!     (place/pose/move/walk/face) — scene-seeded defaults
//!     are not an authored state, so a member whose first
//!     statement is `hold` has nothing to hold; a member with
//!     no tracked pose at all likewise. (Mirrors the TS
//!     compiler's R9.)
//! 15. WALK AUTO-FACING (v0.2, SPEC-DSL-V02 §3).
//!     OPPOSITION-ONLY (INTEGRATION-DSL-V02 ruling: the
//!     regression law outranks the spec's always-set phrasing
//!     — an always-set-and-carry reading would stamp the
//!     travel facing onto the walk keys of v0.1 scripts whose
//!     walks already travel WITH an unauthored scene facing,
//!     moving their canonical bytes). An explicit
//!     `facing <dir>` suffix wins and is authored, exactly as
//!     in rule 7. Otherwise the member is turned to the travel
//!     direction (target > fromX → right, < → left) BEFORE
//!     generating keys ONLY when the travel direction OPPOSES
//!     the tracked facing (the moonwalk trap — walking
//!     against the facing); the generated keys then carry
//!     that facing and it becomes tracked + authored. When
//!     the travel direction AGREES with the tracked facing
//!     — or the walk goes nowhere — rule 7 decides exactly
//!     as in v0.1: the keys carry the tracked facing only
//!     when a statement authored one. Mirrors the TS
//!     compiler's R10 field for field.
//! 16. SAY (DIALOGUE batch, SPEC-DIALOGUE). `say "<text>" for
//!     <dur>` appends a dialogue line `{ memberId, text,
//!     start: t, duration: dur }` to the story's `dialogue`
//!     list. The text is a double-quoted string literal: it may
//!     contain spaces and `#` (the comment rule does not apply
//!     inside quotes), and the only escapes are `\"` and `\\`;
//!     no newlines (the language is line-based). An unterminated
//!     string is a lexing diagnostic and the line is dropped.
//!     Compilation checks: the text must be non-empty after
//!     trimming; the duration must be > 0; the line must end
//!     within the story (`t + dur > duration` is a diagnostic,
//!     worded like the move/walk span error); and two lines for
//!     the SAME member must not overlap — active intervals are
//!     half-open `[start, start + duration)`, so lines that
//!     merely touch at an endpoint do not overlap — with the
//!     diagnostic naming BOTH lines. Different members' lines
//!     may overlap freely. Dialogue touches NOTHING else: no
//!     keys, no tracked state (not even rule 14's authored-state
//!     flag), no t=0 hold insertion. The emitted list is sorted
//!     by (start, memberId) regardless of file order (canonical
//!     output); a script with no `say` compiles with
//!     `dialogue: []`.
//! NUMERICS: times and values are parsed as f32 (the story
//! model's own precision); non-finite or unparseable numbers are
//! diagnostics. Key-time equality for merging is exact f32
//! equality — authored decimal times and the walk generator's
//! quarter-cycle times are the values scripts actually produce.
//!
//! No crates beyond `serde` (in fact this module needs no serde
//! itself — it only builds the story/scene types, which carry
//! their own derives). No local builds/tests were run for this
//! file (workspace law: CI is the only judge).

use std::collections::HashMap;

use crate::scene::{
    resolve_pose, BackgroundSpec, CastMember, CharacterRef, Facing, PoseRefOwned, SceneSpec,
    StageSpec, SunSpec,
};
use crate::story::{
    generate_walk_keys, DialogueLine, Ease, Keyframe, MemberTrack, StorySpec, WalkKeyParams,
};

// ---------------------------------------------------------------------------
// Example scenes (rule 2 — mirrors the TS example-scene registry)
// ---------------------------------------------------------------------------

/// The built-in example scene ids, in registry order.
pub fn example_scene_ids() -> Vec<&'static str> {
    vec!["first-meeting", "worker-at-dawn"]
}

/// Build the `SceneSpec` for a built-in example scene id,
/// mirroring `src/scene/exampleScenes.ts` field for field.
/// Returns `None` for an unknown id.
pub fn resolve_example_scene(id: &str) -> Option<SceneSpec> {
    match id {
        // first-meeting — an adult waves; a kid faces them.
        // Horizon: sky #BFE7FF over ground #8ED081, horizon at
        // the ground line (1500), sun (880, 260) r 90 #FFD93D.
        "first-meeting" => Some(SceneSpec {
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
        }),
        // worker-at-dawn — the broad worker mid-step in warm
        // morning light. Horizon: sky #FFE3B3 over ground
        // #B08968, horizon at the ground line (1450), no sun.
        "worker-at-dawn" => Some(SceneSpec {
            name: "worker-at-dawn".to_string(),
            stage: StageSpec {
                width: 1080.0,
                height: 1920.0,
            },
            ground_line_y: 1450.0,
            background: BackgroundSpec::Horizon {
                sky: "#FFE3B3".to_string(),
                ground: "#B08968".to_string(),
                horizon_y: 1450.0,
                sun: None,
            },
            cast: vec![CastMember {
                id: "worker".to_string(),
                character: CharacterRef::Preset("broad-worker".to_string()),
                pose: Some(PoseRefOwned::Id("step".to_string())),
                x: 540.0,
                scale: None,
                facing: None,
            }],
        }),
        _ => None,
    }
}

// ---------------------------------------------------------------------------
// Lexing + parsing (statements)
// ---------------------------------------------------------------------------

/// One parsed verb (the part after `at <t>: <member>`).
#[derive(Debug, Clone, PartialEq)]
enum Action {
    Pose {
        pose_id: String,
        /// v0.2 transition duration (`in <dur>`), when authored.
        in_dur: Option<f32>,
        smooth: bool,
        facing: Option<Facing>,
    },
    /// v0.2 `hold <dur>` (rule 14).
    Hold {
        dur: f32,
    },
    Place {
        x: f32,
        facing: Option<Facing>,
    },
    Move {
        to_x: f32,
        dur: f32,
        smooth: bool,
    },
    Walk {
        to_x: f32,
        dur: f32,
        cycles: f32,
        /// v0.2 explicit `facing <dir>` suffix, when authored.
        facing: Option<Facing>,
    },
    Face {
        facing: Facing,
    },
    Scale {
        scale: f32,
    },
    /// DIALOGUE batch `say "<text>" for <dur>` (rule 16): the
    /// decoded string contents and the line's duration.
    Say {
        text: String,
        dur: f32,
    },
}

/// One parsed statement, with its 1-based physical line number.
#[derive(Debug, Clone, PartialEq)]
enum Stmt {
    Story { line: usize, name: String, duration: f32 },
    Scene { line: usize, id: String },
    At { line: usize, t: f32, member: String, action: Action },
}

/// Format a time/value the way diagnostics quote it (shortest
/// f32 rendering: 0.5 -> "0.5", 6 -> "6").
fn fmt_num(v: f32) -> String {
    format!("{v}")
}

/// Parse a finite f32 token; `None` when unparseable or
/// non-finite (NaN / infinity are diagnostics, never values).
fn parse_num(tok: &str) -> Option<f32> {
    tok.parse::<f32>().ok().filter(|v| v.is_finite())
}

fn parse_facing(tok: &str) -> Option<Facing> {
    match tok {
        "left" => Some(Facing::Left),
        "right" => Some(Facing::Right),
        _ => None,
    }
}

fn facing_name(f: Facing) -> &'static str {
    match f {
        Facing::Left => "left",
        Facing::Right => "right",
    }
}

/// One lexical token: a bare word, or a double-quoted string
/// literal with its escapes already decoded (rule 16). String
/// literals exist for the `say` verb; every other position in
/// the grammar expects words, and [`Tok::text`] lets the word
/// parsers read either kind uniformly.
#[derive(Debug, Clone, PartialEq)]
enum Tok {
    Word(String),
    Str(String),
}

impl Tok {
    /// The token's text: the word itself, or the string's
    /// decoded contents.
    fn text(&self) -> &str {
        match self {
            Tok::Word(w) => w,
            Tok::Str(s) => s,
        }
    }
}

/// Tokenize one physical line. `#` starts a comment UNLESS it
/// appears inside a string literal; whitespace separates words;
/// a `"` starts a string literal that runs to the closing
/// unescaped `"` on the same line, decoding the only two
/// escapes (`\"` and `\\`). Returns `None` — after pushing a
/// diagnostic — when the line's string is unterminated or uses
/// an unsupported escape (the line is then dropped, like every
/// malformed line).
fn tokenize_line(raw: &str, line: usize, errors: &mut Vec<String>) -> Option<Vec<Tok>> {
    let chars: Vec<char> = raw.chars().collect();
    let mut toks: Vec<Tok> = Vec::new();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        if c.is_whitespace() {
            i += 1;
            continue;
        }
        if c == '#' {
            break; // comment to end of line
        }
        if c == '"' {
            i += 1;
            let mut s = String::new();
            let mut closed = false;
            while i < chars.len() {
                match chars[i] {
                    '"' => {
                        closed = true;
                        i += 1;
                        break;
                    }
                    '\\' => {
                        if i + 1 >= chars.len() {
                            break; // trailing backslash: unterminated
                        }
                        match chars[i + 1] {
                            '"' => s.push('"'),
                            '\\' => s.push('\\'),
                            other => {
                                errors.push(format!(
                                    "line {line}: unsupported escape '\\{other}' in string literal (only \\\" and \\\\ are allowed)"
                                ));
                                return None;
                            }
                        }
                        i += 2;
                    }
                    ch => {
                        s.push(ch);
                        i += 1;
                    }
                }
            }
            if !closed {
                errors.push(format!(
                    "line {line}: unterminated string literal (a closing '\"' is required on the same line)"
                ));
                return None;
            }
            toks.push(Tok::Str(s));
            continue;
        }
        // A bare word: everything up to whitespace, a comment
        // start, or the opening quote of a string literal.
        let mut w = String::new();
        while i < chars.len() && !chars[i].is_whitespace() && chars[i] != '#' && chars[i] != '"' {
            w.push(chars[i]);
            i += 1;
        }
        toks.push(Tok::Word(w));
    }
    Some(toks)
}

/// Lex + parse one script into statements, collecting a
/// diagnostic for every malformed line (parsing continues past
/// bad lines so one pass reports everything it can).
fn parse_script(script: &str) -> (Vec<Stmt>, Vec<String>) {
    let mut stmts: Vec<Stmt> = Vec::new();
    let mut errors: Vec<String> = Vec::new();

    for (idx, raw_line) in script.lines().enumerate() {
        let line = idx + 1;
        let toks = match tokenize_line(raw_line, line, &mut errors) {
            Some(toks) => toks,
            None => continue, // lexing diagnostic already pushed
        };
        if toks.is_empty() {
            continue;
        }
        match toks[0].text() {
            "story" => {
                if toks.len() != 4 || toks[2].text() != "duration" {
                    errors.push(format!(
                        "line {line}: malformed story header (expected 'story <name> duration <seconds>')"
                    ));
                    continue;
                }
                match parse_num(toks[3].text()) {
                    Some(duration) => stmts.push(Stmt::Story {
                        line,
                        name: toks[1].text().to_string(),
                        duration,
                    }),
                    None => errors.push(format!(
                        "line {line}: invalid duration '{}' (expected a finite number)",
                        toks[3].text()
                    )),
                }
            }
            "scene" => {
                if toks.len() != 2 {
                    errors.push(format!(
                        "line {line}: malformed scene statement (expected 'scene <example-scene-id>')"
                    ));
                    continue;
                }
                stmts.push(Stmt::Scene {
                    line,
                    id: toks[1].text().to_string(),
                });
            }
            "at" => {
                if let Some(stmt) = parse_at(&toks, line, &mut errors) {
                    stmts.push(stmt);
                }
            }
            other => {
                errors.push(format!(
                    "line {line}: unknown statement '{other}' (expected 'story', 'scene', or 'at')"
                ));
            }
        }
    }
    (stmts, errors)
}

/// Parse one `at` statement's tokens. On any malformation a
/// diagnostic is pushed and `None` returned (the statement is
/// dropped; compilation of the rest continues).
fn parse_at(toks: &[Tok], line: usize, errors: &mut Vec<String>) -> Option<Stmt> {
    // toks: ["at", "<t>:" | "<t>", [":"], "<member>", <verb...>]
    let mut i = 1;
    if i >= toks.len() {
        errors.push(format!("line {line}: 'at' statement is missing its time"));
        return None;
    }
    let time_tok = toks[i].text().strip_suffix(':').unwrap_or(toks[i].text());
    let t = match parse_num(time_tok) {
        Some(t) => t,
        None => {
            errors.push(format!(
                "line {line}: invalid time '{}' (expected a finite number followed by ':')",
                toks[i].text()
            ));
            return None;
        }
    };
    i += 1;
    // A stand-alone colon token is also accepted (`at 0 : ...`).
    if i < toks.len() && toks[i].text() == ":" {
        i += 1;
    }
    if i >= toks.len() {
        errors.push(format!("line {line}: 'at' statement is missing its member id"));
        return None;
    }
    let member = toks[i].text().to_string();
    i += 1;
    if i >= toks.len() {
        errors.push(format!(
            "line {line}: 'at' statement for member '{member}' is missing its verb"
        ));
        return None;
    }
    let verb = toks[i].text();
    let rest = &toks[i + 1..];
    let action = match verb {
        "pose" => parse_pose(rest, line, &member, errors)?,
        "hold" => {
            if rest.len() != 1 {
                errors.push(format!(
                    "line {line}: malformed 'hold' for member '{member}' (expected 'hold <dur>')"
                ));
                return None;
            }
            match parse_num(rest[0].text()) {
                Some(dur) => Action::Hold { dur },
                None => {
                    errors.push(format!(
                        "line {line}: invalid hold duration '{}' (expected a finite number)",
                        rest[0].text()
                    ));
                    return None;
                }
            }
        }
        "say" => parse_say(rest, line, &member, errors)?,
        "place" => parse_place(rest, line, &member, errors)?,
        "move" => parse_move(rest, line, &member, errors)?,
        "walk" => parse_walk(rest, line, &member, errors)?,
        "face" => {
            if rest.len() != 1 {
                errors.push(format!(
                    "line {line}: malformed 'face' for member '{member}' (expected 'face left|right')"
                ));
                return None;
            }
            match parse_facing(rest[0].text()) {
                Some(facing) => Action::Face { facing },
                None => {
                    errors.push(format!(
                        "line {line}: invalid facing '{}' (expected 'left' or 'right')",
                        rest[0].text()
                    ));
                    return None;
                }
            }
        }
        "scale" => {
            if rest.len() != 1 {
                errors.push(format!(
                    "line {line}: malformed 'scale' for member '{member}' (expected 'scale <s>')"
                ));
                return None;
            }
            match parse_num(rest[0].text()) {
                Some(scale) => Action::Scale { scale },
                None => {
                    errors.push(format!(
                        "line {line}: invalid scale '{}' (expected a finite number)",
                        rest[0].text()
                    ));
                    return None;
                }
            }
        }
        other => {
            errors.push(format!(
                "line {line}: unknown verb '{other}' for member '{member}' (expected pose, hold, place, move, walk, face, scale, or say)"
            ));
            return None;
        }
    };
    Some(Stmt::At {
        line,
        t,
        member,
        action,
    })
}

/// `pose <pose-id> [in <dur>] [smooth] [facing <dir>]` —
/// suffixes in any order, each at most once.
fn parse_pose(
    rest: &[Tok],
    line: usize,
    member: &str,
    errors: &mut Vec<String>,
) -> Option<Action> {
    if rest.is_empty() {
        errors.push(format!(
            "line {line}: 'pose' for member '{member}' is missing its pose id"
        ));
        return None;
    }
    let pose_id = rest[0].text().to_string();
    let mut in_dur: Option<f32> = None;
    let mut smooth = false;
    let mut facing: Option<Facing> = None;
    let mut j = 1;
    while j < rest.len() {
        match rest[j].text() {
            "in" => {
                if in_dur.is_some() {
                    errors.push(format!(
                        "line {line}: duplicate 'in' in 'pose' for member '{member}'"
                    ));
                    return None;
                }
                if j + 1 >= rest.len() {
                    errors.push(format!(
                        "line {line}: 'in' in 'pose' for member '{member}' is missing its duration"
                    ));
                    return None;
                }
                match parse_num(rest[j + 1].text()) {
                    Some(d) => in_dur = Some(d),
                    None => {
                        errors.push(format!(
                            "line {line}: invalid 'in' duration '{}' (expected a finite number)",
                            rest[j + 1].text()
                        ));
                        return None;
                    }
                }
                j += 2;
            }
            "smooth" => {
                if smooth {
                    errors.push(format!(
                        "line {line}: duplicate 'smooth' in 'pose' for member '{member}'"
                    ));
                    return None;
                }
                smooth = true;
                j += 1;
            }
            "facing" => {
                if facing.is_some() {
                    errors.push(format!(
                        "line {line}: duplicate 'facing' in 'pose' for member '{member}'"
                    ));
                    return None;
                }
                if j + 1 >= rest.len() {
                    errors.push(format!(
                        "line {line}: 'facing' in 'pose' for member '{member}' is missing its direction"
                    ));
                    return None;
                }
                match parse_facing(rest[j + 1].text()) {
                    Some(f) => facing = Some(f),
                    None => {
                        errors.push(format!(
                            "line {line}: invalid facing '{}' (expected 'left' or 'right')",
                            rest[j + 1].text()
                        ));
                        return None;
                    }
                }
                j += 2;
            }
            other => {
                errors.push(format!(
                    "line {line}: unexpected token '{other}' in 'pose' for member '{member}' (expected 'in <dur>', 'smooth', or 'facing <dir>')"
                ));
                return None;
            }
        }
    }
    Some(Action::Pose {
        pose_id,
        in_dur,
        smooth,
        facing,
    })
}

/// `say "<text>" for <dur>` (rule 16): the text must be a
/// quoted string token (the lexer has already decoded its
/// escapes and rejected unterminated strings), followed by
/// the literal `for` and a finite duration. The empty-text,
/// duration, bounds, and overlap checks are semantic and live
/// in the compilation phase.
fn parse_say(
    rest: &[Tok],
    line: usize,
    member: &str,
    errors: &mut Vec<String>,
) -> Option<Action> {
    if rest.is_empty() {
        errors.push(format!(
            "line {line}: 'say' for member '{member}' is missing its quoted text (expected 'say \"<text>\" for <dur>')"
        ));
        return None;
    }
    let text = match &rest[0] {
        Tok::Str(s) => s.clone(),
        Tok::Word(w) => {
            errors.push(format!(
                "line {line}: 'say' text for member '{member}' must be a double-quoted string (got '{w}')"
            ));
            return None;
        }
    };
    if rest.len() != 3 || rest[1].text() != "for" {
        errors.push(format!(
            "line {line}: malformed 'say' for member '{member}' (expected 'say \"<text>\" for <dur>')"
        ));
        return None;
    }
    match parse_num(rest[2].text()) {
        Some(dur) => Some(Action::Say { text, dur }),
        None => {
            errors.push(format!(
                "line {line}: invalid say duration '{}' (expected a finite number)",
                rest[2].text()
            ));
            None
        }
    }
}

/// `place <x> [facing <dir>]`.
fn parse_place(
    rest: &[Tok],
    line: usize,
    member: &str,
    errors: &mut Vec<String>,
) -> Option<Action> {
    if rest.is_empty() {
        errors.push(format!(
            "line {line}: 'place' for member '{member}' is missing its x"
        ));
        return None;
    }
    let x = match parse_num(rest[0].text()) {
        Some(x) => x,
        None => {
            errors.push(format!(
                "line {line}: invalid place x '{}' (expected a finite number)",
                rest[0].text()
            ));
            return None;
        }
    };
    let mut facing: Option<Facing> = None;
    if rest.len() > 1 {
        if rest.len() == 3 && rest[1].text() == "facing" {
            match parse_facing(rest[2].text()) {
                Some(f) => facing = Some(f),
                None => {
                    errors.push(format!(
                        "line {line}: invalid facing '{}' (expected 'left' or 'right')",
                        rest[2].text()
                    ));
                    return None;
                }
            }
        } else {
            errors.push(format!(
                "line {line}: malformed 'place' for member '{member}' (expected 'place <x> [facing <dir>]')"
            ));
            return None;
        }
    }
    Some(Action::Place { x, facing })
}

/// Shared tail of `move` / `walk`: `to <x> over <dur>` plus the
/// verb-specific tail, parsed by the callers.
fn parse_to_over(
    rest: &[Tok],
    line: usize,
    member: &str,
    verb: &str,
    errors: &mut Vec<String>,
) -> Option<(f32, f32, usize)> {
    // rest: ["to", "<x>", "over", "<dur>", ...tail]
    if rest.len() < 4 || rest[0].text() != "to" || rest[2].text() != "over" {
        errors.push(format!(
            "line {line}: malformed '{verb}' for member '{member}' (expected '{verb} to <x> over <dur> ...')"
        ));
        return None;
    }
    let to_x = match parse_num(rest[1].text()) {
        Some(v) => v,
        None => {
            errors.push(format!(
                "line {line}: invalid {verb} target x '{}' (expected a finite number)",
                rest[1].text()
            ));
            return None;
        }
    };
    let dur = match parse_num(rest[3].text()) {
        Some(v) => v,
        None => {
            errors.push(format!(
                "line {line}: invalid {verb} duration '{}' (expected a finite number)",
                rest[3].text()
            ));
            return None;
        }
    };
    Some((to_x, dur, 4))
}

/// `move to <x> over <dur> [smooth]`.
fn parse_move(
    rest: &[Tok],
    line: usize,
    member: &str,
    errors: &mut Vec<String>,
) -> Option<Action> {
    let (to_x, dur, used) = parse_to_over(rest, line, member, "move", errors)?;
    let tail = &rest[used..];
    let smooth = match tail {
        [] => false,
        [only] if only.text() == "smooth" => true,
        _ => {
            errors.push(format!(
                "line {line}: malformed 'move' for member '{member}' (only an optional 'smooth' may follow the duration)"
            ));
            return None;
        }
    };
    Some(Action::Move { to_x, dur, smooth })
}

/// `walk to <x> over <dur> cycles <n> [facing <dir>]`.
fn parse_walk(
    rest: &[Tok],
    line: usize,
    member: &str,
    errors: &mut Vec<String>,
) -> Option<Action> {
    let (to_x, dur, used) = parse_to_over(rest, line, member, "walk", errors)?;
    let tail = &rest[used..];
    if tail.len() < 2 || tail[0].text() != "cycles" {
        errors.push(format!(
            "line {line}: malformed 'walk' for member '{member}' (expected 'walk to <x> over <dur> cycles <n> [facing <dir>]')"
        ));
        return None;
    }
    let cycles = match parse_num(tail[1].text()) {
        Some(cycles) => cycles,
        None => {
            errors.push(format!(
                "line {line}: invalid walk cycles '{}' (expected a finite number)",
                tail[1].text()
            ));
            return None;
        }
    };
    let mut facing: Option<Facing> = None;
    if tail.len() > 2 {
        if tail.len() == 4 && tail[2].text() == "facing" {
            match parse_facing(tail[3].text()) {
                Some(f) => facing = Some(f),
                None => {
                    errors.push(format!(
                        "line {line}: invalid facing '{}' (expected 'left' or 'right')",
                        tail[3].text()
                    ));
                    return None;
                }
            }
        } else {
            errors.push(format!(
                "line {line}: malformed 'walk' for member '{member}' (expected 'walk to <x> over <dur> cycles <n> [facing <dir>]')"
            ));
            return None;
        }
    }
    Some(Action::Walk {
        to_x,
        dur,
        cycles,
        facing,
    })
}

// ---------------------------------------------------------------------------
// Compilation (statements -> StorySpec)
// ---------------------------------------------------------------------------

/// A key under construction, with the line that created it (for
/// merge-conflict diagnostics).
struct KeyBuilder {
    key: Keyframe,
    line: usize,
    /// True when the key's pose was carried by the compiler (a
    /// `place` key's scene pose, rule 5) rather than authored by
    /// a statement — an explicit pose at the same t overrides it
    /// (rule 9).
    implicit_pose: bool,
    /// True when the key was GENERATED by a `move` or `walk`
    /// statement (as opposed to authored directly) — a v0.2
    /// `pose ... in` transition may not start on one (rule 13).
    generated: bool,
}

fn blank_key(t: f32) -> Keyframe {
    Keyframe {
        t: t as f64,
        pose: None,
        x: None,
        scale: None,
        facing: None,
        ease: None,
    }
}

/// Merge `new_key` into the member's key list (rule 9): an
/// equal-t key merges field-by-field; the same field set to a
/// different value is a diagnostic naming both lines.
/// `implicit_pose` marks the incoming key's pose as a
/// compiler-carried default (rule 5) for the merge exception.
fn merge_key(
    keys: &mut Vec<KeyBuilder>,
    new_key: Keyframe,
    line: usize,
    member: &str,
    implicit_pose: bool,
    generated: bool,
    errors: &mut Vec<String>,
) {
    let t = new_key.t;
    let existing = match keys.iter_mut().find(|kb| kb.key.t == t) {
        Some(e) => e,
        None => {
            keys.push(KeyBuilder {
                key: new_key,
                line,
                implicit_pose,
                generated,
            });
            return;
        }
    };
    let first_line = existing.line;
    let existing_implicit_pose = existing.implicit_pose;
    let ek = &mut existing.key;
    let mut conflict = |field: &str, errors: &mut Vec<String>| {
        errors.push(format!(
            "line {line}: conflicting {field} for member '{member}' at t={} (already set on line {first_line})",
            fmt_num(t as f32)
        ));
    };
    // The merged key's carried-pose flag after this merge, when
    // the pose branch changes it (applied once `ek` is done).
    let mut implicit_pose_update: Option<bool> = None;
    if let Some(pose) = &new_key.pose {
        match &ek.pose {
            Some(ep) if ep != pose => {
                // Rule 9 exception: a compiler-carried pose yields
                // to an explicit pose statement at the same t, in
                // either order; two carried poses keep the later.
                if existing_implicit_pose && !implicit_pose {
                    ek.pose = new_key.pose.clone();
                    implicit_pose_update = Some(false);
                } else if implicit_pose && !existing_implicit_pose {
                    // The authored pose already there wins.
                } else if existing_implicit_pose && implicit_pose {
                    ek.pose = new_key.pose.clone();
                } else {
                    conflict("pose", errors)
                }
            }
            Some(_) => {
                // Same value: an explicit restatement authors it.
                if !implicit_pose {
                    implicit_pose_update = Some(false);
                }
            }
            None => {
                ek.pose = new_key.pose.clone();
                implicit_pose_update = Some(implicit_pose);
            }
        }
    }
    if let Some(x) = new_key.x {
        match ek.x {
            Some(ex) if ex != x => conflict("x", errors),
            Some(_) => {}
            None => ek.x = Some(x),
        }
    }
    if let Some(scale) = new_key.scale {
        match ek.scale {
            Some(es) if es != scale => conflict("scale", errors),
            Some(_) => {}
            None => ek.scale = Some(scale),
        }
    }
    if let Some(facing) = new_key.facing {
        match ek.facing {
            Some(ef) if ef != facing => conflict("facing", errors),
            Some(_) => {}
            None => ek.facing = Some(facing),
        }
    }
    if let Some(ease) = new_key.ease {
        match ek.ease {
            Some(ee) if ee != ease => conflict("ease", errors),
            Some(_) => {}
            None => ek.ease = Some(ease),
        }
    }
    if let Some(v) = implicit_pose_update {
        existing.implicit_pose = v;
    }
}

/// The member's scene pose as a key pose field: the pose id when
/// the scene authors a plain id, else `None` (rules 5 + 10).
fn scene_pose_ref(member: &CastMember) -> Option<PoseRefOwned> {
    match &member.pose {
        Some(id @ PoseRefOwned::Id(_)) => Some(id.clone()),
        _ => None,
    }
}

/// Per-member compile-time state (rule 3).
struct MemberWork {
    /// Tracked x: seeded from the scene, updated in file order.
    tracked_x: f32,
    /// Tracked facing: the AUTHORED facing only (scene or
    /// statement); `None` while nothing has authored one.
    tracked_facing: Option<Facing>,
    /// True once a STATEMENT authored a facing (rule 7): only
    /// then do walk keys carry the tracked facing.
    facing_authored: bool,
    /// True once a place/pose/move/walk/face statement authored
    /// state for this member (rule 14's holdable-state
    /// condition; the TS compiler's `stateAuthored`).
    state_authored: bool,
    /// Tracked pose (v0.2, rule 13): the pose in effect before
    /// the next statement — seeded from the member's scene pose,
    /// updated in file order by pose statements (the authored
    /// id), walks (the last generated key's pose), and places
    /// (the scene pose the place key carries).
    tracked_pose: Option<PoseRefOwned>,
    /// True once the member's first key has been created (the
    /// first-created key is x-completed, rule 3).
    first_key_created: bool,
    /// The member's first walk (file order), for the hold key
    /// (rule 10): (fromX, facing used, startT).
    first_walk: Option<(f32, Option<Facing>, f32)>,
    keys: Vec<KeyBuilder>,
}

/// Merge a statement-created key into the member's list,
/// applying the first-key x completion (rule 3) on the very
/// first key created for the member.
fn push_key(
    w: &mut MemberWork,
    mut key: Keyframe,
    line: usize,
    member: &str,
    implicit_pose: bool,
    generated: bool,
    errors: &mut Vec<String>,
) {
    if !w.first_key_created {
        w.first_key_created = true;
        if key.x.is_none() {
            key.x = Some(w.tracked_x as f64);
        }
    }
    merge_key(
        &mut w.keys,
        key,
        line,
        member,
        implicit_pose,
        generated,
        errors,
    );
}

/// Compile a `.story` script to a [`StorySpec`].
///
/// Returns `Err(diagnostics)` — every diagnostic a
/// `line N: message` string — when anything is wrong; no
/// partial story is ever returned. See the module header for
/// the grammar and the compilation rules as implemented.
pub fn compile(script: &str) -> Result<StorySpec, Vec<String>> {
    let (stmts, mut errors) = parse_script(script);

    // --- Headers (rule 1) --------------------------------------
    let mut story_hdr: Option<(usize, String, f32)> = None;
    let mut scene_hdr: Option<(usize, String)> = None;
    for stmt in &stmts {
        match stmt {
            Stmt::Story {
                line,
                name,
                duration,
            } => {
                if story_hdr.is_some() {
                    errors.push(format!(
                        "line {line}: duplicate 'story' header (exactly one is allowed)"
                    ));
                } else {
                    story_hdr = Some((*line, name.clone(), *duration));
                }
            }
            Stmt::Scene { line, id } => {
                if scene_hdr.is_some() {
                    errors.push(format!(
                        "line {line}: duplicate 'scene' statement (exactly one is allowed)"
                    ));
                } else {
                    scene_hdr = Some((*line, id.clone()));
                }
            }
            Stmt::At { .. } => {}
        }
    }

    if stmts.is_empty() {
        errors.push(
            "line 1: empty script (expected 'story <name> duration <seconds>')".to_string(),
        );
        return Err(errors);
    }
    // The story header must be the FIRST statement. The diagnostic
    // is reported on the offending first statement's line (PARITY-DSL
    // section 4 pins it at line 1 for a leading `at` statement).
    let first_line = match &stmts[0] {
        Stmt::Story { line, .. } | Stmt::Scene { line, .. } | Stmt::At { line, .. } => *line,
    };
    match (&stmts[0], &story_hdr) {
        (Stmt::Story { .. }, _) => {}
        (_, Some(_)) => {
            errors.push(format!(
                "line {first_line}: statement appears before the 'story' header (the 'story' header must be the first statement)"
            ));
        }
        (_, None) => {
            errors.push(
                "line 1: missing 'story' header (expected 'story <name> duration <seconds>')"
                    .to_string(),
            );
        }
    }

    let (story_name, duration) = match &story_hdr {
        Some((_, name, duration)) => {
            if *duration <= 0.0 {
                errors.push(format!(
                    "line {}: story duration must be > 0 (got {})",
                    story_hdr.as_ref().map(|h| h.0).unwrap_or(1),
                    fmt_num(*duration)
                ));
            }
            (name.clone(), *duration)
        }
        None => return Err(errors),
    };

    let scene = match &scene_hdr {
        Some((line, id)) => match resolve_example_scene(id) {
            Some(scene) => scene,
            None => {
                errors.push(format!(
                    "line {line}: unknown scene '{id}' (example scenes only; known: {})",
                    example_scene_ids().join(", ")
                ));
                return Err(errors);
            }
        },
        None => {
            errors.push(
                "line 1: missing 'scene' statement (expected 'scene <example-scene-id>')"
                    .to_string(),
            );
            return Err(errors);
        }
    };
    let scene_line = scene_hdr.as_ref().map(|h| h.0).unwrap_or(0);

    // --- Semantic phase (file order, rule 3) -------------------
    let mut work: HashMap<String, MemberWork> = HashMap::new();
    for member in &scene.cast {
        work.insert(
            member.id.clone(),
            MemberWork {
                tracked_x: member.x,
                tracked_facing: member.facing,
                facing_authored: false,
                state_authored: false,
                tracked_pose: member.pose.clone(),
                first_key_created: false,
                first_walk: None,
                keys: Vec::new(),
            },
        );
    }

    // Dialogue lines (rule 16), collected in file order with
    // their statement lines (for the overlap diagnostic, which
    // names both lines); sorted canonically at finalisation.
    let mut dialogue: Vec<(usize, DialogueLine)> = Vec::new();

    for stmt in &stmts {
        let (line, t, member_id, action) = match stmt {
            Stmt::At {
                line,
                t,
                member,
                action,
            } => (*line, *t, member.clone(), action.clone()),
            _ => continue,
        };
        if line < scene_line {
            errors.push(format!(
                "line {line}: 'at' statement appears before the 'scene' declaration"
            ));
            continue;
        }
        let member = match scene.cast.iter().find(|m| m.id == member_id) {
            Some(m) => m.clone(),
            None => {
                let known: Vec<&str> = scene.cast.iter().map(|m| m.id.as_str()).collect();
                errors.push(format!(
                    "line {line}: unknown member '{member_id}' (not a cast member of scene '{}'; cast: {})",
                    scene.name,
                    known.join(", ")
                ));
                continue;
            }
        };
        if t < 0.0 || t > duration {
            errors.push(format!(
                "line {line}: time {} is outside the story duration [0, {}]",
                fmt_num(t),
                fmt_num(duration)
            ));
            continue;
        }
        let w = work.get_mut(&member_id).expect("work seeded for every cast member");

        match action {
            Action::Pose {
                pose_id,
                in_dur,
                smooth,
                facing,
            } => {
                if resolve_pose(&pose_id).is_none() {
                    errors.push(format!(
                        "line {line}: unknown pose id '{pose_id}' for member '{member_id}'"
                    ));
                    continue;
                }
                w.state_authored = true; // rule 14
                // Rule 13 (v0.2): with `in <dur>` the member
                // ARRIVES at the pose at t; the transition starts
                // at t − dur on a key carrying the tracked pose.
                if let Some(dur) = in_dur {
                    if dur <= 0.0 {
                        errors.push(format!(
                            "line {line}: pose 'in' duration must be > 0 (got {})",
                            fmt_num(dur)
                        ));
                        continue;
                    }
                    let start = t - dur;
                    if start < 0.0 {
                        errors.push(format!(
                            "line {line}: pose transition for member '{member_id}' starts at {} which is before 0 (t={} minus 'in' duration {})",
                            fmt_num(start),
                            fmt_num(t),
                            fmt_num(dur)
                        ));
                        continue;
                    }
                    // The start key merges BESPOKE into an
                    // existing key at t − dur (mirrors the TS
                    // compiler's insertTransitionStartKey): a
                    // GENERATED key there is a collision; a
                    // different AUTHORED pose is a conflict; a
                    // carried (implicit) pose YIELDS to the
                    // tracked pose (the rule 9 default doctrine —
                    // a carried pose is not an authored set;
                    // INTEGRATION-DSL-V02 ruling on SPEC-DSL-V02
                    // section 1). A given ease OVERWRITES the
                    // existing key's ease; no ease given leaves
                    // it alone. Any error drops the whole
                    // statement (no arrival key, no tracked-state
                    // change) — hence `continue`, exactly as the
                    // bad-duration and negative-start paths above.
                    let tracked = w.tracked_pose.clone();
                    let mut blocked = false;
                    match w.keys.iter_mut().find(|kb| kb.key.t == start as f64) {
                        Some(existing) if existing.generated => {
                            errors.push(format!(
                                "line {line}: pose transition for member '{member_id}' starts at {} which collides with a generated key (from the statement on line {}); generated keys are not rewritten",
                                fmt_num(start),
                                existing.line
                            ));
                            blocked = true;
                        }
                        Some(existing) => {
                            if let Some(tp) = &tracked {
                                match &existing.key.pose {
                                    None => {
                                        existing.key.pose = Some(tp.clone());
                                    }
                                    Some(ep) if ep != tp => {
                                        if existing.implicit_pose {
                                            existing.key.pose = Some(tp.clone());
                                            existing.implicit_pose = false;
                                        } else {
                                            errors.push(format!(
                                                "line {line}: conflicting pose for member '{member_id}' at t={} (already set on line {})",
                                                fmt_num(start),
                                                existing.line
                                            ));
                                            blocked = true;
                                        }
                                    }
                                    _ => {}
                                }
                            }
                            if !blocked && smooth {
                                existing.key.ease = Some(Ease::Smooth);
                            }
                        }
                        None => {
                            let mut start_key = blank_key(start);
                            start_key.pose = tracked.clone();
                            if smooth {
                                start_key.ease = Some(Ease::Smooth);
                            }
                            push_key(
                                w,
                                start_key,
                                line,
                                &member_id,
                                false,
                                false,
                                &mut errors,
                            );
                        }
                    }
                    if blocked {
                        continue;
                    }
                }
                let mut key = blank_key(t);
                key.pose = Some(PoseRefOwned::Id(pose_id.clone()));
                // Rule 4 (fixture wins): the ease sits on the
                // key this statement creates. (With `in`, rule 13
                // puts the ease on the transition's start key
                // instead — the arrival key carries none.)
                if smooth && in_dur.is_none() {
                    key.ease = Some(Ease::Smooth);
                }
                if let Some(f) = facing {
                    key.facing = Some(f);
                    w.tracked_facing = Some(f);
                    w.facing_authored = true;
                }
                push_key(w, key, line, &member_id, false, false, &mut errors);
                w.tracked_pose = Some(PoseRefOwned::Id(pose_id));
            }
            Action::Hold { dur } => {
                // Rule 14 (v0.2): one key at t + dur carrying
                // ONLY the tracked pose. "Nothing to hold" is the
                // authored-state reading pinned by the v0.2
                // fixture: a prior place/pose/move/walk/face
                // statement must have authored state, and a pose
                // must be tracked to repeat.
                if dur <= 0.0 {
                    errors.push(format!(
                        "line {line}: hold duration must be > 0 (got {})",
                        fmt_num(dur)
                    ));
                    continue;
                }
                if !w.state_authored || w.tracked_pose.is_none() {
                    errors.push(format!(
                        "line {line}: 'hold' for member '{member_id}' has nothing to hold (no earlier statement has set its state)"
                    ));
                    continue;
                }
                if t + dur > duration {
                    errors.push(format!(
                        "line {line}: hold ending at {} exceeds the story duration {}",
                        fmt_num(t + dur),
                        fmt_num(duration)
                    ));
                    continue;
                }
                let mut key = blank_key(t + dur);
                key.pose = w.tracked_pose.clone();
                push_key(w, key, line, &member_id, false, false, &mut errors);
            }
            Action::Place { x, facing } => {
                w.state_authored = true; // rule 14
                let mut key = blank_key(t);
                // Rule 5 pin: a place key carries the member's
                // scene pose when it is a plain id — as a DEFAULT
                // (implicit), never an authored set.
                let carried_pose = scene_pose_ref(&member);
                let implicit_pose = carried_pose.is_some();
                key.pose = carried_pose;
                key.x = Some(x as f64);
                if let Some(f) = facing {
                    key.facing = Some(f);
                    w.tracked_facing = Some(f);
                    w.facing_authored = true;
                }
                w.tracked_x = x;
                // The place key carries the scene pose, so the
                // tracked pose (rule 13) is the scene pose again.
                w.tracked_pose = member.pose.clone();
                push_key(
                    w,
                    key,
                    line,
                    &member_id,
                    implicit_pose,
                    false,
                    &mut errors,
                );
            }
            Action::Move { to_x, dur, smooth } => {
                if !check_span(line, t, dur, duration, "move", &mut errors) {
                    continue;
                }
                w.state_authored = true; // rule 14
                let mut start = blank_key(t);
                start.x = Some(w.tracked_x as f64);
                if smooth {
                    start.ease = Some(Ease::Smooth);
                }
                push_key(w, start, line, &member_id, false, true, &mut errors);
                let mut end = blank_key(t + dur);
                end.x = Some(to_x as f64);
                push_key(w, end, line, &member_id, false, true, &mut errors);
                w.tracked_x = to_x;
            }
            Action::Walk {
                to_x,
                dur,
                cycles,
                facing,
            } => {
                if cycles < 1.0 || cycles.fract() != 0.0 {
                    errors.push(format!(
                        "line {line}: walk cycles must be a positive whole number (got {})",
                        fmt_num(cycles)
                    ));
                    continue;
                }
                if !check_span(line, t, dur, duration, "walk", &mut errors) {
                    continue;
                }
                w.state_authored = true; // rule 14
                // Rule 15 (v0.2): walk auto-facing,
                // OPPOSITION-ONLY (see the rule 15 header). The
                // explicit suffix wins and is authored; else the
                // member turns to the travel direction only when
                // travel OPPOSES the tracked facing (the
                // moonwalk trap); else rule 7 exactly (the
                // tracked facing only when a statement authored
                // one). Mirrors the TS compiler's R10.
                let from_x = w.tracked_x;
                let travel = if to_x > from_x {
                    Some(Facing::Right)
                } else if to_x < from_x {
                    Some(Facing::Left)
                } else {
                    None
                };
                // The tracked facing as a plain direction: a
                // member with no scene facing defaults to right
                // (the TS compiler's trackedFacing seeding).
                let effective_tracked = w.tracked_facing.unwrap_or(Facing::Right);
                let facing_used = match facing {
                    Some(f) => {
                        w.tracked_facing = Some(f);
                        w.facing_authored = true;
                        Some(f)
                    }
                    None => match travel {
                        Some(dir) if dir != effective_tracked => {
                            w.tracked_facing = Some(dir);
                            w.facing_authored = true;
                            Some(dir)
                        }
                        _ => {
                            if w.facing_authored {
                                w.tracked_facing
                            } else {
                                None
                            }
                        }
                    },
                };
                if w.first_walk.is_none() {
                    w.first_walk = Some((from_x, facing_used, t));
                }
                let track = generate_walk_keys(
                    &member_id,
                    WalkKeyParams {
                        from_x,
                        to_x,
                        start_t: t,
                        duration: dur,
                        cycles,
                        facing: facing_used,
                    },
                );
                // The tracked pose after a walk is the pose of
                // its last generated key (rule 13).
                let last_pose = track.keys.last().and_then(|k| k.pose.clone());
                for key in track.keys {
                    push_key(w, key, line, &member_id, false, true, &mut errors);
                }
                if last_pose.is_some() {
                    w.tracked_pose = last_pose;
                }
                w.tracked_x = to_x;
            }
            Action::Face { facing } => {
                w.state_authored = true; // rule 14
                let mut key = blank_key(t);
                key.facing = Some(facing);
                w.tracked_facing = Some(facing);
                w.facing_authored = true;
                push_key(w, key, line, &member_id, false, false, &mut errors);
            }
            Action::Scale { scale } => {
                if !(0.3..=3.0).contains(&scale) {
                    errors.push(format!(
                        "line {line}: scale {} for member '{member_id}' is outside the authored range 0.3..=3",
                        fmt_num(scale)
                    ));
                    continue;
                }
                let mut key = blank_key(t);
                key.scale = Some(scale);
                push_key(w, key, line, &member_id, false, false, &mut errors);
            }
            Action::Say { text, dur } => {
                // Rule 16 (DIALOGUE batch): append a dialogue
                // line to the story-level list. Dialogue touches
                // NO member state — no keys, no tracked x /
                // facing / pose, not even rule 14's
                // authored-state flag — so `w` is deliberately
                // unused in this arm.
                if text.trim().is_empty() {
                    errors.push(format!(
                        "line {line}: 'say' text for member '{member_id}' is empty (the quoted text must be non-empty)"
                    ));
                    continue;
                }
                if dur <= 0.0 {
                    errors.push(format!(
                        "line {line}: say duration must be > 0 (got {})",
                        fmt_num(dur)
                    ));
                    continue;
                }
                if t + dur > duration {
                    errors.push(format!(
                        "line {line}: say for member '{member_id}' ending at {} exceeds the story duration {}",
                        fmt_num(t + dur),
                        fmt_num(duration)
                    ));
                    continue;
                }
                // Same-member overlap, on half-open intervals
                // [start, start + duration): lines that merely
                // touch at an endpoint do NOT overlap (a line is
                // active for start <= t < start + duration).
                // The diagnostic names BOTH lines. The comparison
                // runs in f64, the DialogueLine fields' type (the
                // statement's own t/dur are f32 and convert up —
                // the same values the pushed line stores).
                let new_start = t as f64;
                let new_end = new_start + dur as f64;
                let mut overlapped = false;
                for (other_line, other) in &dialogue {
                    if other.member_id == member_id
                        && new_start < other.start + other.duration
                        && other.start < new_end
                    {
                        errors.push(format!(
                            "line {line}: say for member '{member_id}' at t={} overlaps the say for the same member on line {other_line} (t={} for {}); one member's dialogue lines may not overlap",
                            fmt_num(t),
                            fmt_num(other.start as f32),
                            fmt_num(other.duration as f32)
                        ));
                        overlapped = true;
                        break;
                    }
                }
                if overlapped {
                    continue;
                }
                dialogue.push((
                    line,
                    DialogueLine {
                        member_id: member_id.clone(),
                        text,
                        start: t as f64,
                        duration: dur as f64,
                    },
                ));
            }
        }
    }

    if !errors.is_empty() {
        return Err(errors);
    }

    // --- Finalise tracks (rules 9–11) --------------------------
    let mut tracks: Vec<MemberTrack> = Vec::new();
    for member in &scene.cast {
        let w = work.remove(&member.id).expect("work seeded for every cast member");
        if w.keys.is_empty() {
            continue;
        }
        let mut builders = w.keys;
        builders.sort_by(|a, b| {
            a.key
                .t
                .partial_cmp(&b.key.t)
                .expect("key times are finite (parse-checked)")
        });
        let mut keys: Vec<Keyframe> = builders.into_iter().map(|kb| kb.key).collect();
        // Rule 10: a key at t=0, inserted when none was authored
        // — plain, unless the member's first statement is a walk
        // starting at the track's earliest key (then the hold
        // carries the scene pose id, the walk's fromX, and the
        // walk's facing when one was used). No x seeding here:
        // x completion belongs to the first CREATED key (rule 3).
        if keys[0].t != 0.0 {
            let mut hold = blank_key(0.0);
            if let Some((from_x, walk_facing, start_t)) = w.first_walk {
                if keys[0].t == start_t as f64 {
                    hold.pose = scene_pose_ref(member);
                    hold.x = Some(from_x as f64);
                    hold.facing = walk_facing;
                }
            }
            keys.insert(0, hold);
        }
        tracks.push(MemberTrack {
            member_id: member.id.clone(),
            keys,
        });
    }

    // Rule 16: the canonical dialogue order is (start,
    // memberId), regardless of the order the `say` statements
    // appear in the file. The sort is stable, so lines equal on
    // both keys (impossible for one member — they would
    // overlap — and fully ordered across members) keep file
    // order.
    let mut dialogue: Vec<DialogueLine> = dialogue.into_iter().map(|(_, l)| l).collect();
    dialogue.sort_by(|a, b| {
        a.start
            .partial_cmp(&b.start)
            .expect("dialogue starts are finite (parse-checked)")
            .then_with(|| a.member_id.cmp(&b.member_id))
    });

    Ok(StorySpec {
        name: story_name,
        scene,
        duration,
        tracks,
        dialogue,
    })
}

/// Shared span check for `move` / `walk`: duration positive and
/// the segment end inside the story. Returns false (after
/// pushing exactly one diagnostic) when the span is unusable.
fn check_span(
    line: usize,
    t: f32,
    dur: f32,
    duration: f32,
    verb: &str,
    errors: &mut Vec<String>,
) -> bool {
    if dur <= 0.0 {
        errors.push(format!(
            "line {line}: {verb} duration must be > 0 (got {})",
            fmt_num(dur)
        ));
        return false;
    }
    if t + dur > duration {
        errors.push(format!(
            "line {line}: {verb} ending at {} exceeds the story duration {}",
            fmt_num(t + dur),
            fmt_num(duration)
        ));
        return false;
    }
    true
}

// Re-exported for callers that phrase the facing of a compiled
// key in diagnostics of their own; keeps `facing_name` used by
// the public surface rather than only internally.
#[doc(hidden)]
pub fn facing_label(f: Facing) -> &'static str {
    facing_name(f)
}
