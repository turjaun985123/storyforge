# HEAD Parity — How TS (Three.js) vs Rust (wgpu) Sameness Is Checked in CI

Status: `UNVERIFIED — CI pending`
Scope: HEAD batch only (`SPEC-HEAD.md`, Shared Contract v0.1).
Golden source: `tests/fixtures/head-golden.json`

## 1. The law being enforced

There is ONE shared head model (`HeadSpec`) and two renderers of the same data:
the TypeScript side (Three.js preview backend) and the Rust side (wgpu final
backend). Parity contract, from the spec:

> `sampleOutline(spec, segments=64)` is THE parity contract. TS and Rust must
> produce points agreeing **within 0.5 rig units** on the golden fixtures.

If the two backends draw different head shapes, a story approved in preview
would ship with different characters in the final render. That is the failure
this gate exists to prevent — above all, character identity drift.

## 2. Fixture format (`head-golden.json`)

Top level:

| Field | Meaning |
|---|---|
| `fixtureVersion` | Format version (`0.1`). Bump on format change, not on value change. |
| `toleranceRigUnits` | `0.5`. The only tolerance the numeric gate may use. |
| `coordinateLaw` | Centre `(0,0)`, `+x` right, `+y` DOWN, rig units. |
| `angleConvention` | θ=0° at +x (right); θ increases toward +y, so 90° = bottom/chin, 180° = left, 270° = top. |
| `samplingLaw` | Point `i` (0..63) at θᵢ = i × 5.625°. Closed path, **no** duplicate closing point. |
| `squashLaw` | Squash applies last: `x *= squashX`, `y *= squashY`. Fixtures use defaults (60 / 1.0 / 1.0). |

Per fixture (`fixtures[]`, one per head type — all 6: `round`, `oval-tall`,
`wide-flat`, `round-square`, `pear`, `long`):

- `formula` — the closed-form equation the expected points were computed from
  (circle / ellipse / superellipse n=3.5 / modulated pear ellipse), with its
  parameters. **Expected points were computed from these formulas, never
  captured from a renderer.**
- `input` — a complete default `HeadSpec` (radius 60, squash 1.0/1.0, fill
  `#FFFFFF`, outline `#111111`, outlineWidth 5, default `face`). Anchors are
  computed, not authored, so they are not in the input and are not part of
  outline parity.
- `expected.pointsAtAnglesDeg` — the 8 labelled diagnostic points at
  θ = 0, 45, 90, …, 315°. These are the first thing to read in a failure diff:
  they localise the bug (see §5).
- `expected.first8` — points 0..7 (θ = 0 … 39.375°), per the spec's fixture shape.
- `expected.last` — point 63 (θ = 354.375°). Guards against an implementation
  appending a duplicate closing point or stopping one sample early.
- `expected.points64` — the full 64-point outline. This is what the gate compares.
- `expected.sampledBoundingBox` — min/max over `points64`; a cheap sanity
  check that catches swapped squash axes before the full comparison runs.

## 3. Numeric gate (blocking, runs on every PR)

Harness contract (integrator wires the two dumpers; names are the agreed
interface, not new deliverables of the HEAD batch):

1. **TS dumper** — runs `sampleOutline(input, 64)` from the TS geometry module
   for each fixture input, writes `{type, points:[{x,y}×64]}` JSON.
2. **Rust dumper** — runs the mirrored Rust `sample_outline(input, 64)`,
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
5. The comparator prints, per fixture: max distance, worst point index and its
   θ, and the 8 labelled points' distances. This report is a required CI
   artifact; "failed" with no report is treated as a harness bug, not a pass.

Floating-point note: TS `number` and Rust `f64` are both IEEE-754 doubles and
the formulas use only `sin`/`cos`/power, so a correct pair of implementations
should agree to ~1e-9. The 0.5 tolerance is headroom for a future fixed-point
or `f32` GPU-side path — it is **not** permission for a different formula.
A max distance between 0.01 and 0.5 should be investigated, not celebrated.

## 4. Contact-sheet visual gate (blocking for release, advisory on PRs)

Numbers prove the outline; they do not prove the paint. Stroke width, join
style, anti-aliasing, fill/outline colour, and face placement can all differ
while `points64` matches perfectly.

1. Each backend renders the 6 default heads (with default face, outlineWidth 5)
   into a 3×2 contact sheet, one head per cell, head centre at cell centre,
   fixed scale (1 rig unit = 4 px), transparent background, PNG.
2. CI compares the two sheets:
   - per-cell pixel difference: ≥ 99.5% of pixels must match within 8/255 per
     channel (allowance is for anti-aliasing edges only);
   - no cell may have a connected differing region larger than 25 px² outside
     a 1-px band around the outline stroke (catches a misplaced eye/mouth,
     a missing brow, a swapped fill).
3. Both sheets are uploaded as CI artifacts on every run, pass or fail, so a
   human can eyeball identity: all six heads must read as stickman heads, and
   the two sheets must be indistinguishable at normal viewing size.
4. The sheet is a **comparison between backends**, never a golden image to
   re-capture: if both backends change look intentionally, that is a spec /
   design change and goes through review, not a fixture refresh.

## 5. What a failure means (read the labelled points first)

| Symptom in the diff | Likely cause |
|---|---|
| All points off by a constant scale on one axis | Squash applied twice, not at all, or intrinsic type factor (e.g. oval-tall 0.85 / 1.20) wrong on one side |
| 90° and 270° points swapped in sign | Angle convention flipped — one side treats +y as UP |
| Points correct at 0/90/180/270 but off at 45° diagonals | Wrong curve family — e.g. `round-square` drawn as a circle/ellipse instead of the superellipse (n=3.5), or `pear` bulge term missing |
| `pear` wrong only for θ in (180°, 360°) | Bulge sign error: jaw widened on the crown side instead of the chin side |
| First points match, drift grows with index | Step angle wrong (not 360/64), or one side samples 65 points with a closing duplicate |
| Numeric gate passes, contact sheet fails | Painter divergence, not geometry: stroke width/join, colour, AA, or face placement — fix the painter, do not touch the fixture |
| Both backends fail golden identically | The fixture/formula is in question: stop, raise it as a spec amendment. Never fix by re-goldening from renderer output |

**Merge rule:** a red numeric gate blocks merge, full stop. A red contact
sheet blocks release; on a PR it requires a named human waiver recorded in
the PR, with both sheets attached.

## 6. Changing the fixtures

- Fixtures change only when a head formula changes, and a formula change is a
  **spec change**: amend `SPEC-HEAD.md` and the `formula` field in the same
  PR, recompute the expected points from the new formula, and state in the PR
  which labelled points moved and why.
- Re-generating expected points from either renderer's output — for any
  reason, including "they agree with each other now" — is forbidden. Two
  renderers can be wrong together; the formula is the ground truth.
- New head types are added as new fixtures in the same PR that registers the
  type; a type without a golden fixture does not ship.

## 7. Not covered by this gate (later batches)

Face-feature pixel parity beyond the contact-sheet region check, anchors
(`top/left/right/chin/neck/faceCentre`) numeric fixtures, non-default squash /
radius fixtures, hair and hats (only their anchor points live on the head in
this batch), and any torso/arm/leg parity. Each gets its own golden fixture
file following this same pattern: formula first, points computed, tolerance
0.5 rig units, no re-goldening.
