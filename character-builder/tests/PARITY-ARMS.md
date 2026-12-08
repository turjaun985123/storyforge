# ARMS Parity — How TS (Three.js) vs Rust (wgpu) Sameness Is Checked in CI

Status: `UNVERIFIED — CI pending`
Scope: ARMS batch only (`SPEC-ARMS.md`, Shared Contract v0.1, Batch 3).
Golden source: `tests/fixtures/arm-golden.json`
Pattern: mirrors `tests/PARITY-TORSO.md` exactly; read that file (and
`PARITY-HEAD.md`) for the reasoning — this file states the arms-specific
contract, including the joint gate, which has no torso equivalent.

## 1. The law being enforced

There is ONE shared arm model (`ArmSpec`) and two renderers of the same
data: the TypeScript side (Three.js preview backend) and the Rust side
(wgpu final backend). Parity contract, from the spec:

> `sampleArmOutline(spec, segments=64)` is THE parity contract. TS and Rust
> must produce points agreeing **within 0.5 rig units** on the golden
> fixtures — and the FK joints (`ArmJoints`) must agree exactly under the
> same tolerance, because the hand batch attaches at `handAnchor`.

An arm is the first part whose shape is *posed*: the outline is grown along
two bones placed by forward kinematics. A backend can therefore be wrong in
two independent ways — wrong joints (FK) or wrong skin (taper/perp/caps) —
so this gate checks joints and outline **separately** (§3). If the backends
draw different arms, a story approved in preview ships with different poses
in the final render, and the future hand lands in different places.

## 2. Fixture format (`arm-golden.json`)

Top level:

| Field | Meaning |
|---|---|
| `fixtureVersion` | Format version (`0.1`). Bump on format change, not on value change. |
| `toleranceRigUnits` | `0.5`. The only tolerance the numeric and joint gates may use. |
| `coordinateLaw` | Arm local space: origin = shoulder `(0,0)`, `+x` outward (local space always uses +x outward; the attach step mirrors for `side='left'`), `+y` DOWN, rig units. Angles in degrees, `rad = deg · π/180`. All fixtures use `side='right'`; local geometry is side-independent before the attach mirror. |
| `fkLaw` | `dirUpper = (sin(shoulderAngle), cos(shoulderAngle))`; `elbow = shoulder + dirUpper·upperLength`. `dirFore = (sin(shoulderAngle+elbowBend), cos(shoulderAngle+elbowBend))`; `wrist = elbow + dirFore·foreLength`. `handAnchor = wrist + dirFore·6`. |
| `taperLaw` | `halfWidth(s) = thickness · taper(s)`, `s` = arc-length fraction over the whole path `Lt = upperLength+foreLength`; taper piecewise-linear in arc length: 1.0 at `s=0`, 0.88 at the elbow (`s = upperLength/Lt`), 0.62 at the wrist (`s=1`). The input `thickness` is already type-adjusted — the formula consumes it directly, no second multiplier. |
| `perpLeftPin` | **Pinned: `perpLeft = (dy, −dx)`** — see §6. This is a pin, not a derivation. |
| `samplingLaw` | `n = 32` path fractions `s_i = i/31`, mapped by arc length over the two bones (the bone a path point lies on also supplies its `perpLeft`). Points 0..31: left points shoulder→wrist. Point 32: wrist cap. Points 33..64: right points **reversed** (wrist→shoulder). Point 65: shoulder cap. **Total 66 points** (`segments + 2` caps), closed implicitly, no duplicate closing point. |
| `defaultsLaw` | Base defaults upperLength 78, foreLength 70, thickness 9, outlineWidth 5. Pose A: `shoulderAngle=0, elbowBend=0`. Pose B: `shoulderAngle=25, elbowBend=35` (forearm direction at 60°). |
| `typeLaw` | The per-type input values each fixture uses, with multipliers — including the `kid` exception: upper 54 / fore 46 are registry-pinned **absolute** values, overriding `78·0.68` / `70·0.65`. |

Per fixture (`fixtures[]`, **12 entries**: one per arm type × pose — all 6
types `slim`, `regular`, `long`, `muscular`, `kid`, `elder-thin`, each at
pose A and pose B):

- `type`, `pose` — which type, which pose (`'A'` | `'B'`).
- `formula` — the FK + taper + sampling equations the expected points were
  computed from, with this fixture's numbers substituted. **Expected points
  and joints were computed from these formulas, never captured from a
  renderer.**
- `input` — a complete `ArmSpec` for the type at the pose (fill `#4472C4`,
  outline `#111111`, outlineWidth 5, matching the torso fixtures). Joints
  are computed, not authored, so they are not in the input.
- `expected.joints` — `shoulder`, `elbow`, `wrist`, `handAnchor` from the
  canonical FK. The first thing to read in a failure diff (see §5). Pose A
  is fully pinned by FK: every joint lies on the +y axis at cumulative
  lengths (elbow `(0, upper)`, wrist `(0, upper+fore)`,
  handAnchor `(0, upper+fore+6)`) — any deviation in pose A is an FK bug,
  full stop.
- `expected.keyOutlineIndices` — which outline indices are structurally
  meaningful: `leftShoulder` 0, `leftWrist` 31, `wristCap` 32,
  `rightWrist` 33, `rightShoulder` 64, `shoulderCap` 65.
- `expected.first8` — outline points 0..7 (left side, shoulder → down the
  upper bone).
- `expected.last` — outline point 65 (= the shoulder cap). Guards against
  an implementation omitting the caps (64 points), appending a duplicate
  closing point (67), or walking the right side in the wrong direction.
- `expected.points66` — the full 66-point outline. This is what the numeric
  gate compares.
- `expected.sampledBoundingBox` — min/max over `points66`; a cheap sanity
  check that catches a swapped angle axis (pose A box must be symmetric in
  x, with `minY = −thickness`) before the full comparison runs.

## 3. Numeric gate (blocking, runs on every PR)

Harness contract (integrator wires the two dumpers; names follow the
HEAD/TORSO pattern: `scripts/dump_outlines.mjs`,
`rust/bin/dump_outlines.rs`, `scripts/compare_outlines.py` — the arm
dumpers additionally emit joints):

1. **TS dumper** — runs `sampleArmOutline(input, 64)` and
   `computeArmJoints(input)` from the TS geometry module for each fixture
   input, writes `{type, pose, joints, points:[{x,y}×66]}` JSON.
2. **Rust dumper** — runs the mirrored Rust `sample_arm_outline(input, 64)`
   and `compute_arm_joints(input)`, writes the same JSON shape.
3. **Comparator — outline** — for each fixture, for each backend, for each
   point index:
   - point count must be exactly **66** (a count mismatch is an automatic
     fail, before any distance is measured — 64 means the caps are missing,
     67 means a closing duplicate was appended);
   - no coordinate may be `NaN`/`Infinity`;
   - Euclidean distance between produced and expected point must be
     **≤ 0.5 rig units**.
4. The job also compares **TS directly against Rust** (same rule, ≤ 0.5) —
   passing against golden but drifting from each other in opposite
   directions is still a fail.
5. **Joint gate (same job, also blocking):** each backend's
   `computeArmJoints(input)` output is compared against `expected.joints`,
   all 4 joints (`shoulder`, `elbow`, `wrist`, `handAnchor`), same ≤ 0.5
   rule. Joint parity is checked separately from outline parity because the
   hand batch attaches at `handAnchor` and the arm attaches to the torso
   at `shoulder`: an arm could in principle skin correctly around wrong
   joints in pose A (everything is collinear) and only diverge at pose B.
   Cross-checks included, per backend, same tolerance:
   - its outline point 32 (wrist cap) must equal
     `joints.wrist + dirFore · (thickness · 0.62)`;
   - its outline point 65 (shoulder cap) must equal
     `joints.shoulder − dirUpper · thickness`;
   - the midpoint of its outline points 0 and 64 must equal
     `joints.shoulder`, and the midpoint of points 31 and 33 must equal
     `joints.wrist` (left/right points straddle the path point).
6. The comparator prints, per fixture: max outline distance, worst point
   index and its side/segment (left-upper, left-fore, cap, right-fore,
   right-upper), and per-joint distances. This report is a required CI
   artifact; "failed" with no report is treated as a harness bug, not a
   pass.

Floating-point note: TS `number` and Rust `f64` are both IEEE-754 doubles
and the formulas use only `sin`, `cos`, lerp and multiplication, so a
correct pair of implementations should agree to ~1e-9. The 0.5 tolerance
is headroom for a future fixed-point or `f32` GPU-side path — it is **not**
permission for a different formula, a different perp pin, or a different
taper knot. A max distance between 0.01 and 0.5 should be investigated,
not celebrated.

## 4. Contact-sheet visual gate (blocking for release, advisory on PRs)

Numbers prove the outline and the joints; they do not prove the paint.
Stroke width, join style at the elbow kink, cap rendering, anti-aliasing
and colour can all differ while `points66` and the joints match perfectly.

1. Each backend renders the 6 arm types × 2 poses into a contact sheet
   (3 columns × 4 rows: one row per type, pose A and pose B adjacent, plus
   a header row is *not* used — labels are drawn under each cell), shoulder
   joint at a fixed cell reference point, fixed scale
   (1 rig unit = 4 px), transparent background, PNG. Each cell also draws
   the default TORSO with the arm attached at the torso's shoulder anchor
   and marks `elbow`, `wrist` and `handAnchor` with 2-px crosses — the
   sheet is the first place a broken attach or a misplaced hand anchor is
   visible.
2. CI compares the two sheets:
   - per-cell pixel difference: ≥ 99.5% of pixels must match within 8/255
     per channel (allowance is for anti-aliasing edges only);
   - no cell may have a connected differing region larger than 25 px²
     outside a 1-px band around the outline stroke (catches a smoothed-over
     elbow kink, a cap drawn at the wrong end, a joint cross in the wrong
     place).
3. Both sheets are uploaded as CI artifacts on every run, pass or fail, so
   a human can eyeball identity: all six types must read as stickman arms —
   muscular visibly thicker than regular, elder-thin visibly thinnest, kid
   visibly shortest, pose B's forearm visibly bent forward from the upper
   arm — and the two sheets must be indistinguishable at normal viewing
   size.
4. The sheet is a **comparison between backends**, never a golden image to
   re-capture: if both backends change look intentionally, that is a spec /
   design change and goes through review, not a fixture refresh.

## 5. What a failure means (read the joints first)

| Symptom in the diff | Likely cause |
|---|---|
| Pose A joints not on the +y axis, or elbow at `(upper, 0)` | Angle measured from the +x axis instead of +y, or `sin`/`cos` swapped in `dirUpper` |
| Pose A right, pose B elbow right but wrist wrong | Forearm angle not `shoulderAngle + elbowBend` — bend used alone, bend subtracted, or bend applied to the upper bone too |
| Pose B wrist right, handAnchor off by a rotated 6 units | `handAnchor` extended along `dirUpper` instead of `dirFore`, or stub length not 6 |
| Joints pass, outline mirrored left↔right in both poses (indices 0..31 match golden's 64..33) | `perpLeft` read as `(−dy, dx)` — the other reading of the spec's phrase. The pin is `(dy, −dx)`; see §6 |
| Joints pass, pose A outline matches, pose B outline bulges on the wrong side of the forearm only | Perp computed from `dirUpper` for the whole path instead of per-bone — forearm points used the upper bone's perpendicular |
| Outline smooth through the elbow, golden has a kink | Perp or path interpolated across the elbow as one straight/curved segment instead of two bones with per-bone perp |
| Width uniformly too fat/thin by the type multiplier | Thickness multiplier applied twice (registry *and* formula) or not at all — the input thickness is already adjusted |
| Drift grows along the path; wrist end worst | Arc-length mapping wrong: `s` split per bone (32 points shared as 16+16 regardless of lengths) instead of over total `Lt`, or taper knots placed at `s = 0.5` instead of the elbow fraction `upperLength/Lt` |
| Shoulder and elbow widths right, wrist too wide | Wrist taper not 0.62, or wrist cap extended by `halfWidth(0)` instead of `halfWidth(wrist)` |
| Point count 64 or 65 | Caps omitted (wrist and/or shoulder cap missing) — the outline is `segments + 2`, not `segments` |
| Point count 67 | Duplicate closing point appended — the outline closes implicitly |
| `kid` too long by ~1 in each bone | Multipliers computed (`78·0.68`, `70·0.65`) instead of the registry-pinned absolute 54 / 46 from `typeLaw` |
| `muscular` right length, regular width | Thickness multiplier 1.45 dropped — muscular differs from regular *only* in thickness (and slightly in lengths) |
| Outline gate passes, joint gate fails | Joints computed from a different FK path than the outline (e.g. joints in body space, outline in local space) — one source of truth must feed both |
| Numeric + joint gates pass, contact sheet fails | Painter divergence, not geometry: stroke width/join, elbow-kink join style, colour, AA, or attach placement on the torso shoulder anchor — fix the painter, do not touch the fixture |
| Both backends fail golden identically | The fixture/formula is in question: stop, raise it as a spec amendment. Never fix by re-goldening from renderer output |

**Merge rule:** a red numeric gate (outline or joint) blocks merge, full
stop. A red contact sheet blocks release; on a PR it requires a named
human waiver recorded in the PR, with both sheets attached.

## 6. The perpLeft pin (read before implementing)

`SPEC-ARMS.md` defines `perpLeft` as "the perpendicular of the local bone
direction, rotated −90° in screen space" and gives the formula
`perpLeft = (dy, −dx)` for a direction `(dx, dy)` — while also noting the
phrase is worth documenting verbatim because in a +y-down screen space the
handedness of "rotated −90°" can be argued either way.

**The fixture pins the formula, not the phrase: `perpLeft = (dy, −dx)`.**
Concretely, at pose A (`dir = (0,1)`) `perpLeft = (1, 0)`, so the "left"
outline points (indices 0..31) lie on the **+x (outward) side** of the arm.
Every expected point in `arm-golden.json` was computed with this reading.

An implementation that uses `(−dy, dx)` will produce an outline that is a
perfect mirror of the golden one — correct joints, correct widths, wrong
side — and will fail the numeric gate with a characteristic signature
(golden index *i* matching produced index 65−*i* region). That failure
means "wrong pin", not "wrong arm": fix the implementation to the pin. If
the pin itself is ever judged wrong, that is a **spec amendment**: amend
`SPEC-ARMS.md`, recompute every fixture in the same PR, and update this
section — never let the two backends quietly pick different readings.

## 7. Changing the fixtures

- Fixtures change only when an arm formula changes, and a formula change
  is a **spec change**: amend `SPEC-ARMS.md` and the `formula` / law
  fields in the same PR, recompute the expected points and joints from
  the new formula, and state in the PR which joints and which outline
  regions moved and why.
- Re-generating expected points or joints from either renderer's output —
  for any reason, including "they agree with each other now" — is
  forbidden. Two renderers can be wrong together; the formula is the
  ground truth.
- New arm types are added as new fixtures (both poses) in the same PR
  that registers the type; a type without a golden fixture does not ship.
- New poses are **additive**: a pose C fixture must state its angles in
  the fixture's `formula` field and must not change pose A/B values.

## 8. Not covered by this gate (later batches)

Hands (they attach at `handAnchor` and get their own fixture file
following this same pattern), non-default single-angle fixtures beyond
poses A/B (e.g. raised-arm 90°/170°, negative shoulderAngle), the
attach-step mirror for `side='left'` in body space (local-space geometry
is side-independent by law; the mirror is an attach-batch concern),
sleeves/clothing over the arm shape, arm-on-torso pixel parity beyond the
contact-sheet region check, and any pose/animation timeline parity. Each
follows the HEAD/TORSO/ARMS pattern: formula first, points computed,
tolerance 0.5 rig units, no re-goldening.
