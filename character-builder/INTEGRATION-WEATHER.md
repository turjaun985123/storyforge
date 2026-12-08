# Integration Report — Batch 25: WEATHER + FADE CUTS (SPEC-WEATHER)

Status: **CI-GREEN — Batch 25 closed 2026-12-08** (24/24 jobs;
verdicts below).
Gate doc: `tests/PARITY-WEATHER.md`. Fixture:
`tests/fixtures/weather-golden.json`.

## What the batch built (10 agents)

- **Model:** `SceneSpec.weather?: 'rain' | 'snow'` (TS
  `src/scene/types.ts`, Rust `src/wgpu/scene.rs`); the pure
  `weatherElements(weather, t)` helper (TS `src/scene/weather.ts`)
  + Rust mirror `weather_elements` — rain 90 streaks, snow 70
  flakes, integer math, endpoints NOT wrapped; the snow drift is
  the one float (f64 sin + a `js_round` helper carrying
  Math.round semantics in the mirror).
- **Fade:** `SceneCut.fade?: number` + `fadeAlphaAt` triangle law
  (TS `src/story/sample.ts`, Rust `src/wgpu/story.rs`); renderers
  draw world → weather → fade overlay → captions
  (`src/render/svg.ts`, `src/wgpu/svg.rs`).
- **DSL:** `weather rain|snow` scene-block line + `cut to
  <scene> fade <dur>` in TS (`src/dsl/`, rule R18), Rust
  (`src/wgpu/dsl.rs`, rule 23), and both inline page compilers;
  playback (no compilers) in story-viewer + export template.
- **Example:** `examples/v09/the-storm.story` (park in the rain,
  worried kid, fade-through-black cut home at t=6, relief
  indoors) + the fixture-only `snow-day` script pinning the snow
  field at t=3.5.

## Coordinator resolutions (recorded openly, per PARITY-WEATHER §3.1/§11)

1. **SKYCOLOR (risk 1) — RESOLVED by amendment.** The spec's
   pinned script wrote `skycolor #7E93A8`; the landed grammar's
   keyword is `sky` (Batch 15; no backend accepts `skycolor`).
   The byte was amended to `sky #7E93A8` in SPEC-WEATHER §3,
   the fixture's script text, render-golden's theStormScript
   text, and the example file, in one commit. The compiled
   expectation (park sky `#7E93A8`) is identical under either
   keyword. The alias route (landing `skycolor` in four
   compilers) was rejected: one canonical keyword, consistent
   with the whole corpus.
2. **Dumper gap (flagged by the Rust DSL agent) — FIXED.**
   `rust/bin/dump_dsl.rs` now emits scene `weather` and cut
   `fade` in canonical JSON (the Batch-24 `follow` pattern:
   emit when present, absent stays absent). Without it, every
   Rust canonical byte for a weather/fade story would have
   lacked both fields.
3. **Error-wording completion pin (risk 3) — LANDED for the
   canonical backends.** All three error cases now pin `code`
   + exact `message`; the fixture's `errorMatchLaw` is
   tightened to full message equality in BOTH canonical
   backends (TS + Rust) + TS code equality (the Batch 20
   precedent). Two Rust diagnostics were aligned to the TS
   wording to land it: unknown-weather now reports at the
   BLOCK HEADER line with the scene named
   (`unknown weather 'hail' in scene 'park' (known: rain,
   snow)` — TS `dsl.unknownWeather`), and the fade range check
   now uses the TS parser's sentence (`cut fade duration must
   be more than 0 and at most 4 seconds (got 5)` — TS code
   `dsl.parse`). The page compilers keep their own wording by
   design (Batch 21 INLINE law; PLAYER-COVERAGE O5) and stay
   verdict-gated only — recorded here so the discharge of
   §3.1's "both page compilers" phrase is explicit, not
   silent.
4. **Snow sin drift (risk 2)** — discharged by the WEATHER
   job's exact element comparison; outcome recorded at
   close-out below.
5. **Rain endpoint (risk 4)** — the fixture pins the unwrapped
   y2 (i=0 at t=2: 1897 → 1951); the WEATHER job compares all
   90 segments exactly in both backends.

## CI wiring (coordinator)

- **New 24th job `weather-parity`:** five-compiler compile
  agreement for the-storm + snow-day (TS/Rust via dump_dsl, CLI
  happy paths), weather-elements parity (TS + Rust dumpers,
  each run twice — determinism), fade samples (7 rows),
  story samples (3 rows), the round-trip + validation gate
  (`scripts/check_weather_roundtrip.mjs`), and the 3 error
  cases under the completion pin. New gate files:
  `scripts/compare_weather.py`, `scripts/dump_weather.mjs`,
  `rust/bin/dump_weather.rs` (bin registered in Cargo.toml),
  `scripts/check_weather_roundtrip.mjs`.
- **INLINE corpus:** the-storm + snow-day join as PINNED
  stories in `scripts/compare_inline.py` (corpus: 7 canonical
  + 5 episodes + kite-day + 2 error cases = 15 inputs).
- **RENDER:** the-storm frames wired (TS export_frames +
  staging of frame-0016 as the-storm-t2; Rust dump_svg at t=2
  in both determinism runs; manifest uploaded). The frame is
  adopted under PARITY-WEATHER §6 in the first run (TS == Rust
  agreement precondition), read-verified by the coordinator,
  then pinned — see close-out.
- **Coverage:** `tests/PLAYER-COVERAGE.md` gained weather +
  fade-cuts rows for all four player surfaces + note N3.

## CI verdicts (step-verified at job level)

| Run | Commit | Verdict |
| --- | --- | --- |
| `48002865128` | `1ea1db0` | **FAILURE — 22/24 jobs.** WEATHER and INLINE failed; all 22 other jobs (incl. RENDER, with the pending frame in adoption-agreement mode) green. |
| `48003612524` | `a83a34b` | **SUCCESS — 24/24 jobs**, verified at job level via the jobs API (zero non-success jobs). RENDER now byte-gates the pinned frame in full mode. |
| close-out run | (this commit) | recorded in the batch report to the parent. |

First-run failures, both diagnosed from the failed logs:

1. **WEATHER — sampling row t=2, kid pose (fixture derivation
   error, no code moved).** The fixture pinned the kid's pose as
   `'rest'`; both backends — agreeing with each other exactly —
   sample the mid-lerp rest→run (the kid's t=0 key carries the
   seed rest pose and pose lerps across the segment to the t=4
   run key; at t=2, u=0.5: armL (−7.5, 24), armR (20, 21.5),
   legL (21.5, 5), legR (−11, 30), torsoBend 0.06 — hand-derived
   from the pose library and matching both dumps digit-for-digit).
   The fixture row and the render pin's wording were corrected
   with the reason recorded (the Batch 20 the-outing precedent:
   the same slip, corrected the same way). The comparator gained
   dict-pose comparison for inline lerped poses.
2. **INLINE — agent-stories/snow-day (real page bug).** The
   agent-stories compiler synthesized `props: []` on built
   scenes; snow-day is the corpus's first props-free built
   scene, and canonical law is absence-stays-absent. The page
   now attaches `props` only when at least one prop line was
   authored (the weather field's pattern). Every other INLINE
   input passed on the first run, including the-storm in both
   pages.

Everything else in the WEATHER gate passed on the FIRST run:
five-compiler compile agreement for both stories (after the
dump_dsl fix), the three error cases with the completion pin
(identical dual-backend wording), the round-trips, all 7 fade
rows, and all element lists.

## Snow parity outcome

**Exact — no boundary drift.** All 70 snow flakes at t=3.5 agree
element-for-element between TS and Rust, including every cx
(`Math.round` vs the Rust `js_round` helper over libm `sin`).
Derivation risk 2 is discharged with the formula unchanged; no
tolerance was introduced anywhere. Rain: 90/90 exact at t=2 in
both backends and in the adopted frame (below).

## Adoption

`tests/fixtures/render/the-storm-t2.svg` — **36,705 bytes,
sha256 `40ee79cc715030ecb6d301bb7c761dd6fb54919af83833956aec84490340c5e3`**,
pinned in render-golden.json. Preconditions and read-verify
(PARITY-WEATHER §6): TS frame == Rust frame byte-for-byte
(RENDER job, both determinism runs); the coordinator then read
the frame in full — storm sky `#7E93A8` / ground `#5E8C4F`
rects, tree prop at x200, adult at x400 at rest, kid at x620
with the worried face (inner-raised angled brows, flat mouth)
drawn as the 5 face-fill paths after its head path, **all 90
rain `<line>` elements matching the fixture's rainElements
point-for-point**, ordered after the world group and before the
caption, **no fade overlay** (alpha 0 at t=2), caption
`adult: The storm is coming!`, no home-scene content, canonical
number formatting, trailing newline. One wording correction in
the pin, recorded in the pin itself: the kid is mid-lerp
rest→run at t=2, not at rest (see CI verdicts, item 1).

## Open items

- Weather is binary per scene (rain|snow, fixed density/speed):
  no wind, intensity, or accumulation; weather parameters are
  language-gap backlog, unchanged.
- Snow/rain fields are screen-space and camera-independent by
  law; a zoomed camera does not scale the weather (deliberate —
  recorded in SPEC-WEATHER).
- Fade is fade-through-black only; crossfade (both scenes
  visible) is not modelled.
- Player pixels remain review-only (no pixel gates in CI), as
  everywhere in this programme.
- Carried programme debt unchanged (see INTEGRATION-CAMERA-FOLLOW
  open items; nothing in this batch touched those surfaces).
