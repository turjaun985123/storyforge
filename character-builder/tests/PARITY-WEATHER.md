# Weather + Fade-Cut Parity — How Weather and Fades Are Checked in CI

Scope: **SPEC-WEATHER.md** (Batch 25) — the `weather rain|snow`
scene-block line and the `SceneSpec.weather` field, the
deterministic `weatherElements` fields, the `cut to <scene> fade
<dur>` suffix and the `SceneCut.fade` field, and the
`fadeAlphaAt` overlay law — layered on the scene blocks of
SPEC-PROPS (Batch 15) and the multi-scene cuts of SPEC-SCENES
(Batch 20). The canonical story (`the-storm`: rain over a park,
a worried kid dashes for cover, a fade-through-black cut home,
relief indoors) must compile in **all five compilers** — TS
`src/dsl/`, Rust `src/wgpu/dsl.rs`, the CLI, and the two inline
page compilers (playground + agent-stories, via the Batch-21
extraction harnesses) — to exactly the story pinned in
`tests/fixtures/weather-golden.json`; the weather element lists
at the pinned times must match the spec formulas exactly; the
fade alpha at the pinned times must match the triangle law; and
ONE SVG frame of the storm (t=2, rain over the park) is adopted
under the render protocol.

Status of this document: **CI-GREEN — Batch 25 closed
2026-12-08** (runs `48002865128` first run — WEATHER + INLINE
failures — and `48003612524` fix round, **24/24 jobs SUCCESS**,
step-verified; see INTEGRATION-WEATHER.md). The expected story,
element lists, and alpha samples in the fixture were derived by
hand from SPEC-WEATHER, SPEC-PROPS, SPEC-SCENES, and the DSL
compilation law — never captured from a compiler, sampler,
helper, or player run. All four `openDerivationRisks` are
discharged: the skycolor item resolved by the recorded keyword
amendment (§3.1); the snow cx boundary risk did NOT materialize
(TS and Rust agree on all 70 flakes exactly — the formula stands
as specced); the sampling-position risk discharged with ONE
recorded fixture correction (the t=2 kid pose is the mid-lerp
rest→run, not 'rest' — the Batch 20 precedent; both backends had
agreed with each other throughout); the frame the-storm-t2.svg
is adopted and pinned in render-golden.json.

## 1. The law being enforced

1. **Weather is a scene property, authored once.** A built
   scene's block may carry ONE `weather rain` / `weather snow`
   line; the compiled `SceneSpec` gains `weather` only when the
   line was authored (absence stays absent — the home scene of
   the-storm and both built-in example scenes carry no weather
   field). A repeat line is a duplicate-scalar error; an unknown
   kind is `dsl.unknownWeather`, reported at the block header
   line, and the story is withheld.
2. **Elements are a pure function of (kind, t).** No RNG state,
   no accumulation: TS `weatherElements`
   (`src/scene/weather.ts`), its Rust mirror, and every player
   compute the identical field for the same instant. Rain: 90
   streaks, `x = (i*173 + 41) mod 1080`,
   `y = ((i*389 + 97) mod 1920 + floor(t*900)) mod 1920`,
   segment `(x, y) -> (x - 12, y + 54)` — the endpoint is NOT
   wrapped, so a streak may extend past the stage's bottom edge
   and clip. Snow: 70 flakes,
   `cx = (i*149 + 23) mod 1080 + round(30 * sin(t*0.9 + i))`,
   `cy = (i*271 + 53 + floor(t*140)) mod 1920`,
   `r = 3 + (i mod 4)`. All values are integers. Paint is fixed
   by kind: rain stroke #FFFFFF opacity 0.35 width 3; snow fill
   #FFFFFF opacity 0.85.
3. **Weather draws in screen space, over the world.** Order:
   world group → weather group → fade overlay → caption group.
   The ACTIVE scene's weather governs: a cut changes the
   weather with the scene (the-storm's rain exists only before
   t=6, because home authors none).
4. **Fade is a cut property, stored verbatim.** `cut to <name>
   fade <dur>` writes `fade` onto that cut's `SceneCut` entry
   only; the opening t=0 entry never carries one; a hard-cut
   story compiles byte-identically to its pre-Batch-25 form.
   The range law is `0 < fade <= 4`, diagnosed by the parser
   with the authored value in the message — never clamped,
   never silently dropped to a hard cut.
5. **The overlay alpha is derived view state.** `fadeAlphaAt`
   (TS, Rust mirror, every player): for each cut with fade f,
   `a = 1 - |t - cut.t| / (f/2)` when `|t - cut.t| < f/2`, else
   0; the story's alpha is the MAX over cuts. The frame is
   fully black exactly at the cut instant; at the window edges
   the alpha is exactly 0 (strict inequality). The overlay is
   a black 1080×1920 rect at that opacity, after the weather
   group, before captions. The fade changes NO sampled rig
   field: the active scene still switches exactly at cut.t
   (under the black), tracks and dialogue are untouched.
6. **The hand computation is the oracle.** Expected values are
   never edited to match current output (no re-goldening,
   §10). Where a derivation is genuinely at risk, the fixture
   says so and the fix order is spec → fixture →
   implementation, in the open.

## 2. Fixture format (`weather-golden.json`)

- `script.text` — the pinned script: `the-storm`, two built
  scenes (park with rain, home without), duration 14, with its
  line map and the skycolor note in `script.note`.
- `expectedStory` — the full StorySpec: the park scene
  (carrying `weather: "rain"`) in the legacy `scene` field, the
  `scenes` list `[{t:0, park}, {t:6, home, fade:1.2}]`, the
  kid's track alone (the adult authors only `say` lines), and
  the two dialogue lines.
- `expectedStoryDerivation[]` — the statement-by-statement
  derivation (R13/R18 scene building, R2/R5/R6 key law, R14
  faces, R15 jump, R11 dialogue).
- `weatherLaw` / `fadeLaw` — the laws in the fixture's own
  words.
- `rainElements` — `{t: 2, kind: "rain", count: 90, elements}`:
  the `weatherElements` dump shape (`{kind:"line", x1, y1, x2,
  y2}`) in field order, with the formula derivation.
- `snowDay` — a fixture-only script (`snow-day`, one built
  scene with `weather snow`, duration 4, no statements), its
  compiled story, and `snowElements` at t=3.5 (70
  `{kind:"circle", cx, cy, r}` objects; the cx values carry
  the DERIVE marker of §3.1).
- `fadeSamples[]` — `{t, alpha, why}` at t = 2, 5.4, 5.7, 6,
  6.3, 6.6, 10.5 around the t=6 cut with fade 1.2.
- `sampling[]` — three story samples (t = 2, 6, 7) pinning the
  active scene, the kid's carried x/face across the cut, and
  the fade alpha alongside the frame.
- `errorCases[]` — `{id, name, script, expectStory: null,
  expectDiagnostics: [{line, contains[], code?, message?}]}`,
  matched under `errorMatchLaw`.
- `openDerivationRisks[]` / `pendingCoordinator[]` — the
  DERIVE markers and the coordinator's discharge duties (§3.1).

## 3. Compile gate (blocking, runs on every PR)

For the canonical script, independently per compiler — **five**
of them: TS (`src/dsl/`), Rust (`src/wgpu/dsl.rs`), the CLI
(`scripts/compile_story.mjs`), and the two inline page
compilers (playground and agent-stories, extracted by the
Batch-21 harnesses; the-storm joins the INLINE corpus as a
pinned-expectation story, and snow-day's fixture text is
compiled by at least TS, Rust, and the CLI):

- compilation succeeds with no error diagnostics;
- the StorySpec deep-equals `expectedStory` — **including**
  the park scene's `weather: "rain"`, the home scene's ABSENT
  weather field, the scenes list with `fade: 1.2` on the t=6
  entry ONLY, the kid's seven keys, and the two dialogue
  lines;
- the canonical JSON of every compiler's output and of
  `expectedStory` is byte-identical across all five compilers;
- the compiled story passes `validateStory` with zero errors
  (every cut's fade within (0, 4], cut times strictly
  increasing, every key `t` within [0, duration]), and its
  serialize → deserialize round-trip reproduces it exactly,
  `weather` and `fade` fields included — and a pre-Batch-25
  story's round-trip stays weather-free and fade-free (no
  synthesized `weather: null` / `fade: null`);
- snow-day compiles to its pinned story: `weather: "snow"` on
  the yard scene, NO `props` field (none authored), NO
  `scenes` list (single scene), `tracks: []`, `dialogue: []`.

### 3.1 Coordinator cross-check duty (the DERIVE items)

Before the gate's first green, the coordinator discharges the
fixture's `openDerivationRisks`:

- **Skycolor (risk 1 — RESOLVED).** The pinned script's line 4
  originally wrote `skycolor #7E93A8`; the landed grammar's
  keyword is `sky`. The coordinator took the amendment route:
  SPEC-WEATHER §3, the fixture's script text,
  render-golden.json's theStormScript text, and the example
  file now write `sky #7E93A8` (the reading consistent with
  the whole corpus), in one commit, with the amendment
  recorded in SPEC-WEATHER §3 and in the fixture. The alias
  route (landing `skycolor` in four compilers) was rejected:
  one canonical keyword. The compiled expectation (sky
  `#7E93A8`) did not change; a one-sided fix that left the
  surfaces disagreeing would have been a parity failure, not
  a resolution.
- **Snow sin drift (risk 2).** Diff the TS and Rust snow dumps
  at t=3.5 flake by flake. If a cx disagrees by 1, record
  WHICH flake (its i) in the batch report and align the
  formula per SPEC-WEATHER §1 — never adopt a tolerance.
- **Error wording (risk 3 — pin landed for the canonical
  backends).** The fixture's `errorMatchLaw` is tightened to
  full message equality in both canonical backends (TS +
  Rust) plus TS code equality (the Batch 20 completion-pin
  precedent): all three cases now pin `code` + `message`. To
  land it, the Rust compiler's two divergent diagnostics were
  aligned to the TS wording in this batch (unknown-weather
  gained the scene name and the block-header line; the fade
  range message took the parser's sentence). The two page
  compilers are NOT held to message/code equality: their
  diagnostic wording is their own by design (Batch 21 INLINE
  law; PLAYER-COVERAGE O5) — they are gated on the pinned
  happy-path corpus and error verdicts, never wording. That
  is the standing cross-batch law, recorded here so the
  discharge is explicit rather than silent.
- **Rain endpoint (risk 4).** Confirm both backends' rain
  dumps keep the unwrapped y2 (i=0 at t=2: 1897 → 1951). A
  backend that wraps it is wrong, however tidy it looks.

## 4. Weather-elements gate (blocking, runs on every PR)

Dump `weatherElements` from TS and Rust (the gate's dumpers)
and assert:

- rain at t=2 equals `rainElements.elements` EXACTLY — all 90
  `{kind, x1, y1, x2, y2}` objects, in field order, under the
  canonical JSON law;
- snow at t=3.5 equals `snowDay.snowElements.elements`
  EXACTLY — all 70 `{kind, cx, cy, r}` objects (§3.1's duty
  governs any boundary-flake disagreement);
- absent weather yields `[]` at every probed t, and the home
  scene of the-storm (active from t=6) yields `[]` — the
  field follows the ACTIVE scene, not the story;
- determinism: dumping the same (kind, t) twice yields
  identical bytes (the helper is pure; there is no seed to
  drift).

## 5. Fade gate (blocking, runs on every PR)

For each row of the fixture's `fadeSamples[]`, evaluate
`fadeAlphaAt` (both backends) on the compiled the-storm and
assert the alpha matches **within 1e-6**:

| t | alpha | What it pins |
|---|---|---|
| 2 | 0 | Far outside the window [5.4, 6.6]; the adoption instant is overlay-free. |
| 5.4 | 0 | The window EDGE: \|t − 6\| = fade/2 exactly, and the law is strict — alpha 0, not ε. Kills a `<=` reading. |
| 5.7 | 0.5 | Fade-in midpoint over the still-active park scene. |
| 6 | 1 | The cut instant: fully black; the scene switches under the peak. |
| 6.3 | 0.5 | Fade-out midpoint over the home scene — the triangle is symmetric. |
| 6.6 | 0 | The far window edge, again exactly 0. |
| 10.5 | 0 | Long after: no residue at later beats (the jump apex). |

Plus the multi-cut rule, stated here so nobody over-reads the
single-cut table: with several faded cuts the alpha is the
MAX of the per-cut triangles, never the sum — two overlapping
fades cannot exceed 1. (Unfixtured for values; the law is
pinned by `fadeLaw`.)

And the sampling rows (`sampling[]`): at t=6 the frame's scene
is already `home` while alpha is 1 — the scene switch is NOT
delayed to the fade's end; at t=7 the kid's happy face (keyed
after the cut) is in effect and its x is the carried track
value 700, not the home cast 600.

## 6. Frame adoption (blocking for the render surface)

ONE frame: `the-storm` at t=2, pinned in `render-golden.json`
(`the-storm-t2.svg`, sha256/byteLength null until adoption)
with its script recorded verbatim in that fixture's
`theStormScript` block.

Adoption follows the PARITY-RENDER §2 protocol exactly: in
the adoption run the TS and Rust renderers must ALREADY agree
byte-for-byte (a divergent run adopts nothing); the
coordinator then reads the frame in full and verifies,
against the story state pinned in §5 (park active, kid
worried at x 620, adult's line [1, 3.5) active, alpha 0):

- the park scene is drawn: horizon background with sky
  `#7E93A8` and ground `#5E8C4F` (horizonY 1500), the tree
  prop at x 200, both members at their park positions with
  face entries after each head path (the kid wearing the
  worried face — dot eyes, flat mouth, worried brows);
- the WEATHER group is present in screen space — drawn AFTER
  the world group and BEFORE the caption group — holding the
  rain field at t=2: 90 line elements matching
  `rainElements` point for point (stroke #FFFFFF, opacity
  0.35, width 3), NOT transformed by the camera (identity
  camera here, so the check is the element coordinates
  themselves, in stage space);
- NO fade overlay rect above opacity 0 (alpha at t=2 is 0 —
  the rect is omitted or fully transparent; a visible black
  rect is a failure);
- the caption group shows `adult: The storm is coming!`;
- NO home-scene content (no house prop) — the cut is 4
  seconds away;
- canonical number formatting; final newline.

Only after that verification are the bytes pinned into
`tests/fixtures/render/the-storm-t2.svg` and the manifest's
sha256/byteLength filled. From then on the frame is
byte-gated like every other golden frame. Until adoption
completes, this batch's render surface is NOT green and the
batch report must say so.

## 7. Player law (rendering; checked by review, not by the sampler gate)

Every surface that plays stories — playground, agent-stories,
story-viewer, and the export player template — implements the
same laws (they all sample scenes and cuts already):

- the ACTIVE scene's weather elements are drawn in screen
  space after the world and before the fade overlay, from the
  same formulas — a player that freezes the field at t=0,
  seeds it randomly, or draws it inside the world transform
  (so a camera zoom would scale the rain) is wrong;
- the fade overlay is a black full-stage rect at
  `fadeAlphaAt(t)`, after the weather, under the caption bar —
  captions stay readable at the fade's peak only insofar as
  the model law puts them above the overlay; the scene under
  it switches at cut.t, not when the fade ends;
- a hard-cut story plays exactly as before Batch 25 (alpha 0
  at every t, no weather group) — the Batch-20 outing demo
  and every earlier story are the regression witnesses.

Player pixels are reviewed by eye; no pixel gate exists. A
player whose rain visibly disagrees with the §4 field (wrong
streak count, wrapped endpoints, snow drifting the wrong way)
is wrong here even if every model gate passes.

## 8. Regression gate (blocking, runs on every PR)

- **Every prior fixture is the regression oracle.** All prior
  compile gates re-run unchanged (DSL, DSL-V02, DIALOGUE,
  CAMERA, CAMERA-FOLLOW, SCENES, EPISODE, PROPS,
  PROPS-PLUS, INLINE corpus): no prior script gains or loses
  a byte, no prior scene gains a `weather` field, no prior
  cut gains a `fade` field. In particular the-outing's
  samples (scenes-golden) are unchanged and its fade alpha is
  0 at every sample — a hard cut stays hard.
- **The weather helper is additive:** scenes without weather
  produce an empty element list and render byte-identically
  to before (all 13 prior golden frames re-verify).
- All 23 prior CI jobs pass unchanged; the weather gate is
  additive CI (an existing job extends, or a dedicated job is
  added — the coordinator's wiring choice, recorded in the
  batch report).

## 9. Coverage-doc update (blocking for the batch report)

`tests/PLAYER-COVERAGE.md` is updated in this batch: a
**weather** row and a **fade cuts** row (or the scene/cut
rows extended) per surface — model compilers, playground,
agent-stories, story-viewer, export template — marked
Implemented with Batch 25 cited where §§1–5's laws are
implemented, or the gap stated plainly where it is not.

## 10. What a failure means (read the section that failed first)

| Symptom | Likely cause | Where to look |
|---|---|---|
| §3: park scene has no `weather` | The block's weather line parsed but never reached the built scene, or serialization drops it | R18 in the compiler's scene builder; the scene serializer |
| §3: home scene HAS a `weather` field | Absence synthesized into a value (`weather: null` / a default kind) instead of staying absent | §1.1 — absent stays absent, in the model and in canonical JSON |
| §3: `fade` on the t=0 entry, or missing at t=6 | The fade was written onto the opening entry, or the cut's suffix was dropped in the cut builder | §1.4 — fade rides its own cut entry only |
| §3: kid key at t=4 lacks x or ease | The move's start key did not merge with the pose key, or the smooth landed on the end key | R1/R6 — ease on the move's START key; disjoint fields merge |
| §3: an adult track appeared | A `say` statement leaked into track state | §2 derivation — say produces dialogue only |
| §4: rain count is not 90 / snow not 70 | The field constants drifted from the spec | SPEC-WEATHER §1 counts (90 / 70) |
| §4: a streak's y2 is wrapped (< y1) | The endpoint was reduced mod 1920 | §1.2 + fixture risk 4 — endpoints are NOT wrapped |
| §4: one snow cx off by 1 | A sin/round boundary flake (§3.1 risk 2) | Record the flake's i; align the formula — never tolerate |
| §4: elements differ between two dumps at the same t | The helper accumulated state or read a clock | §1.2 — pure function of (kind, t) |
| §5 t=5.4 or 6.6: alpha is small but non-zero | The window test used `<=` instead of `<` | §1.5 — strict inequality at the edges |
| §5 t=6: alpha < 1, or the scene at t=6 is still park | The triangle peaks late, or the scene switch was tied to the fade's end | §1.5 — peak AT cut.t; the switch is at cut.t, under the black |
| §5: alpha exceeds 1 with two faded cuts | The per-cut alphas were summed | §5 — MAX over cuts, never the sum |
| §6: rain inside the world transform / caption under the weather | Draw order wrong in the renderer | §1.3 — world → weather → fade → caption |
| §6: a black rect is visible at t=2 | The overlay was emitted at a fixed opacity instead of fadeAlphaAt | §1.5 — alpha at t=2 is 0 |
| §8: a prior frame or fixture moved | The weather/fade work leaked into weather-free stories | §8 stop-and-fix — fix the implementation; never edit a prior fixture |

## 11. Changing the fixtures

- The canonical script, the expected story, the element
  lists, the alpha table, and their derivations change
  **together**, in one commit, and only when SPEC-WEATHER
  changes. Never edit an expected value to match a compiler's,
  helper's, or sampler's current output — that is
  re-goldening; the fixture's authority is the hand
  derivation from the spec.
- The one sanctioned exception path is §3.1's: if the landed
  implementations agree with each other but not with a
  recorded DERIVE item, amend the SPEC first, then the
  derivation, then the implementation — in that order, in the
  open, in one commit series, with the batch report recording
  it. A silent fixture edit to match output is re-goldening
  even then.
- New error cases are appended, never edited in place. A
  deliberate diagnostic rewording updates `contains` (and the
  pinned message, once §3.1's pin lands) in the same commit
  and says so in the commit message.

## 12. Not covered by this gate (later batches)

- **Weather in built-in example scenes** — the example-scene
  form has no block, so there is no way to author weather on
  `first-meeting` / `worker-at-dawn`; extending the example
  scenes themselves is a scene-library decision, not a
  weather-gate item.
- **Fade variants** — cross-fades (two scenes blended),
  fade-from-white, and fades on the story's opening/closing
  instants do not exist; the only transition is
  fade-through-black centred on a cut.
- **Overlapping faded cuts with pinned values** — the MAX law
  is stated (§5) but no fixture pins two faded cuts whose
  windows overlap. First extension candidate, alongside:
- **Weather under a moving camera** — weather is screen-space
  by law, so a follow/zoom frame with rain is renderer
  behaviour under the same helpers; only the identity-camera
  t=2 frame is byte-pinned.
- **Wind, intensity, and accumulation** — no `weather`
  parameters exist (no rate, no gusts, no puddles); the field
  is fully determined by (kind, t).
- **Player pixels** — streak density, flake drift, and the
  fade's feel are player law (§7), reviewed by eye; no pixel
  gate exists for any player in this project.
- **Performance, fuzzing** — as in prior batches, unmeasured
  and ungated.
