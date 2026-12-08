# Integration — Batch 31: REFINEMENTS

Status: **CI-GREEN — 30/30 jobs** (green run `48057503600` on
commit `65f2601`, step-verified at job and step level; the
close-out confirming run byte-gates the adopted frame in full
mode). Spec: `SPEC-REFINEMENTS.md`. Gate:
`tests/PARITY-REFINEMENTS.md`; fixture:
`tests/fixtures/refinements-golden.json` (hand-derived).

## 1. What landed

Three refinements closing recorded backlog items, all additive —
a story that uses none of them compiles, samples and renders
byte-identically to Batch 30:

- **Weather intensity** (`weather rain|snow [light|heavy]` in a
  scene block → `SceneSpec.weatherIntensity`, absent stays
  absent): only the element count and fall speed change — rain
  45/90/140 streaks at 600/900/1200 units/s, snow 40/70/110
  flakes at 90/140/200 (drift unchanged). A new diagnostic,
  `dsl.unknownWeatherIntensity` (TS-coined, Rust mirrors the
  wording), rejects unknown intensity words at the block-header
  line with the scene named.
- **Hold flip** (`hold <kind> flip` → `Keyframe.holdFlip`, a
  companion STEP field under the hold presence law): the held
  prop's local x mirrors BEFORE the facing mirror, so a flipped
  watering-can's spout pours forward. Every hold statement
  writes the field (plain → `false`, `flip` → `true`,
  `hold none` → hold `null` + `false`); the sampler exposes it
  exactly when `hold` is present (Rust
  `Option<Option<String>>` + `Option<bool>`).
- **Facing checks + checker expectations**: story_check gains
  the `facing` kind (`{t, member, field:'facing',
  kind:'left'|'right'}`), an optional `intensity` on `weather`
  checks (`'normal'` asserts the field's absence) and an
  optional `flip` on `hold` checks.

Surfaces: TS + Rust canonical compilers (TS rules R24/R25,
Rust rule 27), CLI, both inline pages (compile + playback —
`the-garden-shift` joins the INLINE corpus as the 12th pinned
story, 2 pages × 23 stories), the export template and the
story-viewer (playback), `dump_dsl` emitting `weatherIntensity`
+ `holdFlip`, DSL.md §3.13, PLAYER-COVERAGE Batch-31 rows.
Example: `examples/v14/the-garden-shift.story` (14s, two
scenes, a fade cut; 26 story_check checks).

## 2. The CI journey (four fix rounds, all diagnosed from CI)

- Run `48055416422` (first push): 29/30 jobs failed at
  `cargo check` — two compile errors in the Rust DSL compiler
  (the BlockWeather duplicate check still destructured the
  pre-intensity 2-tuple; a `Some(*flip)` dereferenced a by-value
  bool). **Fix round 1** corrected both at root in
  `src/wgpu/dsl.rs`.
- Run `48055783327`: 29/30 — only REFINEMENTS failed, in the
  coordinator's comparator. Diagnosis from the job artifact:
  (a) three comparator shape bugs (CLI output is the bare
  StorySpec; Rust diagnostics carry no `severity` — the
  established missing-severity-reads-as-error law; the compile
  gate must assert no ERROR diagnostics, not zero — the cast
  legitimately draws `cast.mayOverflowStage` warnings); (b) five
  fixture sampling rows contradicted the model's continuous
  tracks while TS and Rust agreed with each other (§3);
  (c) the comparator then crashed on the fixture's members-less
  t=8 samplingHold row, which had masked (d) the
  flippedHeldEntry anchor (§3). **Fix rounds 2–3** corrected
  the comparator and the fixture.
- Run `48056748836`: the comparator passed in full; story_check
  failed 1 of 26 — the kid's facing at t=10 read `left`. The
  checker resolved each track once, seeded from the
  first-appearance registry entry (the garden's cast), but the
  SPEC-SCENES state-carry law seeds resolution from the ACTIVE
  scene's cast entry (garden-storm casts the kid with the
  default facing). **Fix round 4** fixed the checker (the
  Batch-30 precedent: the checker reads the model's own
  resolved values); model, fixture and assert untouched.
- Run `48057503600` on `65f2601`: **SUCCESS, 30/30 jobs**,
  step-verified (REFINEMENTS comparator + story_check 26/26;
  INLINE 2 pages × 23 stories; RENDER agreement for the pending
  frame; all 29 prior jobs green, including HELD / INTERIORS /
  AGENT-TEST-3 over the aligned fixtures of §4).

## 3. Fixture derivation corrections (sanctioned, recorded)

`refinements-golden.json` carries the full record in its
`coordinatorCorrectionBatch31` field. In every case TS and Rust
agreed with EACH OTHER and the hand derivation disagreed with
both; the governing law decided, per the exception class used
in Batches 20/22/24/25/30:

1. Gran's pose at t=2 is the rest→crouch lerp over segment
   [1,4] at u=1/3 — pose is a CONTINUOUS track (only facing,
   face and hold step). The row's `rest` became the exact
   lerped object the fixture's own samplingLaw prescribes.
2. Gran's pose at t=8 / t=10 is the rest→wave-right lerp over
   [6,11.5] at u=4/11 and u=8/11 — exact objects pinned.
3. The kid's x at t=2 / t=4 is 645 / 530: x is continuous and
   lerps 760→300 over [0,8] toward the t=8 `place` (a place
   pins x AT its instant — the t=8 row, 300, was always right;
   it does not retro-hold the segment before it).
4. `flippedHeldEntry`'s anchor was derived from gran's
   REST-pose FK; the held entry anchors at the SAMPLED pose's
   hand anchor, and at t=2 gran is mid-lerp (correction 1).
   Corrected anchor (498.281233, 1346.880494); all four
   primitives moved by the single constant offset
   (+20.93678, −1.980153) — the flip geometry itself was never
   in dispute.

No story, assert, spec or backend changed for these
corrections.

## 4. The sanctioned holdFlip fixture alignment

Per the Batch-31 write law (every hold statement writes
`holdFlip` beside its `hold`, in BOTH canonical compilers),
the pinned `expectedStory` hold keys of three earlier fixtures
gained `holdFlip: false`, each recorded in the fixture's own
`batch31Alignment` field; story files untouched; sampled-state
rows untouched (they pin the sampled hold VALUE, whose shape
did not change):

- `held-golden.json` — 3 keys (adult t=0 book, adult t=5 null,
  kid t=5 book);
- `interiors-golden.json` — 1 key (kid t=1 watering-can);
- `agent-test-3-golden.json` — 3 keys (adult t=0 book, adult
  t=7 null, kid t=7 book).

The HELD, INTERIORS and AGENT-TEST-3 jobs all pass over the
aligned fixtures (run `48057503600`).

## 5. Frame adoption — the-garden-shift-t10.svg

Adopted per PARITY-RENDER §2 from run `48057503600`: TS and
Rust bytes identical FIRST (43,563 B), then read in full
against the six pins — garden-storm with NO fade overlay
(fadeAlpha 0 at t=10) and no sun; exactly 140 heavy rain
streaks, point-for-point the fixture's `rainHeavyElements`;
the kid at x 470 mid-run holding the UNFLIPPED umbrella; gran's
FLIPPED watering-can with the rose at the +x end (verified
stage geometry recorded in the pin: body x 293.6–315.6, rose
x 321.7–329.4, on her mid-wave hand — the pre-adoption pin's
495–503 estimate came from the t=2 rest-pose anchor and is
corrected in the pin text); no caption; identity world
transform. Pinned in `render-golden.json`: sha256
`4acb1390f803dff2d3bef30ebffd1f7e051556959b643f3b0b3d683b5772c308`,
byteLength 43563 — the 22nd pinned frame.

## 6. Open items carried forward

- Snow intensity rows remain unfixtured (rain light/heavy are
  pinned exactly; the snow table ships in both backends under
  the same generator law) — accepted non-coverage, recorded in
  the fixture.
- The flip + facing-left composition and a `holdFlip` key
  without `hold` remain unfixtured (the laws are stated in
  SPEC-REFINEMENTS §§2–3).
- Language gaps unchanged: crossfade cuts, give-proximity law,
  chair not sittable, two-hand/left-hand holds, custom prop
  kinds, time-passing device, weather wind.
- Player surfaces remain review-only beyond the INLINE compile
  gate, as throughout the programme.
