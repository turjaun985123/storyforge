# Camera-Follow Parity — How `camera follow` Is Checked in CI

Scope: **Part 1 of SPEC-CAMERA-FOLLOW.md** (Batch 24) — the
`CameraKey.follow` field, the `camera follow <member> [zoom <z>]
[smooth]` DSL statement, and the function-evaluation sampling law —
layered on the keyframed camera of SPEC-CAMERA.md (Batch 14). The
canonical script (`the-follow`: the kid walks 300 → 820 while the
camera follows at zoom 1.6, then glides off the member to the wide
framing) must compile in **all five compilers** — TS `src/dsl/`, Rust
`src/wgpu/dsl.rs`, the CLI, and the two inline page compilers
(playground + agent-stories, via the Batch-21 extraction harnesses) —
to exactly the story pinned in
`tests/fixtures/camera-follow-golden.json`; the sampled camera states
at the pinned times must match the hand computation; the Batch-14
camera fixture must compile and sample **byte-identically** (the new
law must reproduce the old one on static→static segments); and ONE SVG
frame of the follow (t=3, zoom 1.6, kid centred) is adopted under the
render protocol. Part 2 of the batch (story-viewer completion) is
gated by §9's coverage update, not by this document's compile gates.

Status of this document: **CI-GREEN (Batch 24)** — runs 47999910009
(first run: sampling table exact in both backends and the round-trip
gate green; the compile byte failed only on the t=1 nominal-x DERIVE
item) and 48000374689 (SUCCESS, step-verified 23/23 jobs, commit
2afd153), plus the close-out confirming run. The expected keys,
member x values, and sampled states in the fixture are derived by
hand from SPEC-CAMERA-FOLLOW, SPEC-CAMERA, and the STORY/DSL walk
laws — never captured from a compiler, sampler, or player run. The
derivation risks recorded in the fixture's `openDerivationRisks`
are all RESOLVED: the `move`-out-of-follow start key landed on this
fixture's reading in all five compilers, and the t=1 nominal-x
reading was resolved against the fixture's first derivation under
§3.1/§10 (spec amended first; see §1.1 and
INTEGRATION-CAMERA-FOLLOW.md).

## 1. The law being enforced

1. **Follow is a key property, not a mode flag.** `CameraKey.follow`
   (optional memberId) makes that key's centre a FUNCTION of t:
   `target(t) = (memberX(t), activeSceneGroundY − 400)`. A follow key
   always carries an explicit `zoom` (authored, or the tracked zoom
   resolved by the compiler when the statement omits it) and a
   **nominal** x/y (the member's FILE-ORDER tracked x at the
   statement — the tracked state after every preceding statement in
   file order, so a preceding walk contributes its target — and the
   ground-based y at the key time) that sampling IGNORES while
   follow is active. The nominal values are stored contract, not a
   sampling shortcut. (Reading pinned by the Batch-24 §3.1
   resolution: all five compilers landed on the file-order tracked
   state; the fixture's first derivation, the walk's first key,
   was corrected to it.)
2. **Function-evaluation sampling.** For a segment from key A (the
   starting key; its ease governs) to key B,
   `centre(t) = lerp(centreA(t), centreB(t), easeProgress)` — both
   endpoints evaluated AT t. Static keys are constant functions, so
   static→static reproduces the Batch-14 law exactly (§8 pins this).
   Before the first key, the first key's function holds; after the
   last key, the last key's function holds — a trailing follow key
   follows forever.
3. **Zoom lerps like position.** Between key zooms, with the same
   ease. Follow keys carry theirs, so a follow segment has a defined
   zoom at every instant.
4. **The clamp is last and unchanged.** The Batch-14 sample-time clamp
   (frame `(1080/zoom) × (1920/zoom)` from the SAMPLED zoom; centre
   into `[fw/2, 1080−fw/2] × [fh/2, 1920−fh/2]`; stage centre on an
   axis whose frame exceeds the stage) applies after the lerp, at
   sample time only. Stored keys are never clamped or rewritten.
5. **Follow ends at the next camera statement.** `set`/`move`/`reset`
   write static keys. A `move` out of a follow state writes its start
   key carrying the tracked (follow) state with the statement's ease,
   and its static target at `t + dur` — so the segment glides from the
   live follow target to the static point. (The fixture's
   `openDerivationRisks` records the alternative reading and the duty
   if the compilers land on the other side of it.)
6. **The camera sampler consumes sampled members.** Member sampling
   (tracks, walk generation, carry-forward) is unchanged and stays in
   stage space; the follow function reads the member's sampled x at
   the same t. Camera statements still touch no member state and no
   dialogue (§1.1 of PARITY-CAMERA, carried over).
7. **Unknown member is an error.** `camera follow` naming a member
   outside the cast is a compile error (fixture error case 1). The
   member id `camera` remains reserved and can never be followed.
8. **The hand computation is the oracle.** Expected values are never
   edited to match current output (no re-goldening, §10). Where a
   derivation is genuinely at risk, the fixture says so and the fix
   order is spec → fixture → implementation, in the open.

## 2. Fixture format (`camera-follow-golden.json`)

- `script.text` — the pinned script: `the-follow`, first-meeting,
  duration 8; a `place` at t=0, a `walk` and a `follow` at t=1, a
  smooth `move` at t=6 (over 2). No `say` lines.
- `expectedStory` — the full StorySpec: the authored first-meeting
  scene (verbatim from `camera-golden.json`), the kid's track alone
  (the adult authors no statements and contributes no track),
  `dialogue: []`, and the `camera` array.
- `expectedCameraKeys` / `cameraKeysDerivation[]` — the three keys and
  the statement-by-statement derivation (tracked state, nominal
  values, ease placement).
- `memberXDerivation` — the kid's sampled x at every pinned t, from
  the walk law, since member x is the follow function's input.
- `sampling[]` — `{t, kidX, camera: {x, y, zoom}, why}` at
  t = 0, 1, 2, 3, 5, 6, 7, 8.
- `openDerivationRisks[]` — the DERIVE markers and the coordinator's
  cross-check duties (§3.1).
- `errorCases[]` — `{id, name, script, expectStory: null,
  expectDiagnostics: [{line, contains[]}], note}` in the established
  format, matched under `errorMatchLaw`.
- `followLaw` / `samplingLaw` / `canonicalJsonLaw` — the laws in the
  fixture's own words (canonical JSON by reference from
  `dsl-golden.json`, 6-decimal pinning included).

## 3. Compile gate (blocking, runs on every PR)

For the canonical script, independently per compiler — **five** of
them: TS (`src/dsl/`), Rust (`src/wgpu/dsl.rs`), the CLI
(`scripts/compile_story.mjs`), and the two inline page compilers
(playground and agent-stories, extracted by the Batch-21 harnesses;
the script joins the INLINE corpus as a pinned-expectation story, not
a DERIVE-IN-CI one):

- compilation succeeds with no error diagnostics;
- the StorySpec deep-equals `expectedStory` — **including** the
  `camera` array: three keys, exact `t`/`x`/`y`/`zoom`, `follow`
  present on the t=1 and t=6 keys ONLY (the t=8 target is static),
  `ease` present only on the t=6 key (`"smooth"`);
- the stored follow keys carry their **nominal** x/y (820/1100 and
  820/1100 — the t=1 key's nominal is the preceding walk's target
  under the file-order tracked-state law) — a compiler that stores
  clamped centres (337.5, 742.5), the member's x at a different
  time, or omits the nominal fields fails here, even where a sample
  would coincidentally agree;
- the kid's track deep-equals the pinned track (place key + 9 walk
  keys), the adult contributes no track, and `dialogue` deep-equals
  `[]` — a camera statement leaking into member or dialogue state
  fails here;
- the canonical JSON of every compiler's output and of
  `expectedStory` is byte-identical across all five compilers;
- the compiled story passes `validateStory` with zero errors (zoom in
  [0.5, 4] on every key including follow keys, strictly increasing key
  `t`, every `t` within [0, duration]), and its serialize →
  deserialize round-trip reproduces it exactly, `follow` fields
  included — and a pre-follow story's round-trip keeps its camera
  keys follow-free (no synthesized `follow: null`).

### 3.1 Coordinator cross-check duty (the DERIVE items)

Before the gate's first green, the coordinator compiles the canonical
script once with the landed TS and Rust compilers and diffs the
output against `expectedStory` FIELD BY FIELD, discharging the
fixture's `openDerivationRisks`:

- the t=6 key: follow-carrying (this fixture's reading) vs static at
  the nominal (820, 1100);
- the kid track's shape details (t=0 key's `pose: "rest"`, walk keys'
  explicit `ease: "linear"` and per-key `facing: "right"`, the
  adult's absent track).

If the two compilers agree with each other and with the fixture, the
risks close silently. If they agree with each other but NOT with the
fixture, the fix order is §10's: amend SPEC-CAMERA-FOLLOW to pin the
reading, amend the fixture derivation, then fix the condemned side —
the disagreement and its resolution are recorded in the batch report.
If the two compilers disagree with EACH OTHER, that is an ordinary
parity failure: fix the divergent compiler to the fixture.

### 3.2 Determinism

Compiling the canonical script twice per compiler yields identical
canonical bytes (the inherited determinism law; the inline harnesses
already double-compile).

## 4. Sampling gate (blocking, runs on every PR)

For each row of the fixture's `sampling[]`, sample the compiled
story's camera (both backends' samplers; the camera sampler consumes
the sampled members) and assert the sampled `{x, y, zoom}` matches
the pinned state **within 1e-6** on every component, and the sampled
kid x matches `kidX` within the same tolerance:

| t | kidX | Sampled state | What it pins |
|---|---|---|---|
| 0 | 300 | (337.5, 1100, 1.6) | Before the first key = the first key's FUNCTION at t=0, not the static centre; the clamp bites on the left (300 < 337.5). Closes PARITY-CAMERA §11's "a clamp that actually bites" gap. |
| 1 | 300 | (337.5, 1100, 1.6) | The follow key itself, clamped identically. Kills nominal-without-clamp and static-at-nominal readings. |
| 2 | 430 | (430, 1100, 1.6) | Pure follow: both segment endpoints are the same function, so the centre IS the kid's x at any u. |
| 3 | 560 | (560, 1100, 1.6) | Pure follow mid-walk, clamp no-op; the kid is horizontally centred. The frame-adoption instant (§6). |
| 5 | 820 | (742.5, 1100, 1.6) | Walk end: the target (820, 1100) exceeds the window and clamps to 742.5. Separates function evaluation from nominal lerp (nominal lerp at u = 0.8 gives 716, which no clamp moves to 742.5). |
| 6 | 820 | (742.5, 1100, 1.6) | The move's start key — still follow; the glide has not begun. |
| 7 | 820 | (664.615385, 1050, 1.3) | Glide-off midpoint (smooth u = 0.5): lerp of the LIVE follow target (820, 1100) and the static target (540, 1000) = (680, 1050), zoom 1.3 — then the clamp at the SAMPLED zoom 1.3 bites x to 664.615385. A clamp from either endpoint key's zoom gives a different answer. |
| 8 | 820 | (540, 960, 1) | The final key at t = duration: stored (540, 1000, 1), but at zoom 1 the frame is the whole stage and the centre is forced to (540, 960). Stored ≠ sampled, deliberately. Follow is over. |

One honest limit, stated so nobody over-reads the table: the two
readings of the t=6 start key (follow vs static-at-nominal) produce
identical samples at every row, because the kid is stationary on
[6, 8] — the sampling gate cannot decide §3.1's question; the
compile gate's byte equality does. A sample inside a glide-off
segment whose member is still MOVING is the first fixture-extension
candidate (§10).

## 5. Error-case gate (blocking, runs on every PR)

For each case in the fixture's `errorCases`, compile with each
compiler (the two inline pages included, verdict-only as in the
Batch-21 error gate) and assert under `errorMatchLaw`: no StorySpec;
every pinned diagnostic matched at the same 1-based line with every
substring; ascending line order; exact diagnostic set.

| Case | Line | What it pins |
|---|---|---|
| `camera-follow-unknown-member` | 3 | `camera follow nobody` — a member outside the cast is an error naming the id (`nobody`). No static fallback, no story. |
| `camera-follow-zoom-out-of-range` | 3 | `camera follow kid zoom 5` — a follow key's explicit zoom is validated by the Batch-14 range law (`zoom`, `5`). Never clamped, never replaced by the tracked zoom. |

Cross-compiler diagnostic identity is asserted at (line, substrings)
level, as in v0.1: wording may differ only outside pinned substrings.

## 6. Frame adoption (blocking for the render surface)

ONE frame: `the-follow` at t=3, pinned in `render-golden.json`
(`the-follow-t3.svg`, sha256/byteLength null until adoption) with its
script recorded verbatim in that fixture's `theFollowScript` block.

Adoption follows the PARITY-RENDER §2 protocol exactly: in the
adoption run the TS and Rust renderers must ALREADY agree
byte-for-byte (a divergent run adopts nothing); the coordinator then
reads the frame in full and verifies, against the sampled state
(560, 1100, 1.6) pinned in §4:

- the world-group transform is
  `translate(540 960) scale(1.6) translate(-560 -1100)` — NON-identity,
  carrying the FOLLOWED centre, not a key's nominal values and not
  the static centre;
- the kid is mid-walk at stage x 560, so its ground point lands at
  screen (540, 1600): horizontally centred, the follow's whole point;
- the adult stands at stage x 340 in wave-right (screen x = 188),
  still inside the framed window;
- the first-meeting background and sun are drawn under the same
  transform (the sun's stage position (880, 260) maps above the
  framed window — its element is emitted regardless; absence of the
  element is a failure, invisibility is not);
- NO caption element (the story has no dialogue);
- face entries immediately after each head path, as in every frame
  since Batch 17; canonical number formatting; final newline.

Only after that verification are the bytes pinned into
`tests/fixtures/render/the-follow-t3.svg` and the manifest's
sha256/byteLength filled. From then on the frame is byte-gated like
every other golden frame. Until adoption completes, this batch's
render surface is NOT green and the batch report must say so.

## 7. Player law (rendering; checked by review, not by the sampler gate)

Every surface that plays stories — playground, agent-stories,
story-viewer, and the export player template — implements the same
function-evaluation law (they all sample members already):

- while a follow key governs, the view tracks the member's sampled x
  at the same t, with the target y from the ACTIVE scene's ground
  line (a cut mid-follow re-bases the y; the x carries);
- a glide-off segment moves the view from the live target to the
  static point under the starting key's ease — no snap at either end;
- the clamp applies in players exactly as in the model sampler: at
  zoom 1.6 the followed kid drifts off-centre near the stage edges
  (fixture t=5), and players must reproduce that drift, not "fix" it;
- captions and UI stay screen-space, untransformed (PARITY-CAMERA §7,
  unchanged).

Player pixels are reviewed by eye; no pixel gate exists. A player
that reads the follow key's nominal x/y as a static centre is wrong
here even if every model gate passes.

## 8. Regression gate (blocking, runs on every PR)

- **The Batch-14 fixture is the regression oracle.** `camera-pan`
  compiles to its pinned bytes in every compiler that gates it and
  samples to its pinned table — UNCHANGED. Its segments are all
  static→static, on which the function-evaluation law must reduce to
  the old lerp exactly; any drift means the new sampler rewrote the
  old law instead of generalizing it. `tests/fixtures/camera-golden.json`
  is not edited by this batch.
- **All prior compile gates re-run unchanged** (DSL, DSL-V02,
  DIALOGUE, SCENES, EPISODE, PROPS-PLUS, INLINE corpus): no prior
  script gains or loses a byte, no prior camera key gains a `follow`
  field, and stories without camera statements still compile with
  `camera` absent.
- **Part sampling is untouched:** the kid's sampled poses, joints,
  and ground contact in `the-follow` are the STORY batch's walk law
  at the same phases pinned by `dsl-golden.json`; the camera reads
  member x, it never writes it.
- All 22 prior CI jobs pass unchanged; the camera-follow gate is
  additive CI (the CAMERA job extends, or a dedicated job is added —
  the coordinator's wiring choice, recorded in the batch report).

## 9. Coverage-doc update (blocking for the batch report)

`tests/PLAYER-COVERAGE.md` is updated in this batch, for both parts:

- a **camera follow** row (or the camera row extended) per surface —
  model compilers, playground, agent-stories, story-viewer, export
  template — marked Implemented with Batch 24 cited where §7's law
  is implemented, or the gap stated plainly where it is not;
- the **story-viewer** rows for Part 2 flip to Implemented with
  Batch 24 cited: presets 7/7 (elder, round-belly-dad, tall-slim,
  youngster incl. its carried face added), hand types 6/6, foot
  types 6/6 — closing Batch-21 open item O1. The story-viewer's five
  built-in stories use only previously-supported types, so their
  playback is unchanged by construction; any row that does NOT flip
  must say why in the doc, not silently stay partial.

## 10. What a failure means (read the section that failed first)

| Symptom | Likely cause | Where to look |
|---|---|---|
| §3: `follow` missing from a compiled key | The follow statement parsed but the field never reached the model, or serialization drops it | SPEC-CAMERA-FOLLOW data model; the compiler's camera-statement handling |
| §3: follow key's x/y are 337.5 / 742.5 or (540, 960) | Clamp applied at store time, or the nominal values taken from the static state instead of the member's tracked x / ground-based y | §1.1 — nominal = file-order tracked x + groundLineY − 400 at the key time; clamp is sample-time only |
| §3: t=6 key is static, or has no ease | The move's start key did not carry the tracked follow state, or the ease was dropped with the follow | §1.5 + §3.1 — discharge the DERIVE item before "fixing" either side |
| §3: t=8 key carries `follow` | The move's target inherited the tracked follow instead of writing a static key | §1.5 — follow ends at the next camera statement |
| §3: an adult track appeared, or dialogue non-empty | A camera/place statement leaked across state kinds | §1.6; the camera-pan inertness precedent |
| §4 t=0: state is (540, 960, 1) | Sampler holds "no key yet" before the first key instead of evaluating its function | §1.2 — before the first key, the first key's function holds |
| §4 t=2/t=3: centre lags or leads the kid | The sampler lerps the keys' NOMINAL x values (300 → 820) instead of evaluating both functions at t | §1.2 — endpoints are functions, evaluated at t |
| §4 t=5: centre is (716, …) or (820, …) unclamped | Nominal lerp (716), or function evaluation without the clamp (820) | §1.2 + §1.4 — both steps, in that order |
| §4 t=7: x is 680 or 620 | The clamp was skipped mid-glide (680), or the glide lerped from the CLAMPED t=6 sample / static nominal instead of the live target (varies) | §1.2 + §1.4 — lerp the unclamped functions, clamp the result at the sampled zoom |
| §4 t=8: y is 1000 | The sampler returned the stored target without the zoom-1 clamp | §1.4 — at zoom 1 the only legal centre is (540, 960) |
| §5: unknown member compiles clean | Follow validates against nothing, or falls back to static | §1.7 — error, naming the id |
| §6: transform carries 300/820 or (540, 960) | The renderer used a key's nominal values or the static centre instead of the sampled followed centre | §6 — transform = sampled (clamped) centre at t |
| §8: a Batch-14 sample moved | The new sampler changed static→static behaviour instead of generalizing it | §8 stop-and-fix — fix the sampler; never edit camera-golden.json |
| §9: a story-viewer row still partial with no reason | Part 2 landed incompletely or the doc was not updated | §9 — flip it with the batch cited, or state the gap plainly |

## 11. Changing the fixtures

- The canonical script, the key array, the member-x table, the
  sampling table, and their derivations change **together**, in one
  commit, and only when SPEC-CAMERA-FOLLOW changes. Never edit an
  expected value to match a compiler's or sampler's current output —
  that is re-goldening; the fixture's authority is the hand
  derivation from the spec.
- The one sanctioned exception path is §3.1's: if both compilers land
  on the other side of a recorded DERIVE item, amend the SPEC first,
  then the derivation, then the implementation — in that order, in
  the open, in one commit series, with the batch report recording it.
  A silent fixture edit to match output is re-goldening even then.
- New error cases are appended, never edited in place. A deliberate
  diagnostic rewording updates `contains` in the same commit and says
  so in the commit message.

## 12. Not covered by this gate (later batches)

- **Follow with omitted zoom** — specified (the compiler resolves the
  tracked zoom onto the key) but unfixtured. First extension
  candidate alongside:
- **A glide-off (or follow-on) segment whose member is still moving**
  — the readings §4 cannot separate are separated there; and a
  follow segment spanning a scene cut (the target y re-basing on the
  new scene's ground line) is likewise specified by the law and
  unfixtured.
- **`camera follow` in the SVG renderer beyond the adopted frame** —
  one frame is pinned; follow at other times is renderer behaviour
  under the same sampler, byte-gated only at t=3.
- **Player pixels** — follow framing, edge drift, and caption
  placement under a moving camera are player law (§7), reviewed by
  eye; no pixel gate exists for any player in this project.
- **Two-member framing, follow with an offset, follow a prop** — no
  such statements exist; the follow target is a member's ground
  point, centred horizontally, 400 above the active ground line.
- **Performance, fuzzing** — as in prior batches, unmeasured and
  ungated.
