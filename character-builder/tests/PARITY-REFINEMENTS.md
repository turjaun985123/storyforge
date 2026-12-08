# Refinements Parity — How Weather Intensity, the Hold Flip and the Facing Check Are Checked in CI

Status: **CI-GREEN — 30/30 jobs** (run `48057503600` on commit
`65f2601`, step-verified; the adopted
`the-garden-shift-t10.svg` byte-gates in full mode from the
close-out confirming run on — see INTEGRATION-REFINEMENTS.md).

Batch 31 (SPEC-REFINEMENTS.md) closes three recorded backlog
items: (1) **weather intensity** — a scene's `weather` line gains
an optional `light` / `heavy` token, compiled to
`SceneSpec.weatherIntensity` and changing only the element count
and fall speed; (2) **hold flip** — `hold <kind> flip` writes
`Keyframe.holdFlip`, and the held prop's local x is mirrored
before the facing mirror, so an asymmetric prop (the
watering-can) can pour forward; (3) **the facing check kind** —
story_check gains `{field: 'facing', kind: 'left'|'right'}`, the
last tracked state that had no assert kind. The example story is
`the-garden-shift`.

## 1. The laws being enforced

- **Intensity law (SPEC-REFINEMENTS §1):** `weatherIntensity` is
  optional; absent = normal, and absent stays absent — a weather
  line without the third token compiles byte-identically to
  Batch 25. The element field is a pure function of (kind,
  intensity, t); ONLY the count N and the fall speed change:
  rain light 45 @ 600, normal 90 @ 900, heavy 140 @ 1200; snow
  light 40 @ 90, normal 70 @ 140, heavy 110 @ 200 (drift
  unchanged). Paint, screen-space draw order and the
  active-scene-governs law are Batch 25's.
- **Flip law (§2):** `holdFlip` is hold's companion STEP field,
  written by every hold statement on the same key (flip → true,
  plain hold → false, `hold none` → hold null + flip false),
  resolved and sampled beside hold under the SAME presence law
  (present iff hold is present). Render: local x mirrors FIRST
  (`lx → −lx`), then the facing mirror applies — flip composes
  with facing. The flip is part of the hold VALUE for the
  same-`t` merge/conflict law. All-unflipped stories render
  byte-identically to Batch 26.
- **Facing law (§3):** the facing check asserts the SAMPLED
  member's facing at t — a step function seeded by the active
  scene's cast entry and overridden by facing keys (Batch-20
  state-carry law). It is a checker surface only: no model or
  compiler behaviour changes.
- **Regression laws:** `weather-golden.json` (normal fields) and
  `held-golden.json` (unflipped holds) are the oracles and are
  not edited by this batch; stories without intensity or flip
  compile and sample byte-identically to Batch 30.

## 2. Compile gate (blocking, runs on every PR)

`the-garden-shift` compiles under all five compilers (TS, Rust,
CLI + both inline pages via the Batch-21 extraction harnesses;
the story joins the INLINE corpus as a pinned story) and every
output must equal `refinements-golden.json` `expectedStory`
under the canonical JSON comparison. The expected story was
HAND-DERIVED (see the fixture's `expectedStoryDerivation`): both
built scenes with their `weather` + `weatherIntensity` fields,
the faded `scenes` list, gran's flipped hold key with its R2
x-completion, the kid's `place` re-seat key at the cut (R3 —
a cut changes no tracked state, R16, so the place is what pins
300 into scene 2), the plain umbrella hold carrying
`holdFlip: false` explicitly, and the move/pose keys merged
field-disjointly at t=9 and t=11. A disagreement is resolved by
the laws: if the derivation is shown wrong, the fixture is
corrected with the reason recorded in the fixture (the Batch
20/22/27 precedent); if a backend disagrees with the law, the
backend is fixed — never a silent re-golden.

## 3. Weather-elements gate (blocking, runs on every PR)

The fixture's two element lists are checked against both
backends' weather dumps exactly (canonical JSON, field order
i ascending):

- **Light — garden at t=2:** 45 streaks, fall offset
  floor(2·600) = 1200. Catches a renderer that draws the normal
  90-streak field for a light scene, or falls at the normal
  speed.
- **Heavy — garden-storm at t=10:** 140 streaks, fall offset
  floor(10·1200) = 12000. Catches a capped count, a wrapped
  endpoint, or the light/normal speed leaking across the cut.

The two lists differ in count AND in every y value, so a
per-scene intensity mix-up (reading the opening scene's
intensity after the cut) fails both lists at once.

## 4. Hold-flip sampling + geometry gate (blocking, runs on every PR)

- **Sampling rows** (`samplingHold`): the presence law binds
  both fields together — at t=0.5 neither member carries hold
  OR holdFlip (absence is not false); gran's pair arrives
  together at t=1 with flip true; the kid's arrives at t=8.5
  with flip FALSE present (a plain hold writes it explicitly);
  both stand at t=14.
- **Geometry row** (`flippedHeldEntry`): gran's held
  watering-can at t=2, in the render list's
  `{name, kind, primitives}` shape. The can is asymmetric, so
  every number witnesses the mirror: the spout tip and the
  rose sit at stage x ≈ 495–503 (forward, +x of the anchor at
  477.344453), where the unflipped can of Batch 27's
  the-visit frame trails them at −x. A renderer that applies
  the facing mirror twice, or the flip after the facing
  mirror with the wrong sign, or not at all, fails this row.
  The anchor itself is hand-derived from the FK laws and
  cross-checked against the CI-measured elder height (see the
  fixture's `anchorSource`).

## 5. Facing + story_check gate (blocking, runs on every PR)

`scripts/story_check.mjs` runs the shipped
`examples/v14/the-garden-shift.assert.json` — 26 checks, all
passing against both backends. Required coverage (part of the
gate, per SPEC-REFINEMENTS §4):

- **Weather + intensity:** rain/light at t=2, rain/heavy at
  t=10 — a checker that ignores the new `intensity` expectation
  passes the value and fails the batch's point, so the gate
  requires the landed checker to implement it (SPEC §1).
- **Hold flip rows:** gran's can flip `true` at t=2, t=5 and
  (across the cut) t=12; the kid's umbrella flip `false` at
  t=10; two `none` rows WITHOUT a flip expectation, which must
  not care about flip.
- **Facing rows (the new kind):** kid `left` at t=2 (garden's
  cast entry) and `right` at t=10 (garden-storm's cast entry)
  — the kid has NO facing keys, so the pair pins the
  active-scene seeding law end-to-end; gran `right` at t=2
  and t=12.
- Fade (0 at 7.4, 1 at 8), scene, x (300 after the place, 470
  at the move midpoint), ground, pose at exact key times, say
  and nosay rows as listed in the fixture's `storyCheck`.

## 6. SVG frame adoption (blocking for the render surface; the batch's adoption run)

One frame: `the-garden-shift-t10.svg`, adopted under the
PARITY-RENDER §2 protocol (TS == Rust byte-agreement FIRST,
then the coordinator reads the frame in full against the
`render-golden.json` pins before pinning sha256/byteLength).
The pins require: garden-storm active with NO fade overlay
(alpha 0 at t=10); exactly 140 heavy-rain streaks matching
`rainHeavyElements` point-for-point; the kid at x 470 in the
rest→run midpoint pose holding the UNFLIPPED umbrella; gran
at rest holding the FLIPPED can — spout and rose forward (+x)
per §4's geometry row; no caption; identity camera transform.

## 7. Error gate (blocking, runs on every PR)

The fixture's three error cases (unknown intensity word,
weather line with an extra token, doubled `flip`) must fail
with an error and no story in both canonical compilers
(verdict parity; diagnostic wording DERIVE until the
coordinator pins it from the landed compilers — the fixture's
`errorMatchLaw`).

## 8. Regression gate (blocking, runs on every PR)

All 29 previous jobs untouched and green (Batch 30 closed at
29 jobs; the REFINEMENTS wiring adds the 30th). Specifically:
`weather-golden.json`'s normal-intensity fields and
`held-golden.json`'s unflipped geometry stay byte-exact (the
absence laws); the Batch-28 registry tripwire still passes
(the flip adds no kind); all 21 pinned frames stay
byte-identical — no earlier story authors intensity or flip.

## 9. Coverage-doc update (blocking for the batch report)

`tests/PLAYER-COVERAGE.md` gains the Batch-31 rows: which
players compile intensity + flip (the two inline compilers),
which only play them back (story-viewer, export template),
and the facing kind's checker-only status.

## 10. What a failure means

- Compile gate: a scene emitted `weatherIntensity` for an
  unauthored token (or dropped an authored one), a hold key
  missing its `holdFlip`, the place key's pose carriage, or a
  merge that should have been field-disjoint.
- Elements gate: wrong count or speed for an intensity, or
  the wrong scene's intensity read after the cut.
- Flip gate: absence read as false (or false as absence), the
  flip applied after / instead of before the facing mirror,
  or the anchor derivation's FK inputs drifted.
- story_check gate: the checker lacks the intensity / flip /
  facing expectations, or reads facing from the opening scene
  instead of the active one.
- Adoption: TS/Rust frame bytes disagree, or the read-through
  finds the beat wrong (90 streaks instead of 140, the can's
  spout trailing, a caption that should not be there).

## 11. Changing these fixtures

The laws change only by amending SPEC-REFINEMENTS.md first,
then the implementations, then this fixture — in that order,
with the reason recorded. Element lists and geometry values
are never re-goldened to match a backend; the spec's formulas
are the arbiter. The one sanctioned exception class is a
fixture DERIVATION error (the Batch 20/22/27 precedent): both
backends agreeing against a hand-derived row, with the
governing law cited in the fixture.

## 12. Not covered by this gate (later batches / review-only)

- **Snow intensity element rows:** the snow formulas are
  pinned in the fixture's `intensityLaw`, but both of the
  story's scenes rain, so no snow list is fixtured this
  batch. (Batch 25 pinned snow exactly at normal intensity;
  the intensity extension for snow is formula-identical in
  shape to rain's.)
- **Flip + facing-left composition** (the double mirror that
  returns the prop to its unflipped orientation): stated in
  the flip law and exercised by no row here — gran faces
  right, and the kid's umbrella is unflipped. A future frame
  with a left-facing flipped holder would pin it.
- **`holdFlip` without `hold`** on a hand-authored key (the
  model allows it; no DSL statement writes it) — unfixtured.
- **Intensity on example scenes:** the built-in scenes author
  no weather; intensity exists only in scene blocks, as
  weather itself does (Batch 25).
- Weather pixels beyond the element lists (stroke rendering)
  and the flipped can's readability at frame scale:
  review-only, as with all frames.
