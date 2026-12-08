# Camera Parity — How the Keyframed Camera Is Checked in CI

Scope: the camera layer of **SPEC-CAMERA.md** (Batch 14) — the optional
`StorySpec.camera` key track, camera sampling (lerp + centre clamp), the
stage→screen transform, and the `camera set / move / reset` DSL statements —
layered on the dialogue language (SPEC-DSL.md + SPEC-DSL-V02.md +
SPEC-DIALOGUE.md, Batches 10/12/13). The canonical script (a set on the
adult, a smooth pan to the kid, a pull-back to wide) must compile in **both**
backends to exactly the story pinned in `tests/fixtures/camera-golden.json`;
the sampled camera states at the pinned times must match the hand
computation; one pinned stage joint must land on the pinned screen position
at both ends of the story; three broken scripts must produce the pinned
diagnostics in both backends; and every pre-camera script must compile to
**byte-identical** output. The camera is the first *view* data in the
model: if the two backends disagree about a key, an ease placement, or the
clamp, preview (TS) and final render (Rust) would frame different shots of
the same story — and if adding the camera perturbs a single member key,
every prior gate's bytes would be void.

Status of this document: **UNVERIFIED — CI pending** (written with the
batch; no local builds/tests were run). The expected keys, sampled states,
and screen positions in the fixture are derived by hand from SPEC-CAMERA's
compilation, sampling, clamp, and transform laws — never captured from a
compiler, sampler, or player run. The one stage-space input (the adult's
`handAnchorR`) is copied from the CI-green `scene-golden.json`.

## 1. The law being enforced

1. **Camera is optional and inert.** `StorySpec.camera` may be absent;
   absent/empty means the static full stage `{x: 540, y: 960, zoom: 1}`.
   Camera statements never touch a member track, never create a member
   key, never change tracked member state, and never touch dialogue
   (SPEC-CAMERA DSL law). A script without camera statements compiles to
   the identical story as before, with the field absent (not `[]`, not a
   synthesized static key — see §8).
2. **Stored keys are authored, sampling clamps.** A `CameraKey` stores
   the authored centre verbatim. The centre clamp (frame
   `(1080/zoom) × (1920/zoom)`; centre into `[fw/2, 1080−fw/2]` ×
   `[fh/2, 1920−fh/2]` when the frame fits the stage on that axis; stage
   centre 540/960 when it does not) applies at **sample time only**, and
   against the frame implied by the **sampled** zoom — during a zoom
   change the clamp window is recomputed at every instant.
3. **Ease sits on the starting key** — the same law as member tracks.
   Between two keys, x/y/zoom lerp with the *starting* key's ease
   (`smooth` = `u·u·(3−2u)`; absent ease = linear). Before the first key
   the state is the first key's; after the last key, the last key's.
4. **`move` is tracked, like member `move`.** A move writes a start key
   at `t` carrying the camera's current tracked state (file order;
   initial = static `{540, 960, 1}`) with the statement's ease, plus the
   target key at `t + dur`. `set` writes one key; `reset` is
   `set 540 960 zoom 1`. Equal-`t` keys merge/conflict under the member
   law: same field, different value = conflict on the later statement.
5. **The transform is one formula.** `screen = (stage − centre) · zoom +
   (540, 960)` per axis, using the sampled (clamped) centre and zoom.
   Zoom 1 about the stage centre is exactly the identity.
6. **Captions are screen-space.** Dialogue sampling, the caption pick,
   and the caption bar are never transformed by the camera (SPEC-CAMERA
   player law). Model-layer sampling of members, ground, and dialogue
   stays in stage space; only a player's screen transform uses the
   camera.
7. **The hand computation is the oracle.** The fixture's derivations cite
   the rule behind every key, sample, and screen position. An
   implementation that disagrees is wrong until a spec change says
   otherwise; expected values are never edited to match current output
   (no re-goldening, §9).

## 2. Fixture format (`camera-golden.json`)

- `script.text` — the pinned script: `camera-pan`, first-meeting,
  duration 8; a `set` at t=0, a smooth `move` at t=2 (over 3), a `move`
  at t=6 (over 2). No member statements, no `say` lines.
- `expectedStory` — the full StorySpec: the authored first-meeting scene
  (as in `dsl-golden.json`'s normalization: `_` annotations stripped,
  `scene.resolvedCast` omitted), `tracks: []`, `dialogue: []`, and the
  `camera` array.
- `expectedCameraKeys` / `cameraKeysDerivation[]` — the five keys and
  the statement-by-statement derivation (tracked state, ease placement).
- `sampling[]` — `{t, camera: {x, y, zoom}, why}` at
  t = 0, 1, 2, 3.5, 5, 6, 7, 8.
- `screenTransform.checks[]` — `{t, memberId, joint, stage, camera,
  screen, derivation}` at t = 0 and t = 8 for the adult's `handAnchorR`.
- `errorCases[]` — `{id, name, script, expectStory: null,
  expectDiagnostics: [{line, contains[]}], note}` in the v0.1 fixture's
  format, matched under `errorMatchLaw`.
- `canonicalJsonLaw` — by reference from `dsl-golden.json`, including
  the 6-decimal pinning before comparison.

## 3. Compile gate (blocking, runs on every PR)

For the canonical script, independently per backend (TS `src/dsl/`,
Rust `src/wgpu/dsl.rs`):

- compilation succeeds with no error diagnostics;
- the StorySpec deep-equals `expectedStory` — **including** the
  `camera` array: five keys, exact `t`/`x`/`y`/`zoom`, with `ease`
  present **only** on the t=2 key (`"smooth"`) — a backend that stores
  `ease: "linear"` explicitly, puts the smooth on the target key, or
  stamps an ease onto the `set` key fails here;
- `tracks` deep-equals `[]` and `dialogue` deep-equals `[]` — §1.1 made
  mechanical: if a camera statement leaks into a member track or the
  dialogue array, deep-equal fails here even if the camera array itself
  is right;
- the stored centres are the **authored** centres (340/700 verbatim) —
  a backend that stores clamped centres fails deep-equal even where
  this fixture's clamp happens to be a no-op at the keys, because the
  stored form is the contract (§1.2);
- the canonical JSON of both backends' outputs and of `expectedStory`
  is byte-identical (the PARITY-DSL §3 comparison, same law);
- the compiled story passes `validateStory` with zero errors (zoom in
  [0.5, 4], strictly increasing key `t`, every `t` within
  [0, duration]), and its serialize → deserialize round-trip reproduces
  it exactly, camera included — and a pre-camera story's round-trip
  keeps `camera` **absent** (SPEC-CAMERA: absent stays absent).

### 3.1 Determinism

Compiling the canonical script twice per backend yields identical
canonical bytes (the inherited determinism law).

## 4. Sampling gate (blocking, runs on every PR)

For each row of the fixture's `sampling[]`, sample the compiled story's
camera (both backends' samplers, where a sampler exists per backend as
in the STORY batch) and assert the sampled `{x, y, zoom}` matches the
pinned state **within 1e-6** on every component:

| t | Sampled state | What it pins |
|---|---|---|
| 0 | (340, 1100, 1.6) | The set key itself. Clamp window at zoom 1.6 is x ∈ [337.5, 742.5], y ∈ [600, 1320] — 340 clears the left edge by only 2.5, so a clamp against the full stage or with swapped frame halves moves it. |
| 1 | (340, 1100, 1.6) | Segment 0→2 between two equal states: the set key *starts* a segment (no snap back to the static centre before the first move). |
| 2 | (340, 1100, 1.6) | The move's start key: the pan has not begun; the smooth ease lives on this key. |
| 3.5 | (520, 1100, 1.6) | Pan midpoint: u = 0.5, smoothstep(0.5) = 0.5, x = 340 + 0.5·360 = 520. |
| 5 | (700, 1100, 1.6) | The move's target key: pan complete; 700 ≤ 742.5 (inside by 42.5). |
| 6 | (700, 1100, 1.6) | The second move's start key: the camera *holds* the kid framing from t=5 to t=6 — a compiler that starts the pull-back from the static centre fails here or at t=7. |
| 7 | (620, 1030, 1.3) | Pull-back midpoint, linear: x = 620, y = 1030, zoom = 1.3 — and the clamp recomputed at the **sampled** zoom 1.3 (window x ∈ [415.384615, 664.615385], y ∈ [738.461538, 1181.538462]), not at either endpoint key's zoom. |
| 8 | (540, 960, 1) | The final key at t = duration: frame = whole stage, (540, 960) is the only legal centre. |

Two honest limits of this table, stated so nobody over-reads it:

- **The midpoint cannot prove the ease curve.** Both eased segments are
  sampled only where smoothstep and linear agree (u = 0.5). The ease
  *placement* is pinned exactly by §3's key array (smooth on the t=2
  key only); the curve's shape off-midpoint is the STORY batch's
  smoothstep law, already gated there. A non-midpoint camera sample is
  the first fixture-extension candidate (§10).
- **The clamp never bites in the canonical script.** Every authored and
  sampled centre is inside its window — deliberately: this fixture pins
  the clamp's *arithmetic* (windows cited per row, recomputed per
  sample) and the no-op-when-inside behaviour. A centre that actually
  clamps is the second fixture-extension candidate (§10).

## 5. Screen-transform gate (blocking, runs on every PR)

For each row of the fixture's `screenTransform.checks[]`: take the
member's stage-space joint from the sampled scene (which, for this
memberless story, equals the `scene-golden.json` value at every t),
sample the camera at the same t, apply
`screen = (stage − centre) · zoom + (540, 960)`, and assert the result
equals the pinned screen position **exactly** after the canonical
6-decimal pinning — the transform is one multiplication and one addition
per axis over already-pinned inputs, so there is no tolerance to hide
drift in:

| t | Stage (adult handAnchorR) | Camera | Screen |
|---|---|---|---|
| 0 | (308.629753, 1063.664889) | (340, 1100, 1.6) | (489.807605, 901.863822) |
| 8 | (308.629753, 1063.664889) | (540, 960, 1) | (308.629753, 1063.664889) |

The t=0 row pins the direction on both axes: the waved hand is up-left
of the camera centre, so its screen position is up-left of screen centre
(489.8 < 540, 901.9 < 960) — a sign flip or a centre added instead of
subtracted fails loudly. The t=8 row pins the **identity**: at zoom 1
about the stage centre, screen == stage to the last decimal; any
residual offset in a transform implementation shows up here.

This gate binds the model-layer transform (the function a wgpu render
or a test harness uses). The HTML players' own transforms are player law
(§7), reviewed by eye.

## 6. Error-case gate (blocking, runs on every PR)

For each case in the fixture's `errorCases`, compile with **each**
backend and assert under `errorMatchLaw`: no StorySpec; every pinned
diagnostic matched at the same 1-based line with every substring;
ascending line order; exact diagnostic set (no case below tolerates
extras).

| Case | Line | What it pins |
|---|---|---|
| `camera-zoom-out-of-range` | 3 | `zoom 5` > 4 (validation range [0.5, 4]): error naming the field and the value (`zoom`, `5`). No clamping to 4. |
| `camera-move-past-duration` | 3 | Move at t=6 over 3 ends at t=9 > duration 8: error naming the end and the duration (`duration`, `9`). No truncation. Ending exactly *at* duration is legal — the canonical pull-back ends at t=8. |
| `camera-duplicate-t-conflict` | 4 | Two `set`s at t=2 disagreeing on x (340 vs 500): conflict on the second statement's line (`conflicting`, `camera`). An identical re-set at the same t would merge — the disagreement, not the repetition, is the error. |

Cross-backend diagnostic identity is asserted at (line, substrings)
level, as in v0.1: wording may differ only outside pinned substrings.

## 7. Player law (rendering; checked by review, not by the sampler gate)

Every HTML player (story viewer, DSL playground, agent-stories page)
renders through the sampled camera:

- the stage world (background + cast) is drawn under the transform of
  §5 — equivalently, the visible window is the sampled frame;
- the caption bar and all UI stay **fixed in screen space**: the camera
  never moves, scales, or hides a caption (SPEC-CAMERA player law);
- scrubbing shows the camera state of the scrubbed time (sampling is a
  pure function of t in the players too).

A player that pans the world but forgets the clamp, or that transforms
the caption with the world, is wrong here even if every model gate
passes — and conversely no player behaviour feeds back into the pinned
values.

## 8. Regression gate (blocking, runs on every PR)

The camera must not move a single byte of any pre-camera compilation:

- **PARITY-DSL §3, PARITY-DSL-V02 §§3–5, PARITY-DIALOGUE §3** re-run
  unchanged: the-wave, the v0.2 feature scripts, the four agent-test
  stories, and the dialogue canonical script compile to their pinned
  bytes in both backends — now with `camera` in the model. The pinned
  reading, stated once here so the gate is decidable: those stories
  author no camera statements, so their compiled StorySpec carries
  **no `camera` field** (absent, per §1.1) — a backend that emits
  `camera: []` or a synthesized static key for them fails this gate,
  fixed in the compilers, never by editing a prior fixture.
- **PARITY-STORY / PARITY-AGENT-TEST / PARITY-DIALOGUE §4** sampling
  and assertion gates re-run unchanged: `sampleStory` may expose the
  sampled camera alongside the rig; no existing sampled value (pose, x,
  joints, ground, active dialogue) may move, and the sampled members
  stay in stage space (the camera is a view, §1.6).
- All 13 prior CI jobs pass unchanged; the camera gate is additive CI,
  as every batch's gate has been.

## 9. What a failure means (read the section that failed first)

| Symptom | Likely cause | Where to look |
|---|---|---|
| §3: camera array missing or empty | Camera statements parsed but never compiled, or the model field not serialized | SPEC-CAMERA data model; compiler's statement handling for `camera` |
| §3: six or four keys instead of five | `move` wrote only its target (or only its start) key | §1.4 — a move writes start (tracked state) + target |
| §3: t=2 key carries the static centre (540, 960) | The move's start key used the *initial* tracked state instead of the state tracked in file order after the `set` | §1.4 tracked-state law; fixture derivation step 2 |
| §3: smooth on the t=5 key, or on the set key | Ease stamped on the arrival/target key (the v0.1 destination-key trap, camera edition) | §1.3 — ease sits on the starting key |
| §3: `ease: "linear"` spelled out | Linear represented explicitly instead of by absence | Fixture derivation step 5 (absence = linear) |
| §3: stored centres differ from authored (340 → 337.5) | Clamp applied at compile/store time | §1.2 — clamp is sample-time only |
| §3: a member track or dialogue line appeared | Camera statement leaked into member/dialogue state | §1.1 — camera touches neither |
| §4 t=1: state is the static centre | Sampler holds "no segment yet" before the second key instead of lerping the first segment | SPEC-CAMERA sampling (between keys means from the FIRST key on) |
| §4 t=6: state already pulling back, or at centre | The t=6 start key missing, or the pull-back segment started at t=5 | §1.4; fixture derivation step 3 |
| §4 t=7: zoom right but centre clamped wrong | Clamp window taken from an endpoint key's zoom (1.6 or 1) instead of the sampled 1.3 | §1.2 — clamp uses the sampled zoom's frame |
| §4: a centre moved that should not have | Clamp applied when the frame is larger than the stage, or halves swapped (fw/2 on y) | SPEC-CAMERA clamp law; fixture t=0 row (x clears by 2.5) |
| §5 t=0: screen point mirrored about centre | Centre added instead of subtracted, or zoom applied before the offset | §1.5 transform formula |
| §5 t=8: screen ≠ stage | Transform not the identity at zoom 1 about (540, 960) — residual offset or a clamp of the centre to something else | §1.5; fixture t=8 derivation |
| §6 `camera-zoom-out-of-range`: compiles clean, or zoom clamped to 4 | Validation range missing, or zoom silently clamped | SPEC-CAMERA validation (zoom in [0.5, 4], error not clamp) |
| §6 `camera-move-past-duration`: move truncated to end at 8 | End-beyond-duration silently shortened instead of diagnosed | SPEC-CAMERA (key t within [0, duration] → error) |
| §6 `camera-duplicate-t-conflict`: compiles clean, or the identical re-set errors too | Equal-t keys overwritten silently (last-wins), or any repetition treated as conflict | §1.4 merge/conflict law (disagreement conflicts; agreement merges) |
| §8: a prior fixture's bytes moved | `camera` emitted for camera-less stories, or a camera-adjacent change altered an existing compilation path | §8 stop-and-fix rule — fix the compilers; do not edit prior fixtures or stories |

## 10. Changing the fixtures

- The canonical script, the key array, the sampling table, the screen
  checks, and their derivations change **together**, in one commit, and
  only when SPEC-CAMERA changes. Never edit an expected value to match
  a compiler's or sampler's current output — that is re-goldening; the
  fixture's authority is the hand derivation from the spec.
- New error cases are appended, never edited in place (a pinned
  line/substring expectation is a regression test forever). A
  deliberate diagnostic rewording updates `contains` in the same commit
  and says so in the commit message.
- If a derivation and an implementation disagree and the *spec* is
  genuinely ambiguous, the fix order is: amend SPEC-CAMERA to pin the
  reading, amend the derivation, then fix the implementation — in that
  order, in the open, in one commit series.

## 11. Not covered by this gate (later batches)

- **A clamp that actually bites** — no authored or sampled centre in
  the canonical script leaves its window. First fixture-extension
  candidate: a `set` near a corner (e.g. centre (100, 1100) at zoom
  1.6, sampling to the clamped x = 337.5) plus a zoom < 1 case (frame
  larger than the stage, centre forced to 540/960 on that axis).
- **The ease curve off-midpoint** — both eased segments are sampled at
  u = 0.5 only (§4's stated limit). Second candidate: a sample at
  u = 0.25 of the smooth pan (smoothstep(0.25) = 0.15625).
- **`camera reset` and explicit `camera` in authored (non-DSL) stories**
  — `reset` is defined as `set 540 960 zoom 1` and is unfixtured; the
  merge behaviour of a `move` start key landing on an existing key at
  the same t (agreeing values) is likewise specified but unfixtured.
- **Camera in Rust-side sampling** — gated where the Rust sampler
  exists per the STORY batch's arrangement; if a backend has no
  sampler, §4/§5 run on the sampler(s) that exist and §3 still binds
  both compilers.
- **Player pixels** — framing, letterboxing beyond the stage, and
  caption placement under zoom are player law (§7), reviewed by eye;
  no pixel gate exists for any player in this project.
- **Camera-relative authoring** (follow a member, frame two members) —
  no such statement exists; the camera is keyframed stage geometry
  only.
- **Performance, fuzzing** — as in prior batches, unmeasured and
  ungated.
