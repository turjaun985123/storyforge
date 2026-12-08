# Integration Report — Batch 25: WEATHER + FADE CUTS (SPEC-WEATHER)

Status: **CI PENDING** (verdicts land here at close-out).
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

_(filled at close-out)_

## Adoption

_(filled at close-out)_

## Open items

_(filled at close-out)_
