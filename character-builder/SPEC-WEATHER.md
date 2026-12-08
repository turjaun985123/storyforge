# Character Builder — Batch 25: WEATHER + FADE CUTS

Two backlog items that make episodes feel alive: weather in scenes and
fade transitions between scenes.

## 1. Weather (scene-level, deterministic)
`SceneSpec.weather?: 'rain' | 'snow'` (absent = none). Set in DSL
scene blocks via a `weather rain` / `weather snow` line (custom scenes
only; the two built-in example scenes stay weather-free). Elements are
a pure function of (kind, t) — no RNG state — computed identically in
TS, Rust, and every player:

- **Rain:** 90 streaks. For i in 0..89: `x = (i*173 + 41) mod 1080`,
  `baseY = (i*389 + 97) mod 1920`, `y = (baseY + floor(t*900)) mod
  1920`; segment from (x, y) to (x − 12, y + 54). Drawn as lines,
  stroke #FFFFFF, opacity 0.35, width 3.
- **Snow:** 70 flakes. For i in 0..69: `x = (i*149 + 23) mod 1080 +
  round(30 * sin(t*0.9 + i))`, `y = (i*271 + 53 + floor(t*140)) mod
  1920`, `r = 3 + (i mod 4)`. Circles, fill #FFFFFF, opacity 0.85.

Weather draws in SCREEN space: after the world group, before the
caption group (and before the fade overlay). The active scene's
weather governs; a cut changes weather with the scene. A shared
helper `weatherElements(weather, t)` (TS) / mirror (Rust) returns the
element list; the parity gate dumps it at pinned times (rain t=2,
snow t=3.5) and compares exactly (snow x uses round() of a sin — if a
backend disagrees by 1px on a boundary flake, the coordinator records
it and aligns the formula, never tolerates silently).

## 2. Fade cuts
`SceneCut.fade?: number` (seconds, 0 < fade ≤ 4; absent = hard cut).
DSL: `at <t>: cut to <scene> fade <dur>`. Overlay alpha is a pure
function of t: for each cut with fade f, `a = 1 − |t − cut.t| / (f/2)`
when `|t − cut.t| < f/2`, else 0; the story's alpha is the max over
cuts. Rendered as a black 1080×1920 rect with that opacity after the
weather group, before captions. `fadeAlphaAt(story, t)` helper in TS +
Rust + all players. Fade on a hard-cut story = 0 everywhere
(regression).

## 3. Example — the-storm (script pinned here)
```
story the-storm duration 14
scene new park
  ground 1500
  sky #7E93A8
  groundcolor #5E8C4F
  weather rain
  prop tree as tree at 200 1500
  cast regular-adult as adult at 400
  cast kid as kid at 620
scene new home
  ground 1500
  prop house as house at 540 1500 scale 2.2
  cast regular-adult as adult at 380
  cast kid as kid at 600
at 0: kid face worried
at 1: adult say "The storm is coming!" for 2.5
at 4: kid pose run
at 4: kid move to 700 over 1.5 smooth
at 5.5: kid pose rest
at 6: cut to home fade 1.2
at 7: kid face happy
at 8: adult say "Safe and dry." for 2
at 10: kid jump for 1 height 60
```
AMENDMENT (Batch 25 coordinator, recorded per PARITY-WEATHER
§3.1/§11): the script above originally wrote the block line
`skycolor #7E93A8`; the landed grammar's sky-colour keyword is
`sky` (Batch 15 — parser SCENE_BLOCK_KEYWORDS, DSL.md §6.3,
every prior script), and no backend accepts `skycolor`. The
script byte was amended to `sky #7E93A8` in this spec, in
tests/fixtures/weather-golden.json, in
tests/fixtures/render-golden.json's theStormScript, and in
examples/v09/the-storm.story, in one commit. The compiled
expectation is unchanged (park background sky `#7E93A8` under
either keyword). The alternative — landing `skycolor` as an
alias in four compilers — was rejected: one canonical keyword,
consistent with the whole corpus.

Fade samples pinned: t=5.4→0, 5.7→0.5, 6→1, 6.3→0.5, 6.6→0.
Rain elements pinned at t=2 from the park scene. A second minimal
script `snow-day` (one built scene with weather snow, 4s) exists only
in the fixture to pin snow elements at t=3.5.
ONE adopted SVG frame: the-storm at t=2 (rain over the park, kid
worried, caption "adult: The storm is coming!") — read-verify streaks
present + caption + worried face.
