# TORSO Parity — How TS (Three.js) vs Rust (wgpu) Sameness Is Checked in CI

Status: `UNVERIFIED — CI pending`
Scope: TORSO batch only (`SPEC-TORSO.md`, Shared Contract v0.1, Batch 2).
Golden source: `tests/fixtures/torso-golden.json`
Pattern: mirrors `tests/PARITY-HEAD.md` exactly; read that file for the
reasoning — this file states the torso-specific contract.

## 1. The law being enforced

There is ONE shared torso model (`TorsoSpec`) and two renderers of the same
data: the TypeScript side (Three.js preview backend) and the Rust side
(wgpu final backend). Parity contract, from the spec:

> `sampleTorsoOutline(spec, segments=64)` is THE parity contract. TS and Rust
> must produce points agreeing **within 0.5 rig units** on the golden fixtures.

The torso is where character identity becomes body identity: shoulder width,
belly, taper. If the two backends draw different torsos, a story approved in
preview ships with different bodies in the final render — and because head,
arms and legs attach to torso anchors, a torso drift silently moves every
attached part with it.

## 2. Fixture format (`torso-golden.json`)

Top level:

| Field | Meaning |
|---|---|
| `fixtureVersion` | Format version (`0.1`). Bump on format change, not on value change. |
| `toleranceRigUnits` | `0.5`. The only tolerance the numeric gate may use. |
| `coordinateLaw` | Torso local space: origin = neck `(0,0)`, `+x` right, `+y` DOWN, rig units. |
| `spineLaw` | Spine = quadratic Bézier, neck `(0,0)` → hipCentre `(lean·length, length)`, control point `(bend·length, length/2)`. Fixtures use bend = lean = 0, so the spine is the straight segment `(0, t·length)` under any control-point convention with `C_y = length/2`. |
| `profileLaw` | Base width fraction `wBase(t) = widthTop + (widthBottom − widthTop)·t`; profile multiplier `m(t)` piecewise-linear through `(0, top)`, `(0.55, waist)`, `(1, bottom)` with the canonical per-type multipliers from `SPEC-TORSO.md`; full width `= wBase(t)·m(t)·length`, applied as a screen-space x offset (spec v0.1 allowance). Round-belly is the exception — see `assumedFormulas`. |
| `samplingLaw` | 32 points down the LEFT edge (`t_k = k/31`, shoulder → hip), then 32 points up the RIGHT edge (`t = 1 − j/31`, hip → shoulder). Closed implicitly, **no** duplicate closing point. |
| `defaultsLaw` | bend 0, lean 0, widthTop 0.42, widthBottom 0.34, length 130 — except `kid`, length 85. |
| `assumedFormulas` | Explicit assumptions where the spec does not pin a formula. Currently: the **round-belly gaussian bulge** (see §6) and the spine control point (not load-bearing at bend = 0). An assumed formula is a pending spec amendment, not a licence for either backend to improvise its own version. |

Per fixture (`fixtures[]`, one per torso type — all 6: `slim`, `regular`,
`broad`, `round-belly`, `athletic`, `kid`):

- `formula` — the spine + profile equations the expected points were computed
  from, with parameters. **Expected points were computed from these formulas,
  never captured from a renderer.**
- `input` — a complete default `TorsoSpec` for the type (spec defaults above;
  fill `#4472C4`, outline `#111111`, outlineWidth 5). Anchors are computed,
  not authored, so they are not in the input.
- `expected.keyPoints` — the labelled diagnostic anchors for this input:
  `neck`, `shoulderL`, `shoulderR`, `waistL`, `waistR` (at t = 0.55),
  `hipL`, `hipR`, `hipCentre`, `chest` (centre at t = 0.30). These are the
  first thing to read in a failure diff: they localise the bug (see §5).
- `expected.keyPointOutlineIndices` — which key points are also outline
  samples (`shoulderL` = 0, `hipL` = 31, `hipR` = 32, `shoulderR` = 63) and
  the warning that waist/neck/hipCentre/chest are anchors, **not** samples
  (t = 0.55 is not a multiple of 1/31).
- `expected.first8` — outline points 0..7 (left edge, t = 0 … 7/31).
- `expected.last` — outline point 63 (= `shoulderR`). Guards against an
  implementation appending a duplicate closing point, stopping one sample
  early, or walking the right edge in the wrong direction.
- `expected.points64` — the full 64-point outline. This is what the gate compares.
- `expected.sampledBoundingBox` — min/max over `points64`; a cheap sanity
  check that catches a swapped length/width axis or a wrong kid length
  before the full comparison runs.

## 3. Numeric gate (blocking, runs on every PR)

Harness contract (integrator wires the two dumpers; names are the agreed
interface, following the HEAD gate's `scripts/dump_outlines.mjs` /
`rust/bin/dump_outlines.rs` / `scripts/compare_outlines.py` pattern):

1. **TS dumper** — runs `sampleTorsoOutline(input, 64)` from the TS geometry
   module for each fixture input, writes `{type, points:[{x,y}×64]}` JSON.
2. **Rust dumper** — runs the mirrored Rust `sample_torso_outline(input, 64)`,
   writes the same JSON shape.
3. **Comparator** — for each fixture, for each backend, for each point index:
   - point count must be exactly 64 (a count mismatch is an automatic fail,
     before any distance is measured);
   - no coordinate may be `NaN`/`Infinity`;
   - Euclidean distance `√((x−x̂)² + (y−ŷ)²)` between produced and expected
     point must be **≤ 0.5 rig units**.
4. The job also compares **TS directly against Rust** (same rule, ≤ 0.5) —
   passing against golden but drifting from each other in opposite directions
   is still a fail.
5. **Anchor gate (same job, also blocking):** each backend's
   `computeTorsoAnchors(input)` output is compared against
   `expected.keyPoints`, all 9 anchors, same ≤ 0.5 rule. Outline parity
   without anchor parity is not parity — arms, legs and the head attach at
   these points. Cross-check included: each backend's `shoulderL` / `hipL` /
   `hipR` / `shoulderR` anchors must equal its own outline points 0 / 31 /
   32 / 63 within the same tolerance.
6. The comparator prints, per fixture: max distance, worst point index and
   its edge/t, and the key points' distances. This report is a required CI
   artifact; "failed" with no report is treated as a harness bug, not a pass.

Floating-point note: TS `number` and Rust `f64` are both IEEE-754 doubles and
the formulas use only lerp, multiplication and (round-belly only) `exp`, so a
correct pair of implementations should agree to ~1e-9. The 0.5 tolerance is
headroom for a future fixed-point or `f32` GPU-side path — it is **not**
permission for a different formula. A max distance between 0.01 and 0.5
should be investigated, not celebrated.

## 4. Contact-sheet visual gate (blocking for release, advisory on PRs)

Numbers prove the outline; they do not prove the paint. Stroke width, join
style, anti-aliasing, fill/outline colour, and the head sitting correctly on
the neck anchor can all differ while `points64` matches perfectly.

1. Each backend renders the 6 default torsos into a 3×2 contact sheet, one
   torso per cell, neck anchor at a fixed cell reference point, fixed scale
   (1 rig unit = 4 px), transparent background, PNG. Each cell also draws
   the default HEAD at the neck anchor (head `anchors.neck` on torso
   `anchors.neck`) and marks the shoulder/hip anchors with 2-px crosses —
   the sheet is the first place a broken attach point is visible.
2. CI compares the two sheets:
   - per-cell pixel difference: ≥ 99.5% of pixels must match within 8/255 per
     channel (allowance is for anti-aliasing edges only);
   - no cell may have a connected differing region larger than 25 px² outside
     a 1-px band around the outline stroke (catches a misplaced anchor cross,
     a belly drawn on the wrong side, a swapped fill).
3. Both sheets are uploaded as CI artifacts on every run, pass or fail, so a
   human can eyeball identity: all six torsos must read as stickman bodies —
   broad visibly broader than slim, round-belly's widest point below the
   waist, kid visibly shorter — and the two sheets must be indistinguishable
   at normal viewing size.
4. The sheet is a **comparison between backends**, never a golden image to
   re-capture: if both backends change look intentionally, that is a spec /
   design change and goes through review, not a fixture refresh.

## 5. What a failure means (read the key points first)

| Symptom in the diff | Likely cause |
|---|---|
| Shoulders right, hips wrong by a scale on x | `widthBottom` ignored, or `wBase(t)` evaluated at the wrong t (e.g. edge index used as t) |
| Waist key point off, shoulders/hips right | Wrong waist knot: profile interpolated at t ≠ 0.55, or waist multiplier taken from the wrong type |
| Left edge matches, right edge mirrored/shifted by one index | Right edge walked top→bottom instead of bottom→top, or sampled at `j/31` instead of `1 − j/31` |
| First points match, drift grows with index | Step wrong (not 1/31 per edge), one side splits 64 points unevenly between edges, or one side emits 65 points with a closing duplicate |
| `round-belly` widest at the shoulder or at t = 0.55 exactly | Bulge centre wrong (not t = 0.62), bulge applied to `wBase` instead of the multiplier, or the piecewise waist knot used instead of the assumed gaussian (see §6) |
| `round-belly` endpoints off by ~0.1–0.5 only | Gaussian tail disagreement: different sigma, or one side re-normalised m(0)/m(1) to exactly 0.95/1.00 — the assumed formula does **not** re-normalise |
| `kid` wrong by a constant y scale | Length default 85 not applied (130 used), or kid length applied twice |
| All points off in y by a growing curve at bend = 0 | Spine not degenerating to a straight line — control point y ≠ length/2, or spine evaluated as cubic instead of quadratic |
| Outline gate passes, anchor gate fails | Anchors computed from a different profile/spine path than the outline (e.g. anchors at un-multiplied base width) — one source of truth must feed both |
| Numeric gate passes, contact sheet fails | Painter divergence, not geometry: stroke width/join, colour, AA, or head placement on the neck anchor — fix the painter, do not touch the fixture |
| Both backends fail golden identically | The fixture/formula is in question: stop, raise it as a spec amendment. Never fix by re-goldening from renderer output |

**Merge rule:** a red numeric gate (outline or anchor) blocks merge, full
stop. A red contact sheet blocks release; on a PR it requires a named human
waiver recorded in the PR, with both sheets attached.

## 6. The round-belly assumption (read before implementing)

`SPEC-TORSO.md` pins round-belly's multipliers (0.95 / 1.35 peak at t = 0.62 /
1.00) but not the bulge's exact curve. The fixture therefore states an
**assumed formula** in its top-level `assumedFormulas`:

```
m(t) = m_base(t) + A·exp(−((t − 0.62)²) / (2·0.13²)),
m_base(t) = 0.95 + 0.05·t,  A = 1.35 − m_base(0.62) = 0.369,  so m(0.62) = 1.35 exactly.
```

Consequences implementers must not "fix": the gaussian tail lifts the
endpoints, so m(0) = 0.953 and m(1) = 1.016 — shoulder and hip widths for
round-belly are deliberately **not** the bare 0.95 / 1.00 values. If the
spec amendment that confirms or replaces this assumption lands, the fixture
is recomputed from the amended formula in the same PR (see §7) and this
section is updated to match.

## 7. Changing the fixtures

- Fixtures change only when a torso formula changes, and a formula change is
  a **spec change**: amend `SPEC-TORSO.md` and the `formula` /
  `assumedFormulas` fields in the same PR, recompute the expected points
  from the new formula, and state in the PR which key points moved and why.
- Re-generating expected points from either renderer's output — for any
  reason, including "they agree with each other now" — is forbidden. Two
  renderers can be wrong together; the formula is the ground truth.
- New torso types are added as new fixtures in the same PR that registers
  the type; a type without a golden fixture does not ship.
- Bend/lean fixtures are **additive**: when the first non-zero bend or lean
  fixture is added, it must first pin the spine control-point convention in
  `SPEC-TORSO.md` (the bend = 0 fixtures cannot distinguish conventions).

## 8. Not covered by this gate (later batches)

Non-default bend/lean fixtures (needs the control-point pin, §7), non-default
widthTop/widthBottom/length fixtures (except kid length), clothing drawn over
the torso shape, arms/legs/hands parity (they get their own fixture files
following this same pattern), head-on-neck pixel parity beyond the
contact-sheet region check, and any pose/animation timeline parity. Each
follows the HEAD/TORSO pattern: formula first, points computed, tolerance
0.5 rig units, no re-goldening.
