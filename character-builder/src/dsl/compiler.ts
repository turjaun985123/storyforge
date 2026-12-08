/**
 * storyforge / character-builder — dsl: the .story compiler.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-DSL.md (grammar + compilation law), with
 * tests/fixtures/story-golden.json as GROUND TRUTH wherever the spec
 * prose is ambiguous. The compiler's contract test is exact: the
 * canonical script (examples/the-wave.story) compiles to a StorySpec
 * that deep-equals the fixture's `story` — which is also, field for
 * field, the registry story in src/story/exampleStories.ts
 * (THE_WAVE). Pose ids stay ids in compiled keys exactly where the
 * fixture has ids; nothing is resolved or sampled here.
 *
 * compile(source) -> { story?, diagnostics }:
 *   - Parses via parse (./parser), resolves the scene by id
 *     from the example-scene registry — or, since Batch 15 (R13),
 *     BUILDS it from a `scene new` block when the script authors
 *     one — builds one MemberTrack per animated cast member, and
 *     validates the result with validateStory
 *     (src/story/validate.ts).
 *   - Diagnostics are collected, NEVER thrown and never fail-fast:
 *     every error the compiler can find is reported with its source
 *     line, and if ANY error-severity diagnostic exists the result
 *     carries NO story (no partial StorySpec, per SPEC-DSL).
 *
 * PARSER CONTRACT (the landed ./parser API, aligned in the DSL CI
 * round — INTEGRATION-DSL seam 2): the compiler consumes
 *   parse(source: string): { ast: DslAst, diagnostics }
 * from ./parser and adapts its `kind`-discriminated statements to
 * the internal `verb`-discriminated shapes below in exactly one
 * place (adaptStatement). Parser diagnostics (which include the
 * lexer's) are mapped to compiler diagnostics with code
 * 'dsl.parse'. The parser's AST is canonical; the shapes below are
 * this module's internal working form only.
 *
 * COMPILATION RULES AS IMPLEMENTED (fixture-pinned where noted):
 *
 * R1. EASE — `smooth` writes ease:'smooth' onto the key the
 *     statement ITSELF creates; for `move`, onto the move's START
 *     key. This OVERRIDES the SPEC-DSL prose ("ease onto the
 *     previous key"): the fixture's adult track carries the eases
 *     on the t=0 and t=4.5 keys — the very keys the `... smooth`
 *     statements at t=0 and t=4.5 create — and SPEC-STORY's law
 *     reads a key's ease as governing the segment STARTING at that
 *     key, so the author's `smooth` naturally describes the motion
 *     that starts with the statement's own key.
 *
 * R2. FIRST-KEY X COMPLETION — the first key created for a member
 *     (in FILE order), if it carries no x, is completed with the
 *     member's tracked x at that moment (initially the scene
 *     member's authored x). Fixture evidence: the adult's t=0 key
 *     is { t:0, pose:'rest', x:340, ease:'smooth' } — x 340 is the
 *     adult's scene x, authored by NO statement. Later keys are
 *     never x-completed (carry-forward resolution owns them).
 *
 * R3. PLACE — `at <t>: <m> place <x> [facing <dir>]` creates a key
 *     { t, x, facing?, pose? } where pose is the member's SCENE pose
 *     when that pose is a plain id (the spec's pin: hold/place keys
 *     carry the member's scene pose id). Fixture evidence: the kid's
 *     scene pose is the id 'rest', and the compiled hold key is
 *     { t:0, pose:'rest', x:940, facing:'left' }. When the scene
 *     pose is an inline CharacterPose the place key omits pose —
 *     carry-forward resolution fills it from the scene member.
 *     The carried pose is a DEFAULT, not an authored field (the
 *     statement's text never names it): an explicit `pose` statement
 *     at the same t overrides it instead of conflicting (AGENT-TEST
 *     fix round — morning-shift's `place` + `pose rest` at t=0).
 *     Two explicitly authored poses at the same t still conflict
 *     under R6.
 *
 * R4. TRACKED STATE — per member, tracked x starts at the scene x
 *     and tracked facing at the scene facing (default 'right').
 *     Statements update them in FILE order (not time order):
 *     place sets both; face / pose-facing set facing; move and walk
 *     set x to their target when they complete. `walk` compiles via
 *     generateWalkKeys with fromX = tracked x and facing = tracked
 *     facing ONLY IF a facing was explicitly authored for that
 *     member earlier in the file (place / face / pose-facing);
 *     otherwise the walk keys carry no facing (the generator's own
 *     law: no default facing). The Wave's kid is placed facing
 *     'left' at t=0, so its walk keys all carry facing 'left' —
 *     exactly the fixture's expanded keys.
 *
 * R5. HOLD KEY — after all statements, a member whose earliest key
 *     is not at t=0 gains an inserted hold key at t=0. Plain
 *     { t:0 } normally; when the member's first statement (file
 *     order) is a walk starting after 0, the hold additionally
 *     carries the scene pose id (when a plain id), the walk's
 *     fromX, and the walk's facing when one was used — the member
 *     stands at the walk's start, in the scene pose, until the walk
 *     begins (the fixture's holdKeyLaw, generalised). Members with
 *     no statements get no track.
 *
 * R6. MERGE — keys are inserted per member; a key landing on an
 *     existing key's t MERGES when the two set disjoint fields, and
 *     is a `dsl.keyConflict` error (both lines named) when they set
 *     the same field to different values. Same field, same value
 *     merges silently. Tracks are finally sorted by t and emitted
 *     in SCENE CAST ORDER (the fixture's track order is adult, kid —
 *     the cast order — although the script's first statement is the
 *     kid's).
 *
 * R7. VALIDATION — the assembled StorySpec runs through
 *     validateStory; its error issues become diagnostics (line =
 *     the member's first statement line when the issue names a
 *     track, the authoring `say` statement's line when the issue
 *     names a dialogue line — DIALOGUE batch — else the
 *     scene/story header line, else 0) and block the story; its
 *     warnings pass through as warning diagnostics and do not
 *     block.
 *
 * DSL v0.2 (SPEC-DSL-V02 — additive; R1–R7 unchanged):
 *
 * R8. TRANSITION `in` — `pose <id> in <dur> [smooth] [facing <dir>]`
 *     ARRIVES at the pose at t: a start key is written at t - dur
 *     carrying the member's pose BEFORE this statement (the tracked
 *     pose — the last pose the member was put into in file order,
 *     seeded from the scene pose; absent when neither exists, in
 *     which case the start key carries only its ease) with
 *     ease:'smooth' when `smooth` is given, and the arrival key at
 *     t carries the new pose and NO ease (the `smooth` is consumed
 *     by the start key — the segment it eases STARTS there, per R1's
 *     reading of SPEC-STORY). Merging at t - dur: an existing key
 *     must not carry a different pose (conflict error); its ease is
 *     overwritten when the statement gives one (`in` owns the
 *     segment it creates) and left alone otherwise. Errors:
 *     dur <= 0, t - dur < 0, and t - dur landing on a GENERATED key
 *     (a walk key or a move's end key — `dsl.transitionCollision`;
 *     v0.2 never rewrites generated keys). A transition whose
 *     start errors is dropped as a whole — no arrival key is
 *     authored and no tracked state changes (the same treatment
 *     as an unknown pose id; INTEGRATION-DSL-V02 ruling). Without
 *     `in`, pose statements behave exactly as v0.1.
 *
 * R9. HOLD — `hold <dur>` writes ONE key at t + dur carrying ONLY
 *     the tracked pose (a pose id stays an id; an inline tracked
 *     pose — e.g. the closing pose of a walk — is written inline),
 *     so the pose at t holds unchanged until t + dur. x/facing are
 *     never written (they carry forward naturally). Errors:
 *     dur <= 0, t + dur beyond the story duration, and nothing to
 *     hold (`dsl.holdWithoutState`). "Nothing to hold" is pinned
 *     by tests/fixtures/dsl-v02-golden.json (case
 *     hold-with-no-prior-state): the state a hold repeats is the
 *     state established by the member's prior AUTHORED statements
 *     (place/pose/move/walk/face) — scene-seeded defaults are
 *     resolution defaults, not an authored state, so a member
 *     whose first statement is `hold` has nothing to hold. (The
 *     pose the hold key writes is still the tracked pose, which
 *     may be the scene pose when an x/facing statement authored
 *     the state but no pose statement ran.) A member with no
 *     tracked pose at all likewise has nothing to hold. Merging
 *     at t + dur is the plain R6 merge: an existing key must agree
 *     on pose. Hold changes no tracked state.
 *
 * R10. WALK AUTO-FACING — a walk may carry an explicit
 *     `facing <dir>` suffix, which wins exactly as an authored
 *     facing does in R4. Otherwise, when the travel direction
 *     (fromX -> toX) OPPOSES the tracked facing, the member is
 *     turned to face the travel direction before the keys are
 *     generated, and the generated keys carry that facing (the
 *     moonwalk trap: scene facing left + walk right, or an earlier
 *     `face left` followed by a rightward walk). When the travel
 *     direction AGREES with the tracked facing — or the walk goes
 *     nowhere — nothing changes: v0.1's R4 law decides whether the
 *     keys carry facing. This opposition-only reading is what keeps
 *     v0.2 additive under SPEC-DSL-V02's regression law: the-wave
 *     and the four agent-test stories compile byte-identically
 *     (their walks either authored facing first or already travel
 *     with the tracked facing), while a moonwalking walk gains the
 *     facing its sampled motion always implied.
 *
 * Tracked pose (R8/R9): maintained in FILE order alongside tracked
 * x/facing — seeded from the scene member's pose (a PoseRef: plain
 * id or inline; absent = untracked), replaced by every pose
 * statement, by `place` when it actually carries the scene pose id
 * (R3), and by a walk (the closing generated key's inline pose).
 *
 * Dialogue (Batch 13, SPEC-DIALOGUE — additive; R1–R10 unchanged):
 *
 * R11. SAY — `say "<text>" for <dur>` appends a DialogueLine
 *     { memberId, text, start: t, duration: dur } to the story's
 *     dialogue list. Dialogue is NOT a track: a say statement never
 *     touches the member's drafts, tracked x/facing/pose, the R5
 *     hold key, or R9's authored-state condition. Errors: a line
 *     whose end (t + dur) exceeds the story duration
 *     (`dsl.sayPastEnd`), and a line overlapping an existing line
 *     OF THE SAME MEMBER (`dsl.sayOverlap`, both source lines
 *     named) — lines of DIFFERENT members may overlap freely (the
 *     caption renderer shows the latest). The emitted list is
 *     sorted by (start, memberId) regardless of file order, and is
 *     [] when the script has no say statements, so v0.1/v0.2
 *     scripts compile byte-identically apart from the (empty)
 *     dialogue field every story now carries. Text emptiness and
 *     the remaining dialogue invariants are validateStory's job
 *     (R7), checked on the assembled story exactly like tracks.
 *
 * Camera (Batch 14, SPEC-CAMERA — additive; R1–R11 unchanged):
 *
 * R12. CAMERA — `camera set <x> <y> zoom <z>`, `camera move to
 *     <x> <y> zoom <z> over <dur> [smooth]` and `camera reset`
 *     compile to the story's CameraKey list. Camera statements are
 *     NOT member statements: they touch no member drafts, no
 *     member tracked state and no dialogue. The compiler keeps a
 *     tracked camera state in FILE order, seeded with the static
 *     frame { x: 540, y: 960, zoom: 1 }: `set` writes one key at t
 *     with the given state (and retargets the tracked state);
 *     `reset` is `set 540 960 zoom 1`; `move` writes a key at t
 *     carrying the CURRENT tracked state — with ease:'smooth' when
 *     `smooth` is given (R1's reading: the ease governs the segment
 *     starting at that key) — plus the target key at t + dur, and
 *     retargets the tracked state to the target. A move whose end
 *     (t + dur) exceeds the story duration is an error
 *     (`dsl.cameraPastEnd`) and the whole move is dropped (no keys,
 *     no retarget), as is a move with a non-positive duration
 *     (`dsl.badCameraMove`). Keys merge under the same law as
 *     member keys (R6): a key landing on an existing key's t merges
 *     disjoint (or equal) fields and is a `dsl.keyConflict` error
 *     — both lines named — when a field (x / y / zoom / ease) is
 *     set to two different values. The emitted list is sorted by t.
 *     The StorySpec `camera` field is ABSENT when the script has
 *     no camera statements, so v0.1/v0.2/dialogue scripts compile
 *     byte-identically. Zoom range, key-time range and strictly
 *     increasing t are validateStory's job (R7) on the assembled
 *     story; the sample-time centre clamp is the sampler's, never
 *     applied to the stored keys.
 *
 * Props + custom scenes (Batch 15, SPEC-PROPS — additive; R1–R12
 * unchanged, and example-scene scripts compile byte-identically):
 *
 * R13. SCENE BLOCK — a script uses EITHER `scene <example-id>` OR
 *     a scene block (`scene new <name>` + ground/sky/groundcolor/
 *     horizon/sun/prop/cast lines); both forms in one script are an
 *     error (`dsl.sceneBothForms`). When a block is present the
 *     compiler BUILDS the SceneSpec:
 *     - Stage is always 1080x1920 (v0.3). `ground <y>` is REQUIRED
 *       (`dsl.missingGround` when absent).
 *     - BACKGROUND DECISION: a custom scene ALWAYS compiles to a
 *       'horizon' background — sky colour above the horizon, ground
 *       colour below it — never 'flat'. Defaults: sky #BFE7FF,
 *       ground colour #8ED081, horizon = the ground line; the sun
 *       is included only when a `sun` line was authored.
 *     - `cast <preset> as <member> at <x> [pose <id>] [facing
 *       <dir>]`: the member's `character` is the preset id itself,
 *       exactly as the example scenes author it (preset resolution
 *       to a CharacterSpec is the scene-assembly layer's job, never
 *       the compiler's). The pose is emitted ALWAYS — the authored
 *       pose id, or 'rest' when none was authored (the spec's
 *       default; the example scenes likewise spell 'rest' out).
 *       Facing is emitted only when authored (absent = 'right',
 *       the scene model's default). Unknown preset / pose ids are
 *       errors (`dsl.unknownPreset` / `dsl.unknownPose`); a member
 *       id of 'camera' is an error (`dsl.reservedMemberId` — the
 *       word is the camera subject, so such a member could never
 *       be addressed); duplicate member ids are an error
 *       (`dsl.duplicateMemberId`).
 *     - `prop <kind> as <id> at <x> <y> [scale <s>] [front]`: a
 *       PropPlacement { id, kind, x, y, layer } with layer 'front'
 *       when authored, else 'back'; `scale` is emitted only when
 *       authored (absent = 1, the scene model's default). Unknown
 *       kinds are an error (`dsl.unknownPropKind`, against
 *       PROP_KINDS below — derived from the props registry's
 *       PROP_KIND_IDS, Batch 28); duplicate prop ids are an error
 *       (`dsl.duplicatePropId`). Prop ids and member ids are
 *       SEPARATE namespaces (SPEC-PROPS): the same id may name a
 *       prop and a member. The scene's `props` field is ABSENT
 *       when the block authors no props. Prop scale range and the
 *       remaining placement invariants are scene validation's job
 *       (validateStory -> validateScene, via R7).
 *     All member/camera/dialogue statements then refer to the
 *     custom cast exactly as they refer to an example scene's.
 *
 * Expressions (Batch 18, SPEC-EXPRESSIONS — additive; R1–R13
 * unchanged):
 *
 * R14. FACE STATEMENTS — `face <expression-id>` and `face eyes
 *     <style> [mouth <style>] [brows <style>]` each write ONE key
 *     at t carrying a FULL resolved FaceSpec (Keyframe.face);
 *     sampling treats face as a step track (the model's law, not
 *     the compiler's). The compiler keeps a TRACKED FACE per member
 *     beside tracked pose/x/facing, seeded LAZILY — on the member's
 *     first face statement — from the scene character's own head
 *     face (resolveCharacter(member).head.face, deep-copied), so
 *     scripts without face statements never touch it and compile
 *     byte-identically. An expression statement REPLACES the
 *     tracked face with the registry's complete FaceSpec for the id
 *     (src/story/expressions.ts — merged onto nothing); an unknown
 *     id is `dsl.unknownExpression`, listing the known ids. A
 *     granular statement merges ONLY the named aspects' STYLE ids
 *     onto the tracked face (openness / gaze / raise / placement
 *     carry); an unknown style is `dsl.unknownFaceStyle`, listing
 *     the valid styles for that aspect, and drops the statement.
 *     The merge law at a shared t works at ASPECT granularity (the
 *     spec's pin): two face statements at the same t for one member
 *     merge when they touch disjoint aspects — the merged key's
 *     face is the tracked face, which already carries the earlier
 *     statement's aspects — and touching the same aspect twice is
 *     `dsl.keyConflict`, both lines named. An expression touches
 *     ALL aspects, so it conflicts with any other face statement at
 *     its t. Face keys merge with other verbs' keys at the same t
 *     as a disjoint field, and R2's first-key x completion applies
 *     to them exactly as to any key. A face statement authors state
 *     for R9, like the facing verb. (The v0.1 `face left|right`
 *     verb is untouched: the parser disambiguates by the token
 *     after `face` — left/right = facing, eyes/mouth/brows =
 *     granular, any other word = an expression id.)
 *
 * Poses+ & vertical motion (Batch 19, SPEC-POSES-PLUS — additive;
 * R1–R14 unchanged):
 *
 * R15. JUMP — `jump for <dur> [height <n>]` is sugar writing THREE
 *     ordinary keys (never marked generated, so a transition `in`
 *     may land on them and the plain R6 merge law governs them):
 *       t            { yOff: 0,        ease: 'smooth' }   (launch)
 *       t + dur / 2  { yOff: -height,  ease: 'smooth' }   (apex)
 *       t + dur      { yOff: 0 }                          (landing)
 *     `height` defaults to 90 stage pixels and is written NEGATED
 *     on the apex key (yOff is down-positive stage space; negative
 *     is up). The launch and landing keys carry EXPLICIT yOff 0 —
 *     canonical JSON emits yOff whenever a key carries it, 0
 *     included, so the arc's endpoints are pinned in the compiled
 *     story, not left to carry-forward. Both arc segments ease
 *     smooth (the launch key's ease governs launch→apex, the apex
 *     key's ease governs apex→landing — the spec's symmetric-arc
 *     pin); the landing key carries no ease. `yOff` joins
 *     KEY_FIELDS, so a jump key landing on an existing key at the
 *     same t merges when disjoint and is a `dsl.keyConflict` error
 *     (both lines named) when the other key already sets a
 *     different yOff (or a different ease) — and vice versa: a
 *     later statement setting yOff's neighbours on a jump key is
 *     governed by the same law. Errors: a non-positive duration
 *     or height is `dsl.badJump`, the authored value in the
 *     message (the parser diagnoses the same values first for
 *     scripts that come through it; this check covers hand-built
 *     ASTs), and an errored jump writes NO keys. A jump authors
 *     state for R9. It touches no tracked x/facing/pose — `pose
 *     jump` is a separate, ordinary pose statement the author
 *     pairs with it explicitly. Scripts without jump statements
 *     compile byte-identically (no key gains a yOff field).
 *
 * Multi-scene stories (Batch 20, SPEC-SCENES — additive; R1–R15
 * unchanged, and single-scene scripts compile byte-identically):
 *
 * R16. SCENE SELECTIONS + CUTS — a script may carry SEVERAL scene
 *     selections before its statements (each a `scene
 *     <example-id>` header or a `scene new <name>` block); the
 *     FIRST is the opening scene and lands in StorySpec.scene
 *     exactly as before. All selections share ONE form: a script
 *     mixing an example header with a scene block is still
 *     `dsl.sceneBothForms` (R13) — SPEC-SCENES' prose allows each
 *     block either form, but the canonical props-golden
 *     both-scene-forms case pins mixing as an error, and fixtures
 *     win. Scene NAMES must be unique across the selections
 *     (`dsl.duplicateSceneName`; a custom scene's name is its
 *     authored name, an example scene's name is its example id).
 *     `at <t>: cut to <scene-name>` is a story-level statement —
 *     no member, no track, no tracked state. Its law: t must be
 *     > 0 (`dsl.badCut` — the first block already opens the story
 *     at t=0); the name must be one of the defined scenes
 *     (`dsl.unknownCutScene`, listing them); two cuts at the same
 *     t are `dsl.cutConflict` (both lines named). Cutting to the
 *     currently active scene is legal (a re-cut). The compiled
 *     StorySpec gains `scenes` ONLY when at least one cut
 *     compiled: [{ t: 0, scene: <opening> }, ...cuts sorted by t],
 *     each entry's scene the named selection's built SceneSpec —
 *     so the first entry's scene always equals StorySpec.scene.
 *     A defined scene that is never cut to is inert (built and
 *     validated like any block, but absent from `scenes`).
 *     MEMBER UNIVERSE: statements may address any member of ANY
 *     selection's cast. Per-member compiler state (tracked
 *     x/facing/pose/face, hold keys) is seeded from the member's
 *     FIRST appearance in selection order (the opening scene's
 *     cast first) — tracks are global and absolute-time, so a
 *     member's keys mean the same thing on both sides of a cut;
 *     which scene's member record SAMPLING seeds from at a given
 *     t is the sampler's law (the active scene's), not the
 *     compiler's. Tracks are emitted in first-appearance order.
 *     The unknown-member diagnostic lists the union cast when the
 *     story has several scenes (the single-scene wording is
 *     unchanged). `cut` joins `camera` as a reserved member id in
 *     scene blocks (`dsl.reservedMemberId`): the word opens a cut
 *     in member position, so such a member could never be
 *     addressed.
 *
 * Camera follow (Batch 24, SPEC-CAMERA-FOLLOW — additive; R1–R16
 * unchanged, and scripts without `camera follow` compile
 * byte-identically):
 *
 * R17. CAMERA FOLLOW — `camera follow <member> [zoom <z>] [smooth]`
 *     writes ONE camera key at t carrying `follow: <memberId>`.
 *     The key's x / y are NOMINAL ONLY (SPEC-CAMERA-FOLLOW: the
 *     fields stay present for shape stability; sampling ignores
 *     them while follow is active): x is the followed member's
 *     TRACKED x at this statement (file order, R4's state), and y
 *     is the ground-based centre of the scene ACTIVE at t — the
 *     last compiled cut with cut.t <= t (else the opening scene) —
 *     as groundLineY - 400, mirroring the sampling law's target
 *     formula. The key always carries an EXPLICIT zoom: the
 *     authored `zoom <z>` when given, else the tracked camera zoom
 *     (R12's file-order state, seeded { 540, 960, 1 }); `smooth`
 *     writes ease:'smooth' onto the created key (R1's reading, as
 *     for every camera verb). An unknown member is
 *     `dsl.unknownMember`, worded exactly like a member statement's
 *     (the union-cast wording in multi-scene stories). The tracked
 *     camera state gains the follow target beside x/y/zoom:
 *     `set` / `reset` clear it (they write static keys), a later
 *     `follow` replaces it, and a `move` issued WHILE FOLLOWING
 *     writes its start key as a follow key for the same member
 *     (its nominal x/y refreshed at the move's t, its zoom the
 *     tracked zoom) before writing the static target key and
 *     clearing the follow — under the function-evaluation sampling
 *     law this makes the segment before the move pure follow and
 *     the move's own segment a glide from the live member position
 *     to the target, never a blend toward a stale static point.
 *     `follow` joins CAMERA_FIELDS, so the R12 merge law covers
 *     it: a follow landing on an existing key at the same t merges
 *     as a disjoint field, and two different follow targets at one
 *     t are a `dsl.keyConflict`. Follow keys otherwise behave
 *     exactly like camera keys: sorted by t at emission, absent
 *     `camera` field law unchanged, zoom range and key-time range
 *     left to validateStory (R7).
 *
 * Weather + fade cuts (Batch 25, SPEC-WEATHER — additive; R1–R17
 * unchanged, and scripts with no weather line and no fade compile
 * byte-identically):
 *
 * R18. WEATHER + FADE — a scene block may carry ONE `weather
 *     <kind>` line (a block scalar, like ground/sky/horizon). The
 *     parser records the kind word verbatim; the compiler checks
 *     it in buildCustomScene: 'rain' and 'snow' are the legal
 *     kinds, anything else is `dsl.unknownWeather` (known kinds
 *     listed), and the scene is still built best-effort WITHOUT a
 *     weather field. A legal kind lands on the built SceneSpec as
 *     `weather` (the scene model's WeatherKind); absence stays
 *     absent — the example scenes author none, and no other scene
 *     field changes. Weather exists only in scene blocks: the
 *     example-scene form has no block, so there is nothing to
 *     check for it.
 *     `cut to <scene-name> fade <dur>` writes the fade onto the
 *     compiled SceneCut (`fade` emitted only when authored; the
 *     opening t=0 entry never carries one). The range law is
 *     0 < fade <= 4 (SPEC-WEATHER): the parser diagnoses an
 *     out-of-range value first (authored value in the message);
 *     the compiler re-checks here — `dsl.badCutFade` — for ASTs
 *     that did not come through the parser, and an errored cut
 *     writes NO cut draft (it neither cuts nor occupies its t for
 *     the R16 conflict check). The fade changes no compilation
 *     state: tracks, dialogue, camera and the active-scene
 *     computation (R17's validCuts) are exactly as for a hard cut
 *     — the overlay alpha is derived view state (sample.ts
 *     fadeAlphaAt), never compiled.
 *
 * Held props (Batch 26, SPEC-HELD — additive; R1–R18 unchanged,
 * and scripts with no held-prop statement compile byte-identically):
 *
 * R19. HOLD PROP — `hold <prop-kind>` / `hold none` write ONE key
 *     at t carrying the keyframe `hold` field: the prop kind id,
 *     or null for `hold none` (explicitly empty-handed; the string
 *     'none' is never stored — the parser maps the word to null).
 *     The form is told apart from R9's `hold <dur>` sugar by the
 *     argument token (word = prop form, number = duration); R9 is
 *     untouched. The kind is validated against PROP_KINDS (the
 *     same list the `prop` scene lines check): an unknown kind is
 *     `dsl.unknownPropKind` — the prop-kind error family — and the
 *     errored statement writes NO key. `hold` joins KEY_FIELDS, so
 *     the key merges under the plain R6 law as ONE field: a hold
 *     landing on an existing key at the same t merges when disjoint
 *     (or equal — the same kind restated, or null on null) and is
 *     a `dsl.keyConflict` error (both lines named) when two
 *     different holds land on one t. Sampling treats hold as a
 *     STEP track like facing/face (the model's law, not the
 *     compiler's): the latest hold key at or before t wins, and
 *     before any hold key the member holds nothing. A hold-prop
 *     statement authors state for R9, like the face and jump
 *     verbs. It touches no tracked x/facing/pose/face. A "give" is
 *     two statements at the same t on DIFFERENT members (the
 *     giver's `hold none`, the receiver's `hold <kind>`) — each
 *     member's track merges independently, so the exchange needs
 *     no special law.
 *
 * Interiors (Batch 27, SPEC-INTERIORS — additive; R1–R19
 * unchanged, and blocks with no `wall` line compile
 * byte-identically):
 *
 * R20. WALL / ROOM BACKGROUND — a scene block may carry ONE
 *     `wall <#hex>` line (a block scalar, like ground/sky/
 *     horizon; the parser records the colour verbatim and the
 *     at-most-one law is its duplicate diagnostic). Its presence
 *     AMENDS R13's background decision for that block: instead of
 *     'horizon', buildCustomScene emits a 'room' background
 *     { kind: 'room', wall, floor, horizonY } — wall is the
 *     authored colour; floor is the block's `groundcolor`, with
 *     an INDOOR default of #C89B6D when no groundcolor line was
 *     authored (not the horizon ground default #8ED081);
 *     horizonY follows the horizon law (the `horizon` line, else
 *     the ground line). A `sky` line in a wall block is simply
 *     unused (the room has no sky field). A room NEVER has a sun:
 *     a block carrying BOTH `wall` and `sun` is an error,
 *     `dsl.sunIndoors`, reported at the block's line (the
 *     block-scalar diagnostics' convention, as for R18's weather),
 *     and the best-effort scene is still built as a room WITHOUT
 *     the sun (the story is withheld anyway). Blocks without a
 *     `wall` line take the R13 horizon path untouched — same
 *     fields, same defaults, same bytes.
 *
 * Transitions (Batch 30, SPEC-TRANSITIONS — additive; R1–R20
 * unchanged, and scripts with no blend / dance / camera-cut
 * statement compile byte-identically):
 *
 * R21. FACE BLEND — the Batch-18 face forms gain an optional
 *     trailing `blend <dur>`: `face <expression-id> blend <dur>`
 *     and `face eyes <style> [...] blend <dur>` write the face
 *     key exactly as R14 does, plus `faceBlend: <dur>` on the
 *     SAME key (Keyframe.faceBlend — a plain number field beside
 *     `face`, not part of the FaceSpec). The blend is a SAMPLING
 *     law (SPEC-TRANSITIONS §1: inside [t, t + dur) the sampled
 *     face lerps its numeric fields from the previously resolved
 *     face to this key's face, style ids switching at u = 0.5);
 *     the compiler only stores it. Merge law: faceBlend rides
 *     WITH the face through insertFaceKey — a face statement
 *     carrying a blend sets it on the merged key; one without
 *     leaves an existing blend standing; two DIFFERENT blends at
 *     one t (on aspect-disjoint face statements) are a
 *     `dsl.keyConflict`, both lines named, exactly like a field
 *     conflict — the aspect law governs the face itself,
 *     unchanged. The v0.1 `face left|right` form takes no blend
 *     (the parser has no blend slot on it; facing never blends).
 *     Errors: a non-positive blend is `dsl.badFaceBlend`, the
 *     authored value in the message (the parser diagnoses the
 *     same values first for scripts that come through it; this
 *     check covers hand-built ASTs), and an errored statement
 *     writes NO key and changes no tracked face — the jump
 *     treatment (R15). A blend statement authors state for R9,
 *     exactly as its underlying face statement does.
 *
 * R22. DANCE — `dance for <dur>` is sugar writing ORDINARY pose
 *     keys (never marked generated, so a transition `in` may land
 *     on them and the plain R6 merge law governs them): dance-a
 *     at t, then alternating dance-b / dance-a every 1.0s while
 *     the key time is < t + dur (`dance for 3.5` at t=2 writes
 *     keys at 2, 3, 4, 5; `dance for 5` at t=2 writes 2..6). The
 *     tracked pose ends as the LAST written pose (dance-a for an
 *     odd key count, dance-b for an even one). A key landing on
 *     an existing key at the same t merges when disjoint and is
 *     a `dsl.keyConflict` when the other key sets a different
 *     pose — the dance has no special collision law. Errors: a
 *     non-positive duration is `dsl.badDance`, the authored
 *     value in the message (parser first, compiler re-check —
 *     the R15 pattern), and an errored dance writes NO keys. A
 *     dance authors state for R9. It touches no tracked
 *     x/facing/face.
 *
 * R23. CAMERA CUT — `camera cut to <x> <y> zoom <z>` writes ONE
 *     camera key at t carrying { x, y, zoom, cut: true } and
 *     retargets the tracked camera state to the target (clearing
 *     any follow, like `set`). The cut is a SAMPLING law
 *     (SPEC-TRANSITIONS §3): the segment ENDING at a cut key
 *     holds the starting key's resolved centre/zoom instead of
 *     gliding, and the cut key's state applies at its t. `cut`
 *     joins CAMERA_FIELDS (stored as the boolean true; absent =
 *     no cut), so the R12 merge law covers it: a cut key landing
 *     on an existing key at the same t merges as a disjoint field
 *     and agrees silently with an identical cut. A `move` issued
 *     after a cut behaves exactly as after a `set` (its start key
 *     carries the tracked — cut target — state, no cut flag: the
 *     flag belongs to the key the `cut` statement created). Cut
 *     takes explicit x/y/zoom only — there is no follow form.
 *     Zoom range and key-time range remain validateStory's job
 *     (R7), as for every camera verb.
 *     LEADING-CUT SEED (Batch 30 coordinator ruling, recorded in
 *     INTEGRATION-TRANSITIONS.md): when a `cut` is the FIRST
 *     camera statement of the script (no camera key written yet)
 *     and its t > 0, the compiler first writes the tracked static
 *     seed key { t: 0, x: 540, y: 960, zoom: 1 } — the R12 tracked
 *     state materialised as a key, exactly as `move` materialises
 *     its start key. Without it the sampler's before-first law
 *     would hold the cut key's state backwards over [0, t) and
 *     the cut would never be visible. A cut at t = 0 needs no
 *     seed (nothing precedes it), and a cut after any earlier
 *     camera key holds that key's state per the segment law.
 *
 * Refinements (Batch 31, SPEC-REFINEMENTS — additive; R1–R23
 * unchanged, and scripts with no intensity word and no `flip`
 * compile byte-identically):
 *
 * R24. WEATHER INTENSITY — the scene block's `weather` line gains
 *     an optional intensity word: `weather rain heavy`,
 *     `weather snow light`. The parser records the word verbatim
 *     (SceneBlock.weatherIntensity); the compiler checks it in
 *     buildCustomScene beside the kind (R18): 'light' and 'heavy'
 *     are the legal intensities, anything else is
 *     `dsl.unknownWeatherIntensity` (known intensities listed),
 *     reported at the block's line like R18's weather, and the
 *     scene is built best-effort WITHOUT an intensity field. A
 *     legal intensity lands on the built SceneSpec as
 *     `weatherIntensity` (the scene model's WeatherIntensity);
 *     NO intensity token = NO field emitted — absence stays
 *     absent (normal intensity), so Batch-25 scripts compile
 *     byte-identically. The intensity changes only the weather
 *     element count / fall speed (the model's law, SPEC-
 *     REFINEMENTS §1), never compilation state.
 *
 * R25. HOLD FLIP — the held-prop form gains a `flip` keyword:
 *     `hold <kind> flip`. A hold-prop statement now writes TWO
 *     fields on its one key at t: `hold` exactly as R19 (the kind
 *     id, or null for `hold none`) and `holdFlip` beside it —
 *     true for `hold <kind> flip`, false for a plain
 *     `hold <kind>`, and false for `hold none` (which clears
 *     both: the hand empties and the flip state resets, so a
 *     later resolution never inherits a stale flip). The parser
 *     accepts `flip` only after a kind id (never after 'none').
 *     `holdFlip` joins KEY_FIELDS directly after `hold`, so it
 *     rides the HOLD FIELD GROUP under the plain R6 merge law: a
 *     hold statement landing on an existing key at the same t
 *     merges when the group is disjoint or equal, and two
 *     different flips at one t (e.g. `hold book` beside
 *     `hold book flip`) are a `dsl.keyConflict`, both lines
 *     named — exactly as two different holds already are. The
 *     unknown-kind check (R19) is unchanged and still precedes
 *     the write: an errored statement writes NEITHER field.
 *     Sampling treats holdFlip as hold's companion STEP track
 *     (the model's law, not the compiler's): it resolves beside
 *     hold under the same presence law, and the renderer mirrors
 *     the prop's local x BEFORE the facing mirror when it is
 *     true (SPEC-REFINEMENTS §2).
 */

import { hasPose, listPoseIds } from '../character/poses';
import { hasPreset, listPresetIds } from '../character/presets';
import type { CharacterPresetId } from '../character/presets';
import { EYE_STYLE_IDS } from '../parts/head/face/eyes';
import { BROW_STYLES, MOUTH_STYLES } from '../parts/head/face/mouthBrows';
import type { BrowStyleId, EyeStyleId, FaceSpec, MouthStyleId } from '../parts/head/types';
import { resolveCharacter } from '../scene/assembleScene';
import { getExampleScene, hasExampleScene, listExampleSceneIds } from '../scene/exampleScenes';
import { PROP_KIND_IDS } from '../props/registry';
import type { PropKind } from '../props/types';
import type {
  BackgroundSpec,
  CastMember,
  Facing,
  PoseRef,
  SceneSpec,
  WeatherIntensity,
  WeatherKind,
} from '../scene/types';
import { getExpression, hasExpression, listExpressionIds } from '../story/expressions';
import type { ExpressionId } from '../story/expressions';
import type {
  CameraKey,
  DialogueLine,
  Keyframe,
  MemberTrack,
  SceneCut,
  StorySpec,
} from '../story/types';
import { validateStory } from '../story/validate';
import { generateWalkKeys } from '../story/walk';
import { parse } from './parser';
import type { DslAst, DslStatement as ParsedStatement } from './parser';

// ---------------------------------------------------------------------------
// Diagnostics
// ---------------------------------------------------------------------------

/** One compilation finding. Line is 1-based; 0 = not tied to a line. */
export interface DslDiagnostic {
  line: number;
  severity: 'error' | 'warning';
  /** Stable machine-readable code, e.g. 'dsl.unknownMember'. */
  code: string;
  message: string;
}

/** The result of compile(): a story only when no error was found. */
export interface CompileResult {
  story?: StorySpec;
  diagnostics: DslDiagnostic[];
}

// ---------------------------------------------------------------------------
// Parser AST contract (see header — the compiler's one assumed seam)
// ---------------------------------------------------------------------------

/** Common shape of every `at <t>:` statement in the AST. */
export interface DslStatementBase {
  /** 1-based source line the statement was authored on. */
  line: number;
  /** Statement time in seconds (the `at <t>:` value). */
  t: number;
  /** Cast member id the statement animates. */
  member: string;
}

export type DslStatement =
  | (DslStatementBase & {
      verb: 'pose';
      pose: string;
      smooth?: boolean;
      facing?: Facing;
      /** v0.2: `in <dur>` transition duration (R8); absent = v0.1 pose. */
      inDuration?: number;
    })
  | (DslStatementBase & { verb: 'place'; x: number; facing?: Facing })
  | (DslStatementBase & { verb: 'move'; toX: number; duration: number; smooth?: boolean })
  | (DslStatementBase & {
      verb: 'walk';
      toX: number;
      duration: number;
      cycles: number;
      /** v0.2: explicit `facing <dir>` suffix (R10); absent = auto-facing law. */
      facing?: Facing;
    })
  | (DslStatementBase & { verb: 'face'; facing: Facing })
  /**
   * Batch 18: `face <expression-id>` — a full-face key (R14).
   * Batch 30: `blend` is the optional `blend <dur>` suffix (R21)
   * — blend seconds written onto the key as `faceBlend`.
   */
  | (DslStatementBase & { verb: 'expression'; expression: string; blend?: number })
  /**
   * Batch 18: `face eyes <style> [mouth <style>] [brows <style>]`
   * — style overrides merged onto the tracked face (R14). Style
   * ids are raw strings here; the compile step validates them
   * against the head model's style lists.
   * Batch 30: `blend` is the optional trailing `blend <dur>`
   * suffix (R21), as on the expression form.
   */
  | (DslStatementBase & {
      verb: 'face-styles';
      eyes?: string;
      mouth?: string;
      brows?: string;
      blend?: number;
    })
  | (DslStatementBase & { verb: 'scale'; scale: number })
  /** v0.2: `hold <dur>` — repeat the tracked pose at t + duration (R9). */
  | (DslStatementBase & { verb: 'hold'; duration: number })
  /**
   * Batch 26: `hold <prop-kind>` / `hold none` — a held-prop key
   * (R19). `propKind` is the registry kind id, or null for
   * `hold none` (the parser maps the word 'none' to null).
   * Batch 31: `flip` is the `hold <kind> flip` keyword (R25),
   * present only when authored.
   */
  | (DslStatementBase & { verb: 'hold-prop'; propKind: string | null; flip?: boolean })
  /** Batch 13: `say "<text>" for <dur>` — one dialogue line (R11). */
  | (DslStatementBase & { verb: 'say'; text: string; duration: number })
  /**
   * Batch 19: `jump for <dur> [height <n>]` — three yOff keys
   * (R15). `height` is the peak height in stage pixels (positive);
   * absent = the default 90, applied at the compile step.
   */
  | (DslStatementBase & { verb: 'jump'; duration: number; height?: number })
  /**
   * Batch 30: `dance for <dur>` — alternating dance-a / dance-b
   * pose keys every 1.0s (R22).
   */
  | (DslStatementBase & { verb: 'dance'; duration: number })
  /**
   * Batch 14: camera statements (R12). These are NOT member
   * statements — `member` carries the sentinel 'camera' and the
   * compiler routes them before any member lookup.
   */
  /**
   * Batch 20: `cut to <scene-name>` — a story-level cut (R16).
   * NOT a member statement — `member` carries the sentinel 'cut'
   * and the compiler routes it before any member lookup.
   * Batch 25: `fade` is the optional `fade <dur>` suffix (R18),
   * carried through to the compiled SceneCut when authored.
   */
  | (DslStatementBase & { verb: 'cut'; sceneName: string; fade?: number })
  | (DslStatementBase & { verb: 'camera-set'; x: number; y: number; zoom: number })
  /**
   * Batch 30: `camera cut to <x> <y> zoom <z>` — one camera key
   * carrying `cut: true` (R23).
   */
  | (DslStatementBase & { verb: 'camera-cut'; x: number; y: number; zoom: number })
  | (DslStatementBase & {
      verb: 'camera-move';
      x: number;
      y: number;
      zoom: number;
      duration: number;
      smooth?: boolean;
    })
  | (DslStatementBase & { verb: 'camera-reset' })
  /**
   * Batch 24: `camera follow <member> [zoom <z>] [smooth]` (R17).
   * `followMember` is the followed cast member's id; `zoom` is
   * absent when unauthored (the compile step resolves the tracked
   * zoom — a follow key always carries an explicit zoom).
   */
  | (DslStatementBase & {
      verb: 'camera-follow';
      followMember: string;
      zoom?: number;
      smooth?: boolean;
    });

/**
 * One `prop <kind> as <id> at <x> <y> [scale <s>] [front]` line of
 * a scene block (Batch 15, R13), in the compiler's internal shape.
 */
export interface DslPropLine {
  /** Prop kind id, e.g. 'tree' (validated against PROP_KINDS). */
  kind: string;
  /** Prop instance id, unique among the scene's props. */
  id: string;
  /** Stage-space x of the prop's ground contact point. */
  x: number;
  /** Stage-space y of the prop's ground contact point. */
  y: number;
  /** Authored scale; absent = 1 (the scene model's default). */
  scale?: number;
  /** True when the `front` flag was authored (layer 'front'). */
  front?: boolean;
  /** Authored layer, when the parser spells it directly. */
  layer?: 'back' | 'front';
  /** 1-based source line (for diagnostics). */
  line: number;
}

/**
 * One `cast <preset-id> as <member> at <x> [pose <pose-id>]
 * [facing <dir>]` line of a scene block (Batch 15, R13).
 */
export interface DslCastLine {
  /** Character preset id, e.g. 'regular-adult'. */
  preset: string;
  /** Cast member id the story's statements will address. */
  id: string;
  /** Stage-space x of the member's ground point. */
  x: number;
  /** Authored pose id; absent = 'rest' (R13). */
  pose?: string;
  /** Authored facing; absent = 'right' (the scene default). */
  facing?: Facing;
  /** 1-based source line (for diagnostics). */
  line: number;
}

/**
 * A parsed scene block (Batch 15, SPEC-PROPS): `scene new <name>`
 * plus its ground/sky/groundcolor/horizon/sun/prop/cast lines, in
 * the compiler's internal shape. In a single-scene script exactly
 * one of `sceneId` (example scene) and `sceneBlock` (custom scene)
 * is present; Batch 20 scripts carry several selections of ONE
 * form in `sceneSelections` — mixing forms is `dsl.sceneBothForms`
 * (R13/R16).
 */
export interface DslSceneBlock {
  /** Scene name from `scene new <name>`. */
  name: string;
  /** 1-based line of the `scene new` line (for diagnostics). */
  line: number;
  /** `ground <y>` — REQUIRED in a custom scene (R13). */
  groundLineY?: number;
  /** `sky <#hex>`; absent = #BFE7FF. */
  sky?: string;
  /** `groundcolor <#hex>`; absent = #8ED081. */
  groundColour?: string;
  /**
   * `wall <#hex>` (Batch 27, R20): the room's wall colour exactly
   * as authored; absent = the block is not a room and compiles to
   * a horizon background (R13).
   */
  wall?: string;
  /** `horizon <y>`; absent = the ground line. */
  horizonY?: number;
  /** `sun <x> <y> <r> <#hex>`; absent = no sun. */
  sun?: { x: number; y: number; r: number; colour: string };
  /**
   * `weather <kind>` (Batch 25, R18): the kind word exactly as
   * authored; absent = no weather. Validity ('rain' / 'snow') is
   * checked in buildCustomScene (`dsl.unknownWeather`).
   */
  weather?: string;
  /**
   * The optional intensity word of `weather <kind> [light|heavy]`
   * (Batch 31, R24): exactly as authored; absent = no intensity
   * (the built scene carries no `weatherIntensity` field).
   * Validity ('light' / 'heavy') is checked in buildCustomScene
   * (`dsl.unknownWeatherIntensity`).
   */
  weatherIntensity?: string;
  /** The block's prop lines, in file order. */
  props: DslPropLine[];
  /** The block's cast lines, in file order (= draw order). */
  cast: DslCastLine[];
}

/** A parsed .story script: the two headers plus the `at` statements. */
export interface DslScript {
  /** Story name from `story <name> duration <seconds>`; absent if unparsed. */
  name?: string;
  /** Duration in seconds from the story header. */
  duration?: number;
  /** Example-scene id from `scene <id>`; absent if unparsed. */
  sceneId?: string;
  /** Custom scene block from `scene new ...` (Batch 15); absent if unparsed. */
  sceneBlock?: DslSceneBlock;
  /** 1-based line of the story header (for diagnostics). */
  headerLine?: number;
  /** 1-based line of the scene header (for diagnostics). */
  sceneLine?: number;
  /**
   * Batch 20: ALL scene selections in file order (the first is
   * the opening scene). `sceneId` / `sceneBlock` above carry the
   * first selection of their form, as before; this list is what
   * compile() builds scenes from.
   */
  sceneSelections?: DslSceneSelection[];
  /** The `at` statements, in file order. */
  statements: DslStatement[];
}

/**
 * Adapt one parsed statement (the parser's `kind`-discriminated
 * AST) to the compiler's internal `verb`-discriminated shape. This
 * is the single seam between the two modules (INTEGRATION-DSL
 * seam 2): field-for-field, only the discriminant is renamed.
 */
function adaptStatement(stmt: ParsedStatement): DslStatement {
  // Batch 14: camera statements carry `subject: 'camera'` instead
  // of a member, so the member is read through a widened view.
  const memberRaw = (stmt as { member?: string }).member;
  const base: DslStatementBase = { line: stmt.line, t: stmt.t, member: memberRaw ?? 'camera' };
  // v0.2 fields arrive on the parser's AST as optional extras; read
  // them through a widened view so this adapter compiles against
  // both the v0.1 and v0.2 parser shapes (the widened names cover
  // the parser's field spellings for the new syntax).
  const raw = stmt as ParsedStatement & {
    kind: string;
    /** The parser's landed v0.2 field name (parser.ts PoseStatement). */
    transitionDur?: number;
    inDuration?: number;
    transitionDuration?: number;
    duration?: number;
    holdDuration?: number;
    /** Batch 26: the parser's held-prop kind spelling
     * (HoldPropStatement.propKind: a kind id, or null for
     * `hold none`). */
    propKind?: string | null;
    /** Batch 31: the parser's hold `flip` keyword spelling
     * (HoldPropStatement.flip: present only when authored, R25). */
    flip?: boolean;
    facing?: Facing;
    /** Batch 13: the parser's say text + `for <dur>` spellings. */
    text?: string;
    forDuration?: number;
    sayDuration?: number;
    /** Batch 19: the parser's jump height spelling (peak height in
     * stage pixels; the duration rides the shared `duration` field). */
    height?: number;
    /** Batch 18: the parser's expression id + granular style spellings. */
    expression?: string;
    eyes?: string;
    mouth?: string;
    brows?: string;
    /** Batch 30: the parser's face `blend <dur>` spelling
     * (ExpressionStatement.blend / FaceStylesStatement.blend:
     * blend seconds for the compiled key's `faceBlend`, R21). */
    blend?: number;
    /** Batch 20: the parser's cut target scene name. */
    sceneName?: string;
    /** Batch 25: the parser's cut fade duration (`fade <dur>`). */
    fade?: number;
    /** Batch 14: the parser's camera spellings (SPEC-CAMERA). The
     * camera verb rides in the member slot ('camera'), so the
     * action may arrive as the statement kind ('camera-set',
     * 'set', ...), an action/op field, or a kind of 'camera' with
     * the fields below; the target may be x/y or toX/toY. */
    action?: string;
    cameraAction?: string;
    op?: string;
    mode?: string;
    verb?: string;
    x?: number;
    y?: number;
    toX?: number;
    toY?: number;
    smooth?: boolean;
    z?: number;
    cx?: number;
    cy?: number;
    centerX?: number;
    centerY?: number;
    targetX?: number;
    targetY?: number;
    zoom?: number;
    zoomFactor?: number;
    overDuration?: number;
    dur?: number;
    /** Batch 24: the parser's camera-follow spellings — the
     * followed member rides on the statement's `member` field
     * (CameraFollowStatement); the alternates cover a widened
     * parser shape naming it follow / followMember / target. */
    member?: string;
    follow?: string;
    followMember?: string;
    target?: string;
  };
  // Batch 20: cut statements (R16) — kind 'cut', no member; the
  // base member is the 'cut' sentinel and the compiler routes the
  // verb before any member lookup.
  if (raw.kind === 'cut') {
    return {
      line: stmt.line,
      t: stmt.t,
      member: 'cut',
      verb: 'cut',
      sceneName: raw.sceneName ?? '',
      ...(raw.fade !== undefined ? { fade: raw.fade } : {}),
    };
  }
  // Batch 14: camera statements (R12) — recognised by a 'camera'
  // kind, a 'camera' member, or a camera action field, before any
  // member-statement handling.
  const actionRaw = raw.action ?? raw.cameraAction ?? raw.op ?? raw.mode ?? raw.verb;
  const cameraProbe = `${raw.kind} ${actionRaw ?? ''}`.toLowerCase();
  if (raw.kind.includes('camera') || memberRaw === 'camera' || actionRaw !== undefined && memberRaw === 'camera') {
    let camAction: 'set' | 'move' | 'reset' | 'follow' | 'cut' | undefined;
    if (cameraProbe.includes('reset')) camAction = 'reset';
    else if (cameraProbe.includes('follow')) camAction = 'follow';
    else if (cameraProbe.includes('move')) camAction = 'move';
    else if (cameraProbe.includes('set')) camAction = 'set';
    else if (cameraProbe.includes('cut')) camAction = 'cut';
    else if (raw.duration !== undefined || raw.overDuration !== undefined || raw.dur !== undefined) {
      camAction = 'move';
    } else {
      camAction = 'set';
    }
    const camBase: DslStatementBase = { line: stmt.line, t: stmt.t, member: 'camera' };
    const camX = raw.x ?? raw.toX ?? raw.targetX ?? raw.centerX ?? raw.cx ?? Number.NaN;
    const camY = raw.y ?? raw.toY ?? raw.targetY ?? raw.centerY ?? raw.cy ?? Number.NaN;
    const camZoom = raw.zoom ?? raw.zoomFactor ?? raw.z ?? Number.NaN;
    if (camAction === 'reset') {
      return { ...camBase, verb: 'camera-reset' };
    }
    if (camAction === 'follow') {
      // Batch 24 (R17): the followed member id rides on the
      // parser statement's member field (or a widened alternate);
      // zoom is carried only when authored — the compile step
      // resolves the tracked zoom for an unauthored one.
      const followMember = raw.follow ?? raw.followMember ?? raw.member ?? raw.target ?? '';
      return {
        ...camBase,
        verb: 'camera-follow',
        followMember,
        ...(Number.isFinite(camZoom) ? { zoom: camZoom } : {}),
        ...(raw.smooth ? { smooth: true } : {}),
      };
    }
    if (camAction === 'move') {
      return {
        ...camBase,
        verb: 'camera-move',
        x: camX,
        y: camY,
        zoom: camZoom,
        duration: raw.duration ?? raw.overDuration ?? raw.dur ?? Number.NaN,
        ...(raw.smooth ? { smooth: true } : {}),
      };
    }
    if (camAction === 'cut') {
      // Batch 30 (R23): the parser's CameraCutStatement — a
      // set-shaped target whose compiled key carries `cut: true`.
      return { ...camBase, verb: 'camera-cut', x: camX, y: camY, zoom: camZoom };
    }
    return { ...camBase, verb: 'camera-set', x: camX, y: camY, zoom: camZoom };
  }
  if (raw.kind === 'say') {
    return {
      ...base,
      verb: 'say',
      text: raw.text ?? '',
      duration: raw.duration ?? raw.forDuration ?? raw.sayDuration ?? Number.NaN,
    };
  }
  if (raw.kind === 'hold') {
    return {
      ...base,
      verb: 'hold',
      duration: raw.duration ?? raw.holdDuration ?? Number.NaN,
    };
  }
  if (raw.kind === 'hold-prop') {
    // Batch 26 (R19): the parser's propKind rides through verbatim
    // (a kind id string, or null for `hold none`). Batch 31 (R25):
    // the `flip` keyword rides through beside it when authored.
    return {
      ...base,
      verb: 'hold-prop',
      propKind: raw.propKind !== undefined ? raw.propKind : null,
      ...(raw.flip !== undefined ? { flip: raw.flip } : {}),
    };
  }
  if (raw.kind === 'jump') {
    return {
      ...base,
      verb: 'jump',
      duration: raw.duration ?? Number.NaN,
      ...(raw.height !== undefined ? { height: raw.height } : {}),
    };
  }
  if (raw.kind === 'expression') {
    return {
      ...base,
      verb: 'expression',
      expression: raw.expression ?? '',
      ...(raw.blend !== undefined ? { blend: raw.blend } : {}),
    };
  }
  if (raw.kind === 'face-styles') {
    return {
      ...base,
      verb: 'face-styles',
      ...(raw.eyes !== undefined ? { eyes: raw.eyes } : {}),
      ...(raw.mouth !== undefined ? { mouth: raw.mouth } : {}),
      ...(raw.brows !== undefined ? { brows: raw.brows } : {}),
      ...(raw.blend !== undefined ? { blend: raw.blend } : {}),
    };
  }
  if (raw.kind === 'dance') {
    // Batch 30 (R22): the parser's dance duration rides the
    // shared `duration` field, like jump's.
    return {
      ...base,
      verb: 'dance',
      duration: raw.duration ?? Number.NaN,
    };
  }
  switch (stmt.kind) {
    case 'pose': {
      const inDuration =
        raw.transitionDur ?? raw.inDuration ?? raw.transitionDuration ?? raw.duration;
      return {
        ...base,
        verb: 'pose',
        pose: stmt.pose,
        ...(stmt.smooth ? { smooth: true } : {}),
        ...(stmt.facing !== undefined ? { facing: stmt.facing } : {}),
        ...(inDuration !== undefined ? { inDuration } : {}),
      };
    }
    case 'place':
      return {
        ...base,
        verb: 'place',
        x: stmt.x,
        ...(stmt.facing !== undefined ? { facing: stmt.facing } : {}),
      };
    case 'move':
      return {
        ...base,
        verb: 'move',
        toX: stmt.toX,
        duration: stmt.duration,
        ...(stmt.smooth ? { smooth: true } : {}),
      };
    case 'walk':
      return {
        ...base,
        verb: 'walk',
        toX: stmt.toX,
        duration: stmt.duration,
        cycles: stmt.cycles,
        ...(raw.facing !== undefined ? { facing: raw.facing } : {}),
      };
    case 'face':
      return { ...base, verb: 'face', facing: stmt.facing };
    case 'expression':
      // Unreachable in practice (the widened early return above
      // handles 'expression' first); present so the switch stays
      // exhaustive over the parser's Batch-18 statement union.
      return {
        ...base,
        verb: 'expression',
        expression: stmt.expression,
        ...(stmt.blend !== undefined ? { blend: stmt.blend } : {}),
      };
    case 'face-styles':
      // Unreachable in practice (the widened early return above
      // handles 'face-styles' first); present so the switch stays
      // exhaustive over the parser's Batch-18 statement union.
      return {
        ...base,
        verb: 'face-styles',
        ...(stmt.eyes !== undefined ? { eyes: stmt.eyes } : {}),
        ...(stmt.mouth !== undefined ? { mouth: stmt.mouth } : {}),
        ...(stmt.brows !== undefined ? { brows: stmt.brows } : {}),
        ...(stmt.blend !== undefined ? { blend: stmt.blend } : {}),
      };
    case 'dance':
      // Unreachable in practice (the widened early return above
      // handles 'dance' first); present so the switch stays
      // exhaustive over the parser's Batch-30 statement union.
      return { ...base, verb: 'dance', duration: stmt.duration };
    case 'camera-cut':
      // Unreachable in practice (the widened camera early return
      // above handles 'camera-cut' first); present so the switch
      // stays exhaustive over the parser's Batch-30 statement
      // union.
      return { ...base, verb: 'camera-cut', x: stmt.x, y: stmt.y, zoom: stmt.zoom };
    case 'scale':
      return { ...base, verb: 'scale', scale: stmt.scale };
    case 'hold':
      // Unreachable in practice (the widened early return above
      // handles 'hold' first); present so the switch is exhaustive
      // over the parser's v0.2 statement union.
      return { ...base, verb: 'hold', duration: stmt.duration };
    case 'hold-prop':
      // Unreachable in practice (the widened early return above
      // handles 'hold-prop' first); present so the switch stays
      // exhaustive over the parser's Batch-26 statement union.
      // Batch 31 (R25): the `flip` keyword rides through too.
      return {
        ...base,
        verb: 'hold-prop',
        propKind: stmt.propKind,
        ...(stmt.flip !== undefined ? { flip: stmt.flip } : {}),
      };
    case 'say':
      // Unreachable in practice (the widened early return above
      // handles 'say' first); present so the switch stays
      // exhaustive over the parser's Batch-13 statement union.
      return {
        ...base,
        verb: 'say',
        text: raw.text ?? '',
        duration: raw.duration ?? raw.forDuration ?? raw.sayDuration ?? Number.NaN,
      };
    case 'jump':
      // Unreachable in practice (the widened early return above
      // handles 'jump' first); present so the switch stays
      // exhaustive over the parser's Batch-19 statement union.
      return {
        ...base,
        verb: 'jump',
        duration: stmt.duration,
        ...(stmt.height !== undefined ? { height: stmt.height } : {}),
      };
  }
  // Unreachable for the parser unions this adapter is written
  // against (the switch above is exhaustive, and Batch-14 camera
  // statements are intercepted by the widened early return before
  // the switch). Present only so the adapter still type-checks if
  // the parser's union grows a statement kind this seam predates.
  return { ...base, verb: 'camera-reset' };
}

/**
 * Adapt the parser's scene block (Batch 15) to the compiler's
 * DslSceneBlock. The block is read through a WIDENED view — the
 * same seam discipline as the v0.2/camera statement fields above:
 * the block may ride on `ast.sceneBlock` (or a sibling spelling),
 * or the parser may fold it into `ast.scene` itself; the field
 * spellings below cover the names the grammar gives the lines
 * (ground/sky/groundcolor/horizon/sun/prop/cast). Returns undefined
 * when the script has no scene block.
 */
function adaptSceneBlock(ast: DslAst): { block: DslSceneBlock; folded: boolean } | undefined {
  type RawSun = {
    x?: number;
    y?: number;
    r?: number;
    radius?: number;
    colour?: string;
    color?: string;
  };
  type RawProp = {
    kind?: string;
    propKind?: string;
    type?: string;
    id?: string;
    name?: string;
    x?: number;
    y?: number;
    scale?: number;
    front?: boolean;
    layer?: string;
    line?: number;
  };
  type RawCast = {
    preset?: string;
    presetId?: string;
    character?: string;
    id?: string;
    member?: string;
    memberId?: string;
    name?: string;
    x?: number;
    pose?: string;
    poseId?: string;
    facing?: Facing;
    line?: number;
  };
  type RawBlock = {
    name?: string;
    sceneName?: string;
    line?: number;
    groundLineY?: number;
    groundY?: number;
    ground?: number;
    sky?: string;
    skyColour?: string;
    skyColor?: string;
    groundColour?: string;
    groundColor?: string;
    groundcolor?: string;
    /** Batch 27: the block's `wall <#hex>` colour, verbatim. */
    wall?: string;
    wallColour?: string;
    wallColor?: string;
    horizonY?: number;
    horizon?: number;
    /** Batch 25: the block's `weather <kind>` word, verbatim. */
    weather?: string;
    /** Batch 31: the block's weather intensity word, verbatim. */
    weatherIntensity?: string;
    sun?: RawSun;
    sunX?: number;
    sunY?: number;
    sunR?: number;
    sunColour?: string;
    sunColor?: string;
    props?: RawProp[];
    propLines?: RawProp[];
    cast?: RawCast[];
    castLines?: RawCast[];
    members?: RawCast[];
  };
  const rawAst = ast as DslAst & {
    sceneBlock?: RawBlock;
    customScene?: RawBlock;
    scene?: (NonNullable<DslAst['scene']> & RawBlock) | null;
  };
  // `folded` = the block rode inside the scene header itself (the
  // parser folded `scene new <name>` into ast.scene): then the
  // header's sceneId is the block's NAME, not an example-scene id,
  // and adaptAst must not treat the script as using both forms.
  let folded = false;
  let raw: RawBlock | undefined = rawAst.sceneBlock ?? rawAst.customScene;
  if (!raw && rawAst.scene && (rawAst.scene.props !== undefined || rawAst.scene.cast !== undefined || rawAst.scene.groundLineY !== undefined || rawAst.scene.ground !== undefined)) {
    raw = rawAst.scene;
    folded = true;
  }
  if (!raw) return undefined;
  const name = raw.name ?? raw.sceneName ?? rawAst.scene?.sceneId;
  if (name === undefined || name === '') return undefined;
  const sunRaw: RawSun | undefined =
    raw.sun ??
    (raw.sunX !== undefined
      ? { x: raw.sunX, y: raw.sunY, r: raw.sunR, colour: raw.sunColour ?? raw.sunColor }
      : undefined);
  const block: DslSceneBlock = {
    name,
    line: raw.line ?? rawAst.scene?.line ?? 0,
    ...((raw.groundLineY ?? raw.groundY ?? raw.ground) !== undefined
      ? { groundLineY: raw.groundLineY ?? raw.groundY ?? raw.ground }
      : {}),
    ...((raw.sky ?? raw.skyColour ?? raw.skyColor) !== undefined
      ? { sky: raw.sky ?? raw.skyColour ?? raw.skyColor }
      : {}),
    ...((raw.groundColour ?? raw.groundColor ?? raw.groundcolor) !== undefined
      ? { groundColour: raw.groundColour ?? raw.groundColor ?? raw.groundcolor }
      : {}),
    ...((raw.wall ?? raw.wallColour ?? raw.wallColor) !== undefined
      ? { wall: raw.wall ?? raw.wallColour ?? raw.wallColor }
      : {}),
    ...((raw.horizonY ?? raw.horizon) !== undefined
      ? { horizonY: raw.horizonY ?? raw.horizon }
      : {}),
    ...(raw.weather !== undefined ? { weather: raw.weather } : {}),
    ...(raw.weatherIntensity !== undefined
      ? { weatherIntensity: raw.weatherIntensity }
      : {}),
    ...(sunRaw && sunRaw.x !== undefined && sunRaw.y !== undefined
      ? {
          sun: {
            x: sunRaw.x,
            y: sunRaw.y,
            r: sunRaw.r ?? sunRaw.radius ?? 0,
            colour: sunRaw.colour ?? sunRaw.color ?? '#FFD93D',
          },
        }
      : {}),
    props: (raw.props ?? raw.propLines ?? []).map((p) => ({
      kind: p.kind ?? p.propKind ?? p.type ?? '',
      id: p.id ?? p.name ?? '',
      x: p.x ?? Number.NaN,
      y: p.y ?? Number.NaN,
      ...(p.scale !== undefined ? { scale: p.scale } : {}),
      ...(p.front !== undefined ? { front: p.front } : {}),
      ...(p.layer === 'back' || p.layer === 'front' ? { layer: p.layer } : {}),
      line: p.line ?? raw.line ?? 0,
    })),
    cast: (raw.cast ?? raw.castLines ?? raw.members ?? []).map((c) => ({
      preset: c.preset ?? c.presetId ?? c.character ?? '',
      id: c.id ?? c.member ?? c.memberId ?? c.name ?? '',
      x: c.x ?? Number.NaN,
      ...((c.pose ?? c.poseId) !== undefined ? { pose: c.pose ?? c.poseId } : {}),
      ...(c.facing !== undefined ? { facing: c.facing } : {}),
      line: c.line ?? raw.line ?? 0,
    })),
  };
  return { block, folded };
}

/**
 * One scene selection of a script (Batch 20, R16), in the
 * compiler's internal shape: an example-scene header or a custom
 * scene block. A script's selections are in file order; the first
 * is the opening scene.
 */
export type DslSceneSelection =
  | { form: 'example'; sceneId: string; line: number }
  | { form: 'block'; block: DslSceneBlock; line: number };

/**
 * Adapt the parser's scene selections (Batch 20: `ast.scenes`) to
 * the compiler's DslSceneSelection list. Block entries are adapted
 * by re-running the Batch-15 block adapter over the entry's block
 * (the same widened-view seam, one conversion for both paths).
 * Returns [] when the AST carries no selections list — adaptAst
 * then falls back to the legacy header/block fields.
 */
function adaptSceneSelections(ast: DslAst): DslSceneSelection[] {
  type RawSelection = {
    form?: string;
    kind?: string;
    sceneId?: string;
    id?: string;
    line?: number;
    block?: unknown;
    sceneBlock?: unknown;
  };
  const rawAst = ast as DslAst & { scenes?: RawSelection[] };
  const selections: DslSceneSelection[] = [];
  if (!Array.isArray(rawAst.scenes)) return selections;
  for (const entry of rawAst.scenes) {
    if (!entry || typeof entry !== 'object') continue;
    const rawBlock = entry.block ?? entry.sceneBlock;
    if (entry.form === 'block' || entry.kind === 'scene-block' || rawBlock !== undefined) {
      const adapted = adaptSceneBlock({ sceneBlock: rawBlock } as unknown as DslAst);
      if (adapted) {
        selections.push({ form: 'block', block: adapted.block, line: adapted.block.line });
      }
      continue;
    }
    const sceneId = entry.sceneId ?? entry.id;
    if (sceneId !== undefined && sceneId !== '') {
      selections.push({ form: 'example', sceneId, line: entry.line ?? 0 });
    }
  }
  return selections;
}

/** Build the compiler's script view from the parser's AST. */
function adaptAst(ast: DslAst): DslScript {
  const adapted = adaptSceneBlock(ast);
  const sceneBlock = adapted?.block;
  // A block folded into the scene header is NOT also an example
  // scene header — suppress its sceneId so R13's both-forms check
  // only fires on two genuinely separate scene forms.
  const folded = adapted?.folded === true;
  let sceneSelections = adaptSceneSelections(ast);
  if (sceneSelections.length === 0) {
    // Legacy fallback for a parser shape without the selections
    // list: derive the selections from the header/block fields.
    if (ast.scene && !folded) {
      sceneSelections.push({
        form: 'example',
        sceneId: ast.scene.sceneId,
        line: ast.scene.line,
      });
    }
    if (sceneBlock) {
      sceneSelections.push({ form: 'block', block: sceneBlock, line: sceneBlock.line });
    }
  }
  return {
    ...(ast.story ? { name: ast.story.name, duration: ast.story.duration, headerLine: ast.story.line } : {}),
    ...(ast.scene && !folded ? { sceneId: ast.scene.sceneId, sceneLine: ast.scene.line } : {}),
    ...(sceneBlock
      ? { sceneBlock, ...(ast.scene && !folded ? {} : { sceneLine: sceneBlock.line }) }
      : {}),
    sceneSelections,
    statements: ast.statements.map(adaptStatement),
  };
}

// ---------------------------------------------------------------------------
// Compiler internals
// ---------------------------------------------------------------------------

/** One aspect of a face a face statement can touch (Batch 18, R14). */
type FaceAspectName = 'eyes' | 'mouth' | 'brows';

/** A key under construction, with the line that authored it. */
interface KeyDraft {
  key: Keyframe;
  line: number;
  /** True when the draft's pose was carried by the compiler (a
   * `place` key's scene pose, R3) rather than authored by a
   * statement — an explicit pose at the same t overrides it. */
  implicitPose: boolean;
  /** v0.2 (R8): set when the key was GENERATED by a walk expansion
   * ('walk') or as a move's end key ('move') — a transition `in`
   * start key may not land on one of these. */
  generated?: 'walk' | 'move';
  /** Batch 18 (R14): the face aspects face statements have authored
   * into this draft's key, with the line of the FIRST face statement
   * that wrote one — the aspect-granular merge/conflict law's
   * bookkeeping. Absent until a face statement lands on the key. */
  faceAspects?: Set<FaceAspectName>;
  faceLine?: number;
}

/** Per-member compilation state (tracked values follow FILE order, R4). */
interface MemberState {
  member: CastMember;
  drafts: KeyDraft[];
  /** Tracked x: starts at the scene x; place/move/walk retarget it. */
  trackedX: number;
  /** Tracked facing: starts at the scene facing (default 'right'). */
  trackedFacing: Facing;
  /** The member's current pose (R8/R9): seeded from the scene pose,
   * replaced by pose statements, qualifying `place` keys and walks.
   * Undefined = no pose tracked yet (scene pose absent, none set). */
  trackedPose?: PoseRef;
  /** True once any statement explicitly authored a facing (R4). */
  facingAuthored: boolean;
  /** Batch 18 (R14): the member's tracked face — seeded lazily
   * from the scene character's head face on the member's first
   * face statement; an expression statement replaces it, a
   * granular statement merges style ids into it. Undefined until
   * seeded (scripts without face statements never seed it). */
  trackedFace?: FaceSpec;
  /** True once a place/pose/move/walk/face statement authored
   * state for this member (R9's holdable-state condition). */
  stateAuthored: boolean;
  /** True once the member's first key has been created (R2). */
  firstKeyCreated: boolean;
  /** Line of the member's first statement (validation diagnostics, R7). */
  firstLine: number;
  /** The member's first walk (file order), for the hold key (R5). */
  firstWalk?: { fromX: number; facing?: Facing; startT: number };
}

const KEY_FIELDS = [
  'pose',
  'x',
  'scale',
  'facing',
  'ease',
  'yOff',
  'hold',
  // Batch 31 (R25): holdFlip rides the hold field group — it is
  // written by the same statements that write `hold`, merges and
  // conflicts under the same R6 law, as the field after `hold`.
  'holdFlip',
] as const;

/** Field equality for the merge rule: poses may be inline objects. */
function fieldValuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'object' && a !== null && typeof b === 'object' && b !== null) {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}

/**
 * Insert a key into a member's drafts (R6): merge into an existing
 * key at the same t when fields are disjoint (or equal); report a
 * conflict diagnostic when a field is set to two different values.
 */
function insertKey(
  state: MemberState,
  key: Keyframe,
  line: number,
  diagnostics: DslDiagnostic[],
  opts?: { implicitPose?: boolean; generated?: 'walk' | 'move' },
): void {
  const implicitPose = opts?.implicitPose === true && key.pose !== undefined;
  // R2: the member's first created key is completed with tracked x.
  if (!state.firstKeyCreated) {
    state.firstKeyCreated = true;
    if (key.x === undefined) {
      key = { ...key, x: state.trackedX };
    }
  }
  const existing = state.drafts.find((d) => d.key.t === key.t);
  if (!existing) {
    state.drafts.push({
      key,
      line,
      implicitPose,
      ...(opts?.generated !== undefined ? { generated: opts.generated } : {}),
    });
    return;
  }
  for (const field of KEY_FIELDS) {
    const value = key[field];
    if (value === undefined) continue;
    const current = existing.key[field];
    if (current === undefined) {
      (existing.key as unknown as Record<string, unknown>)[field] = value;
      if (field === 'pose') existing.implicitPose = implicitPose;
    } else if (!fieldValuesEqual(current, value)) {
      // R3 default: a compiler-carried pose yields to an explicit
      // pose statement at the same t (and vice versa) — no conflict.
      if (field === 'pose' && existing.implicitPose && !implicitPose) {
        (existing.key as unknown as Record<string, unknown>)[field] = value;
        existing.implicitPose = false;
        continue;
      }
      if (field === 'pose' && implicitPose && !existing.implicitPose) {
        continue;
      }
      if (field === 'pose' && existing.implicitPose && implicitPose) {
        (existing.key as unknown as Record<string, unknown>)[field] = value;
        continue;
      }
      diagnostics.push({
        line,
        severity: 'error',
        code: 'dsl.keyConflict',
        message:
          `conflicting key for member '${state.member.id}' at t=${key.t}: '${field}' is ` +
          `set to ${JSON.stringify(value)} here, but the key from line ${existing.line} ` +
          `already sets it to ${JSON.stringify(current)} — merge the two statements or move one`,
      });
    } else if (field === 'pose' && !implicitPose) {
      // Same value, explicitly restated: the pose is authored now.
      existing.implicitPose = false;
    }
  }
}

/** Deep-copy a FaceSpec (the getExpression copy law: keys and the
 * tracked state own their faces, never alias a shared spec). */
function cloneFace(face: FaceSpec): FaceSpec {
  return {
    eyes: { ...face.eyes },
    mouth: { ...face.mouth },
    brows: { ...face.brows },
  };
}

/** Every face aspect — what an expression statement touches (R14). */
const ALL_FACE_ASPECTS: ReadonlySet<FaceAspectName> = new Set(['eyes', 'mouth', 'brows']);

/**
 * The scene character's own head face — the tracked face's seed
 * (R14). resolveCharacter throws on an unknown preset id, but an
 * unknown preset is already a diagnostic by then (R13 / the scene
 * registry check) and the story is withheld, so the neutral face —
 * which IS the registry default face — stands in rather than
 * letting compile() throw.
 */
function sceneFaceOf(member: CastMember): FaceSpec {
  try {
    return resolveCharacter(member).head.face;
  } catch {
    return getExpression('neutral');
  }
}

/**
 * Insert a face key (R14): like insertKey, but the merge law works
 * at ASPECT granularity. A key landing on an existing draft at the
 * same t merges when the face statements that wrote into that draft
 * touched disjoint aspects from this statement's — the draft's face
 * is replaced by this statement's (full tracked) face, which
 * already carries the earlier aspects — and is a `dsl.keyConflict`
 * error, both lines named, when an aspect repeats. A draft no face
 * statement has touched yet (e.g. a pose key at the same t) simply
 * gains the face as a disjoint field.
 */
function insertFaceKey(
  state: MemberState,
  key: Keyframe,
  aspects: ReadonlySet<FaceAspectName>,
  line: number,
  diagnostics: DslDiagnostic[],
): void {
  // R2: the member's first created key is completed with tracked x.
  if (!state.firstKeyCreated) {
    state.firstKeyCreated = true;
    if (key.x === undefined) {
      key = { ...key, x: state.trackedX };
    }
  }
  const existing = state.drafts.find((d) => d.key.t === key.t);
  if (!existing) {
    state.drafts.push({
      key,
      line,
      implicitPose: false,
      faceAspects: new Set(aspects),
      faceLine: line,
    });
    return;
  }
  if (existing.faceAspects) {
    const clash = [...aspects].filter((a) => existing.faceAspects?.has(a));
    if (clash.length > 0) {
      diagnostics.push({
        line,
        severity: 'error',
        code: 'dsl.keyConflict',
        message:
          `conflicting face for member '${state.member.id}' at t=${key.t}: ` +
          `the '${clash[0]}' aspect is already set by the face statement from ` +
          `line ${existing.faceLine ?? existing.line} at the same t — two face ` +
          `statements at one t may only touch different aspects (eyes / mouth / ` +
          `brows), and an expression touches all three; merge the two statements ` +
          `or move one`,
      });
      return;
    }
  }
  // Batch 30 (R21): faceBlend rides with the face — a statement
  // carrying a blend sets it on the merged key, one without leaves
  // an existing blend standing, and two different blends at one t
  // conflict like any other field set twice.
  if (key.faceBlend !== undefined) {
    if (existing.key.faceBlend === undefined) {
      existing.key.faceBlend = key.faceBlend;
    } else if (existing.key.faceBlend !== key.faceBlend) {
      diagnostics.push({
        line,
        severity: 'error',
        code: 'dsl.keyConflict',
        message:
          `conflicting face blend for member '${state.member.id}' at t=${key.t}: ` +
          `'faceBlend' is set to ${key.faceBlend} here, but the key from line ` +
          `${existing.faceLine ?? existing.line} already sets it to ` +
          `${existing.key.faceBlend} — merge the two statements or move one`,
      });
      return;
    }
  }
  existing.key.face = key.face;
  existing.faceAspects = new Set([...(existing.faceAspects ?? []), ...aspects]);
  if (existing.faceLine === undefined) existing.faceLine = line;
}

/** The member's scene pose id, when the scene authored it as a plain id (R3/R5). */
function scenePoseId(member: CastMember): PoseRef | undefined {
  return typeof member.pose === 'string' ? member.pose : undefined;
}

/**
 * Insert a transition `in` start key (R8) at `startT`, carrying the
 * member's pose from BEFORE the pose statement. Unlike insertKey,
 * the merge is bespoke: a generated key at startT is a collision
 * error (never rewritten), a different existing pose is a conflict,
 * and a given ease OVERWRITES the existing key's ease without
 * conflict (`in` owns the segment it creates). Returns false when
 * the insertion errored — the caller then drops the whole
 * transition statement (no arrival key, no tracked-state change).
 */
function insertTransitionStartKey(
  state: MemberState,
  startT: number,
  poseBefore: PoseRef | undefined,
  smooth: boolean,
  line: number,
  diagnostics: DslDiagnostic[],
): boolean {
  const existing = state.drafts.find((d) => d.key.t === startT);
  if (existing?.generated !== undefined) {
    diagnostics.push({
      line,
      severity: 'error',
      code: 'dsl.transitionCollision',
      message:
        `transition for member '${state.member.id}' starts at t=${startT}, which ` +
        `collides with a generated ${existing.generated} key from line ${existing.line} — ` +
        `v0.2 does not rewrite generated keys; change the 'in' duration or move the statement`,
    });
    return false;
  }
  if (!existing) {
    const key: Keyframe = { t: startT };
    if (poseBefore !== undefined) key.pose = poseBefore;
    if (smooth) key.ease = 'smooth';
    // R2 applies to a fresh first key exactly as in insertKey.
    if (!state.firstKeyCreated) {
      state.firstKeyCreated = true;
      if (key.x === undefined) key.x = state.trackedX;
    }
    state.drafts.push({ key, line, implicitPose: false });
    return true;
  }
  if (poseBefore !== undefined) {
    const current = existing.key.pose;
    if (current === undefined) {
      existing.key.pose = poseBefore;
    } else if (!fieldValuesEqual(current, poseBefore)) {
      // A compiler-carried pose (R3) yields to the tracked pose,
      // exactly as it yields to an explicit pose statement.
      if (existing.implicitPose) {
        existing.key.pose = poseBefore;
        existing.implicitPose = false;
      } else {
        diagnostics.push({
          line,
          severity: 'error',
          code: 'dsl.keyConflict',
          message:
            `conflicting transition start for member '${state.member.id}' at t=${startT}: ` +
            `the transition starts from pose ${JSON.stringify(poseBefore)}, but the key ` +
            `from line ${existing.line} already sets pose to ${JSON.stringify(current)} — ` +
            `change the 'in' duration or the earlier statement`,
        });
        return false;
      }
    }
  }
  // `in` owns the segment it creates: a given ease overwrites.
  if (smooth) existing.key.ease = 'smooth';
  return true;
}

/** A camera key under construction, with the line that authored it. */
interface CameraDraft {
  key: CameraKey;
  line: number;
}

const CAMERA_FIELDS = ['x', 'y', 'zoom', 'ease', 'follow', 'cut'] as const;

/**
 * Insert a camera key into the camera drafts (R12): the member
 * merge law (R6) applied to the camera fields — merge into an
 * existing key at the same t when fields are disjoint (or equal);
 * a `dsl.keyConflict` error (both lines named) when a field is set
 * to two different values.
 */
function insertCameraKey(
  drafts: CameraDraft[],
  key: CameraKey,
  line: number,
  diagnostics: DslDiagnostic[],
): void {
  const existing = drafts.find((d) => d.key.t === key.t);
  if (!existing) {
    drafts.push({ key, line });
    return;
  }
  for (const field of CAMERA_FIELDS) {
    const value = key[field];
    if (value === undefined) continue;
    const current = existing.key[field];
    if (current === undefined) {
      (existing.key as unknown as Record<string, unknown>)[field] = value;
    } else if (current !== value) {
      diagnostics.push({
        line,
        severity: 'error',
        code: 'dsl.keyConflict',
        message:
          `conflicting camera key at t=${key.t}: '${field}' is ` +
          `set to ${JSON.stringify(value)} here, but the key from line ${existing.line} ` +
          `already sets it to ${JSON.stringify(current)} — merge the two statements or move one`,
      });
    }
  }
}

/**
 * The prop kinds the compiler validates `prop` lines and `hold`
 * statements against — DERIVED from the props registry
 * (src/props/registry.ts, PROP_KIND_IDS), which is the single
 * source of truth for kind ids and geometry alike.
 *
 * Batch 28 root fix: this was a hand-kept copy of the registry's
 * id list and lagged it twice (Batch 23's fix round extended it
 * 9 -> 15 by hand; the Batch 27 fix round again found it at 15
 * while the registry already had 18, so the TS compiler rejected
 * window/rug placements every other surface accepted). Deriving
 * it — the same pattern grammar.ts already used for its
 * 'prop-kinds' known-id source — makes a registry addition
 * visible here automatically; the PROPS-job tripwire (SPEC-
 * POSES2 §2) proves the compiler accepts every registered kind.
 * No import cycle: props/registry.ts imports only types from
 * props/types.ts, and grammar.ts already imports this value.
 */
export const PROP_KINDS: readonly PropKind[] = PROP_KIND_IDS;

/**
 * A prop placement in a built custom scene (SPEC-PROPS "Placement"):
 * (x, y) is the ground contact point in stage coords; `scale` is
 * present only when authored (absent = 1); `layer` is always
 * present ('back' unless the `front` flag was authored).
 */
export interface PropPlacement {
  id: string;
  kind: PropKind;
  x: number;
  y: number;
  scale?: number;
  layer: 'back' | 'front';
}

/**
 * Build the SceneSpec for a scene block (R13). All block-level
 * errors are pushed onto `diagnostics` (the caller withholds the
 * story when any error exists, so this builder always returns a
 * best-effort scene). See the header for the background decision
 * ('horizon', or 'room' when the block authors a `wall` line —
 * R20) and the cast/prop emission law.
 */
function buildCustomScene(block: DslSceneBlock, diagnostics: DslDiagnostic[]): SceneSpec {
  if (block.groundLineY === undefined) {
    diagnostics.push({
      line: block.line,
      severity: 'error',
      code: 'dsl.missingGround',
      message:
        `custom scene '${block.name}' is missing its required 'ground <y>' line — ` +
        `the ground line is where every cast member stands`,
    });
  }
  const groundLineY = block.groundLineY ?? 1500;

  // -- Cast: preset id stays the CharacterRef (R13); pose always
  // emitted (authored or 'rest'); facing only when authored.
  const cast: CastMember[] = [];
  const memberIds = new Set<string>();
  for (const line of block.cast) {
    if (line.id === 'camera') {
      diagnostics.push({
        line: line.line,
        severity: 'error',
        code: 'dsl.reservedMemberId',
        message:
          `cast member id 'camera' is reserved (it names the camera in 'at' statements) — ` +
          `rename the member`,
      });
    } else if (line.id === 'cut') {
      // Batch 20 (R16): 'cut' opens a scene cut in member position,
      // so a member with this id could never be addressed.
      diagnostics.push({
        line: line.line,
        severity: 'error',
        code: 'dsl.reservedMemberId',
        message:
          `cast member id 'cut' is reserved (it opens a scene cut in 'at' statements) — ` +
          `rename the member`,
      });
    } else if (memberIds.has(line.id)) {
      diagnostics.push({
        line: line.line,
        severity: 'error',
        code: 'dsl.duplicateMemberId',
        message: `duplicate cast member id '${line.id}' in scene '${block.name}' — member ids must be unique`,
      });
    }
    memberIds.add(line.id);
    if (!hasPreset(line.preset as CharacterPresetId)) {
      diagnostics.push({
        line: line.line,
        severity: 'error',
        code: 'dsl.unknownPreset',
        message:
          `unknown character preset '${line.preset}' for member '${line.id}' ` +
          `(known: ${listPresetIds().join(', ')})`,
      });
    }
    const pose = line.pose ?? 'rest';
    if (!hasPose(pose)) {
      diagnostics.push({
        line: line.line,
        severity: 'error',
        code: 'dsl.unknownPose',
        message:
          `unknown pose '${pose}' for member '${line.id}' ` +
          `(known: ${listPoseIds().join(', ')})`,
      });
    }
    cast.push({
      id: line.id,
      character: line.preset as CharacterPresetId,
      pose: pose as PoseRef,
      x: line.x,
      ...(line.facing !== undefined ? { facing: line.facing } : {}),
    });
  }

  // -- Props: authored order; layer always emitted; scale only
  // when authored; ids unique among props (separate namespace).
  const placements: PropPlacement[] = [];
  const propIds = new Set<string>();
  for (const line of block.props) {
    if (propIds.has(line.id)) {
      diagnostics.push({
        line: line.line,
        severity: 'error',
        code: 'dsl.duplicatePropId',
        message: `duplicate prop id '${line.id}' in scene '${block.name}' — prop ids must be unique`,
      });
    }
    propIds.add(line.id);
    if (!(PROP_KINDS as readonly string[]).includes(line.kind)) {
      diagnostics.push({
        line: line.line,
        severity: 'error',
        code: 'dsl.unknownPropKind',
        message:
          `unknown prop kind '${line.kind}' for prop '${line.id}' ` +
          `(known: ${PROP_KINDS.join(', ')})`,
      });
    }
    placements.push({
      id: line.id,
      kind: line.kind as PropKind,
      x: line.x,
      y: line.y,
      ...(line.scale !== undefined ? { scale: line.scale } : {}),
      layer: line.layer ?? (line.front ? 'front' : 'back'),
    });
  }

  // -- Weather (Batch 25, R18): the authored kind word is checked
  // here; a legal kind lands on the scene, an unknown one is an
  // error and the scene is built WITHOUT a weather field (the
  // story is withheld anyway — see the builder's contract above).
  let weather: WeatherKind | undefined;
  if (block.weather !== undefined) {
    if (block.weather === 'rain' || block.weather === 'snow') {
      weather = block.weather;
    } else {
      diagnostics.push({
        line: block.line,
        severity: 'error',
        code: 'dsl.unknownWeather',
        message:
          `unknown weather '${block.weather}' in scene '${block.name}' ` +
          `(known: rain, snow)`,
      });
    }
  }

  // -- Weather intensity (Batch 31, R24): the optional intensity
  // word is checked the same way, independently of the kind; a
  // legal intensity lands on the scene as `weatherIntensity`, an
  // unknown one is an error and the scene is built WITHOUT an
  // intensity field. No intensity token = no field at all
  // (normal intensity; Batch-25 output byte-identical).
  let weatherIntensity: WeatherIntensity | undefined;
  if (block.weatherIntensity !== undefined) {
    if (block.weatherIntensity === 'light' || block.weatherIntensity === 'heavy') {
      weatherIntensity = block.weatherIntensity;
    } else {
      diagnostics.push({
        line: block.line,
        severity: 'error',
        code: 'dsl.unknownWeatherIntensity',
        message:
          `unknown weather intensity '${block.weatherIntensity}' in scene '${block.name}' ` +
          `(known: light, heavy)`,
      });
    }
  }

  // -- Background (R13, amended by Batch 27 R20): a block with a
  // `wall` line builds a ROOM — wall colour as authored, floor
  // from the block's groundcolor (indoor default #C89B6D),
  // horizonY as for horizon — and a room never has a sun: a `sun`
  // line beside the `wall` line is an error, and the best-effort
  // scene drops the sun. Without `wall`, the R13 horizon shape is
  // emitted exactly as before.
  let background: BackgroundSpec;
  if (block.wall !== undefined) {
    if (block.sun) {
      diagnostics.push({
        line: block.line,
        severity: 'error',
        code: 'dsl.sunIndoors',
        message:
          `scene '${block.name}' has both a 'wall' line and a 'sun' line — ` +
          `a room has no sun; remove the 'sun' line (or the 'wall' line for an outdoor scene)`,
      });
    }
    background = {
      kind: 'room',
      wall: block.wall,
      floor: block.groundColour ?? '#C89B6D',
      horizonY: block.horizonY ?? groundLineY,
    };
  } else {
    background = {
      kind: 'horizon',
      sky: block.sky ?? '#BFE7FF',
      ground: block.groundColour ?? '#8ED081',
      horizonY: block.horizonY ?? groundLineY,
      ...(block.sun ? { sun: block.sun } : {}),
    };
  }

  const scene: SceneSpec = {
    name: block.name,
    stage: { width: 1080, height: 1920 },
    groundLineY,
    background,
    cast,
    ...(weather !== undefined ? { weather } : {}),
    ...(weatherIntensity !== undefined ? { weatherIntensity } : {}),
  };
  if (placements.length > 0) {
    scene.props = placements;
  }
  return scene;
}

// ---------------------------------------------------------------------------
// compile()
// ---------------------------------------------------------------------------

/**
 * Compile .story source text to a StorySpec. Collects ALL
 * diagnostics (parse, compile, validation); returns a story only
 * when no error-severity diagnostic exists. See the module header
 * for the compilation rules R1–R25.
 */
/** Sort a result's diagnostics into ascending line order (stable). */
function finish(result: CompileResult): CompileResult {
  result.diagnostics.sort((a, b) => a.line - b.line);
  return result;
}

export function compile(source: string): CompileResult {
  const diagnostics: DslDiagnostic[] = [];

  // -- Parse ---------------------------------------------------------------
  let ast: DslAst;
  try {
    const parsed = parse(source);
    ast = parsed.ast;
    for (const d of parsed.diagnostics) {
      diagnostics.push({ line: d.line, severity: 'error', code: 'dsl.parse', message: d.message });
    }
  } catch (err) {
    // A parser must report diagnostics, not throw — but never leak a
    // stack trace to the author if one does (SPEC-DSL).
    return {
      diagnostics: [
        {
          line: 0,
          severity: 'error',
          code: 'dsl.parserFailure',
          message: `parser failed: ${err instanceof Error ? err.message : String(err)}`,
        },
      ],
    };
  }
  const script: DslScript = adaptAst(ast);

  // -- Headers ---------------------------------------------------------------
  const headerLine = script.headerLine ?? 0;
  if (script.name === undefined || script.name === '') {
    diagnostics.push({
      line: headerLine,
      severity: 'error',
      code: 'dsl.missingStoryHeader',
      message: "missing 'story <name> duration <seconds>' header",
    });
  }
  if (script.duration === undefined || !(script.duration > 0)) {
    diagnostics.push({
      line: headerLine,
      severity: 'error',
      code: 'dsl.badDuration',
      message: `story duration must be a positive number of seconds, got ${script.duration}`,
    });
  }
  // R13/R16: the scene selections — all of ONE form (an example
  // header or a scene block in a single-scene script; several of
  // the same form in a multi-scene script). Mixing forms is an
  // error; the first selection is the opening scene.
  const selections = script.sceneSelections ?? [];
  if (selections.length === 0) {
    diagnostics.push({
      line: script.sceneLine ?? 0,
      severity: 'error',
      code: 'dsl.missingSceneHeader',
      message: "missing 'scene <example-scene-id>' header",
    });
    return finish({ diagnostics });
  }
  const firstExample = selections.find((s) => s.form === 'example');
  const firstBlock = selections.find((s) => s.form === 'block');
  if (firstExample && firstBlock) {
    const later = firstExample.line > firstBlock.line ? firstExample : firstBlock;
    diagnostics.push({
      line: later.line,
      severity: 'error',
      code: 'dsl.sceneBothForms',
      message:
        `script uses both scene forms: 'scene ${firstExample.sceneId}' and the scene block ` +
        `'scene new ${firstBlock.block.name}' — use exactly one`,
    });
    return finish({ diagnostics });
  }
  const builtScenes: { name: string; scene: SceneSpec; line: number }[] = [];
  const sceneByName = new Map<string, SceneSpec>();
  for (const sel of selections) {
    let built: SceneSpec;
    let name: string;
    if (sel.form === 'example') {
      if (!hasExampleScene(sel.sceneId)) {
        diagnostics.push({
          line: sel.line,
          severity: 'error',
          code: 'dsl.unknownScene',
          message:
            `unknown scene '${sel.sceneId}' (example scenes: ` +
            `${listExampleSceneIds().join(', ')}; or build a custom scene with 'scene new <name>')`,
        });
        return finish({ diagnostics });
      }
      built = getExampleScene(sel.sceneId as Parameters<typeof getExampleScene>[0]);
      name = sel.sceneId;
    } else {
      built = buildCustomScene(sel.block, diagnostics);
      name = sel.block.name;
    }
    if (sceneByName.has(name)) {
      diagnostics.push({
        line: sel.line,
        severity: 'error',
        code: 'dsl.duplicateSceneName',
        message:
          `duplicate scene name '${name}' — scene names must be unique in a story ` +
          `(defined so far: ${[...sceneByName.keys()].join(', ')}); rename one of the scenes`,
      });
    } else {
      sceneByName.set(name, built);
    }
    builtScenes.push({ name, scene: built, line: sel.line });
  }
  /** The opening scene (the first selection) — StorySpec.scene. */
  const scene = builtScenes[0].scene;
  const multiScene = builtScenes.length > 1;

  // R16: the member universe is the union of all selections'
  // casts, in first-appearance order (opening cast first). A
  // member appearing in several scenes keeps ONE compiler state,
  // seeded from its first appearance — tracks are global.
  const orderedMembers: CastMember[] = [];
  {
    const seenMemberIds = new Set<string>();
    for (const built of builtScenes) {
      for (const member of built.scene.cast) {
        if (!seenMemberIds.has(member.id)) {
          seenMemberIds.add(member.id);
          orderedMembers.push(member);
        }
      }
    }
  }

  // -- Per-member state --------------------------------------------------------
  const states = new Map<string, MemberState>();
  for (const member of orderedMembers) {
    states.set(member.id, {
      member,
      drafts: [],
      trackedX: member.x,
      trackedFacing: member.facing ?? 'right',
      trackedPose: member.pose,
      facingAuthored: false,
      stateAuthored: false,
      firstKeyCreated: false,
      firstLine: 0,
    });
  }

  // -- Dialogue drafts (R11: collected in file order, sorted at emission) ------
  const dialogueDrafts: { line: DialogueLine; sourceLine: number }[] = [];

  // -- Camera drafts + tracked camera state (R12: file order, seeded static) ---
  // R17: the tracked state also carries the active follow target
  // (a member id) while a follow is in effect; set/reset/move
  // clear it, a later follow replaces it.
  const cameraDrafts: CameraDraft[] = [];
  const cameraTracked: { x: number; y: number; zoom: number; follow?: string } = {
    x: 540,
    y: 960,
    zoom: 1,
  };

  // R17: the scene active at time t under the script's compiled
  // cuts (the last valid cut with cut.t <= t, else the opening
  // scene) — the nominal y of a follow key is read from ITS ground
  // line. Computed from the statement list up front so file order
  // of the cut statements does not matter.
  const validCuts = script.statements
    .filter(
      (s): s is Extract<DslStatement, { verb: 'cut' }> =>
        s.verb === 'cut' && s.t > 0 && sceneByName.has(s.sceneName),
    )
    .sort((a, b) => a.t - b.t);
  const activeSceneAt = (t: number): SceneSpec => {
    let active = scene;
    for (const cut of validCuts) {
      if (cut.t > t) break;
      active = sceneByName.get(cut.sceneName) as SceneSpec;
    }
    return active;
  };

  // -- Cut drafts (R16: collected in file order, sorted at emission;
  // Batch 25: a draft carries its authored fade through to the
  // SceneCut, R18) ---------------------------------------------------
  const cutDrafts: { t: number; sceneName: string; line: number; fade?: number }[] = [];

  // -- Statements (file order — tracked state depends on it, R4) ---------------
  for (const stmt of script.statements) {
    // R12: camera statements are not member statements — route
    // them before any member lookup; they touch no member state.
    if (stmt.verb === 'camera-set' || stmt.verb === 'camera-reset') {
      const target =
        stmt.verb === 'camera-reset' ? { x: 540, y: 960, zoom: 1 } : stmt;
      insertCameraKey(
        cameraDrafts,
        { t: stmt.t, x: target.x, y: target.y, zoom: target.zoom },
        stmt.line,
        diagnostics,
      );
      cameraTracked.x = target.x;
      cameraTracked.y = target.y;
      cameraTracked.zoom = target.zoom;
      cameraTracked.follow = undefined; // R17: a static key ends any follow
      continue;
    }
    if (stmt.verb === 'camera-cut') {
      // R23: one key at t carrying the target state plus
      // `cut: true` — the segment ENDING at it holds the previous
      // state (sampling law, SPEC-TRANSITIONS §3). The tracked
      // state retargets exactly as for `set`, clearing any follow.
      // Leading-cut seed (R23, coordinator ruling): a cut that is
      // the script's first camera statement, at t > 0, first
      // writes the tracked static seed at t=0 so the cut does not
      // reach backwards.
      if (cameraDrafts.length === 0 && stmt.t > 0) {
        insertCameraKey(
          cameraDrafts,
          { t: 0, x: 540, y: 960, zoom: 1 },
          stmt.line,
          diagnostics,
        );
      }
      insertCameraKey(
        cameraDrafts,
        { t: stmt.t, x: stmt.x, y: stmt.y, zoom: stmt.zoom, cut: true },
        stmt.line,
        diagnostics,
      );
      cameraTracked.x = stmt.x;
      cameraTracked.y = stmt.y;
      cameraTracked.zoom = stmt.zoom;
      cameraTracked.follow = undefined; // R17/R23: a static key ends any follow
      continue;
    }
    if (stmt.verb === 'camera-follow') {
      // R17: one follow key at t. The followed member must exist
      // in the story's cast (the same unknown-member diagnostic a
      // member statement gets); an errored follow writes no key
      // and changes no tracked camera state.
      const followed = states.get(stmt.followMember);
      if (!followed) {
        diagnostics.push({
          line: stmt.line,
          severity: 'error',
          code: 'dsl.unknownMember',
          message: multiScene
            ? `unknown member '${stmt.followMember}' in camera follow (not a cast member of any scene in this story; ` +
              `cast: ${orderedMembers.map((m) => m.id).join(', ')})`
            : `unknown member '${stmt.followMember}' in camera follow (not a cast member of scene '${scene.name}'; ` +
              `cast: ${scene.cast.map((m) => m.id).join(', ')})`,
        });
      } else {
        const zoom = stmt.zoom ?? cameraTracked.zoom;
        // Nominal x/y (shape stability only — sampling ignores
        // them while follow is active): the member's tracked x
        // and the active scene's ground-based centre at t.
        const nominalX = followed.trackedX;
        const nominalY = activeSceneAt(stmt.t).groundLineY - 400;
        const key: CameraKey = {
          t: stmt.t,
          x: nominalX,
          y: nominalY,
          zoom,
          follow: stmt.followMember,
        };
        if (stmt.smooth) key.ease = 'smooth'; // R1: ease on the created key
        insertCameraKey(cameraDrafts, key, stmt.line, diagnostics);
        cameraTracked.x = nominalX;
        cameraTracked.y = nominalY;
        cameraTracked.zoom = zoom;
        cameraTracked.follow = stmt.followMember;
      }
      continue;
    }
    if (stmt.verb === 'camera-move') {
      if (!(stmt.duration > 0)) {
        diagnostics.push({
          line: stmt.line,
          severity: 'error',
          code: 'dsl.badCameraMove',
          message:
            `camera move duration must be positive, got ${stmt.duration}`,
        });
      } else if (
        script.duration !== undefined &&
        stmt.t + stmt.duration > script.duration
      ) {
        diagnostics.push({
          line: stmt.line,
          severity: 'error',
          code: 'dsl.cameraPastEnd',
          message:
            `camera move ends at t=${stmt.t + stmt.duration}, ` +
            `beyond the story duration ${script.duration}`,
        });
      } else {
        const startKey: CameraKey = {
          t: stmt.t,
          x: cameraTracked.x,
          y: cameraTracked.y,
          zoom: cameraTracked.zoom,
        };
        if (cameraTracked.follow !== undefined) {
          // R17: a move issued while following starts FROM the
          // follow: its start key is a follow key for the same
          // member (nominal x/y refreshed at the move's t), so
          // the segment before the move stays pure follow and the
          // move's segment glides off the live member position.
          const followed = states.get(cameraTracked.follow);
          if (followed) startKey.x = followed.trackedX;
          startKey.y = activeSceneAt(stmt.t).groundLineY - 400;
          startKey.follow = cameraTracked.follow;
        }
        if (stmt.smooth) startKey.ease = 'smooth'; // R1: ease on the start key
        insertCameraKey(cameraDrafts, startKey, stmt.line, diagnostics);
        insertCameraKey(
          cameraDrafts,
          { t: stmt.t + stmt.duration, x: stmt.x, y: stmt.y, zoom: stmt.zoom },
          stmt.line,
          diagnostics,
        );
        cameraTracked.x = stmt.x;
        cameraTracked.y = stmt.y;
        cameraTracked.zoom = stmt.zoom;
        cameraTracked.follow = undefined; // R17: the target key is static
      }
      continue;
    }
    // R16: cut statements are story-level — route them before any
    // member lookup; they touch no member state and no dialogue.
    if (stmt.verb === 'cut') {
      if (!(stmt.t > 0)) {
        diagnostics.push({
          line: stmt.line,
          severity: 'error',
          code: 'dsl.badCut',
          message:
            `cut at t=${stmt.t} is not allowed: the first scene block already opens ` +
            `the story at t=0 — a cut must be later than 0`,
        });
      } else if (!sceneByName.has(stmt.sceneName)) {
        diagnostics.push({
          line: stmt.line,
          severity: 'error',
          code: 'dsl.unknownCutScene',
          message:
            `unknown scene '${stmt.sceneName}' in cut (defined scenes: ` +
            `${[...sceneByName.keys()].join(', ')})`,
        });
      } else if (stmt.fade !== undefined && !(stmt.fade > 0 && stmt.fade <= 4)) {
        // R18: the fade range re-check (the parser diagnoses the
        // same values first for scripts that come through it; this
        // covers hand-built ASTs). An errored cut writes no draft.
        diagnostics.push({
          line: stmt.line,
          severity: 'error',
          code: 'dsl.badCutFade',
          message:
            `cut fade duration must be more than 0 and at most 4 seconds ` +
            `(got ${stmt.fade})`,
        });
      } else {
        const clash = cutDrafts.find((c) => c.t === stmt.t);
        if (clash) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.cutConflict',
            message:
              `conflicting cut at t=${stmt.t}: the cut from line ${clash.line} already ` +
              `cuts to '${clash.sceneName}' at this t — a story can cut to only one ` +
              `scene at a time; move one of the cuts`,
          });
        } else {
          cutDrafts.push({
            t: stmt.t,
            sceneName: stmt.sceneName,
            line: stmt.line,
            ...(stmt.fade !== undefined ? { fade: stmt.fade } : {}),
          });
        }
      }
      continue;
    }
    const state = states.get(stmt.member);
    if (!state) {
      diagnostics.push({
        line: stmt.line,
        severity: 'error',
        code: 'dsl.unknownMember',
        message: multiScene
          ? `unknown member '${stmt.member}' (not a cast member of any scene in this story; ` +
            `cast: ${orderedMembers.map((m) => m.id).join(', ')})`
          : `unknown member '${stmt.member}' (not a cast member of scene '${scene.name}'; ` +
            `cast: ${scene.cast.map((m) => m.id).join(', ')})`,
      });
      continue;
    }
    if (state.firstLine === 0) state.firstLine = stmt.line;
    const { member } = state;

    switch (stmt.verb) {
      case 'say': {
        // R11: dialogue only — no drafts, no tracked state, no
        // stateAuthored. Check order: duration, range, overlap.
        if (!(stmt.duration > 0)) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.badSay',
            message:
              `say duration for member '${member.id}' must be positive, ` +
              `got ${stmt.duration}`,
          });
        } else if (
          script.duration !== undefined &&
          stmt.t + stmt.duration > script.duration
        ) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.sayPastEnd',
            message:
              `say for member '${member.id}' ends at t=${stmt.t + stmt.duration}, ` +
              `beyond the story duration ${script.duration}`,
          });
        } else {
          const clash = dialogueDrafts.find(
            (d) =>
              d.line.memberId === member.id &&
              stmt.t < d.line.start + d.line.duration &&
              d.line.start < stmt.t + stmt.duration,
          );
          if (clash) {
            diagnostics.push({
              line: stmt.line,
              severity: 'error',
              code: 'dsl.sayOverlap',
              message:
                `say for member '${member.id}' at t=${stmt.t} (line ${stmt.line}) overlaps ` +
                `the same member's line from line ${clash.sourceLine} at ` +
                `t=${clash.line.start}..${clash.line.start + clash.line.duration} — ` +
                `one member cannot speak two lines at once; move one`,
            });
          } else {
            dialogueDrafts.push({
              line: {
                memberId: member.id,
                text: stmt.text,
                start: stmt.t,
                duration: stmt.duration,
              },
              sourceLine: stmt.line,
            });
          }
        }
        break;
      }
      case 'pose': {
        if (!hasPose(stmt.pose)) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.unknownPose',
            message:
              `unknown pose '${stmt.pose}' for member '${member.id}' ` +
              `(known: ${listPoseIds().join(', ')})`,
          });
          break;
        }
        state.stateAuthored = true; // R9: a pose statement authors state
        if (stmt.inDuration !== undefined) {
          // R8: transition — start key at t - dur carrying the pose
          // from BEFORE this statement; arrival key at t, no ease.
          // A start that errors drops the whole statement (no
          // arrival key, no tracked-state change).
          const poseBefore = state.trackedPose;
          const startT = stmt.t - stmt.inDuration;
          let transitionOk = true;
          if (!(stmt.inDuration > 0)) {
            diagnostics.push({
              line: stmt.line,
              severity: 'error',
              code: 'dsl.badTransition',
              message:
                `transition duration for member '${member.id}' must be positive, ` +
                `got ${stmt.inDuration}`,
            });
            transitionOk = false;
          } else if (startT < 0) {
            diagnostics.push({
              line: stmt.line,
              severity: 'error',
              code: 'dsl.badTransition',
              message:
                `transition for member '${member.id}' would start at t=${startT} ` +
                `(at ${stmt.t} 'in' ${stmt.inDuration}), before the story begins`,
            });
            transitionOk = false;
          } else {
            transitionOk = insertTransitionStartKey(
              state,
              startT,
              poseBefore,
              stmt.smooth === true,
              stmt.line,
              diagnostics,
            );
          }
          if (transitionOk) {
            const arrival: Keyframe = { t: stmt.t, pose: stmt.pose };
            if (stmt.facing !== undefined) {
              arrival.facing = stmt.facing;
              state.trackedFacing = stmt.facing;
              state.facingAuthored = true;
            }
            insertKey(state, arrival, stmt.line, diagnostics);
            state.trackedPose = stmt.pose;
          }
          break;
        }
        const key: Keyframe = { t: stmt.t, pose: stmt.pose };
        if (stmt.facing !== undefined) {
          key.facing = stmt.facing;
          state.trackedFacing = stmt.facing;
          state.facingAuthored = true;
        }
        if (stmt.smooth) key.ease = 'smooth'; // R1: ease on the created key
        insertKey(state, key, stmt.line, diagnostics);
        state.trackedPose = stmt.pose;
        break;
      }
      case 'place': {
        state.stateAuthored = true; // R9
        const key: Keyframe = { t: stmt.t, x: stmt.x };
        const poseId = scenePoseId(member); // R3
        if (poseId !== undefined) key.pose = poseId;
        if (stmt.facing !== undefined) {
          key.facing = stmt.facing;
          state.trackedFacing = stmt.facing;
          state.facingAuthored = true;
        }
        // R3: the carried scene pose is a compiler default, not an
        // authored field — an explicit pose at the same t wins.
        insertKey(state, key, stmt.line, diagnostics, {
          implicitPose: poseId !== undefined,
        });
        // The key actually carries the scene pose, so that pose is
        // the member's tracked pose from here (R8/R9 seeding).
        if (poseId !== undefined) state.trackedPose = poseId;
        state.trackedX = stmt.x;
        break;
      }
      case 'hold': {
        // R9: one key at t + dur carrying ONLY the tracked pose.
        // Check order mirrors the Rust compiler: duration, state,
        // range.
        if (!(stmt.duration > 0)) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.badHold',
            message:
              `hold duration for member '${member.id}' must be positive, ` +
              `got ${stmt.duration}`,
          });
        } else if (!state.stateAuthored || state.trackedPose === undefined) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.holdWithoutState',
            message:
              `hold for member '${member.id}' has nothing to hold: no earlier ` +
              `statement has set its state (a hold repeats the state authored ` +
              `by an earlier place/pose/move/walk/face statement; the scene ` +
              `state alone is not an authored state) — author one first`,
          });
        } else if (
          script.duration !== undefined &&
          stmt.t + stmt.duration > script.duration
        ) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.badHold',
            message:
              `hold for member '${member.id}' ends at t=${stmt.t + stmt.duration}, ` +
              `beyond the story duration ${script.duration}`,
          });
        } else {
          insertKey(
            state,
            { t: stmt.t + stmt.duration, pose: state.trackedPose },
            stmt.line,
            diagnostics,
          );
        }
        break;
      }
      case 'hold-prop': {
        // R19: one key at t carrying the `hold` field (a prop
        // kind id, or null for `hold none`). The kind is checked
        // against PROP_KINDS — the unknown-prop-kind error family,
        // as for a scene block's `prop` lines; an errored
        // statement writes no key and changes no tracked state.
        // `hold` is in KEY_FIELDS, so the merge/conflict law at a
        // shared t is the plain R6 law with hold as one field.
        // Batch 31 (R25): the key ALSO carries `holdFlip` beside
        // `hold` — true only for `hold <kind> flip`; a plain hold
        // writes false, and `hold none` clears both (hold: null,
        // holdFlip: false). `holdFlip` sits in KEY_FIELDS directly
        // after `hold`, so the pair merges/conflicts as the hold
        // field group: two different flips at one t conflict.
        if (
          stmt.propKind !== null &&
          !(PROP_KINDS as readonly string[]).includes(stmt.propKind)
        ) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.unknownPropKind',
            message:
              `unknown prop kind '${stmt.propKind}' in hold for member '${member.id}' ` +
              `(known: ${PROP_KINDS.join(', ')})`,
          });
          break;
        }
        state.stateAuthored = true; // R9, like the face/jump verbs
        insertKey(
          state,
          { t: stmt.t, hold: stmt.propKind, holdFlip: stmt.flip === true },
          stmt.line,
          diagnostics,
        );
        break;
      }
      case 'face': {
        state.stateAuthored = true; // R9
        insertKey(state, { t: stmt.t, facing: stmt.facing }, stmt.line, diagnostics);
        state.trackedFacing = stmt.facing;
        state.facingAuthored = true;
        break;
      }
      case 'expression': {
        // R14: the registry's complete FaceSpec replaces the
        // tracked face (merged onto nothing) and lands on one key.
        if (!hasExpression(stmt.expression)) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.unknownExpression',
            message:
              `unknown expression '${stmt.expression}' for member '${member.id}' ` +
              `(known: ${listExpressionIds().join(', ')})`,
          });
          break;
        }
        // R21: the blend re-check (the parser diagnoses the same
        // values first; this covers hand-built ASTs). An errored
        // statement writes no key and changes no tracked face.
        if (stmt.blend !== undefined && !(stmt.blend > 0)) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.badFaceBlend',
            message:
              `face blend duration for member '${member.id}' must be positive, ` +
              `got ${stmt.blend}`,
          });
          break;
        }
        state.stateAuthored = true; // R9, like the facing verb
        const face = getExpression(stmt.expression as ExpressionId);
        state.trackedFace = face;
        insertFaceKey(
          state,
          {
            t: stmt.t,
            face: cloneFace(face),
            ...(stmt.blend !== undefined ? { faceBlend: stmt.blend } : {}),
          },
          ALL_FACE_ASPECTS,
          stmt.line,
          diagnostics,
        );
        break;
      }
      case 'face-styles': {
        // R14: validate every named aspect's style first (an
        // unknown style drops the statement — no key, no tracked
        // change), then merge the style ids onto the tracked face.
        if (
          stmt.eyes === undefined &&
          stmt.mouth === undefined &&
          stmt.brows === undefined
        ) {
          // The parser guarantees a non-empty aspect subset; this
          // guards the seam if a future parser shape forgets.
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.emptyFace',
            message:
              `face statement for member '${member.id}' names no aspect — ` +
              `write 'face eyes <style>', 'face mouth <style>' and/or ` +
              `'face brows <style>', or a named expression ('face happy')`,
          });
          break;
        }
        const styleChecks: [FaceAspectName, string | undefined, readonly string[]][] = [
          ['eyes', stmt.eyes, EYE_STYLE_IDS],
          ['mouth', stmt.mouth, MOUTH_STYLES],
          ['brows', stmt.brows, BROW_STYLES],
        ];
        let stylesOk = true;
        for (const [aspect, style, valid] of styleChecks) {
          if (style !== undefined && !valid.includes(style)) {
            diagnostics.push({
              line: stmt.line,
              severity: 'error',
              code: 'dsl.unknownFaceStyle',
              message:
                `unknown ${aspect} style '${style}' for member '${member.id}' ` +
                `(known ${aspect} styles: ${valid.join(', ')})`,
            });
            stylesOk = false;
          }
        }
        if (!stylesOk) break;
        // R21: the blend re-check, as on the expression form — an
        // errored statement writes no key and changes no tracked
        // face.
        if (stmt.blend !== undefined && !(stmt.blend > 0)) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.badFaceBlend',
            message:
              `face blend duration for member '${member.id}' must be positive, ` +
              `got ${stmt.blend}`,
          });
          break;
        }
        state.stateAuthored = true; // R9, like the facing verb
        if (state.trackedFace === undefined) {
          state.trackedFace = cloneFace(sceneFaceOf(member));
        }
        const merged = cloneFace(state.trackedFace);
        const aspects = new Set<FaceAspectName>();
        if (stmt.eyes !== undefined) {
          merged.eyes = { ...merged.eyes, style: stmt.eyes as EyeStyleId };
          aspects.add('eyes');
        }
        if (stmt.mouth !== undefined) {
          merged.mouth = { ...merged.mouth, style: stmt.mouth as MouthStyleId };
          aspects.add('mouth');
        }
        if (stmt.brows !== undefined) {
          merged.brows = { ...merged.brows, style: stmt.brows as BrowStyleId };
          aspects.add('brows');
        }
        state.trackedFace = merged;
        insertFaceKey(
          state,
          {
            t: stmt.t,
            face: cloneFace(merged),
            ...(stmt.blend !== undefined ? { faceBlend: stmt.blend } : {}),
          },
          aspects,
          stmt.line,
          diagnostics,
        );
        break;
      }
      case 'jump': {
        // R15: sugar — three ordinary yOff keys (launch / apex /
        // landing). Check order: duration, then height; an errored
        // jump writes no keys and changes no tracked state.
        const height = stmt.height ?? 90;
        if (!(stmt.duration > 0)) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.badJump',
            message:
              `jump duration for member '${member.id}' must be positive, ` +
              `got ${stmt.duration}`,
          });
        } else if (!(height > 0)) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.badJump',
            message:
              `jump height for member '${member.id}' must be positive, ` +
              `got ${height}`,
          });
        } else {
          state.stateAuthored = true; // R9
          // Launch: explicit yOff 0, ease smooth (governs launch→apex).
          insertKey(
            state,
            { t: stmt.t, yOff: 0, ease: 'smooth' },
            stmt.line,
            diagnostics,
          );
          // Apex: yOff is down-positive, so the peak is -height;
          // its ease smooth governs apex→landing (symmetric arc).
          insertKey(
            state,
            { t: stmt.t + stmt.duration / 2, yOff: -height, ease: 'smooth' },
            stmt.line,
            diagnostics,
          );
          // Landing: explicit yOff 0, no ease.
          insertKey(
            state,
            { t: stmt.t + stmt.duration, yOff: 0 },
            stmt.line,
            diagnostics,
          );
        }
        break;
      }
      case 'dance': {
        // R22: sugar — ordinary pose keys alternating dance-a /
        // dance-b every 1.0s from t while the key time is
        // < t + dur. The keys are NOT marked generated, so the
        // plain R6 merge law (via insertKey) governs collisions,
        // and the tracked pose ends as the last written pose.
        if (!(stmt.duration > 0)) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.badDance',
            message:
              `dance duration for member '${member.id}' must be positive, ` +
              `got ${stmt.duration}`,
          });
          break;
        }
        state.stateAuthored = true; // R9
        const end = stmt.t + stmt.duration;
        let lastPose: PoseRef | undefined;
        for (let k = 0; stmt.t + k < end; k += 1) {
          const pose = (k % 2 === 0 ? 'dance-a' : 'dance-b') as PoseRef;
          insertKey(state, { t: stmt.t + k, pose }, stmt.line, diagnostics);
          lastPose = pose;
        }
        if (lastPose !== undefined) state.trackedPose = lastPose;
        break;
      }
      case 'scale': {
        insertKey(state, { t: stmt.t, scale: stmt.scale }, stmt.line, diagnostics);
        break;
      }
      case 'move': {
        state.stateAuthored = true; // R9
        const startKey: Keyframe = { t: stmt.t, x: state.trackedX };
        if (stmt.smooth) startKey.ease = 'smooth'; // R1: ease on the start key
        insertKey(state, startKey, stmt.line, diagnostics);
        // The end key is generated (R8): a transition may not land on it.
        insertKey(
          state,
          { t: stmt.t + stmt.duration, x: stmt.toX },
          stmt.line,
          diagnostics,
          { generated: 'move' },
        );
        state.trackedX = stmt.toX;
        break;
      }
      case 'walk': {
        state.stateAuthored = true; // R9
        const fromX = state.trackedX;
        // R10: explicit suffix wins; else turn ONLY when the travel
        // direction opposes the tracked facing (moonwalk trap);
        // otherwise R4 decides whether the keys carry facing.
        let facing: Facing | undefined;
        if (stmt.facing !== undefined) {
          facing = stmt.facing;
          state.trackedFacing = stmt.facing;
          state.facingAuthored = true;
        } else {
          const travel: Facing | undefined =
            stmt.toX > fromX ? 'right' : stmt.toX < fromX ? 'left' : undefined;
          if (travel !== undefined && travel !== state.trackedFacing) {
            state.trackedFacing = travel;
            state.facingAuthored = true;
            facing = travel;
          } else {
            facing = state.facingAuthored ? state.trackedFacing : undefined;
          }
        }
        if (state.firstWalk === undefined) {
          state.firstWalk = { fromX, facing, startT: stmt.t };
        }
        try {
          const keys = generateWalkKeys({
            fromX,
            toX: stmt.toX,
            startT: stmt.t,
            duration: stmt.duration,
            cycles: stmt.cycles,
            ...(facing !== undefined ? { facing } : {}),
          });
          for (const key of keys) {
            insertKey(state, key, stmt.line, diagnostics, { generated: 'walk' });
          }
          // The walk leaves the member in its closing pose (R8/R9).
          const closingPose = keys.length > 0 ? keys[keys.length - 1].pose : undefined;
          if (closingPose !== undefined) state.trackedPose = closingPose;
        } catch (err) {
          diagnostics.push({
            line: stmt.line,
            severity: 'error',
            code: 'dsl.badWalk',
            message: err instanceof Error ? err.message : String(err),
          });
        }
        state.trackedX = stmt.toX;
        break;
      }
    }
  }

  // -- Hold keys, sorting, track assembly (R5, R6) -----------------------------
  // R16: tracks are emitted in first-appearance order across the
  // story's scenes (for a single-scene story this is exactly the
  // scene's cast order, as before).
  const tracks: MemberTrack[] = [];
  for (const member of orderedMembers) {
    const state = states.get(member.id);
    if (!state || state.drafts.length === 0) continue;

    const drafts = [...state.drafts].sort((a, b) => a.key.t - b.key.t);
    if (drafts[0].key.t !== 0) {
      const hold: Keyframe = { t: 0 };
      const walk = state.firstWalk;
      if (walk !== undefined && drafts[0].key.t === walk.startT) {
        const poseId = scenePoseId(member);
        if (poseId !== undefined) hold.pose = poseId;
        hold.x = walk.fromX;
        if (walk.facing !== undefined) hold.facing = walk.facing;
      }
      drafts.unshift({ key: hold, line: state.firstLine, implicitPose: false });
    }
    tracks.push({ memberId: member.id, keys: drafts.map((d) => d.key) });
  }

  if (script.name === undefined || script.duration === undefined) {
    return finish({ diagnostics });
  }
  // R11: canonical order — by (start, memberId); the sort is stable,
  // so exact ties keep file order. [] when no say statements ran.
  // The drafts' source lines are kept in the same sorted order so
  // R7 can attribute a dialogue validation issue (dialogue[i]...)
  // to the `say` statement that authored line i.
  const sortedDialogueDrafts = [...dialogueDrafts].sort(
    (a, b) =>
      a.line.start - b.line.start ||
      (a.line.memberId < b.line.memberId ? -1 : a.line.memberId > b.line.memberId ? 1 : 0),
  );
  const dialogue: DialogueLine[] = sortedDialogueDrafts.map((d) => d.line);
  const dialogueSourceLines: number[] = sortedDialogueDrafts.map((d) => d.sourceLine);
  // R12: camera keys sorted by t; the field is ABSENT when the
  // script authored no camera statements (byte-identical output
  // for v0.1/v0.2/dialogue scripts). Draft lines stay aligned with
  // the sorted keys so R7 can attribute a camera validation issue
  // (camera[i]...) to the statement that authored key i.
  const sortedCameraDrafts = [...cameraDrafts].sort((a, b) => a.key.t - b.key.t);
  const camera: CameraKey[] = sortedCameraDrafts.map((d) => d.key);
  const cameraSourceLines: number[] = sortedCameraDrafts.map((d) => d.line);
  // R16: the cut list — the opening entry at t=0 (its scene IS
  // StorySpec.scene) plus the compiled cuts sorted by t. The
  // `scenes` field is present ONLY when at least one cut compiled,
  // so single-scene stories (and multi-block stories that never
  // cut) carry no `scenes` field and stay byte-identical.
  const sortedCuts = [...cutDrafts].sort((a, b) => a.t - b.t);
  const scenes: SceneCut[] | undefined =
    sortedCuts.length > 0
      ? [
          { t: 0, scene },
          ...sortedCuts.map((cut) => ({
            t: cut.t,
            scene: sceneByName.get(cut.sceneName) as SceneSpec,
            // R18: the authored fade rides on its cut; unauthored
            // stays absent (a hard cut), exactly like the model's
            // other optional fields.
            ...(cut.fade !== undefined ? { fade: cut.fade } : {}),
          })),
        ]
      : undefined;
  const story: StorySpec = {
    name: script.name,
    scene,
    ...(scenes !== undefined ? { scenes } : {}),
    duration: script.duration,
    tracks,
    dialogue,
    ...(camera.length > 0 ? { camera } : {}),
  };

  // -- Validation (R7) -----------------------------------------------------------
  // Validation runs only when compilation so far is error-free: its
  // job is to catch stories that are well-formed as statements but
  // invalid as a StorySpec. When statement-level errors already
  // exist, the story is blocked anyway, and re-reporting the same
  // problems through the validator would duplicate diagnostics
  // (PARITY-DSL section 4 pins exact diagnostic sets for its error
  // cases — e.g. an unknown pose must be reported exactly once, by
  // the pose check above, not again by validateStory).
  const lineForMember = (memberId: string): number =>
    states.get(memberId)?.firstLine || headerLine;
  for (const issue of diagnostics.some((d) => d.severity === 'error') ? [] : validateStory(story)) {
    let line = headerLine;
    const trackMatch = /^tracks\[(\d+)\]/.exec(issue.field);
    const dialogueMatch = /^dialogue\[(\d+)\]/.exec(issue.field);
    const cameraMatch = /^camera\[(\d+)\]/.exec(issue.field);
    if (cameraMatch) {
      // Batch 14: a camera issue names the sorted key index; its
      // source line is the camera statement that authored key i.
      const sourceLine = cameraSourceLines[Number(cameraMatch[1])];
      if (sourceLine !== undefined) line = sourceLine;
    } else if (trackMatch) {
      const track = tracks[Number(trackMatch[1])];
      if (track) line = lineForMember(track.memberId);
    } else if (dialogueMatch) {
      // DIALOGUE batch: a dialogue issue names the sorted line
      // index; its source line is the authoring `say` statement.
      const sourceLine = dialogueSourceLines[Number(dialogueMatch[1])];
      if (sourceLine !== undefined) line = sourceLine;
    } else if (issue.field.startsWith('scene')) {
      line = script.sceneLine ?? headerLine;
    }
    diagnostics.push({
      line,
      severity: issue.severity,
      code: issue.code,
      message: `${issue.field}: ${issue.message}`,
    });
  }

  if (diagnostics.some((d) => d.severity === 'error')) {
    return finish({ diagnostics });
  }
  return finish({ story, diagnostics });
}

/** Alias matching the module's subject: compile a .story script. */
export const compileScript = compile;
