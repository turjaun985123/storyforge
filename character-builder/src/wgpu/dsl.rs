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
//! scene <example-scene-id>            one or more scene blocks,
//! scene new <scene-name>              all before any `at`
//!
//! A custom scene block (v0.3, SPEC-PROPS) is opened by a
//! `scene new <scene-name>` line instead of naming an example
//! scene; its lines all come before the first `at`. Batch 20
//! (SPEC-SCENES) allows SEVERAL scene blocks — each block is
//! one of the two forms — with cuts between them:
//!
//! scene new <scene-name>
//! ground <groundLineY>                required, exactly one
//! sky <#hex>                          default #BFE7FF
//! groundcolor <#hex>                  default #8ED081
//! wall <#hex>                         at most one; makes the scene a room
//! horizon <y>                         default: the ground line
//! sun <x> <y> <r> <#hex>              at most one
//! weather rain|snow [light|heavy]     at most one
//! prop <kind> as <id> at <x> <y> [scale <s>] [front]
//! cast <preset-id> as <member> at <x> [pose <pose-id>] [facing <dir>]
//!
//! at <t>: <member> pose <pose-id> [in <dur>] [smooth] [facing <dir>]
//! at <t>: <member> hold <dur>
//! at <t>: <member> hold <prop-kind>|none [flip]
//! at <t>: <member> place <x> [facing <dir>]
//! at <t>: <member> move to <x> over <dur> [smooth]
//! at <t>: <member> walk to <x> over <dur> cycles <n> [facing <dir>]
//! at <t>: <member> face left|right
//! at <t>: <member> face <expression-id> [blend <dur>]
//! at <t>: <member> face eyes <style> [mouth <style>] [brows <style>] [blend <dur>]
//! at <t>: <member> scale <s>
//! at <t>: <member> say "<text>" for <dur>
//! at <t>: <member> jump for <dur> [height <n>]
//! at <t>: <member> dance for <dur>
//!
//! at <t>: camera set <x> <y> zoom <z>
//! at <t>: camera move to <x> <y> zoom <z> over <dur> [smooth]
//! at <t>: camera reset
//! at <t>: camera follow <member> [zoom <z>] [smooth]
//! at <t>: camera cut to <x> <y> zoom <z>
//!
//! at <t>: cut to <scene-name> [fade <dur>]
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
//! The CAMERA batch (SPEC-CAMERA) adds camera statements —
//! rule 17 below. They are likewise additive: a script with no
//! camera statement compiles with NO camera track (the story's
//! `camera` field stays absent), exactly as before.
//!
//! The PROPS batch (SPEC-PROPS, DSL v0.3 scenes) adds the
//! custom scene block — rule 18 below. It is likewise
//! additive: a script that declares an example scene compiles
//! byte-identically to before, and its scene gains NO `props`
//! field.
//!
//! The EXPRESSIONS batch (SPEC-EXPRESSIONS) adds the two new
//! `face` statement forms — rule 19 below. They are likewise
//! additive: the v0.1 `face left|right` verb is untouched (the
//! parser disambiguates by the token after `face`), and a
//! script with no expression/granular statement compiles
//! byte-identically to before — its keys gain NO `face` field.
//!
//! The POSES+ batch (SPEC-POSES-PLUS) adds the `jump` verb —
//! rule 20 below. It is likewise additive: a script with no
//! `jump` statement compiles byte-identically to before — its
//! keys gain NO `yOff` field.
//!
//! The MULTI-SCENE batch (SPEC-SCENES, Batch 20) allows
//! several scene blocks per story and adds the `cut to`
//! statement — rule 21 below. It is likewise additive for
//! single-scene scripts: one scene block and no `cut`
//! compiles byte-identically to before, and the story's
//! `scenes` field stays absent. (One Batch-20 consequence
//! is NOT invisible to multi-block scripts: the
//! duplicate-scene prohibition is superseded — a repeated
//! scene statement opens another block, and only duplicate
//! scene NAMES are errors. The both-scene-forms prohibition
//! is NOT superseded: the TS compiler's R16 holds it,
//! because the canonical props-golden both-scene-forms case
//! pins mixing as an error and fixtures win over
//! SPEC-SCENES' per-block-form prose.)
//!
//! The CAMERA-FOLLOW batch (SPEC-CAMERA-FOLLOW, Batch 24)
//! adds the `camera follow` action — rule 22 below. It is
//! likewise additive: a script with no `camera follow`
//! compiles byte-identically to before — its camera keys
//! gain NO `follow` field.
//!
//! The WEATHER batch (SPEC-WEATHER, Batch 25) adds the
//! `weather` scene-block line and the `fade` suffix on
//! `cut` — rule 23 below. It is likewise additive: a scene
//! block with no `weather` line builds a scene whose
//! `weather` field stays absent, and a cut with no `fade`
//! stays a hard cut whose `SceneCut.fade` stays absent —
//! pre-Batch-25 scripts compile byte-identically.
//!
//! The HELD batch (SPEC-HELD, Batch 26) adds the second
//! `hold` form — `hold <prop-kind>` / `hold none`, writing
//! the keyframe `hold` field — rule 24 below. It is likewise
//! additive: the parser tells the two `hold` forms apart by
//! the argument's shape (a number is rule 14's duration; any
//! other word is a prop kind or `none`), and a script with no
//! prop-hold statement compiles byte-identically to before —
//! its keys gain NO `hold` field.
//!
//! The INTERIORS batch (SPEC-INTERIORS, Batch 27) adds the
//! `wall` scene-block line — rule 25 below. It is likewise
//! additive: a scene block with no `wall` line builds a
//! horizon background exactly as before, and only a block
//! carrying BOTH `wall` and `sun` gains a new diagnostic
//! (a room has no sun).
//!
//! The TRANSITIONS batch (SPEC-TRANSITIONS, Batch 30) adds
//! the `blend <dur>` suffix on the two full-face statement
//! forms, the `dance for <dur>` verb, and the
//! `camera cut to ...` action — rule 26 below. It is
//! likewise additive: a script with no blend, dance, or
//! camera-cut statement compiles byte-identically to
//! before — its face keys gain NO `faceBlend` field and its
//! camera keys NO `cut` field.
//!
//! The REFINEMENTS batch (SPEC-REFINEMENTS, Batch 31) adds
//! the optional intensity token on the `weather` block line
//! and the `flip` suffix on the prop-`hold` form — rule 27
//! below. It is likewise additive: a `weather` line with no
//! intensity token builds a scene whose `weatherIntensity`
//! field stays absent (byte-identical to Batch 25), and a
//! script whose holds carry no NEW information compiles
//! byte-identically to before — the one deliberate widening
//! is that prop-hold keys now always carry `holdFlip`
//! beside `hold` (the field the statements set, rule 27),
//! where Batch 26 wrote `hold` alone.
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
//!     v0.3 (rule 18) alternatively BUILDS the scene from a
//!     scene block. Batch 20 (rule 21) allows several blocks
//!     per story, each block in either form; the FIRST block
//!     is the opening scene.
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
//! 17. CAMERA (Batch 14, SPEC-CAMERA). A camera statement has
//!     NO member: the literal word `camera` sits in the member
//!     position as the statement's SUBJECT, so `camera` is a
//!     RESERVED word — the parser always reads it as the camera
//!     subject, and a cast member named `camera` could never be
//!     addressed (the example scenes have none). Three actions:
//!     `set <x> <y> zoom <z>` authors ONE camera key at t;
//!     `reset` is parse-time sugar for `set 540 960 zoom 1`
//!     (the static full-stage frame — the parser expands it, so
//!     compilation only ever sees set/move, mirroring the TS
//!     parser); `move to <x> <y> zoom <z> over <dur> [smooth]`
//!     authors TWO keys — one at t carrying the camera's
//!     CURRENT state, and the target key at t + dur — with
//!     `smooth` easing the segment starting at the t key. The
//!     current state is TRACKED IN FILE ORDER (like member
//!     tracked x, rule 3), seeded at the static frame
//!     { x: 540, y: 960, zoom: 1 } and updated by every set
//!     (to its frame) and every move (to its target). Keys at
//!     the same t merge under the SAME law as member keys
//!     (rule 9): a field set to the same value merges, a field
//!     set to a DIFFERENT value is a diagnostic naming both
//!     lines (camera keys always carry x, y, and zoom; ease is
//!     the one partial field). Zoom must lie in 0.5..=4 (the
//!     story model's validation range, mirrored here as a
//!     diagnostic, like rule 8's scale range); a move's span
//!     is checked exactly like a member move's (rule 12 via
//!     check_span). The emitted track is sorted by t, and the
//!     story's `camera` field is `Some(keys)` ONLY when at
//!     least one camera key was authored — absent stays absent
//!     (SPEC-CAMERA's round-trip law). No t=0 key is ever
//!     inserted: camera sampling holds the first key's state
//!     before it (SPEC-CAMERA). Camera statements touch no
//!     member state and no dialogue.
//! 18. CUSTOM SCENES (PROPS batch, SPEC-PROPS). `scene new
//!     <name>` opens a scene block instead of naming an example
//!     scene: the lines `ground`, `sky`, `groundcolor`,
//!     `horizon`, `sun`, `weather` (Batch 25, rule 23),
//!     `wall` (Batch 27, rule 25),
//!     `prop`, and `cast` — in any order —
//!     build the [`SceneSpec`] directly, and every one of them
//!     must precede the first `at` (a block line after an `at`,
//!     or before the `scene new` line, is a diagnostic). Block
//!     lines that appear under an EXAMPLE scene (no `scene
//!     new` opens a block for them) are diagnosed one by one,
//!     as they always were. A story uses EITHER form, never
//!     both — the two header forms together earn one
//!     diagnostic on the `scene new` line (the props
//!     fixture's both-scene-forms case), and Batch 20 keeps
//!     that law for multi-block stories too (rule 21): all
//!     blocks share the first block's form family. The stage
//!     is always 1080x1920 in v0.3. `ground <y>` is REQUIRED
//!     (missing = a diagnostic on the `scene new` line) and
//!     sets `ground_line_y`; the background is a horizon
//!     background built from `sky` (default #BFE7FF) — or,
//!     when the block carries a `wall` line, a room (rule
//!     25) —
//!     `groundcolor` (default #8ED081), `horizon` (default:
//!     the ground line), and at most one `sun` — each of
//!     ground/sky/groundcolor/horizon/sun may appear at most
//!     once (duplicates are diagnostics; the first wins).
//!     COLOURS: a colour literal is `#` followed by exactly six
//!     hex digits, written where a token starts; the lexer
//!     reads that shape as one word token (authored case
//!     preserved) and any other `#` still starts a comment —
//!     the same law as the TS lexer, so `#BFE7FF` is a colour
//!     while `# hello` and `#12345` are comments. `prop <kind>
//!     as <id> at <x> <y> [scale <s>] [front]` appends a
//!     placement: the kind must be one of the nine registry ids
//!     (tree, house, rock, bush, table, chair, lamp, box,
//!     fence), ids must be unique among props, scale must lie
//!     in 0.25..=4 (the scene model's range, mirrored as a
//!     diagnostic like rule 8's), and the layer is `front` when
//!     the flag is authored, else `back`. `cast <preset-id> as
//!     <member> at <x> [pose <pose-id>] [facing <dir>]` appends
//!     a cast member: the preset must resolve via
//!     `scene::resolve_preset`, the pose via
//!     `scene::resolve_pose`, member ids must be unique, and
//!     `camera` is rejected as a member id (rule 17's reserved
//!     word). The built member's pose is ALWAYS spelled out —
//!     the authored id, or `rest` when none was authored (the
//!     spec's default; the example scenes likewise spell
//!     `rest` out) — while facing stays ABSENT unless authored
//!     (the scene model resolves absent facing to right).
//!     Unknown preset/pose ids are diagnostics, but the
//!     member still joins the cast so its statements do not
//!     cascade. Prop ids and member ids are separate
//!     namespaces. The built scene's `props` field
//!     is `Some(placements)` in authored order, or absent
//!     (`None`) when the block authors no prop — and the whole
//!     semantic phase (tracked state, member lookup, sampling
//!     seeds) then runs against the built scene exactly as it
//!     runs against an example scene.
//! 19. FACE STATEMENTS (EXPRESSIONS batch, SPEC-EXPRESSIONS;
//!     the TS compiler's R14). `face <expression-id>` and
//!     `face eyes <style> [mouth <style>] [brows <style>]`
//!     each write ONE key at t carrying a FULL resolved
//!     FaceSpec (`Keyframe.face`); sampling treats face as a
//!     step track (the story model's law, not the compiler's).
//!     The compiler keeps a TRACKED FACE per member beside
//!     tracked pose/x/facing, seeded LAZILY — on the member's
//!     first face statement — from the scene character's own
//!     head face (the resolved character spec's `head.face`),
//!     so scripts without face statements never touch it and
//!     compile byte-identically. An expression statement
//!     REPLACES the tracked face with the registry's complete
//!     FaceSpec for the id (`crate::expressions` — merged onto
//!     nothing); an unknown id is a diagnostic listing the
//!     known ids. A granular statement merges ONLY the named
//!     aspects' STYLE ids onto the tracked face (openness /
//!     gaze / raise / placement carry); an unknown style is a
//!     diagnostic listing the valid styles for that aspect,
//!     and drops the statement (no key, no tracked change).
//!     The parser guarantees a non-empty aspect subset (an
//!     empty `face` statement is a parse diagnostic); the
//!     semantic phase still guards the seam. The merge law
//!     at a shared t works at ASPECT granularity (the spec's
//!     pin): two face statements at the same t for one member
//!     merge when they touch disjoint aspects — the merged
//!     key's face is the tracked face, which already carries
//!     the earlier statement's aspects — and touching the same
//!     aspect twice is a conflict diagnostic naming the aspect
//!     and both lines. An expression touches ALL aspects, so
//!     it conflicts with any other face statement at its t.
//!     Face keys merge with other verbs' keys at the same t
//!     as a disjoint field, and rule 3's first-key x
//!     completion applies to them exactly as to any key. A
//!     face statement authors state for rule 14, like the
//!     facing verb. On a merge conflict the tracked face
//!     still advances (the TS compiler updates it before
//!     inserting the key); only the key is withheld.
//! 20. JUMP (POSES+ batch, SPEC-POSES-PLUS; the TS compiler's
//!     R15). `jump for <dur> [height <n>]` is sugar over the
//!     story model's `yOff` field: the member leaves the
//!     ground at t, peaks at t + dur/2, and lands at t + dur.
//!     Compilation authors THREE ordinary keys: a launch key
//!     at t carrying `yOff: 0` and `ease: smooth`, an apex key
//!     at t + dur/2 carrying `yOff: -height` and `ease:
//!     smooth` (the arc is symmetric-smooth — the descent
//!     segment starting at the apex eases too), and a landing
//!     key at t + dur carrying `yOff: 0` and NO ease. `height`
//!     is the peak height in stage pixels (positive = up,
//!     against the down-positive stage y), defaulting to 90
//!     when unauthored. The keys are GENERATED (like move /
//!     walk keys, rule 13's protection applies) and merge
//!     under the ordinary rule 9 law — the merge compares the
//!     `yOff` field like any other, so a second jump (or any
//!     yOff-carrying key) at a shared t must agree on the
//!     offset or it is the usual conflict diagnostic. Rule 3's
//!     first-key x completion applies to the launch key
//!     exactly as to any first created key. A jump authors
//!     state for rule 14, like move / walk. The parser
//!     rejects a non-positive duration or height with the
//!     authored value in the message (mirroring the TS
//!     parser's wording verbatim); the span check (rule 12,
//!     via check_span) rejects a jump ending past the story
//!     duration. A jump changes NO tracked state: the tracked
//!     x, facing, pose, and face all stand — the member lands
//!     where it launched. `pose jump` is unrelated: an
//!     ordinary pose statement naming the pose library's
//!     `jump` pose, with no `yOff` — authors pair them
//!     explicitly when they want the tucked silhouette.
//! 21. MULTI-SCENE (Batch 20, SPEC-SCENES; the TS
//!     compiler's R16). A story may declare SEVERAL scene
//!     blocks before the statements — each block is `scene
//!     <example-id>` or a `scene new <name>` block (rule
//!     18) — and cut between them with `at <t>: cut to
//!     <scene-name>`. ALL blocks share ONE form: a script
//!     mixing an example header with a scene block is the
//!     rule 18 both-forms error (one diagnostic on the first
//!     `scene new` line, naming the first example header),
//!     and the custom blocks are then never built — the
//!     semantic phase runs against the example blocks only,
//!     exactly as the pre-Batch-20 compiler ran it against
//!     the example scene. (SPEC-SCENES' prose allows each
//!     block either form; the props-golden both-scene-forms
//!     case pins mixing as an error, and fixtures win.) The
//!     first block is the opening scene and lands in
//!     `StorySpec.scene` exactly as before. Block names must
//!     be UNIQUE (an example block's name is its id; a repeat
//!     is a diagnostic on the reusing block's header line,
//!     listing the names defined so far). Block lines belong
//!     to the block they follow: lines grouped under a
//!     `scene new` header build THAT block's scene; lines
//!     under an example header (or before any header, when
//!     the first block is an example scene) keep the
//!     pre-Batch-20 per-line diagnostic. `cut` in the member
//!     position is a reserved
//!     subject, like `camera` (rule 17): the parser always
//!     reads it as the cut subject, and `cast` rejects it as
//!     a member id. A cut's checks, in order: the generic
//!     time-range check; t == 0 is a diagnostic (the first
//!     block already opens the story — a cut must be at
//!     t > 0); an unknown scene name is a diagnostic listing
//!     the defined scenes; a second cut at the same t is a
//!     conflict diagnostic naming both lines. Cutting to the
//!     currently active scene is legal (a re-cut). Member
//!     statements resolve against the UNION of all blocks'
//!     casts: a member's tracked state (rules 3, 13, 14, 19)
//!     seeds from the FIRST block whose cast contains them,
//!     tracks are emitted in first-appearance order across
//!     blocks, and the unknown-member diagnostic names the
//!     single scene when the story has one block (the
//!     pre-Batch-20 wording) or the union cast when it has
//!     several. The story's `scenes` list is emitted ONLY
//!     when at least one cut was authored: the opening entry
//!     `{ t: 0, scene: <first block> }` (the same scene as
//!     `StorySpec.scene`) followed by one entry per cut,
//!     sorted by t. A story with no cut — however many blocks
//!     it declares — keeps `scenes` absent and compiles
//!     byte-identically to its single-scene reading.
//! 22. CAMERA FOLLOW (Batch 24, SPEC-CAMERA-FOLLOW; the TS
//!     compiler's R17). `camera follow <member> [zoom <z>]
//!     [smooth]` — the parser's suffixes may arrive in either
//!     order, each at most once — authors ONE camera key at t
//!     carrying `follow: <memberId>` (the story model's
//!     `CameraKey.follow`). The key's x / y are NOMINAL ONLY
//!     (the fields stay present for shape stability; sampling
//!     ignores them while follow is active): x is the followed
//!     member's TRACKED x at this statement (file order,
//!     rule 3), and y is the ground-based centre of the scene
//!     ACTIVE at t — the last compiled cut with cut.t <= t,
//!     else the opening scene — as `ground_line_y - 400`,
//!     mirroring the sampling law's target formula. The key
//!     always carries an EXPLICIT zoom: the authored
//!     `zoom <z>` when given, else the tracked camera zoom;
//!     an authored zoom passes rule 17's range check like any
//!     camera zoom. `smooth` writes `Ease::Smooth` onto the
//!     created key (the starting-key ease, as for every camera
//!     verb). An unknown member earns the unknown-member
//!     diagnostic, worded exactly like a member statement's
//!     (the union-cast wording in multi-scene stories). The
//!     tracked camera state gains the follow target beside
//!     x/y/zoom: `set` / `reset` clear it (they write static
//!     keys), a later `follow` replaces it, and a `move`
//!     issued WHILE FOLLOWING writes its start key as a
//!     follow key for the same member (its nominal x/y
//!     refreshed at the move's t, its zoom the tracked zoom)
//!     before writing the static target key and clearing the
//!     follow — under the function-evaluation sampling law
//!     this makes the segment before the move pure follow and
//!     the move's own segment a glide from the live member
//!     position to the target. The merge law (rule 17) covers
//!     `follow` as a partial field beside `ease`: a key
//!     carrying follow merges it into an equal-t key that has
//!     none, the same target merges silently, and two
//!     DIFFERENT targets at one t are a conflict diagnostic
//!     naming both lines; a key WITHOUT follow never clears
//!     an existing key's follow. Follow keys otherwise behave
//!     exactly like camera keys: sorted by t at emission, and
//!     the absent-`camera` law is unchanged.
//! 23. WEATHER + FADE CUTS (Batch 25, SPEC-WEATHER).
//!     WEATHER. `weather rain` / `weather snow` is a
//!     scene-block line (the eighth, beside rule 18's
//!     seven; Batch 31 adds an optional intensity token to
//!     it — rule 27):
//!     it sets the built scene's `weather` field
//!     (`scene::WeatherKind`). At most one per block — a
//!     second is a duplicate diagnostic naming the first
//!     line, and the first wins, exactly like the other
//!     block slots. The parser records the value verbatim;
//!     its existence is compilation law here — an unknown
//!     value is a diagnostic listing the known kinds, like
//!     an unknown prop kind (rule 18). A block with no
//!     `weather` line builds a scene with `weather` ABSENT,
//!     and the example scenes author none (the scene model's
//!     law: only custom scenes carry weather in v1). Which
//!     elements the weather draws at a given instant is the
//!     scene model's pure function
//!     (`scene::weather_elements`), never the compiler's
//!     concern. FADE. `cut to <name> fade <dur>` carries the
//!     duration onto the emitted `SceneCut.fade`; a cut
//!     without the suffix keeps `fade` absent — a hard cut,
//!     byte-identical to before this batch. The duration is
//!     validated as the cut's FINAL acceptance check (after
//!     rule 21's time-range, t == 0, unknown-scene, and
//!     same-t conflict checks, in that order): it must
//!     satisfy 0 < fade <= 4 (SPEC-WEATHER's authoring
//!     contract, which the story model deliberately leaves
//!     to this compiler), else the cut is dropped with a
//!     diagnostic. No span check applies: the fade triangle
//!     is centred on the cut and simply clips at the
//!     story's edges — the overlay alpha is derived view
//!     state (`story::fade_alpha_at`), never compiled data
//!     beyond the duration itself. The opening entry of the
//!     `scenes` list (t = 0) never carries a fade.
//! 24. HELD PROPS (Batch 26, SPEC-HELD). `hold` gains a
//!     second form beside rule 14's duration sugar, told
//!     apart by the parser from the argument's shape: a token
//!     that parses as a finite number is rule 14's duration;
//!     any other single word is a PROP HOLD — `hold <kind>`
//!     or `hold none`. A prop hold authors ONE key at t
//!     carrying the story model's three-state `hold` field
//!     (`Keyframe.hold`, `Option<Option<String>>`): `hold
//!     <kind>` writes `Some(Some(kind))` (serializes as
//!     `"hold": "<kind>"`), `hold none` writes `Some(None)`
//!     (serializes as `"hold": null` — explicitly
//!     empty-handed, distinct from the field's absence,
//!     which means no change). The kind is recorded verbatim
//!     by the parser; its existence is compilation law here
//!     — an id `parse_prop_kind` rejects earns the
//!     unknown-prop-kind diagnostic (the scene block's
//!     wording, rule 18) and drops the statement: no key, no
//!     authored state, exactly like an unknown expression
//!     (rule 19). `none` is the empty-hands word, never a
//!     kind id (no registry kind is named `none`). Sampling
//!     treats hold as a STEP track like facing / face (the
//!     story model's law, not the compiler's): the latest
//!     hold key at or before t wins, and a member with no
//!     hold key yet holds nothing. The merge law is the
//!     ordinary rule 9 field law via [`merge_key`]: the
//!     three-state value compares WHOLE, so restating the
//!     same hold at one t merges silently, while two
//!     different holds at one t — different kinds, or a kind
//!     against `none` — are the usual conflict diagnostic
//!     naming the `hold` field and both lines. A prop hold
//!     merges with other verbs' keys at the same t as a
//!     disjoint field, and rule 3's first-key x completion
//!     applies to it exactly as to any key. A prop hold
//!     authors state for rule 14, like the face verbs (a
//!     member who has picked something up HAS state a later
//!     `hold <dur>` may repeat). It changes NO other tracked
//!     state: tracked x / facing / pose / face all stand. A
//!     "give" is two statements at the same t — the giver's
//!     `hold none` and the receiver's `hold <kind>` — on two
//!     different members' tracks, so they never conflict.
//!     (Batch 31 adds the `flip` suffix and the companion
//!     `holdFlip` field to this form — rule 27.)
//! 25. ROOMS (INTERIORS batch, SPEC-INTERIORS). `wall
//!     <#hex>` is a scene-block line (the ninth, beside rule
//!     18's seven, rule 23's `weather`, and this one): at
//!     most one per block — a second is a duplicate
//!     diagnostic naming the first line, and the first wins,
//!     exactly like the other block slots (it parses through
//!     the same one-colour path as `sky` / `groundcolor`).
//!     A block WITH a `wall` line builds a ROOM background
//!     (`scene::BackgroundSpec::Room`): `wall` is the
//!     authored colour, `floor` is the block's `groundcolor`
//!     (default #C89B6D when no `groundcolor` line was
//!     authored — NOT the horizon ground default #8ED081),
//!     and `horizon_y` is the block's `horizon` (default:
//!     the ground line), exactly as for horizon. A `sky`
//!     line in a room block is simply unused (the room
//!     variant has no sky field). A block with BOTH `wall`
//!     and `sun` is an error — a room NEVER has a sun (the
//!     Room variant carries no sun field, so the combination
//!     cannot be built): the diagnostic is the TS compiler's
//!     `dsl.sunIndoors`, reported on the `scene new` line
//!     with the TS message verbatim, like rule 23's
//!     unknown-weather completion pin.
//!     The built scene is still returned best-effort (as a
//!     room, the sun dropped) so further diagnostics can
//!     collect — the compile withholds the story on any
//!     diagnostic, as always. A block with NO `wall` line
//!     builds the rule-18 horizon background byte-identically
//!     to before this batch.
//! 26. TRANSITIONS (Batch 30, SPEC-TRANSITIONS; the TS
//!     compiler's R21–R23). FACE BLEND. The two full-face
//!     statement forms (rule 19) gain an optional trailing
//!     `blend <dur>`: `face <expression-id> blend <dur>` and
//!     `face eyes <style> [...] blend <dur>` write the face
//!     key exactly as rule 19 does, plus `faceBlend: <dur>`
//!     on the SAME key (`Keyframe.face_blend` — a plain
//!     number field beside `face`, not part of the FaceSpec).
//!     The blend is a SAMPLING law (SPEC-TRANSITIONS section
//!     1: inside [t, t + dur) the sampled face lerps its
//!     numeric fields from the previously resolved face to
//!     this key's face, style ids switching at u = 0.5); the
//!     compiler only stores it. Merge law (in
//!     [`push_face_key`]): faceBlend rides WITH the face — a
//!     face statement carrying a blend sets it on the merged
//!     key; one without leaves an existing blend standing;
//!     two DIFFERENT blends at one t (on aspect-disjoint
//!     face statements) are a conflict diagnostic naming
//!     both lines, exactly like a field conflict — the
//!     aspect law governs the face itself, unchanged. The
//!     v0.1 `face left|right` form takes NO blend (the
//!     parser has no blend slot on it; facing never blends).
//!     A non-positive blend is diagnosed by the PARSER with
//!     the authored value (mirroring the TS parser's message
//!     verbatim, like jump's duration) and re-checked here
//!     (the TS compiler's `dsl.badFaceBlend` wording); an
//!     errored statement writes NO key and changes no
//!     tracked face — the jump treatment (rule 20). A blend
//!     statement authors state for rule 14, exactly as its
//!     underlying face statement does. DANCE. `dance for
//!     <dur>` is sugar writing ORDINARY pose keys (never
//!     marked generated, so a rule 13 transition may land on
//!     them and the plain rule 9 merge law governs them):
//!     dance-a at t, then alternating dance-b / dance-a
//!     every 1.0s while the key time is < t + dur (`dance
//!     for 3.5` at t=2 writes keys at 2, 3, 4, 5; `dance
//!     for 5` at t=2 writes 2..6). The tracked pose ends as
//!     the LAST written pose. A non-positive duration is
//!     diagnosed by the parser (TS-verbatim, like jump) and
//!     re-checked here (the TS compiler's `dsl.badDance`
//!     wording); an errored dance writes NO keys. There is
//!     NO span check — the keys the loop produces are the
//!     keys compiled, exactly as in the TS compiler. A
//!     dance authors state for rule 14; it touches no
//!     tracked x / facing / face. CAMERA CUT. `camera cut
//!     to <x> <y> zoom <z>` writes ONE camera key at t
//!     carrying { x, y, zoom, cut: true } and retargets the
//!     tracked camera state to the target (clearing any
//!     follow, like `set`). The cut is a SAMPLING law
//!     (SPEC-TRANSITIONS section 3): the segment ENDING at
//!     a cut key holds the starting key's resolved
//!     centre/zoom instead of gliding, and the cut key's
//!     state applies at its t (see CAMERA CUT in the story
//!     module's header). `cut` is a partial field under the
//!     rule 17 merge law (in [`merge_camera_key`]): a cut
//!     key landing on an existing key at the same t merges
//!     it in as a disjoint field, an identical cut agrees
//!     silently, and a key WITHOUT cut never clears an
//!     existing one. A `move` issued after a cut behaves
//!     exactly as after a `set` (its start key carries the
//!     tracked — cut target — state, no cut flag: the flag
//!     belongs to the key the `cut` statement created). Cut
//!     takes explicit x/y/zoom only — there is no follow
//!     form. The zoom passes rule 17's range check like
//!     every camera verb in this compiler. LEADING-CUT
//!     SEED (Batch 30 coordinator ruling, recorded in
//!     INTEGRATION-TRANSITIONS.md; the TS compiler's R23
//!     carries the same paragraph): when a `cut` is the
//!     FIRST camera statement of the script (no camera key
//!     written yet) and its t > 0, the compiler first
//!     writes the tracked static seed key { t: 0, x: 540,
//!     y: 960, zoom: 1 } — the tracked state materialised
//!     as a key, exactly as `move` materialises its start
//!     key — so the sampler's before-first law cannot hold
//!     the cut's state backwards over [0, t). A cut at
//!     t = 0 needs no seed, and a cut after any earlier
//!     camera key holds that key's state per the segment
//!     law.
//! 27. REFINEMENTS (Batch 31, SPEC-REFINEMENTS). WEATHER
//!     INTENSITY. The rule 23 `weather` block line gains an
//!     optional third token: `weather rain heavy`, `weather
//!     snow light`. The parser records the token verbatim
//!     beside the kind; its existence is compilation law
//!     here, exactly like the kind — an unknown token earns
//!     the unknown-weather diagnostic's sibling, reported
//!     at the BLOCK HEADER line with the scene named (the
//!     rule 23 completion pin's placement): `unknown
//!     weather intensity '<tok>' in scene '<name>' (known:
//!     light, heavy)`. A valid token sets the built scene's
//!     `weather_intensity` field (`scene::WeatherIntensity`)
//!     beside `weather`; NO token leaves the field ABSENT —
//!     normal weight is the absence, never a value, so a
//!     Batch-25 `weather` line compiles byte-identically.
//!     What an intensity draws (element count, fall speed)
//!     is the scene model's pure function
//!     (`scene::weather_elements`), never the compiler's
//!     concern. HOLD FLIP. The rule 24 prop-hold form gains
//!     an optional trailing word: `hold <kind> flip`. The
//!     parser tells it from the bare form by token count
//!     (two tokens whose second is not `flip` are malformed;
//!     `hold none flip` is malformed — there is nothing to
//!     flip). A prop hold now writes TWO step fields on its
//!     key: `hold` exactly as rule 24, plus the companion
//!     `hold_flip` (`Keyframe.hold_flip`): plain `hold
//!     <kind>` writes `Some(false)`, `hold <kind> flip`
//!     writes `Some(true)`, and `hold none` writes
//!     `Some(false)` — empty hands clear BOTH fields. The
//!     merge law is the ordinary rule 9 field law via
//!     [`merge_key`], applied to `holdFlip` as its own
//!     field: restating the same flip merges silently, and
//!     a plain hold against a flipped hold at one t (same
//!     kind, different flip) is a conflict diagnostic naming
//!     the `holdFlip` field and both lines — the give idiom
//!     is unaffected (its two statements sit on different
//!     members' tracks). Sampling and rendering are the
//!     story/scene models' law, not the compiler's: flip
//!     resolves like hold (the latest key carrying it wins),
//!     and the renderer mirrors the held prop's local x by
//!     it BEFORE the facing mirror. An unknown kind still
//!     drops the statement whole — no key, no authored
//!     state — flipped or not.
//! NUMERICS: times and values are parsed as f64 (the story
//! model's own precision); non-finite or unparseable numbers are
//! diagnostics. Key-time equality for merging is exact f64
//! equality — authored decimal times and the walk generator's
//! quarter-cycle times are the values scripts actually produce.
//!
//! No crates beyond `serde` (in fact this module needs no serde
//! itself — it only builds the story/scene types, which carry
//! their own derives). No local builds/tests were run for this
//! file (workspace law: CI is the only judge).

use std::collections::HashMap;

use crate::expressions::{expression_face, EXPRESSION_IDS};
use crate::head::FaceSpec;
use crate::scene::{
    resolve_pose, resolve_preset, BackgroundSpec, CastMember, CharacterRef, Facing, PoseRefOwned,
    PropKind, PropLayer, PropPlacement, SceneSpec, StageSpec, SunSpec, WeatherIntensity,
    WeatherKind,
};
use crate::story::{
    generate_walk_keys, CameraKey, DialogueLine, Ease, Keyframe, MemberTrack, SceneCut, StorySpec,
    WalkKeyParams,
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
            props: None,
            weather: None,
            weather_intensity: None,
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
            props: None,
            weather: None,
            weather_intensity: None,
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
        in_dur: Option<f64>,
        smooth: bool,
        facing: Option<Facing>,
    },
    /// v0.2 `hold <dur>` (rule 14).
    Hold {
        dur: f64,
    },
    /// HELD batch `hold <prop-kind>` / `hold none` (rule 24):
    /// a key at t carrying the member's held prop — `Some(id)`
    /// for a kind id, `None` for `hold none` (empty hands).
    /// The id is recorded verbatim; its existence is
    /// compilation law (the semantic phase, via
    /// [`parse_prop_kind`]). REFINEMENTS batch (rule 27):
    /// `flip` is the trailing `flip` word's presence — the
    /// key the statement writes carries it as `holdFlip`
    /// beside `hold` (`false` for `hold none` too: empty
    /// hands clear both fields).
    HoldProp {
        kind: Option<String>,
        flip: bool,
    },
    Place {
        x: f64,
        facing: Option<Facing>,
    },
    Move {
        to_x: f64,
        dur: f64,
        smooth: bool,
    },
    Walk {
        to_x: f64,
        dur: f64,
        cycles: f64,
        /// v0.2 explicit `facing <dir>` suffix, when authored.
        facing: Option<Facing>,
    },
    Face {
        facing: Facing,
    },
    /// EXPRESSIONS batch `face <expression-id>` (rule 19):
    /// a face key at t carrying the named expression's
    /// complete FaceSpec. The id is recorded verbatim; its
    /// existence is compilation law (the semantic phase).
    /// TRANSITIONS batch (rule 26): the optional trailing
    /// `blend <dur>` rides along as `blend` — the blend
    /// seconds written onto the key's `faceBlend`.
    FaceExpr {
        expression: String,
        blend: Option<f64>,
    },
    /// EXPRESSIONS batch granular face statement (rule 19):
    /// `face eyes <style> [mouth <style>] [brows <style>]` —
    /// a non-empty subset of aspects, in that fixed order,
    /// each with its style id recorded verbatim.
    /// TRANSITIONS batch (rule 26): the optional trailing
    /// `blend <dur>`, as on the expression form.
    FaceStyles {
        eyes: Option<String>,
        mouth: Option<String>,
        brows: Option<String>,
        blend: Option<f64>,
    },
    Scale {
        scale: f64,
    },
    /// POSES+ batch `jump for <dur> [height <n>]` (rule 20):
    /// the jump's duration and its authored peak height in
    /// stage pixels (`None` = the compiler's default 90). The
    /// three `yOff` keys it compiles to are compilation law.
    Jump {
        dur: f64,
        height: Option<f64>,
    },
    /// TRANSITIONS batch `dance for <dur>` (rule 26): sugar
    /// writing ordinary pose keys alternating dance-a /
    /// dance-b every 1.0s. The key expansion is compilation
    /// law (the semantic phase).
    Dance {
        dur: f64,
    },
    /// DIALOGUE batch `say "<text>" for <dur>` (rule 16): the
    /// decoded string contents and the line's duration.
    Say {
        text: String,
        dur: f64,
    },
    /// CAMERA batch `camera set <x> <y> zoom <z>` (rule 17):
    /// one camera key at t with frame centre (x, y) and zoom.
    /// `camera reset` also parses to this shape (540, 960, 1).
    CameraSet {
        x: f64,
        y: f64,
        zoom: f64,
    },
    /// CAMERA batch `camera move to <x> <y> zoom <z> over
    /// <dur> [smooth]` (rule 17): a move to frame centre
    /// (x, y) and zoom over `dur` seconds.
    CameraMove {
        x: f64,
        y: f64,
        zoom: f64,
        dur: f64,
        smooth: bool,
    },
    /// CAMERA-FOLLOW batch `camera follow <member>
    /// [zoom <z>] [smooth]` (rule 22): one camera key at t
    /// following the named cast member. `zoom` is `None`
    /// when the statement omits it — compilation resolves
    /// the tracked camera zoom (a follow key always carries
    /// an explicit zoom).
    CameraFollow {
        member: String,
        zoom: Option<f64>,
        smooth: bool,
    },
    /// TRANSITIONS batch `camera cut to <x> <y> zoom <z>`
    /// (rule 26): one camera key at t carrying the target
    /// frame plus `cut: true` — the segment ENDING at it
    /// holds the previous camera state instead of gliding
    /// (the sampling law lives in the story model).
    CameraCut {
        x: f64,
        y: f64,
        zoom: f64,
    },
    /// MULTI-SCENE batch `cut to <scene-name>` (rule 21): a
    /// story-level statement with NO member — the literal word
    /// `cut` sits in the member position as the statement's
    /// subject, like `camera` (rule 17). The target scene name
    /// is recorded verbatim; its existence is compilation law.
    /// WEATHER batch (rule 23): the optional `fade <dur>`
    /// suffix rides along as `fade` — the fade-through-black
    /// duration in seconds, `None` when unauthored (a hard
    /// cut). Its range validation is compilation law.
    Cut {
        scene_name: String,
        fade: Option<f64>,
    },
}

/// One parsed statement, with its 1-based physical line number.
#[derive(Debug, Clone, PartialEq)]
enum Stmt {
    Story { line: usize, name: String, duration: f64 },
    Scene { line: usize, id: String },
    /// PROPS batch: `scene new <name>` (rule 18) — opens a
    /// custom scene block instead of naming an example scene.
    SceneNew { line: usize, name: String },
    /// Scene-block lines (rule 18): `ground <y>`.
    BlockGround { line: usize, y: f64 },
    /// Scene-block lines (rule 18): `sky <#hex>`.
    BlockSky { line: usize, colour: String },
    /// Scene-block lines (rule 18): `groundcolor <#hex>`.
    BlockGroundColour { line: usize, colour: String },
    /// Scene-block lines (rule 18): `horizon <y>`.
    BlockHorizon { line: usize, y: f64 },
    /// Scene-block lines (rule 18): `sun <x> <y> <r> <#hex>`.
    BlockSun { line: usize, x: f64, y: f64, r: f64, colour: String },
    /// Scene-block lines (rule 23): `weather rain|snow` —
    /// the value is recorded verbatim; its existence is
    /// compilation law (the semantic phase, like prop kinds).
    /// REFINEMENTS batch (rule 27): `intensity` is the
    /// optional third token (`light` / `heavy`), likewise
    /// recorded verbatim and checked in the semantic phase;
    /// `None` = no token authored (normal weight — the
    /// built scene's field stays absent).
    BlockWeather {
        line: usize,
        kind: String,
        intensity: Option<String>,
    },
    /// Scene-block lines (rule 25): `wall <#hex>` — its
    /// presence switches the built background to a room.
    BlockWall { line: usize, colour: String },
    /// Scene-block lines (rule 18):
    /// `prop <kind> as <id> at <x> <y> [scale <s>] [front]`.
    BlockProp {
        line: usize,
        kind: String,
        id: String,
        x: f64,
        y: f64,
        scale: Option<f64>,
        front: bool,
    },
    /// Scene-block lines (rule 18): `cast <preset-id> as
    /// <member> at <x> [pose <pose-id>] [facing <dir>]`.
    BlockCast {
        line: usize,
        preset: String,
        id: String,
        x: f64,
        pose: Option<String>,
        facing: Option<Facing>,
    },
    At { line: usize, t: f64, member: String, action: Action },
}

/// The physical line of any statement (header bookkeeping in
/// [`compile`] needs it for every variant).
fn stmt_line(stmt: &Stmt) -> usize {
    match stmt {
        Stmt::Story { line, .. }
        | Stmt::Scene { line, .. }
        | Stmt::SceneNew { line, .. }
        | Stmt::BlockGround { line, .. }
        | Stmt::BlockSky { line, .. }
        | Stmt::BlockGroundColour { line, .. }
        | Stmt::BlockHorizon { line, .. }
        | Stmt::BlockSun { line, .. }
        | Stmt::BlockWeather { line, .. }
        | Stmt::BlockWall { line, .. }
        | Stmt::BlockProp { line, .. }
        | Stmt::BlockCast { line, .. }
        | Stmt::At { line, .. } => *line,
    }
}

/// True for the nine scene-block line kinds (rules 18 + 23 + 25).
fn is_block_stmt(stmt: &Stmt) -> bool {
    matches!(
        stmt,
        Stmt::BlockGround { .. }
            | Stmt::BlockSky { .. }
            | Stmt::BlockGroundColour { .. }
            | Stmt::BlockHorizon { .. }
            | Stmt::BlockSun { .. }
            | Stmt::BlockWeather { .. }
            | Stmt::BlockWall { .. }
            | Stmt::BlockProp { .. }
            | Stmt::BlockCast { .. }
    )
}

/// The keyword that heads a scene-block line (diagnostics).
fn block_stmt_keyword(stmt: &Stmt) -> &'static str {
    match stmt {
        Stmt::BlockGround { .. } => "ground",
        Stmt::BlockSky { .. } => "sky",
        Stmt::BlockGroundColour { .. } => "groundcolor",
        Stmt::BlockHorizon { .. } => "horizon",
        Stmt::BlockSun { .. } => "sun",
        Stmt::BlockWeather { .. } => "weather",
        Stmt::BlockWall { .. } => "wall",
        Stmt::BlockProp { .. } => "prop",
        Stmt::BlockCast { .. } => "cast",
        _ => "statement",
    }
}

/// The eighteen prop registry ids (SPEC-PROPS + SPEC-PROPS-PLUS
/// + SPEC-INTERIORS), in registry order — the DSL compiler
/// validates `prop` kinds against this list, mirroring how it
/// validates scene ids against [`example_scene_ids`].
/// DERIVED from
/// the canonical kind table ([`PropKind::ALL`] in the scene
/// model) since Batch 28: this module used to hand-keep a
/// `[&str; 18]` copy (and `story.rs` / `svg.rs` / the props
/// dumper kept theirs), the same lag class that bit the TS
/// compiler in Batches 23 and 27. A registry addition now
/// reaches the DSL compiler's validation and error text
/// automatically.
fn prop_kind_ids() -> Vec<&'static str> {
    PropKind::ALL.iter().map(|kind| kind.id()).collect()
}

/// Resolve a `prop` kind id to the scene model's
/// [`PropKind`] (the registry enum), or `None` when unknown.
/// Delegates to [`PropKind::from_id`], which derives from the
/// same canonical table as [`prop_kind_ids`].
fn parse_prop_kind(id: &str) -> Option<PropKind> {
    PropKind::from_id(id)
}

/// Resolve a `weather` value to the scene model's
/// [`WeatherKind`] (rule 23), or `None` when unknown.
fn parse_weather_kind(id: &str) -> Option<WeatherKind> {
    match id {
        "rain" => Some(WeatherKind::Rain),
        "snow" => Some(WeatherKind::Snow),
        _ => None,
    }
}

/// Resolve a `weather` intensity token to the scene model's
/// [`WeatherIntensity`] (rule 27), or `None` when unknown.
/// (There is no `normal` token: normal weight is the third
/// token's ABSENCE, never a value.)
fn parse_weather_intensity(id: &str) -> Option<WeatherIntensity> {
    match id {
        "light" => Some(WeatherIntensity::Light),
        "heavy" => Some(WeatherIntensity::Heavy),
        _ => None,
    }
}

/// The head model's eye style ids, in registry order — the
/// granular `face` statement validates eye styles against
/// this list (rule 19), mirroring the TS `EYE_STYLE_IDS`.
/// MUST STAY A COPY (Batch 28 sweep): face styles are free
/// strings in the Rust head model (`FaceSpec` carries the
/// style as a `String`; there is no style enum or table in
/// Rust to derive from) — the canonical registry is the TS
/// string list, and this copy is the Rust mirror of it. The
/// same applies to [`MOUTH_STYLE_IDS`] and [`BROW_STYLE_IDS`]
/// below.
const EYE_STYLE_IDS: [&str; 6] = [
    "dot",
    "round-open",
    "happy-arc",
    "tired-half",
    "surprised-o",
    "closed",
];

/// The head model's mouth style ids, in registry order
/// (rule 19), mirroring the TS `MOUTH_STYLES`.
const MOUTH_STYLE_IDS: [&str; 6] = ["smile", "flat", "open-o", "grin", "sad", "smirk"];

/// The head model's brow style ids, in registry order
/// (rule 19), mirroring the TS `BROW_STYLES`.
const BROW_STYLE_IDS: [&str; 5] = ["none", "neutral", "raised", "worried", "angry"];

/// The seven character preset ids (the scene registry's
/// `resolve_preset` set), for the `cast` diagnostic.
/// MUST STAY A COPY (Batch 28 sweep): `resolve_preset` in
/// the scene model is a match function with no id table to
/// derive from, so this list mirrors its arm set by hand;
/// adding a preset means adding a `resolve_preset` arm AND
/// an entry here.
const PRESET_IDS: [&str; 7] = [
    "regular-adult",
    "kid",
    "elder",
    "broad-worker",
    "round-belly-dad",
    "tall-slim",
    "youngster",
];

/// Format a time/value the way diagnostics quote it (shortest
/// f64 rendering: 0.5 -> "0.5", 6 -> "6").
fn fmt_num(v: f64) -> String {
    format!("{v}")
}

/// Parse a finite f64 token; `None` when unparseable or
/// non-finite (NaN / infinity are diagnostics, never values).
fn parse_num(tok: &str) -> Option<f64> {
    tok.parse::<f64>().ok().filter(|v| v.is_finite())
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
            // Colour literal vs comment (rule 18): `#` plus
            // exactly six hex digits, followed by a character
            // that is NOT a word character (letter, digit,
            // `_`, `-`) or by end of line, is ONE word token
            // (the authored case is preserved); any other `#`
            // starts a comment. This is the TS lexer's
            // isColorStart law verbatim, and it is safe for
            // v0.1–v0.2 scripts, whose comments never take the
            // colour shape at a token start.
            let hex_end = i + 7;
            if hex_end <= chars.len()
                && chars[i + 1..hex_end]
                    .iter()
                    .all(|h| h.is_ascii_hexdigit())
                && (hex_end == chars.len()
                    || !(chars[hex_end].is_alphanumeric()
                        || chars[hex_end] == '_'
                        || chars[hex_end] == '-'))
            {
                let mut w = String::from("#");
                w.extend(&chars[i + 1..hex_end]);
                toks.push(Tok::Word(w));
                i = hex_end;
                continue;
            }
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
                // `scene new <name>` (rule 18) opens a custom
                // scene block; anything else is the v0.1
                // example-scene form.
                if toks.len() >= 2 && toks[1].text() == "new" {
                    if toks.len() != 3 {
                        errors.push(format!(
                            "line {line}: malformed scene statement (expected 'scene new <scene-name>')"
                        ));
                        continue;
                    }
                    stmts.push(Stmt::SceneNew {
                        line,
                        name: toks[2].text().to_string(),
                    });
                    continue;
                }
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
            "ground" => {
                if toks.len() != 2 {
                    errors.push(format!(
                        "line {line}: malformed 'ground' statement (expected 'ground <y>')"
                    ));
                    continue;
                }
                match parse_num(toks[1].text()) {
                    Some(y) => stmts.push(Stmt::BlockGround { line, y }),
                    None => errors.push(format!(
                        "line {line}: invalid ground line '{}' (expected a finite number)",
                        toks[1].text()
                    )),
                }
            }
            "sky" => match parse_colour_stmt(&toks, line, "sky", &mut errors) {
                Some(colour) => stmts.push(Stmt::BlockSky { line, colour }),
                None => continue,
            },
            "groundcolor" => {
                match parse_colour_stmt(&toks, line, "groundcolor", &mut errors) {
                    Some(colour) => stmts.push(Stmt::BlockGroundColour { line, colour }),
                    None => continue,
                }
            }
            "wall" => match parse_colour_stmt(&toks, line, "wall", &mut errors) {
                Some(colour) => stmts.push(Stmt::BlockWall { line, colour }),
                None => continue,
            },
            "horizon" => {
                if toks.len() != 2 {
                    errors.push(format!(
                        "line {line}: malformed 'horizon' statement (expected 'horizon <y>')"
                    ));
                    continue;
                }
                match parse_num(toks[1].text()) {
                    Some(y) => stmts.push(Stmt::BlockHorizon { line, y }),
                    None => errors.push(format!(
                        "line {line}: invalid horizon '{}' (expected a finite number)",
                        toks[1].text()
                    )),
                }
            }
            "sun" => {
                if toks.len() != 5 {
                    errors.push(format!(
                        "line {line}: malformed 'sun' statement (expected 'sun <x> <y> <r> <#hex>')"
                    ));
                    continue;
                }
                let (x, y, r) = (
                    parse_num(toks[1].text()),
                    parse_num(toks[2].text()),
                    parse_num(toks[3].text()),
                );
                match (x, y, r, colour_arg(&toks[4])) {
                    (Some(x), Some(y), Some(r), Some(colour)) => {
                        stmts.push(Stmt::BlockSun { line, x, y, r, colour })
                    }
                    _ => errors.push(format!(
                        "line {line}: malformed 'sun' statement (expected 'sun <x> <y> <r> <#hex>' with finite numbers and a #RRGGBB colour)"
                    )),
                }
            }
            "weather" => {
                // Rule 27: an optional third token carries
                // the intensity (`weather rain heavy`); the
                // two-token form is unchanged.
                if toks.len() != 2 && toks.len() != 3 {
                    errors.push(format!(
                        "line {line}: malformed 'weather' statement (expected 'weather rain' or 'weather snow', optionally followed by 'light' or 'heavy')"
                    ));
                    continue;
                }
                stmts.push(Stmt::BlockWeather {
                    line,
                    kind: toks[1].text().to_string(),
                    intensity: toks.get(2).map(|t| t.text().to_string()),
                });
            }
            "prop" => {
                if let Some(stmt) = parse_block_prop(&toks, line, &mut errors) {
                    stmts.push(stmt);
                }
            }
            "cast" => {
                if let Some(stmt) = parse_block_cast(&toks, line, &mut errors) {
                    stmts.push(stmt);
                }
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

/// A colour argument (rule 18): a token whose text is `#`
/// plus exactly six hex digits. The lexer only ever produces
/// that shape as a word token (any other `#` is a comment),
/// so this is a shape check, not a second lexing.
fn colour_arg(tok: &Tok) -> Option<String> {
    let text = tok.text();
    let bytes = text.as_bytes();
    if bytes.len() == 7
        && bytes[0] == b'#'
        && bytes[1..].iter().all(|b| b.is_ascii_hexdigit())
    {
        Some(text.to_string())
    } else {
        None
    }
}

/// Parse a one-colour scene-block line (`sky <#hex>` /
/// `groundcolor <#hex>` / `wall <#hex>`).
fn parse_colour_stmt(
    toks: &[Tok],
    line: usize,
    keyword: &str,
    errors: &mut Vec<String>,
) -> Option<String> {
    if toks.len() != 2 {
        errors.push(format!(
            "line {line}: malformed '{keyword}' statement (expected '{keyword} <#hex>')"
        ));
        return None;
    }
    match colour_arg(&toks[1]) {
        Some(colour) => Some(colour),
        None => {
            errors.push(format!(
                "line {line}: invalid colour '{}' for '{keyword}' (expected a #RRGGBB colour)",
                toks[1].text()
            ));
            None
        }
    }
}

/// Parse a `prop` scene-block line (rule 18):
/// `prop <kind> as <id> at <x> <y> [scale <s>] [front]`.
/// The optional suffixes are accepted in either order, each
/// at most once.
fn parse_block_prop(toks: &[Tok], line: usize, errors: &mut Vec<String>) -> Option<Stmt> {
    let malformed = |errors: &mut Vec<String>| {
        errors.push(format!(
            "line {line}: malformed 'prop' statement (expected 'prop <kind> as <id> at <x> <y> [scale <s>] [front]')"
        ));
    };
    if toks.len() < 7 || toks[2].text() != "as" || toks[4].text() != "at" {
        malformed(errors);
        return None;
    }
    let (x, y) = match (parse_num(toks[5].text()), parse_num(toks[6].text())) {
        (Some(x), Some(y)) => (x, y),
        _ => {
            malformed(errors);
            return None;
        }
    };
    let mut scale: Option<f64> = None;
    let mut front = false;
    let mut i = 7;
    while i < toks.len() {
        match toks[i].text() {
            "scale" => {
                if scale.is_some() || i + 1 >= toks.len() {
                    malformed(errors);
                    return None;
                }
                match parse_num(toks[i + 1].text()) {
                    Some(s) => scale = Some(s),
                    None => {
                        malformed(errors);
                        return None;
                    }
                }
                i += 2;
            }
            "front" => {
                if front {
                    malformed(errors);
                    return None;
                }
                front = true;
                i += 1;
            }
            _ => {
                malformed(errors);
                return None;
            }
        }
    }
    Some(Stmt::BlockProp {
        line,
        kind: toks[1].text().to_string(),
        id: toks[3].text().to_string(),
        x,
        y,
        scale,
        front,
    })
}

/// Parse a `cast` scene-block line (rule 18):
/// `cast <preset-id> as <member> at <x> [pose <pose-id>]
/// [facing <dir>]`. The optional suffixes are accepted in
/// either order, each at most once.
fn parse_block_cast(toks: &[Tok], line: usize, errors: &mut Vec<String>) -> Option<Stmt> {
    let malformed = |errors: &mut Vec<String>| {
        errors.push(format!(
            "line {line}: malformed 'cast' statement (expected 'cast <preset-id> as <member> at <x> [pose <pose-id>] [facing <dir>]')"
        ));
    };
    if toks.len() < 6 || toks[2].text() != "as" || toks[4].text() != "at" {
        malformed(errors);
        return None;
    }
    let x = match parse_num(toks[5].text()) {
        Some(x) => x,
        None => {
            malformed(errors);
            return None;
        }
    };
    let mut pose: Option<String> = None;
    let mut facing: Option<Facing> = None;
    let mut i = 6;
    while i < toks.len() {
        match toks[i].text() {
            "pose" => {
                if pose.is_some() || i + 1 >= toks.len() {
                    malformed(errors);
                    return None;
                }
                pose = Some(toks[i + 1].text().to_string());
                i += 2;
            }
            "facing" => {
                if facing.is_some() || i + 1 >= toks.len() {
                    malformed(errors);
                    return None;
                }
                match parse_facing(toks[i + 1].text()) {
                    Some(f) => facing = Some(f),
                    None => {
                        errors.push(format!(
                            "line {line}: invalid facing '{}' in 'cast' statement (expected 'left' or 'right')",
                            toks[i + 1].text()
                        ));
                        return None;
                    }
                }
                i += 2;
            }
            _ => {
                malformed(errors);
                return None;
            }
        }
    }
    Some(Stmt::BlockCast {
        line,
        preset: toks[1].text().to_string(),
        id: toks[3].text().to_string(),
        x,
        pose,
        facing,
    })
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
    // The reserved subject `camera` (rule 17): the verb slot
    // holds a camera ACTION (set / move / reset), not a member
    // verb, and the statement is parsed by the camera parser.
    if member == "camera" {
        let action = parse_camera_action(verb, rest, line, errors)?;
        return Some(Stmt::At {
            line,
            t,
            member,
            action,
        });
    }
    // The reserved subject `cut` (rule 21): the verb slot
    // holds the literal `to`, not a member verb, and the
    // statement is parsed by the cut parser.
    if member == "cut" {
        let action = parse_cut_action(verb, rest, line, errors)?;
        return Some(Stmt::At {
            line,
            t,
            member,
            action,
        });
    }
    let action = match verb {
        "pose" => parse_pose(rest, line, &member, errors)?,
        "hold" => parse_hold(rest, line, &member, errors)?,
        "say" => parse_say(rest, line, &member, errors)?,
        "jump" => parse_jump(rest, line, &member, errors)?,
        "dance" => parse_dance(rest, line, &member, errors)?,
        "place" => parse_place(rest, line, &member, errors)?,
        "move" => parse_move(rest, line, &member, errors)?,
        "walk" => parse_walk(rest, line, &member, errors)?,
        "face" => parse_face(rest, line, &member, errors)?,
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
                "line {line}: unknown verb '{other}' for member '{member}' (expected pose, hold, place, move, walk, face, scale, say, jump, or dance)"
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

/// Parse a `hold` statement's body (the tokens after
/// `at <t>: <member> hold`). Two forms share the verb, told
/// apart by the argument's shape (rule 24):
/// - a token that parses as a finite number — the v0.2
///   duration sugar ([`Action::Hold`], rule 14);
/// - any other single word — a prop hold
///   ([`Action::HoldProp`]): the word `none` means empty
///   hands, any other word is a prop kind id recorded
///   verbatim (its existence is compilation law, like a
///   face expression id).
/// REFINEMENTS (rule 27): the prop form gains ONE optional
/// trailing word, `flip` — `hold <kind> flip`. It belongs
/// to the kind form only: `hold none flip` is malformed
/// (empty hands hold nothing to flip), and the duration
/// form takes no suffix at all (two tokens whose first
/// parses as a number never reach the prop branch).
/// Anything else is malformed.
fn parse_hold(
    rest: &[Tok],
    line: usize,
    member: &str,
    errors: &mut Vec<String>,
) -> Option<Action> {
    if rest.len() == 1 {
        if let Some(dur) = parse_num(rest[0].text()) {
            return Some(Action::Hold { dur });
        }
        let word = rest[0].text();
        return Some(Action::HoldProp {
            kind: if word == "none" {
                None
            } else {
                Some(word.to_string())
            },
            flip: false,
        });
    }
    if rest.len() == 2 && rest[1].text() == "flip" && parse_num(rest[0].text()).is_none() {
        let word = rest[0].text();
        if word != "none" {
            return Some(Action::HoldProp {
                kind: Some(word.to_string()),
                flip: true,
            });
        }
    }
    errors.push(format!(
        "line {line}: malformed 'hold' for member '{member}' (expected 'hold <dur>', 'hold <prop-kind>', 'hold none', or 'hold <prop-kind> flip')"
    ));
    None
}

/// The trailing `blend <dur>` suffix of a face statement
/// (rule 26): `tail` begins with the word `blend`. Exactly
/// two tokens — the word and a finite duration. A
/// non-positive duration is diagnosed with the authored
/// token text, mirroring the TS parser's message verbatim
/// (the jump treatment); a missing or non-numeric duration,
/// or junk after it, is a parse diagnostic in this
/// compiler's house style.
fn parse_blend_tail(
    tail: &[Tok],
    line: usize,
    member: &str,
    errors: &mut Vec<String>,
) -> Option<f64> {
    if tail.len() < 2 {
        errors.push(format!(
            "line {line}: 'blend' in 'face' for member '{member}' is missing its duration (expected 'blend <dur>')"
        ));
        return None;
    }
    if tail.len() > 2 {
        errors.push(format!(
            "line {line}: unexpected token '{}' in 'face' for member '{member}' after the blend duration",
            tail[2].text()
        ));
        return None;
    }
    match parse_num(tail[1].text()) {
        Some(v) if v > 0.0 => Some(v),
        Some(_) => {
            errors.push(format!(
                "line {line}: blend duration must be positive (got {})",
                tail[1].text()
            ));
            None
        }
        None => {
            errors.push(format!(
                "line {line}: invalid blend duration '{}' (expected a finite number)",
                tail[1].text()
            ));
            None
        }
    }
}

/// Parse a `face` statement's body (the tokens after
/// `at <t>: <member> face`), EXPRESSIONS batch (rule 19).
/// Three forms, told apart by the next token:
/// - `left` / `right` — the v0.1 facing verb ([`Action::Face`]);
/// - `eyes` / `mouth` / `brows` — the granular form:
///   aspect/style pairs in the fixed order eyes, mouth, brows,
///   each at most once ([`Action::FaceStyles`]);
/// - any other word — a named expression
///   ([`Action::FaceExpr`]).
/// Nothing after `face` is a diagnostic (an empty face
/// statement). Ids are recorded verbatim; their existence is
/// compilation law (the semantic phase). TRANSITIONS batch
/// (rule 26): the two full-face forms — never the facing
/// form — may end with `blend <dur>` (see
/// [`parse_blend_tail`]).
fn parse_face(
    rest: &[Tok],
    line: usize,
    member: &str,
    errors: &mut Vec<String>,
) -> Option<Action> {
    if rest.is_empty() {
        // Wording mirrors the TS parser's bare-`face` diagnostic
        // exactly (Batch 18 coordinator alignment — the
        // expressions fixture pins one message for both backends;
        // unlike this compiler's own messages it names no member,
        // because the TS parser does not).
        errors.push(format!(
            "line {line}: expected a facing direction ('left' or 'right'), an expression id, or a face aspect ('eyes', 'mouth', 'brows') after 'face' but found end of line"
        ));
        return None;
    }
    match rest[0].text() {
        "left" | "right" => {
            if rest.len() != 1 {
                errors.push(format!(
                    "line {line}: malformed 'face' for member '{member}' (expected 'face left|right')"
                ));
                return None;
            }
            // The token is 'left' or 'right' by the match, so
            // the facing parse cannot fail.
            let facing = parse_facing(rest[0].text()).expect("token checked above");
            Some(Action::Face { facing })
        }
        "eyes" | "mouth" | "brows" => {
            let mut eyes: Option<String> = None;
            let mut mouth: Option<String> = None;
            let mut brows: Option<String> = None;
            let mut next_rank = 0usize;
            let mut i = 0;
            while i < rest.len() {
                let aspect = rest[i].text();
                let rank = match aspect {
                    "eyes" => 0,
                    "mouth" => 1,
                    "brows" => 2,
                    _ => break,
                };
                if rank < next_rank {
                    errors.push(format!(
                        "line {line}: face aspects must appear in the order eyes, mouth, brows, each at most once ('{aspect}' is repeated or out of order here)"
                    ));
                    return None;
                }
                if i + 1 >= rest.len() {
                    errors.push(format!(
                        "line {line}: 'face' for member '{member}' is missing a style id for the '{aspect}' aspect (expected 'face {aspect} <style>')"
                    ));
                    return None;
                }
                let style = rest[i + 1].text().to_string();
                match rank {
                    0 => eyes = Some(style),
                    1 => mouth = Some(style),
                    _ => brows = Some(style),
                }
                next_rank = rank + 1;
                i += 2;
            }
            // Rule 26: the granular form may end with
            // `blend <dur>` — the suffix is told apart from
            // the aspect pairs because it comes after them.
            let mut blend: Option<f64> = None;
            if i < rest.len() && rest[i].text() == "blend" {
                blend = Some(parse_blend_tail(&rest[i..], line, member, errors)?);
                i = rest.len();
            }
            if i < rest.len() {
                errors.push(format!(
                    "line {line}: unexpected token '{}' in 'face' for member '{member}' (expected an aspect: 'eyes', 'mouth', or 'brows')",
                    rest[i].text()
                ));
                return None;
            }
            Some(Action::FaceStyles {
                eyes,
                mouth,
                brows,
                blend,
            })
        }
        _ => {
            // Rule 26: the expression form may end with
            // `blend <dur>` — the suffix is told apart from
            // the expression id because it comes after it.
            // Any other trailing shape keeps the pre-Batch-30
            // malformed diagnostic.
            let mut blend: Option<f64> = None;
            if rest.len() > 1 {
                if rest[1].text() == "blend" {
                    blend = Some(parse_blend_tail(&rest[1..], line, member, errors)?);
                } else {
                    errors.push(format!(
                        "line {line}: malformed 'face' for member '{member}' (expected 'face <expression-id>' with nothing after the id)"
                    ));
                    return None;
                }
            }
            Some(Action::FaceExpr {
                expression: rest[0].text().to_string(),
                blend,
            })
        }
    }
}

/// The action of a cut statement (rule 21), parsed when the
/// member slot holds the reserved word `cut`: exactly
/// `to <scene-name>`, plus the WEATHER batch's optional
/// `fade <dur>` suffix (rule 23) — a target name, then the
/// suffix, and nothing else. The name's existence, the
/// t > 0 law, the same-t conflict law, and the fade's
/// range are semantic and live in the compilation phase.
fn parse_cut_action(
    verb: &str,
    rest: &[Tok],
    line: usize,
    errors: &mut Vec<String>,
) -> Option<Action> {
    match verb {
        "to" => {
            if rest.is_empty() || rest.len() == 2 || rest.len() > 3 {
                errors.push(format!(
                    "line {line}: malformed 'cut' statement (expected 'cut to <scene-name> [fade <dur>]')"
                ));
                return None;
            }
            let mut fade: Option<f64> = None;
            if rest.len() == 3 {
                if rest[1].text() != "fade" {
                    errors.push(format!(
                        "line {line}: malformed 'cut' statement (expected 'cut to <scene-name> [fade <dur>]')"
                    ));
                    return None;
                }
                match parse_num(rest[2].text()) {
                    Some(dur) => fade = Some(dur),
                    None => {
                        errors.push(format!(
                            "line {line}: invalid fade duration '{}' (expected a finite number)",
                            rest[2].text()
                        ));
                        return None;
                    }
                }
            }
            Some(Action::Cut {
                scene_name: rest[0].text().to_string(),
                fade,
            })
        }
        other => {
            errors.push(format!(
                "line {line}: unknown cut action '{other}' for subject 'cut' (expected 'to')"
            ));
            None
        }
    }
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
    let mut in_dur: Option<f64> = None;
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

/// The shared frame tail of the camera actions:
/// `<x> <y> zoom <z>` starting at `toks[0]`. Returns the frame
/// and the number of tokens consumed (4).
fn parse_camera_frame(
    toks: &[Tok],
    line: usize,
    action: &str,
    errors: &mut Vec<String>,
) -> Option<(f64, f64, f64, usize)> {
    if toks.len() < 4 || toks[2].text() != "zoom" {
        errors.push(format!(
            "line {line}: malformed 'camera {action}' (expected '<x> <y> zoom <z>')"
        ));
        return None;
    }
    let mut nums = [0.0f64; 3];
    for (slot, idx) in [(0usize, 0usize), (1, 1), (2, 3)] {
        match parse_num(toks[idx].text()) {
            Some(v) => nums[slot] = v,
            None => {
                errors.push(format!(
                    "line {line}: invalid number '{}' in 'camera {action}' (expected a finite number)",
                    toks[idx].text()
                ));
                return None;
            }
        }
    }
    Some((nums[0], nums[1], nums[2], 4))
}

/// The actions of a camera statement (rule 17), parsed when
/// the member slot holds the reserved word `camera`:
/// `set <x> <y> zoom <z>`, `move to <x> <y> zoom <z> over
/// <dur> [smooth]`, and `reset` — which expands HERE, at parse
/// time (mirroring the TS parser), to the equivalent `set`
/// (540, 960, zoom 1), so compilation only ever sees set/move.
/// Batch 24 adds `follow <member> [zoom <z>] [smooth]`
/// (rule 22), parsed by its own arm below. Batch 30 adds
/// `cut to <x> <y> zoom <z>` (rule 26) — like `follow`, it
/// keeps its own AST node (it does NOT expand to `set`,
/// because the key it compiles to carries `cut: true`).
fn parse_camera_action(
    verb: &str,
    rest: &[Tok],
    line: usize,
    errors: &mut Vec<String>,
) -> Option<Action> {
    match verb {
        "set" => {
            let (x, y, zoom, used) = parse_camera_frame(rest, line, "set", errors)?;
            if rest.len() != used {
                errors.push(format!(
                    "line {line}: malformed 'camera set' (expected 'camera set <x> <y> zoom <z>')"
                ));
                return None;
            }
            Some(Action::CameraSet { x, y, zoom })
        }
        "reset" => {
            if !rest.is_empty() {
                errors.push(format!(
                    "line {line}: malformed 'camera reset' (expected no arguments; reset is the static frame 540 960 zoom 1)"
                ));
                return None;
            }
            Some(Action::CameraSet {
                x: 540.0,
                y: 960.0,
                zoom: 1.0,
            })
        }
        "move" => {
            // rest: ["to", "<x>", "<y>", "zoom", "<z>", "over", "<dur>", ["smooth"]]
            if rest.is_empty() || rest[0].text() != "to" {
                errors.push(format!(
                    "line {line}: malformed 'camera move' (expected 'camera move to <x> <y> zoom <z> over <dur> [smooth]')"
                ));
                return None;
            }
            let (x, y, zoom, used) = parse_camera_frame(&rest[1..], line, "move", errors)?;
            let tail = &rest[1 + used..];
            if tail.len() < 2 || tail[0].text() != "over" {
                errors.push(format!(
                    "line {line}: malformed 'camera move' (expected 'over <dur>' after the zoom)"
                ));
                return None;
            }
            let dur = match parse_num(tail[1].text()) {
                Some(dur) => dur,
                None => {
                    errors.push(format!(
                        "line {line}: invalid camera move duration '{}' (expected a finite number)",
                        tail[1].text()
                    ));
                    return None;
                }
            };
            let smooth = match &tail[2..] {
                [] => false,
                [only] if only.text() == "smooth" => true,
                _ => {
                    errors.push(format!(
                        "line {line}: malformed 'camera move' (only an optional 'smooth' may follow the duration)"
                    ));
                    return None;
                }
            };
            Some(Action::CameraMove {
                x,
                y,
                zoom,
                dur,
                smooth,
            })
        }
        "follow" => {
            // rest: ["<member>", ["zoom", "<z>"], ["smooth"]]
            // — the suffixes may arrive in either order, each
            // at most once (mirroring the TS parser).
            if rest.is_empty() {
                errors.push(format!(
                    "line {line}: malformed 'camera follow' (expected 'camera follow <member> [zoom <z>] [smooth]')"
                ));
                return None;
            }
            let member = rest[0].text().to_string();
            let mut zoom: Option<f64> = None;
            let mut smooth = false;
            let mut idx = 1;
            while idx < rest.len() {
                let tok = rest[idx].text();
                if tok == "zoom" && zoom.is_none() {
                    if idx + 1 >= rest.len() {
                        errors.push(format!(
                            "line {line}: malformed 'camera follow' (expected 'zoom <z>' after 'zoom')"
                        ));
                        return None;
                    }
                    match parse_num(rest[idx + 1].text()) {
                        Some(v) => zoom = Some(v),
                        None => {
                            errors.push(format!(
                                "line {line}: invalid number '{}' in 'camera follow' (expected a finite number)",
                                rest[idx + 1].text()
                            ));
                            return None;
                        }
                    }
                    idx += 2;
                } else if tok == "smooth" && !smooth {
                    smooth = true;
                    idx += 1;
                } else {
                    break;
                }
            }
            if idx != rest.len() {
                errors.push(format!(
                    "line {line}: malformed 'camera follow' (expected 'camera follow <member> [zoom <z>] [smooth]')"
                ));
                return None;
            }
            Some(Action::CameraFollow {
                member,
                zoom,
                smooth,
            })
        }
        "cut" => {
            // rest: ["to", "<x>", "<y>", "zoom", "<z>"] — a
            // set-shaped target after the literal `to`
            // (rule 26).
            if rest.is_empty() || rest[0].text() != "to" {
                errors.push(format!(
                    "line {line}: malformed 'camera cut' (expected 'camera cut to <x> <y> zoom <z>')"
                ));
                return None;
            }
            let (x, y, zoom, used) = parse_camera_frame(&rest[1..], line, "cut", errors)?;
            if rest.len() != 1 + used {
                errors.push(format!(
                    "line {line}: malformed 'camera cut' (expected 'camera cut to <x> <y> zoom <z>')"
                ));
                return None;
            }
            Some(Action::CameraCut { x, y, zoom })
        }
        other => {
            errors.push(format!(
                "line {line}: unknown camera action '{other}' for subject 'camera' (expected 'set', 'move', 'reset', 'follow', or 'cut')"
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
) -> Option<(f64, f64, usize)> {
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

/// `jump for <dur> [height <n>]` (rule 20): the literal `for`,
/// a finite duration, and an optional `height <n>` suffix —
/// nothing else. A non-positive duration or height is a parse
/// diagnostic whose wording mirrors the TS parser verbatim
/// (the values quoted are the authored token text, as the TS
/// parser quotes them); the span check against the story
/// duration is semantic and lives in the compilation phase.
fn parse_jump(
    rest: &[Tok],
    line: usize,
    member: &str,
    errors: &mut Vec<String>,
) -> Option<Action> {
    let malformed = |errors: &mut Vec<String>| {
        errors.push(format!(
            "line {line}: malformed 'jump' for member '{member}' (expected 'jump for <dur> [height <n>]')"
        ));
    };
    if rest.len() < 2 || rest[0].text() != "for" {
        malformed(errors);
        return None;
    }
    let dur = match parse_num(rest[1].text()) {
        Some(dur) => dur,
        None => {
            errors.push(format!(
                "line {line}: invalid jump duration '{}' (expected a finite number)",
                rest[1].text()
            ));
            return None;
        }
    };
    if dur <= 0.0 {
        errors.push(format!(
            "line {line}: jump duration must be positive (got {})",
            rest[1].text()
        ));
        return None;
    }
    let mut height: Option<f64> = None;
    if rest.len() > 2 {
        if rest.len() != 4 || rest[2].text() != "height" {
            malformed(errors);
            return None;
        }
        let h = match parse_num(rest[3].text()) {
            Some(h) => h,
            None => {
                errors.push(format!(
                    "line {line}: invalid jump height '{}' (expected a finite number)",
                    rest[3].text()
                ));
                return None;
            }
        };
        if h <= 0.0 {
            errors.push(format!(
                "line {line}: jump height must be positive (got {})",
                rest[3].text()
            ));
            return None;
        }
        height = Some(h);
    }
    Some(Action::Jump { dur, height })
}

/// `dance for <dur>` (rule 26): the literal `for` and a
/// finite duration — nothing else. A non-positive duration
/// is a parse diagnostic whose wording mirrors the TS
/// parser verbatim (the authored token text, as the TS
/// parser quotes it — the jump treatment); the pose-key
/// expansion is compilation law (the semantic phase), and
/// the compiler re-checks the duration there.
fn parse_dance(
    rest: &[Tok],
    line: usize,
    member: &str,
    errors: &mut Vec<String>,
) -> Option<Action> {
    if rest.len() != 2 || rest[0].text() != "for" {
        errors.push(format!(
            "line {line}: malformed 'dance' for member '{member}' (expected 'dance for <dur>')"
        ));
        return None;
    }
    let dur = match parse_num(rest[1].text()) {
        Some(dur) => dur,
        None => {
            errors.push(format!(
                "line {line}: invalid dance duration '{}' (expected a finite number)",
                rest[1].text()
            ));
            return None;
        }
    };
    if dur <= 0.0 {
        errors.push(format!(
            "line {line}: dance duration must be positive (got {})",
            rest[1].text()
        ));
        return None;
    }
    Some(Action::Dance { dur })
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
    /// The face aspects (rule 19) face statements have written
    /// into this key's face, as a bitmask over
    /// [`FACE_ASPECT_EYES`] / [`FACE_ASPECT_MOUTH`] /
    /// [`FACE_ASPECT_BROWS`] — 0 when no face statement has
    /// touched the key.
    face_aspects: u8,
    /// Line of the FIRST face statement that wrote into this
    /// key (rule 19 conflict diagnostics name it).
    face_line: Option<usize>,
}

/// Face aspect bits for [`KeyBuilder::face_aspects`] and
/// [`push_face_key`] (rule 19).
const FACE_ASPECT_EYES: u8 = 1;
const FACE_ASPECT_MOUTH: u8 = 2;
const FACE_ASPECT_BROWS: u8 = 4;
/// All three aspects — what an expression statement touches.
const FACE_ASPECT_ALL: u8 = FACE_ASPECT_EYES | FACE_ASPECT_MOUTH | FACE_ASPECT_BROWS;

fn blank_key(t: f64) -> Keyframe {
    Keyframe {
        t: t as f64,
        pose: None,
        x: None,
        y_off: None,
        scale: None,
        facing: None,
        face: None,
        // Mechanical enabling fix (Batch 30): the story model
        // gained `face_blend`; a blank key carries none. The
        // `face … blend <dur>` statement itself is the Rust DSL
        // agent's deliverable.
        face_blend: None,
        hold: None,
        // Mechanical enabling fix (Batch 31): the story model
        // gained `hold_flip`; a blank key carries none. The
        // `hold <kind> flip` statement itself is the Rust DSL
        // agent's deliverable.
        hold_flip: None,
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
                face_aspects: 0,
                face_line: None,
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
            fmt_num(t as f64)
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
    // The `yOff` field (rule 20) merges under the same law:
    // only jump keys carry it, so this branch is inert for
    // every other verb's keys.
    if let Some(y_off) = new_key.y_off {
        match ek.y_off {
            Some(eo) if eo != y_off => conflict("yOff", errors),
            Some(_) => {}
            None => ek.y_off = Some(y_off),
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
    // The `hold` field (rule 24) merges under the same law:
    // the three-state value compares WHOLE (a kind id string,
    // or `null` for `hold none`), so restating the same hold
    // merges silently and two different holds conflict.
    if let Some(hold) = &new_key.hold {
        match &ek.hold {
            Some(eh) if eh != hold => conflict("hold", errors),
            Some(_) => {}
            None => ek.hold = new_key.hold.clone(),
        }
    }
    // The `holdFlip` field (rule 27) merges under the same
    // law as its own field: only prop-hold keys carry it, so
    // this branch is inert for every other verb's keys.
    // Restating the same flip merges silently; a plain hold
    // against a flipped hold at one t (same kind, different
    // flip) conflicts on `holdFlip`.
    if let Some(flip) = new_key.hold_flip {
        match ek.hold_flip {
            Some(ef) if ef != flip => conflict("holdFlip", errors),
            Some(_) => {}
            None => ek.hold_flip = Some(flip),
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

/// A camera key under construction, with the line that
/// created it (for merge-conflict diagnostics, rule 17).
struct CameraKeyBuilder {
    key: CameraKey,
    line: usize,
}

/// Convert an authored camera number (parsed as f64) to the
/// f64 stored on a CameraKey, pinned to the canonical 6-decimal
/// surface. A raw `as f64` cast carries the f64 representation
/// error up (1.6 -> 1.60000002384...), which the 6dp canonical
/// pin in the dumpers hides for compiled bytes but the SAMPLER
/// then multiplies through: the PARITY-CAMERA section 5 screen
/// transform is exact after pinning, and an unpinned zoom lands
/// one 6dp step off (489.807604 vs 489.807605). Authored DSL
/// numbers live on the 6dp surface (the same doctrine as
/// dump_dsl.rs's num64 pinning and the AGENT-TEST F5 f64
/// ruling), so pin at conversion time.
fn cam_num(v: f64) -> f64 {
    ((v as f64) * 1e6).round() / 1e6
}

fn blank_camera_key(t: f64) -> CameraKey {
    CameraKey {
        t: cam_num(t),
        x: 0.0,
        y: 0.0,
        zoom: 1.0,
        ease: None,
        follow: None,
        cut: None,
    }
}

/// The ground line of the scene ACTIVE at time `t`
/// (rule 22): the last compiled cut with cut.t <= t, else the
/// opening scene. `cuts` holds only the cuts compiled SO FAR
/// (file order — the compiler's tracked-state doctrine), so a
/// cut authored later in the file is not seen here even when
/// its t is earlier.
fn active_ground_y(
    opening: &SceneSpec,
    cuts: &[(f64, usize, SceneSpec, Option<f64>)],
    t: f64,
) -> f64 {
    let mut ground = opening.ground_line_y;
    let mut best_t = f64::NEG_INFINITY;
    for (ct, _, cut_scene, _) in cuts {
        if *ct <= t && *ct > best_t {
            best_t = *ct;
            ground = cut_scene.ground_line_y;
        }
    }
    ground
}

/// The NOMINAL (x, y) a follow key carries (rule 22): the
/// followed member's tracked x at this statement, and the
/// active scene's ground-based centre `ground_line_y - 400`
/// (the sampling law's target formula, frozen at the key's
/// t). Both pinned through `cam_num` like every camera value.
fn follow_nominal(
    work: &HashMap<String, MemberWork>,
    opening: &SceneSpec,
    cuts: &[(f64, usize, SceneSpec, Option<f64>)],
    member: &str,
    t: f64,
) -> (f64, f64) {
    let tracked_x = work
        .get(member)
        .map(|w| w.tracked_x)
        .unwrap_or(0.0);
    (
        cam_num(tracked_x),
        cam_num(active_ground_y(opening, cuts, t) - 400.0),
    )
}

/// Merge `new_key` into the camera key list (rule 17): the
/// member merge law (rule 9) applied to camera keys. Camera
/// keys always carry x, y, and zoom, so an equal-t key merges
/// only when those fields agree; a field set to a different
/// value is a diagnostic naming both lines. `ease` is the one
/// partial field: it fills in when absent, and conflicts when
/// two different eases meet. `follow` (rule 22) is the second
/// partial field, with the same shape: a key carrying follow
/// fills it into an equal-t key that has none, the same
/// target merges silently, two different targets conflict,
/// and a key WITHOUT follow never clears an existing one.
/// `cut` (rule 26) is the third partial field, with follow's
/// shape minus the conflict case: a key carrying cut fills
/// it into an equal-t key that has none, an identical cut
/// merges silently, and a key WITHOUT cut never clears an
/// existing one (only `true` is ever stored, so two cuts at
/// one t always agree).
fn merge_camera_key(
    keys: &mut Vec<CameraKeyBuilder>,
    new_key: CameraKey,
    line: usize,
    errors: &mut Vec<String>,
) {
    let t = new_key.t;
    let existing = match keys.iter_mut().find(|kb| kb.key.t == t) {
        Some(e) => e,
        None => {
            keys.push(CameraKeyBuilder {
                key: new_key,
                line,
            });
            return;
        }
    };
    let first_line = existing.line;
    let ek = &mut existing.key;
    if ek.x != new_key.x {
        errors.push(format!(
            "line {line}: conflicting x for camera at t={} (already set on line {first_line})",
            fmt_num(t as f64)
        ));
    }
    if ek.y != new_key.y {
        errors.push(format!(
            "line {line}: conflicting y for camera at t={} (already set on line {first_line})",
            fmt_num(t as f64)
        ));
    }
    if ek.zoom != new_key.zoom {
        errors.push(format!(
            "line {line}: conflicting zoom for camera at t={} (already set on line {first_line})",
            fmt_num(t as f64)
        ));
    }
    if let Some(ease) = new_key.ease {
        match ek.ease {
            Some(ee) if ee != ease => {
                errors.push(format!(
                    "line {line}: conflicting ease for camera at t={} (already set on line {first_line})",
                    fmt_num(t as f64)
                ));
            }
            Some(_) => {}
            None => ek.ease = Some(ease),
        }
    }
    if let Some(follow) = new_key.follow {
        match &ek.follow {
            Some(ef) if *ef != follow => {
                errors.push(format!(
                    "line {line}: conflicting follow for camera at t={} (already set on line {first_line})",
                    fmt_num(t as f64)
                ));
            }
            Some(_) => {}
            None => ek.follow = Some(follow),
        }
    }
    if new_key.cut == Some(true) {
        ek.cut = Some(true);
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
    tracked_x: f64,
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
    /// Tracked face (EXPRESSIONS batch, rule 19): the face in
    /// effect before the next face statement — seeded LAZILY,
    /// on the member's first face statement, from the scene
    /// character's own head face (see [`scene_face_of`]); an
    /// expression statement replaces it, a granular statement
    /// merges style ids into it. `None` until seeded (scripts
    /// without face statements never seed it).
    tracked_face: Option<FaceSpec>,
    /// True once the member's first key has been created (the
    /// first-created key is x-completed, rule 3).
    first_key_created: bool,
    /// The member's first walk (file order), for the hold key
    /// (rule 10): (fromX, facing used, startT).
    first_walk: Option<(f64, Option<Facing>, f64)>,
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

/// The scene character's own head face — the tracked face's
/// seed (rule 19). An unknown preset id is already a
/// diagnostic by the time a face statement can run (the cast
/// checks / rule 18's builder) and the story is withheld, so
/// the neutral expression's face — which IS the registry
/// base face — stands in rather than panicking (mirrors the
/// TS compiler's `sceneFaceOf`).
fn scene_face_of(member: &CastMember) -> FaceSpec {
    match &member.character {
        CharacterRef::Preset(id) => resolve_preset(id)
            .map(|spec| spec.head.face)
            .unwrap_or_else(crate::expressions::base_face),
        CharacterRef::Inline(spec) => spec.head.face.clone(),
    }
}

/// Insert a face key (rule 19): like [`push_key`], but the
/// merge law works at ASPECT granularity. A key landing on an
/// existing key at the same t merges when the face statements
/// that wrote into that key touched disjoint aspects from
/// this statement's — the key's face is replaced by this
/// statement's (full tracked) face, which already carries the
/// earlier aspects — and is a conflict diagnostic, naming the
/// aspect and both lines, when an aspect repeats. A key no
/// face statement has touched yet (e.g. a pose key at the
/// same t) simply gains the face as a disjoint field.
/// Rule 26: the key's `faceBlend` rides WITH the face — a
/// statement carrying a blend sets it on the merged key, one
/// without leaves an existing blend standing, and two
/// DIFFERENT blends at one t are a conflict diagnostic (the
/// whole merge withheld, as for an aspect clash).
fn push_face_key(
    w: &mut MemberWork,
    mut key: Keyframe,
    aspects: u8,
    line: usize,
    member: &str,
    errors: &mut Vec<String>,
) {
    // Rule 3: the member's first created key is completed
    // with the tracked x, exactly as in push_key.
    if !w.first_key_created {
        w.first_key_created = true;
        if key.x.is_none() {
            key.x = Some(w.tracked_x as f64);
        }
    }
    let t = key.t;
    let existing = match w.keys.iter_mut().find(|kb| kb.key.t == t) {
        Some(e) => e,
        None => {
            w.keys.push(KeyBuilder {
                key,
                line,
                implicit_pose: false,
                generated: false,
                face_aspects: aspects,
                face_line: Some(line),
            });
            return;
        }
    };
    let clash = aspects & existing.face_aspects;
    if clash != 0 {
        let aspect = if clash & FACE_ASPECT_EYES != 0 {
            "eyes"
        } else if clash & FACE_ASPECT_MOUTH != 0 {
            "mouth"
        } else {
            "brows"
        };
        errors.push(format!(
            "line {line}: conflicting face for member '{member}' at t={}: the '{aspect}' aspect is already set by the face statement from line {} at the same t — two face statements at one t may only touch different aspects (eyes / mouth / brows), and an expression touches all three; merge the two statements or move one",
            fmt_num(t as f64),
            existing.face_line.unwrap_or(existing.line)
        ));
        return;
    }
    // Rule 26: faceBlend rides with the face (see the doc
    // above) — checked after the aspect law, before the face
    // is replaced, exactly as in the TS compiler's
    // insertFaceKey.
    if let Some(blend) = key.face_blend {
        match existing.key.face_blend {
            Some(existing_blend) if existing_blend != blend => {
                errors.push(format!(
                    "line {line}: conflicting face blend for member '{member}' at t={}: 'faceBlend' is set to {} here, but the key from line {} already sets it to {} — merge the two statements or move one",
                    fmt_num(t as f64),
                    fmt_num(blend),
                    existing.face_line.unwrap_or(existing.line),
                    fmt_num(existing_blend)
                ));
                return;
            }
            Some(_) => {}
            None => existing.key.face_blend = Some(blend),
        }
    }
    existing.key.face = key.face;
    existing.face_aspects |= aspects;
    if existing.face_line.is_none() {
        existing.face_line = Some(line);
    }
}

/// Build the [`SceneSpec`] for ONE `scene new` block (rule
/// 18), consuming THAT BLOCK's statements in file order (the
/// caller groups block lines under the header they follow —
/// rule 21 — and passes only this block's slice, plus, for
/// the first block, any block lines that precede the first
/// scene header) and pushing a diagnostic for every violation
/// (duplicates, unknown kinds / presets / poses, order
/// violations, a missing `ground`). Entries that fail a check
/// are skipped (or, for `ground`, placeholdered) so the
/// semantic phase can still run and collect further
/// diagnostics — the compile returns `Err` whenever any
/// diagnostic exists, so the built scene is only ever
/// returned for a fully valid block.
fn build_custom_scene(
    name: &str,
    scene_line: usize,
    stmts: &[Stmt],
    first_at_line: Option<usize>,
    errors: &mut Vec<String>,
) -> SceneSpec {
    let mut ground: Option<(usize, f64)> = None;
    let mut sky: Option<(usize, String)> = None;
    let mut ground_colour: Option<(usize, String)> = None;
    let mut horizon: Option<(usize, f64)> = None;
    let mut sun: Option<(usize, SunSpec)> = None;
    let mut weather: Option<(usize, WeatherKind, Option<WeatherIntensity>)> = None;
    let mut wall: Option<(usize, String)> = None;
    let mut props: Vec<PropPlacement> = Vec::new();
    let mut cast: Vec<CastMember> = Vec::new();

    for stmt in stmts {
        if !is_block_stmt(stmt) {
            continue;
        }
        let line = stmt_line(stmt);
        // Order law (rule 18): block lines sit after the
        // `scene new` line and before the first `at`.
        if line < scene_line {
            errors.push(format!(
                "line {line}: '{}' statement appears before the 'scene new' declaration",
                block_stmt_keyword(stmt)
            ));
            continue;
        }
        if let Some(at) = first_at_line {
            if line > at {
                errors.push(format!(
                    "line {line}: '{}' statement appears after the first 'at' statement (scene-block statements must come before all 'at' statements)",
                    block_stmt_keyword(stmt)
                ));
                continue;
            }
        }
        match stmt {
            Stmt::BlockGround { y, .. } => {
                if let Some((_first, _)) = ground {
                    errors.push(format!(
                        "line {line}: duplicate 'ground' line in the scene block (at most one is allowed)"
                    ));
                } else {
                    ground = Some((line, *y));
                }
            }
            Stmt::BlockSky { colour, .. } => {
                if let Some((_first, _)) = sky {
                    errors.push(format!(
                        "line {line}: duplicate 'sky' line in the scene block (at most one is allowed)"
                    ));
                } else {
                    sky = Some((line, colour.clone()));
                }
            }
            Stmt::BlockGroundColour { colour, .. } => {
                if let Some((_first, _)) = ground_colour {
                    errors.push(format!(
                        "line {line}: duplicate 'groundcolor' line in the scene block (at most one is allowed)"
                    ));
                } else {
                    ground_colour = Some((line, colour.clone()));
                }
            }
            Stmt::BlockHorizon { y, .. } => {
                if let Some((_first, _)) = horizon {
                    errors.push(format!(
                        "line {line}: duplicate 'horizon' line in the scene block (at most one is allowed)"
                    ));
                } else {
                    horizon = Some((line, *y));
                }
            }
            Stmt::BlockSun { x, y, r, colour, .. } => {
                if let Some((_first, _)) = sun {
                    errors.push(format!(
                        "line {line}: duplicate 'sun' line in the scene block (at most one is allowed)"
                    ));
                } else {
                    sun = Some((
                        line,
                        SunSpec {
                            x: *x,
                            y: *y,
                            r: *r,
                            colour: colour.clone(),
                        },
                    ));
                }
            }
            Stmt::BlockWeather { kind, intensity, .. } => {
                if let Some((_first, _, _)) = weather {
                    errors.push(format!(
                        "line {line}: duplicate 'weather' line in the scene block (at most one is allowed)"
                    ));
                } else {
                    // Batch 25 completion pin (PARITY-WEATHER
                    // section 3.1): the TS compiler checks the
                    // kind in buildCustomScene and reports at
                    // the BLOCK HEADER line with the scene
                    // named — this mirror reports identically
                    // (message + line), using this function's
                    // `scene_line` / `name`. The intensity
                    // (rule 27) is checked the same way,
                    // INDEPENDENTLY of the kind (the TS
                    // compiler's R24): both diagnostics can
                    // fire for one line, and the best-effort
                    // scene is built with whichever of the two
                    // values was legal (an unknown intensity
                    // builds the scene WITHOUT the field).
                    let kind_ok = match parse_weather_kind(kind) {
                        Some(k) => Some(k),
                        None => {
                            errors.push(format!(
                                "line {scene_line}: unknown weather '{kind}' in scene '{name}' (known: rain, snow)"
                            ));
                            None
                        }
                    };
                    let intensity_ok = match intensity {
                        None => None,
                        Some(tok) => match parse_weather_intensity(tok) {
                            Some(i) => Some(i),
                            None => {
                                errors.push(format!(
                                    "line {scene_line}: unknown weather intensity '{tok}' in scene '{name}' (known: light, heavy)"
                                ));
                                None
                            }
                        },
                    };
                    if let Some(k) = kind_ok {
                        weather = Some((line, k, intensity_ok));
                    }
                }
            }
            Stmt::BlockWall { colour, .. } => {
                if let Some((_first, _)) = wall {
                    errors.push(format!(
                        "line {line}: duplicate 'wall' line in the scene block (at most one is allowed)"
                    ));
                } else {
                    wall = Some((line, colour.clone()));
                }
            }
            Stmt::BlockProp {
                kind,
                id,
                x,
                y,
                scale,
                front,
                ..
            } => {
                let prop_kind = match parse_prop_kind(kind) {
                    Some(k) => Some(k),
                    None => {
                        errors.push(format!(
                            "line {line}: unknown prop kind '{kind}' (known: {})",
                            prop_kind_ids().join(", ")
                        ));
                        None
                    }
                };
                if props.iter().any(|p| p.id == *id) {
                    errors.push(format!(
                        "line {line}: duplicate prop id '{id}' (prop ids must be unique within the scene)"
                    ));
                    continue;
                }
                if let Some(s) = scale {
                    if !(0.25..=4.0).contains(s) {
                        errors.push(format!(
                            "line {line}: prop scale {} for '{id}' is outside the range 0.25..=4",
                            fmt_num(*s)
                        ));
                        continue;
                    }
                }
                // An unknown kind has no registry entry to
                // place; every other diagnosed prop is still
                // placed (the compile withholds the story on
                // any diagnostic, so placement is best-effort
                // bookkeeping only — mirroring the TS builder).
                if let Some(prop_kind) = prop_kind {
                    props.push(PropPlacement {
                        id: id.clone(),
                        kind: prop_kind,
                        x: *x,
                        y: *y,
                        scale: *scale,
                        // The layer is always spelled out on
                        // the built placement ('back' unless
                        // `front` was authored), mirroring the
                        // TS compiler's emission law.
                        layer: Some(if *front {
                            PropLayer::Front
                        } else {
                            PropLayer::Back
                        }),
                    });
                }
            }
            Stmt::BlockCast {
                preset,
                id,
                x,
                pose,
                facing,
                ..
            } => {
                if id == "camera" {
                    errors.push(format!(
                        "line {line}: member id 'camera' is reserved (it names the camera subject, not a cast member)"
                    ));
                    continue;
                }
                if id == "cut" {
                    errors.push(format!(
                        "line {line}: member id 'cut' is reserved (it names the scene-cut subject, not a cast member)"
                    ));
                    continue;
                }
                if cast.iter().any(|m| m.id == *id) {
                    errors.push(format!(
                        "line {line}: duplicate member id '{id}' in 'cast' (member ids must be unique within the scene)"
                    ));
                    continue;
                }
                // Unknown preset / pose ids are diagnostics,
                // but the member still joins the cast (with
                // the authored ids spelled out) so its `at`
                // statements do not cascade into unknown-
                // member diagnostics — mirroring the TS
                // builder, which always emits the member and
                // withholds the story on the diagnostic.
                if resolve_preset(preset).is_none() {
                    errors.push(format!(
                        "line {line}: unknown preset '{preset}' in 'cast' (known: {})",
                        PRESET_IDS.join(", ")
                    ));
                }
                // The pose is ALWAYS spelled out on a built
                // member: the authored id, or 'rest' when none
                // was authored (SPEC-PROPS's default — the
                // example scenes likewise spell 'rest' out;
                // the TS compiler's R13 emission law).
                let pose_id = pose.as_deref().unwrap_or("rest");
                if resolve_pose(pose_id).is_none() {
                    errors.push(format!(
                        "line {line}: unknown pose id '{pose_id}' for member '{id}'"
                    ));
                }
                cast.push(CastMember {
                    id: id.clone(),
                    character: CharacterRef::Preset(preset.clone()),
                    pose: Some(PoseRefOwned::Id(pose_id.to_string())),
                    x: *x,
                    scale: None,
                    facing: *facing,
                });
            }
            _ => {}
        }
    }

    let ground_y = match ground {
        Some((_, y)) => y,
        None => {
            errors.push(format!(
                "line {scene_line}: custom scene '{name}' is missing its required 'ground <y>' line"
            ));
            1500.0 // best-effort placeholder (the TS builder's) — the diagnostic already fails the compile
        }
    };

    // Background (rules 18 + 25): a `wall` line makes the
    // scene a ROOM — wall colour above the horizon line, the
    // block's groundcolor (default #C89B6D) as the floor
    // below — and a room NEVER has a sun: `wall` + `sun` is
    // the sun-indoors diagnostic, reported on the `scene new`
    // line in the build-phase style of rule 23's
    // unknown-weather pin, and the best-effort scene is built
    // as a room with the sun dropped. No `wall` line: the
    // rule-18 horizon background, byte-identical to before
    // Batch 27.
    let horizon_y = horizon.map(|(_, y)| y).unwrap_or(ground_y);
    let background = match wall {
        Some((_, wall_colour)) => {
            if sun.is_some() {
                // `dsl.sunIndoors` (the TS compiler's R20):
                // reported at the block's line with the TS
                // message verbatim, like rule 23's
                // unknown-weather completion pin.
                errors.push(format!(
                    "line {scene_line}: scene '{name}' has both a 'wall' line and a 'sun' line — a room has no sun; remove the 'sun' line (or the 'wall' line for an outdoor scene)"
                ));
            }
            BackgroundSpec::Room {
                wall: wall_colour,
                floor: ground_colour
                    .map(|(_, c)| c)
                    .unwrap_or_else(|| "#C89B6D".to_string()),
                horizon_y,
            }
        }
        None => BackgroundSpec::Horizon {
            sky: sky.map(|(_, c)| c).unwrap_or_else(|| "#BFE7FF".to_string()),
            ground: ground_colour
                .map(|(_, c)| c)
                .unwrap_or_else(|| "#8ED081".to_string()),
            horizon_y,
            sun: sun.map(|(_, s)| s),
        },
    };

    SceneSpec {
        name: name.to_string(),
        stage: StageSpec {
            width: 1080.0,
            height: 1920.0,
        },
        ground_line_y: ground_y,
        background,
        cast,
        props: if props.is_empty() {
            None
        } else {
            Some(props)
        },
        weather: weather.map(|(_, k, _)| k),
        // Rule 27: the intensity rides beside the kind; a
        // weather line with no third token leaves the field
        // absent (normal weight — byte-identical to Batch 25).
        weather_intensity: weather.and_then(|(_, _, i)| i),
    }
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
    // Only the story header is collected here; scene statements
    // are grouped into blocks and resolved below (rules 2, 18,
    // 21 — Batch 20 allows several, so a repeated scene
    // statement is another block, not a duplicate).
    let mut story_hdr: Option<(usize, String, f64)> = None;
    for stmt in &stmts {
        if let Stmt::Story {
            line,
            name,
            duration,
        } = stmt
        {
            if story_hdr.is_some() {
                errors.push(format!(
                    "line {line}: duplicate 'story' header (exactly one is allowed)"
                ));
            } else {
                story_hdr = Some((*line, name.clone(), *duration));
            }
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
    let first_line = stmt_line(&stmts[0]);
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

    // The first `at` line: scene-block lines must precede it
    // (rule 18's order law).
    let first_at_line = stmts
        .iter()
        .filter_map(|s| match s {
            Stmt::At { line, .. } => Some(*line),
            _ => None,
        })
        .min();

    // --- Scene blocks (rules 2, 18, 21) -------------------------
    // Group the scene declarations and their block lines: each
    // `scene` / `scene new` statement opens a block, and block
    // lines belong to the block they FOLLOW. Block lines before
    // the first header are orphans, resolved with the first
    // block below.
    struct SceneBlock {
        /// The header's physical line.
        line: usize,
        /// The block's name: the example id, or the authored
        /// `scene new` name (rule 21: names must be unique).
        name: String,
        /// True for the `scene new` (custom block) form.
        custom: bool,
        /// A custom block's own block lines, in file order.
        lines: Vec<Stmt>,
        /// Block lines that landed under an EXAMPLE block —
        /// they belong to no custom block and are diagnosed at
        /// resolution (the pre-Batch-20 orphan law).
        stray_lines: Vec<Stmt>,
        /// True for a custom block in a FORM-MIXED script
        /// (rule 21): the block is never built and is excluded
        /// from the union cast, the name lookup, and the
        /// duplicate-name check — the both-forms diagnostic
        /// already fails the compile.
        excluded: bool,
        /// The resolved scene, filled in at resolution.
        scene: Option<SceneSpec>,
    }
    let mut blocks: Vec<SceneBlock> = Vec::new();
    let mut orphans: Vec<Stmt> = Vec::new();
    for stmt in &stmts {
        match stmt {
            Stmt::Scene { line, id } => blocks.push(SceneBlock {
                line: *line,
                name: id.clone(),
                custom: false,
                lines: Vec::new(),
                stray_lines: Vec::new(),
                excluded: false,
                scene: None,
            }),
            Stmt::SceneNew { line, name } => blocks.push(SceneBlock {
                line: *line,
                name: name.clone(),
                custom: true,
                lines: Vec::new(),
                stray_lines: Vec::new(),
                excluded: false,
                scene: None,
            }),
            s if is_block_stmt(s) => match blocks.last_mut() {
                None => orphans.push(s.clone()),
                Some(b) if b.custom => b.lines.push(s.clone()),
                Some(b) => b.stray_lines.push(s.clone()),
            },
            _ => {}
        }
    }

    if blocks.is_empty() {
        errors.push(
            "line 1: missing 'scene' statement (expected 'scene <example-scene-id>')"
                .to_string(),
        );
        return Err(errors);
    }
    let single_block = blocks.len() == 1;

    // Form mixing (rule 18's both-forms law, held by Batch
    // 20): when both header forms appear, exactly one
    // diagnostic lands on the first `scene new` line, naming
    // the first example header (the props fixture's
    // both-scene-forms case), and the custom blocks are
    // excluded — never built, their lines ignored, exactly
    // as the pre-Batch-20 compiler ignored them.
    let first_example_info: Option<(usize, String)> = blocks
        .iter()
        .find(|b| !b.custom)
        .map(|b| (b.line, b.name.clone()));
    let first_custom_line: Option<usize> = blocks.iter().find(|b| b.custom).map(|b| b.line);
    let mixed_forms = first_example_info.is_some() && first_custom_line.is_some();
    if mixed_forms {
        let (eline, eid) = first_example_info.clone().expect("checked above");
        let nline = first_custom_line.expect("checked above");
        errors.push(format!(
            "line {nline}: both scene forms in one script — 'scene {eid}' (line {eline}) and 'scene new' here; a story uses either 'scene <example-scene-id>' or a 'scene new' block, never both"
        ));
        for block in &mut blocks {
            if block.custom {
                block.excluded = true;
            }
        }
    }

    // Resolve each block in order. Stray block lines (under an
    // example block, or before the first header when the first
    // block is an example scene) are diagnosed first, per
    // block: a single-block story keeps the pre-Batch-20
    // wording verbatim; a multi-block story names the block
    // the lines actually follow.
    for idx in 0..blocks.len() {
        let (line, name, custom) = {
            let b = &blocks[idx];
            (b.line, b.name.clone(), b.custom)
        };
        let mut strays: Vec<Stmt> = Vec::new();
        if !mixed_forms {
            if idx == 0 && !custom {
                strays.append(&mut orphans);
            }
            strays.append(&mut blocks[idx].stray_lines);
        }
        for stmt in &strays {
            let bline = stmt_line(stmt);
            if single_block {
                errors.push(format!(
                    "line {bline}: '{}' belongs to a custom scene block, but the scene was declared as the example scene '{name}' (a story uses either 'scene <example-scene-id>' or a 'scene new' block, never both)",
                    block_stmt_keyword(stmt)
                ));
            } else {
                errors.push(format!(
                    "line {bline}: '{}' belongs to a custom scene block, but it follows the example scene '{name}' (block lines belong to the 'scene new' block they follow)",
                    block_stmt_keyword(stmt)
                ));
            }
        }
        if custom && mixed_forms {
            // An excluded block (form-mixed script) is never
            // built: a placeholder keeps the resolution
            // invariants, and the exclusion flag keeps it out
            // of the union cast and the name lookup.
            blocks[idx].scene = Some(SceneSpec {
                name: name.clone(),
                stage: StageSpec {
                    width: 1080.0,
                    height: 1920.0,
                },
                ground_line_y: 1500.0,
                background: BackgroundSpec::Horizon {
                    sky: "#BFE7FF".to_string(),
                    ground: "#8ED081".to_string(),
                    horizon_y: 1500.0,
                    sun: None,
                },
                cast: Vec::new(),
                props: None,
                weather: None,
                weather_intensity: None,
            });
        } else if custom {
            // Orphan block lines before the first header join
            // the first block's slice (still in file order —
            // they precede the header), so build_custom_scene's
            // order law diagnoses them against the header line.
            let mut lines: Vec<Stmt> = Vec::new();
            if idx == 0 && !mixed_forms {
                lines.append(&mut orphans);
            }
            lines.append(&mut blocks[idx].lines);
            let scene = build_custom_scene(&name, line, &lines, first_at_line, &mut errors);
            blocks[idx].scene = Some(scene);
        } else {
            match resolve_example_scene(&name) {
                Some(scene) => blocks[idx].scene = Some(scene),
                None => {
                    errors.push(format!(
                        "line {line}: unknown scene '{name}' (example scenes only; known: {})",
                        example_scene_ids().join(", ")
                    ));
                    if idx == 0 || mixed_forms {
                        // The opening scene is unresolvable —
                        // or, in a form-mixed script, THE example
                        // scene the semantic phase runs against
                        // is: it has nothing to run against (the
                        // pre-Batch-20 behaviour).
                        return Err(errors);
                    }
                    // A later block: placeholder bookkeeping
                    // (the diagnostic already fails the compile)
                    // so the remaining blocks still resolve.
                    blocks[idx].scene = Some(SceneSpec {
                        name: name.clone(),
                        stage: StageSpec {
                            width: 1080.0,
                            height: 1920.0,
                        },
                        ground_line_y: 1500.0,
                        background: BackgroundSpec::Horizon {
                            sky: "#BFE7FF".to_string(),
                            ground: "#8ED081".to_string(),
                            horizon_y: 1500.0,
                            sun: None,
                        },
                        cast: Vec::new(),
                        props: None,
                        weather: None,
                        weather_intensity: None,
                    });
                }
            }
        }
    }

    // Duplicate block names (rule 21): cuts address scenes by
    // name, so a repeat is ambiguous. The first definition
    // wins for lookup; every repeat is a diagnostic on the
    // reusing block's header line, listing the names defined
    // so far (the TS compiler's wording). Excluded blocks
    // (form-mixed scripts) never register a name.
    for idx in 1..blocks.len() {
        if blocks[idx].excluded {
            continue;
        }
        let mut defined_so_far: Vec<&str> = Vec::new();
        for b in &blocks[..idx] {
            if !b.excluded && !defined_so_far.contains(&b.name.as_str()) {
                defined_so_far.push(b.name.as_str());
            }
        }
        if defined_so_far.contains(&blocks[idx].name.as_str()) {
            errors.push(format!(
                "line {}: duplicate scene name '{}' — scene names must be unique in a story (defined so far: {}); rename one of the scenes",
                blocks[idx].line,
                blocks[idx].name,
                defined_so_far.join(", ")
            ));
        }
    }

    let scene = blocks[0]
        .scene
        .clone()
        .expect("the opening block was resolved above");
    // The `at`-before-scene check runs against the LAST block
    // header: the blocks are a preamble, so every `at` must
    // follow all of them. (Single-block: the header's own line,
    // exactly as before.) In a form-mixed script it runs
    // against the first EXAMPLE header instead — the
    // pre-Batch-20 check, since the semantic phase runs
    // against the example blocks only.
    let scene_line = if mixed_forms {
        first_example_info
            .as_ref()
            .expect("a mixed script has an example block")
            .0
    } else {
        blocks
            .last()
            .expect("at least one block exists")
            .line
    };

    // The union cast (rule 21): every member of every block,
    // in first-appearance order across blocks. A member's
    // tracked state seeds from the FIRST block whose cast
    // contains them, and tracks emit in this order (rule 11
    // generalised across blocks; single-block: the scene's
    // cast order, exactly as before).
    let mut union_cast: Vec<CastMember> = Vec::new();
    for block in &blocks {
        if block.excluded {
            continue;
        }
        let block_scene = block.scene.as_ref().expect("every block was resolved");
        for member in &block_scene.cast {
            if !union_cast.iter().any(|m| m.id == member.id) {
                union_cast.push(member.clone());
            }
        }
    }
    // Scene lookup by name for `cut` (first definition wins;
    // excluded blocks never register).
    let find_scene = |name: &str| -> Option<SceneSpec> {
        blocks
            .iter()
            .find(|b| !b.excluded && b.name == name)
            .and_then(|b| b.scene.clone())
    };

    // --- Semantic phase (file order, rule 3) -------------------
    let mut work: HashMap<String, MemberWork> = HashMap::new();
    for member in &union_cast {
        work.insert(
            member.id.clone(),
            MemberWork {
                tracked_x: member.x,
                tracked_facing: member.facing,
                facing_authored: false,
                state_authored: false,
                tracked_pose: member.pose.clone(),
                tracked_face: None,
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

    // Scene cuts (rule 21), collected in file order as
    // (t, line, target scene, fade); sorted by t at
    // finalisation. The fade (rule 23) is `None` for a
    // hard cut.
    let mut cuts: Vec<(f64, usize, SceneSpec, Option<f64>)> = Vec::new();

    // Camera track (rule 17): keys under construction, plus the
    // tracked current frame (file order), seeded at the static
    // full-stage frame { x: 540, y: 960, zoom: 1 }. Batch 24
    // (rule 22): the tracked state gains the follow target
    // beside the frame — `None` while the camera is static.
    let mut cam_keys: Vec<CameraKeyBuilder> = Vec::new();
    let mut cam_tracked: (f64, f64, f64) = (540.0, 960.0, 1.0);
    let mut cam_tracked_follow: Option<String> = None;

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
        // Cut statements (rule 21): the subject is the
        // reserved word `cut`, never a cast member, so they
        // compile here, before the member lookup. They touch
        // no member state and no dialogue — only the cut list.
        if member_id == "cut" {
            if t < 0.0 || t > duration {
                errors.push(format!(
                    "line {line}: time {} is outside the story duration [0, {}]",
                    fmt_num(t),
                    fmt_num(duration)
                ));
                continue;
            }
            match action {
                Action::Cut { scene_name, fade } => {
                    if t == 0.0 {
                        errors.push(format!(
                            "line {line}: cut at t={} is not allowed: the first scene block already opens the story at t=0 — a cut must be later than 0",
                            fmt_num(t)
                        ));
                        continue;
                    }
                    let target = match find_scene(&scene_name) {
                        Some(scene) => scene,
                        None => {
                            let mut defined: Vec<&str> = Vec::new();
                            for b in &blocks {
                                if !b.excluded && !defined.contains(&b.name.as_str()) {
                                    defined.push(b.name.as_str());
                                }
                            }
                            errors.push(format!(
                                "line {line}: unknown scene '{scene_name}' in cut (defined scenes: {})",
                                defined.join(", ")
                            ));
                            continue;
                        }
                    };
                    if let Some((_, first_line, first_scene, _)) =
                        cuts.iter().find(|(ct, _, _, _)| *ct == t)
                    {
                        errors.push(format!(
                            "line {line}: conflicting cut at t={}: the cut from line {first_line} already cuts to '{}' at this t — a story can cut to only one scene at a time; move one of the cuts",
                            fmt_num(t),
                            first_scene.name
                        ));
                        continue;
                    }
                    if let Some(f) = fade {
                        if !(f > 0.0 && f <= 4.0) {
                            // Batch 25 completion pin (PARITY-WEATHER
                            // section 3.1): the TS parser's sentence,
                            // verbatim — the value formatted by
                            // fmt_num matches the authored token text
                            // for the pinned cases (5, 0).
                            errors.push(format!(
                                "line {line}: cut fade duration must be more than 0 and at most 4 seconds (got {})",
                                fmt_num(f)
                            ));
                            continue;
                        }
                    }
                    cuts.push((t, line, target, fade));
                }
                _ => {
                    // The parser only ever pairs the `cut`
                    // subject with the Cut action.
                }
            }
            continue;
        }
        // Camera statements (rule 17): the subject is the
        // reserved word `camera`, never a cast member, so they
        // compile here, before the member lookup. They touch
        // no member state and no dialogue.
        if member_id == "camera" {
            if t < 0.0 || t > duration {
                errors.push(format!(
                    "line {line}: time {} is outside the story duration [0, {}]",
                    fmt_num(t),
                    fmt_num(duration)
                ));
                continue;
            }
            match action {
                Action::CameraSet { x, y, zoom } => {
                    if !check_camera_zoom(line, zoom, &mut errors) {
                        continue;
                    }
                    let mut key = blank_camera_key(t);
                    key.x = cam_num(x);
                    key.y = cam_num(y);
                    key.zoom = cam_num(zoom);
                    merge_camera_key(&mut cam_keys, key, line, &mut errors);
                    cam_tracked = (x, y, zoom);
                    // Rule 22: a static key ends any follow.
                    cam_tracked_follow = None;
                }
                Action::CameraCut { x, y, zoom } => {
                    // Rule 26: one key at t carrying the
                    // target frame plus `cut: true` — the
                    // segment ENDING at it holds the previous
                    // state (the sampling law lives in the
                    // story model). The tracked state
                    // retargets exactly as for `set`, clearing
                    // any follow; a later `move` behaves as
                    // after a `set` (its start key carries the
                    // cut target, no cut flag).
                    if !check_camera_zoom(line, zoom, &mut errors) {
                        continue;
                    }
                    // Leading-cut seed (rule 26, coordinator
                    // ruling): a cut that is the script's first
                    // camera statement, at t > 0, first writes
                    // the tracked static seed at t=0 so the cut
                    // does not reach backwards.
                    if cam_keys.is_empty() && t > 0.0 {
                        let mut seed = blank_camera_key(0.0);
                        seed.x = cam_num(540.0);
                        seed.y = cam_num(960.0);
                        seed.zoom = cam_num(1.0);
                        merge_camera_key(&mut cam_keys, seed, line, &mut errors);
                    }
                    let mut key = blank_camera_key(t);
                    key.x = cam_num(x);
                    key.y = cam_num(y);
                    key.zoom = cam_num(zoom);
                    key.cut = Some(true);
                    merge_camera_key(&mut cam_keys, key, line, &mut errors);
                    cam_tracked = (x, y, zoom);
                    cam_tracked_follow = None;
                }
                Action::CameraFollow {
                    member: follow_member,
                    zoom,
                    smooth,
                } => {
                    // Rule 22: the followed name must be a cast
                    // member — the unknown-member diagnostic,
                    // worded exactly like a member statement's.
                    if !union_cast.iter().any(|m| m.id == follow_member) {
                        if single_block {
                            let known: Vec<&str> =
                                scene.cast.iter().map(|m| m.id.as_str()).collect();
                            errors.push(format!(
                                "line {line}: unknown member '{follow_member}' (not a cast member of scene '{}'; cast: {})",
                                scene.name,
                                known.join(", ")
                            ));
                        } else {
                            let known: Vec<&str> =
                                union_cast.iter().map(|m| m.id.as_str()).collect();
                            errors.push(format!(
                                "line {line}: unknown member '{follow_member}' (not a cast member of any scene in this story; cast: {})",
                                known.join(", ")
                            ));
                        }
                        continue;
                    }
                    // The key always carries an explicit zoom:
                    // the authored one (range-checked like any
                    // camera zoom) or the tracked camera zoom.
                    let zoom = match zoom {
                        Some(z) => {
                            if !check_camera_zoom(line, z, &mut errors) {
                                continue;
                            }
                            z
                        }
                        None => cam_tracked.2,
                    };
                    let (nx, ny) =
                        follow_nominal(&work, &scene, &cuts, &follow_member, t);
                    let mut key = blank_camera_key(t);
                    key.x = nx;
                    key.y = ny;
                    key.zoom = cam_num(zoom);
                    key.follow = Some(follow_member.clone());
                    if smooth {
                        key.ease = Some(Ease::Smooth);
                    }
                    merge_camera_key(&mut cam_keys, key, line, &mut errors);
                    cam_tracked = (nx, ny, zoom);
                    cam_tracked_follow = Some(follow_member);
                }
                Action::CameraMove {
                    x,
                    y,
                    zoom,
                    dur,
                    smooth,
                } => {
                    if !check_camera_zoom(line, zoom, &mut errors) {
                        continue;
                    }
                    if !check_span(line, t, dur, duration, "camera move", &mut errors) {
                        continue;
                    }
                    // Start key: the tracked current frame,
                    // easing the segment it starts when
                    // `smooth` is authored (rule 17). Rule 22:
                    // a move issued WHILE FOLLOWING writes its
                    // start key as a follow key for the same
                    // member — nominal x/y refreshed at the
                    // move's t, zoom the tracked zoom — so the
                    // segment before the move stays pure follow
                    // and this segment glides from the live
                    // member position to the target.
                    let mut start = blank_camera_key(t);
                    match &cam_tracked_follow {
                        Some(follow_member) => {
                            let (nx, ny) =
                                follow_nominal(&work, &scene, &cuts, follow_member, t);
                            start.x = nx;
                            start.y = ny;
                            start.zoom = cam_num(cam_tracked.2);
                            start.follow = Some(follow_member.clone());
                        }
                        None => {
                            start.x = cam_num(cam_tracked.0);
                            start.y = cam_num(cam_tracked.1);
                            start.zoom = cam_num(cam_tracked.2);
                        }
                    }
                    if smooth {
                        start.ease = Some(Ease::Smooth);
                    }
                    merge_camera_key(&mut cam_keys, start, line, &mut errors);
                    // Target key at t + dur (no ease: no
                    // segment is authored to start there).
                    let mut end = blank_camera_key(t + dur);
                    end.x = cam_num(x);
                    end.y = cam_num(y);
                    end.zoom = cam_num(zoom);
                    merge_camera_key(&mut cam_keys, end, line, &mut errors);
                    cam_tracked = (x, y, zoom);
                    // Rule 22: the move's static target ends
                    // any follow.
                    cam_tracked_follow = None;
                }
                _ => {
                    // The parser only ever pairs the `camera`
                    // subject with camera actions (set / move /
                    // follow / cut, with reset pre-expanded to
                    // set).
                }
            }
            continue;
        }
        let member = match union_cast.iter().find(|m| m.id == member_id) {
            Some(m) => m.clone(),
            None => {
                if single_block {
                    let known: Vec<&str> =
                        scene.cast.iter().map(|m| m.id.as_str()).collect();
                    errors.push(format!(
                        "line {line}: unknown member '{member_id}' (not a cast member of scene '{}'; cast: {})",
                        scene.name,
                        known.join(", ")
                    ));
                } else {
                    let known: Vec<&str> =
                        union_cast.iter().map(|m| m.id.as_str()).collect();
                    errors.push(format!(
                        "line {line}: unknown member '{member_id}' (not a cast member of any scene in this story; cast: {})",
                        known.join(", ")
                    ));
                }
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
            Action::HoldProp { kind, flip } => {
                // Rule 24 (HELD batch): one key at t carrying
                // the three-state `hold` field — Some(kind)
                // for `hold <kind>`, Some(None) for
                // `hold none`. An unknown kind drops the
                // statement (no key, no authored state),
                // exactly like an unknown expression (rule 19).
                // Rule 27 (REFINEMENTS): the key also carries
                // the companion `hold_flip` — `Some(flip)` as
                // parsed (`true` only for `hold <kind> flip`;
                // plain holds and `hold none` write `false`,
                // clearing both fields).
                if let Some(kind_id) = &kind {
                    if parse_prop_kind(kind_id).is_none() {
                        errors.push(format!(
                            "line {line}: unknown prop kind '{kind_id}' (known: {})",
                            prop_kind_ids().join(", ")
                        ));
                        continue;
                    }
                }
                w.state_authored = true; // rule 14, like the face verbs
                let mut key = blank_key(t);
                key.hold = Some(kind.clone());
                key.hold_flip = Some(flip);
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
            Action::Jump { dur, height } => {
                // Rule 20 (POSES+ batch): three ordinary keys —
                // launch {yOff 0, ease smooth}, apex at t+dur/2
                // {yOff -height, ease smooth}, landing at t+dur
                // {yOff 0, no ease} — pushed as ORDINARY keys
                // (never marked generated, mirroring TS R15)
                // under the ordinary merge law. The parser has
                // already rejected non-positive dur/height;
                // check_span adds the story-end bound. No
                // tracked state changes: the member lands where
                // it launched.
                if !check_span(line, t, dur, duration, "jump", &mut errors) {
                    continue;
                }
                w.state_authored = true; // rule 14, like move/walk
                let height = height.unwrap_or(90.0);
                let mut launch = blank_key(t);
                launch.y_off = Some(0.0);
                launch.ease = Some(Ease::Smooth);
                push_key(w, launch, line, &member_id, false, false, &mut errors);
                let mut apex = blank_key(t + dur / 2.0);
                apex.y_off = Some(-height);
                apex.ease = Some(Ease::Smooth);
                push_key(w, apex, line, &member_id, false, false, &mut errors);
                let mut landing = blank_key(t + dur);
                landing.y_off = Some(0.0);
                push_key(w, landing, line, &member_id, false, false, &mut errors);
            }
            Action::Dance { dur } => {
                // Rule 26 (TRANSITIONS batch): sugar writing
                // ORDINARY pose keys — dance-a at t, then
                // alternating dance-b / dance-a every 1.0s
                // while the key time is < t + dur — pushed as
                // ordinary keys (never marked generated) under
                // the plain merge law. The tracked pose ends
                // as the last written pose. The parser has
                // already rejected a non-positive duration;
                // the re-check mirrors the TS compiler (which
                // re-checks for hand-built ASTs) and is
                // unreachable from parsed scripts. NO span
                // check: the keys the loop produces are the
                // keys compiled, exactly as in the TS
                // compiler. It touches no tracked x / facing /
                // face.
                if !(dur > 0.0) {
                    errors.push(format!(
                        "line {line}: dance duration for member '{member_id}' must be positive, got {}",
                        fmt_num(dur)
                    ));
                    continue;
                }
                w.state_authored = true; // rule 14
                let end = t + dur;
                let mut i = 0usize;
                while t + (i as f64) < end {
                    let pose_id = if i % 2 == 0 { "dance-a" } else { "dance-b" };
                    let mut key = blank_key(t + (i as f64));
                    key.pose = Some(PoseRefOwned::Id(pose_id.to_string()));
                    push_key(w, key, line, &member_id, false, false, &mut errors);
                    w.tracked_pose = Some(PoseRefOwned::Id(pose_id.to_string()));
                    i += 1;
                }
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
            Action::FaceExpr { expression, blend } => {
                // Rule 26: the blend re-check first (the
                // parser diagnoses the same values; this
                // mirrors the TS compiler's re-check) — an
                // errored statement writes no key and changes
                // no tracked face.
                if let Some(b) = blend {
                    if !(b > 0.0) {
                        errors.push(format!(
                            "line {line}: face blend duration for member '{member_id}' must be positive, got {}",
                            fmt_num(b)
                        ));
                        continue;
                    }
                }
                // Rule 19: the registry's complete FaceSpec
                // replaces the tracked face (merged onto
                // nothing) and lands on one key. An unknown id
                // drops the statement (no key, no tracked
                // change, no authored state).
                let face = match expression_face(&expression) {
                    Some(face) => face,
                    None => {
                        errors.push(format!(
                            "line {line}: unknown expression '{expression}' for member '{member_id}' (known: {})",
                            EXPRESSION_IDS.join(", ")
                        ));
                        continue;
                    }
                };
                w.state_authored = true; // rule 14, like the facing verb
                w.tracked_face = Some(face.clone());
                let mut key = blank_key(t);
                key.face = Some(face);
                // Rule 26: the blend rides on the SAME key.
                key.face_blend = blend;
                push_face_key(w, key, FACE_ASPECT_ALL, line, &member_id, &mut errors);
            }
            Action::FaceStyles {
                eyes,
                mouth,
                brows,
                blend,
            } => {
                // Rule 26: the blend re-check, as on the
                // expression form — an errored statement
                // writes no key and changes no tracked face.
                if let Some(b) = blend {
                    if !(b > 0.0) {
                        errors.push(format!(
                            "line {line}: face blend duration for member '{member_id}' must be positive, got {}",
                            fmt_num(b)
                        ));
                        continue;
                    }
                }
                // Rule 19: validate every named aspect's style
                // first (an unknown style drops the statement
                // — no key, no tracked change), then merge the
                // style ids onto the tracked face.
                if eyes.is_none() && mouth.is_none() && brows.is_none() {
                    // The parser guarantees a non-empty aspect
                    // subset; this guards the seam if a future
                    // parser shape forgets.
                    errors.push(format!(
                        "line {line}: face statement for member '{member_id}' names no aspect — write 'face eyes <style>', 'face mouth <style>' and/or 'face brows <style>', or a named expression ('face happy')"
                    ));
                    continue;
                }
                let style_checks: [(&str, &Option<String>, &[&str]); 3] = [
                    ("eyes", &eyes, &EYE_STYLE_IDS),
                    ("mouth", &mouth, &MOUTH_STYLE_IDS),
                    ("brows", &brows, &BROW_STYLE_IDS),
                ];
                let mut styles_ok = true;
                for (aspect, style, valid) in &style_checks {
                    if let Some(style) = style {
                        if !valid.contains(&style.as_str()) {
                            errors.push(format!(
                                "line {line}: unknown {aspect} style '{style}' for member '{member_id}' (known {aspect} styles: {})",
                                valid.join(", ")
                            ));
                            styles_ok = false;
                        }
                    }
                }
                if !styles_ok {
                    continue;
                }
                w.state_authored = true; // rule 14, like the facing verb
                if w.tracked_face.is_none() {
                    w.tracked_face = Some(scene_face_of(&member));
                }
                let mut merged = w
                    .tracked_face
                    .clone()
                    .expect("tracked face seeded above");
                let mut aspects = 0u8;
                if let Some(style) = &eyes {
                    merged.eyes.style = style.clone();
                    aspects |= FACE_ASPECT_EYES;
                }
                if let Some(style) = &mouth {
                    merged.mouth.style = style.clone();
                    aspects |= FACE_ASPECT_MOUTH;
                }
                if let Some(style) = &brows {
                    merged.brows.style = style.clone();
                    aspects |= FACE_ASPECT_BROWS;
                }
                w.tracked_face = Some(merged.clone());
                let mut key = blank_key(t);
                key.face = Some(merged);
                // Rule 26: the blend rides on the SAME key.
                key.face_blend = blend;
                push_face_key(w, key, aspects, line, &member_id, &mut errors);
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
                // statement's own t/dur are f64 and convert up —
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
                            fmt_num(other.start as f64),
                            fmt_num(other.duration as f64)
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
            Action::CameraSet { .. }
            | Action::CameraMove { .. }
            | Action::CameraFollow { .. }
            | Action::CameraCut { .. } => {
                // Unreachable: camera actions are compiled in
                // the `member_id == "camera"` branch above, and
                // the parser only ever pairs them with the
                // `camera` subject. Kept as a defensive
                // diagnostic (not a panic) so a future parser
                // change fails as a compile error, not a crash.
                errors.push(format!(
                    "line {line}: camera action with member subject '{member_id}' (camera statements use the reserved 'camera' subject)"
                ));
                continue;
            }
            Action::Cut { .. } => {
                // Unreachable, like the camera arm above: cut
                // actions are compiled in the
                // `member_id == "cut"` branch, and the parser
                // only ever pairs them with the `cut` subject.
                errors.push(format!(
                    "line {line}: cut action with member subject '{member_id}' (cut statements use the reserved 'cut' subject)"
                ));
                continue;
            }
        }
    }

    if !errors.is_empty() {
        return Err(errors);
    }

    // --- Finalise tracks (rules 9–11) --------------------------
    let mut tracks: Vec<MemberTrack> = Vec::new();
    for member in &union_cast {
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

    // Rule 17: the camera track is emitted sorted by t, and
    // ONLY when at least one camera key was authored — a
    // script with no camera statement keeps the story's
    // `camera` field absent (SPEC-CAMERA's round-trip law).
    cam_keys.sort_by(|a, b| {
        a.key
            .t
            .partial_cmp(&b.key.t)
            .expect("camera key times are finite (parse-checked)")
    });
    let camera = if cam_keys.is_empty() {
        None
    } else {
        Some(cam_keys.into_iter().map(|kb| kb.key).collect())
    };

    // Rule 21: the `scenes` list exists ONLY when at least one
    // cut was authored — the opening entry at t=0 (the same
    // scene as `scene`) followed by one entry per cut, sorted
    // by t. A story with no cut keeps `scenes` absent, however
    // many blocks it declares, and compiles byte-identically
    // to its single-scene reading.
    let scenes = if cuts.is_empty() {
        None
    } else {
        let mut sorted = cuts;
        sorted.sort_by(|a, b| {
            a.0.partial_cmp(&b.0)
                .expect("cut times are finite (parse-checked)")
        });
        let mut list = vec![SceneCut {
            t: 0.0,
            scene: scene.clone(),
            fade: None,
        }];
        list.extend(sorted.into_iter().map(|(t, _, target, fade)| SceneCut {
            t,
            scene: target,
            fade,
        }));
        Some(list)
    };

    Ok(StorySpec {
        name: story_name,
        scene,
        scenes,
        duration,
        tracks,
        dialogue,
        camera,
    })
}

/// The camera zoom range check (rule 17): zoom must lie in
/// 0.5..=4 — the story model's validation range (SPEC-CAMERA),
/// mirrored here as a compile diagnostic, like rule 8's scale
/// range. Returns false (after pushing exactly one diagnostic)
/// when the zoom is unusable; the whole camera statement is
/// then dropped (no key, no tracked-state change).
fn check_camera_zoom(line: usize, zoom: f64, errors: &mut Vec<String>) -> bool {
    if !(0.5..=4.0).contains(&zoom) {
        errors.push(format!(
            "line {line}: camera zoom {} is outside the range 0.5..=4",
            fmt_num(zoom)
        ));
        return false;
    }
    true
}

/// Shared span check for `move` / `walk`: duration positive and
/// the segment end inside the story. Returns false (after
/// pushing exactly one diagnostic) when the span is unusable.
fn check_span(
    line: usize,
    t: f64,
    dur: f64,
    duration: f64,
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
