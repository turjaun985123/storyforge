# LEGS Parity — How TS (Three.js) vs Rust (wgpu) Sameness Is Checked in CI

Status: `UNVERIFIED — CI pending`
Scope: LEGS batch only (`SPEC-LEGS.md`, Shared Contract v0.1, Batch 5).
Golden source: `tests/fixtures/leg-golden.json`
Pattern: mirrors `tests/PARITY-ARMS.md` exactly; read that file (and
`PARITY-HEAD.md` / `PARITY-TORSO.md`) for the reasoning — this file states
the legs-specific contract, including the joint gate and the ground-line
law, which have no arm equivalent in this form.

## 1. The law being enforced

There is ONE shared leg model (`LegSpec`) and two renderers of the same
data: the TypeScript side (Three.js preview backend) and the Rust side
(wgpu final backend). Parity contract, from the spec:

> `sampleLegOutline(spec, segments=64)` is THE parity contract. TS and
> Rust must produce points agreeing **within 0.5 rig units** on the golden
> fixtures — and the FK joints (`LegJoints`) must agree exactly under the
> same tolerance, because the feet batch attaches at `footAnchor` and the
> whole character stands on the pose-A ankle (see §2, ground line).

A leg, like an arm, is *posed*: the outline is grown along two bones
placed by forward kinematics. A backend can therefore be wrong in two
independent ways — wrong joints (FK) or wrong skin (taper/perp/caps) — so
this gate checks joints and outline **separately** (§3). Legs add a third
failure class arms do not have: a leg can be locally correct and still
put the character at the wrong **standing height**, because the ground
line is derived from the pose-A ankle (§2). If the backends draw
different legs, a story approved in preview ships with different poses,
different foot placements, and a character floating or sunk in the final
render.

Characters are **footless by default** (standing user law): the outline
ends at the ankle cap. `footAnchor` is a stub joint only — it is gated
here because the feet batch will attach there, but no outline point is
derived from it.

## 2. Fixture format (`leg-golden.json`)

Top level:

| Field | Meaning |
|---|---|
| `fixtureVersion` | Format version (`0.1`). Bump on format change, not on value change. |
| `status` / `scope` | `UNVERIFIED — CI pending`; states that expected values were computed from the formulas, never captured from a renderer. |
| `toleranceRigUnits` | `0.5`. The only tolerance the numeric, joint, and ground-line gates may use. |
| `coordinateLaw` | Leg local space: origin = hip `(0,0)`, `+x` outward (local space always uses +x outward; the attach step mirrors for `side='left'`), `+y` DOWN, rig units. Angles in degrees, `rad = deg · π/180`. All fixtures use `side='right'`; local geometry is side-independent before the attach mirror. |
| `fkLaw` | `dirThigh = (sin(hipAngle), cos(hipAngle))`; `knee = hip + dirThigh·thighLength`. **Sign law:** `dirShin` is at angle `hipAngle − kneeBend` (bend *subtracts* — a positive bend swings the shin inward); `ankle = knee + dirShin·shinLength`. `footAnchor = ankle + dirShin·6`. |
| `taperLaw` | `halfWidth(s) = thickness · taper(s)`, `s` = arc-length fraction over the whole path `Lt = thighLength+shinLength`; taper piecewise-linear in arc length: 1.0 at `s=0`, 0.85 at the knee (`s = thighLength/Lt`), 0.60 at the ankle (`s=1`). The input `thickness` is already the type-adjusted **effective** value — the formula consumes it directly, no second multiplier (effective-values law). |
| `perpLeftPin` | **Pinned: `perpLeft = (dy, −dx)`** — see §6. A path point exactly at the knee uses `dirThigh`'s perp. |
| `samplingLaw` | `n = 32` path fractions `s_i = i/31`, mapped by arc length over the two bones (the bone a path point lies on also supplies its `perpLeft`). Points 0..31: left points hip→ankle. Point 32: ankle cap. Points 33..64: right points **reversed** (ankle→hip). Point 65: hip cap. **Total 66 points** (`segments + 2` caps), closed implicitly, no duplicate closing point. |
| `defaultsLaw` | Base defaults thighLength 85, shinLength 82, thickness 10, outlineWidth 5. Pose A: `hipAngle=8, kneeBend=0` (standing stance, both bones collinear at 8°). Pose B: `hipAngle=18, kneeBend=25` (stepping pose, shin direction at −7°). |
| `typeLaw` | The per-type **effective** input values each fixture uses, with the registry multipliers that produced them — including the `kid` exception: thigh 56 / shin 52 / thickness 8.5 are registry-pinned **absolute** values, not multipliers. |
| `groundLineLaw` | Standing height per type is defined by pose A only: `groundY = ankle.y` at pose A `= (thighLength + shinLength) · cos(8°)`, both bones being collinear at 8°. See the ground-line note below. |

Per fixture (`fixtures[]`, **12 entries**: one per leg type × pose — all 6
types `slim`, `regular`, `long`, `muscular`, `kid`, `elder-thin`, each at
pose A and pose B):

- `type`, `pose` — which type, which pose (`'A'` | `'B'`).
- `formula` — the FK + taper + sampling equations the expected points were
  computed from, with this fixture's numbers substituted (including the
  shin angle after the sign law, and the knee arc fraction). **Expected
  points and joints were computed from these formulas, never captured
  from a renderer.**
- `input` — a complete `LegSpec` for the type at the pose (fill `#4472C4`,
  outline `#111111`, outlineWidth 5, matching the arm/torso fixtures).
  Joints are computed, not authored, so they are not in the input.
- `expected.joints` — `hip`, `knee`, `ankle`, `footAnchor` from the
  canonical FK. The first thing to read in a failure diff (see §5).
  Pose A is fully pinned by FK: both bones are collinear at 8°, so
  `knee = thighLength · (sin 8°, cos 8°)`,
  `ankle = (thighLength + shinLength) · (sin 8°, cos 8°)`, and
  `footAnchor = ankle + 6 · (sin 8°, cos 8°)` — any deviation in pose A
  is an FK bug, full stop. Pose B separates the bones: the knee stays on
  the 18° thigh line while the ankle leaves it along the −7° shin line,
  so pose B is what catches a sign-law error (§5).
- `expected.keyOutlineIndices` — which outline indices are structurally
  meaningful: `leftHip` 0, `leftAnkle` 31, `ankleCap` 32,
  `rightAnkle` 33, `rightHip` 64, `hipCap` 65.
- `expected.first8` — outline points 0..7 (left side, hip → down the
  thigh bone).
- `expected.last` — outline point 65 (= the hip cap). Guards against an
  implementation omitting the caps (64 points), appending a duplicate
  closing point (67), or walking the right side in the wrong direction.
- `expected.points66` — the full 66-point outline. This is what the
  numeric gate compares.
- `expected.sampledBoundingBox` — min/max over `points66`; a cheap sanity
  check before the full comparison runs. Note it is **not** symmetric in
  x even at pose A (the whole leg leans 8° outward, and the hip cap pulls
  minX/minY to `−thickness·(sin 8°, cos 8°)`-ish extremes) — a symmetric
  pose-A box is itself a bug signature (angle ignored).

**Ground-line note (legs only).** The character's standing height is not
an authored number anywhere: it is *derived* from pose A. With both
bones collinear at `hipAngle = 8°`, the ankle sits at
`groundY = (thighLength + shinLength) · cos(8°)` in leg-local space, and
when the leg is attached at the torso's hip anchor, that `groundY` is
where the ground line goes. Consequences the gate enforces:

- Pose-A `ankle.y` is therefore a **load-bearing** number, not just
  another joint: it is compared in the joint gate (§3) and again,
  explicitly, as the ground-line value each backend derives.
- The outline's lowest point at pose A is *below* the ground line by
  design: the ankle cap extends `thickness · 0.60` along `dirShin` past
  the ankle, i.e. `groundY + thickness · 0.60 · cos(8°)` in y. The cap is
  skin, not stance — a backend that "stands" the character on the cap
  (or on `footAnchor`, 6 units further along the same line) sinks the
  character by exactly that amount, and the contact sheet (§4) is where
  it shows.
- Pose B's ankle is **never** a ground reference: the stepping leg is
  lifted/swung (shin at −7°), and its `ankle.y` is *smaller* than pose
  A's for every type despite the larger hip angle. Deriving standing
  height from pose B, or averaging the poses, is a bug.

## 3. Numeric gate (blocking, runs on every PR)

Harness contract (integrator wires the two dumpers; names follow the
HEAD/TORSO/ARMS pattern: `scripts/dump_outlines.mjs`,
`rust/bin/dump_outlines.rs`, `scripts/compare_outlines.py` — the leg
dumpers additionally emit joints):

1. **TS dumper** — runs `sampleLegOutline(input, 64)` and
   `computeLegJoints(input)` from the TS geometry module for each fixture
   input, writes `{type, pose, joints, points:[{x,y}×66]}` JSON.
2. **Rust dumper** — runs the mirrored Rust `sample_leg_outline(input, 64)`
   and `compute_leg_joints(input)`, writes the same JSON shape.
3. **Comparator — outline** — for each fixture, for each backend, for each
   point index:
   - point count must be exactly **66** (a count mismatch is an automatic
     fail, before any distance is measured — 64 means the caps are
     missing, 67 means a closing duplicate was appended);
   - no coordinate may be `NaN`/`Infinity`;
   - Euclidean distance between produced and expected point must be
     **≤ 0.5 rig units**.
4. The job also compares **TS directly against Rust** (same rule, ≤ 0.5) —
   passing against golden but drifting from each other in opposite
   directions is still a fail.
5. **Joint gate (same job, also blocking):** each backend's
   `computeLegJoints(input)` output is compared against `expected.joints`,
   all 4 joints (`hip`, `knee`, `ankle`, `footAnchor`), same ≤ 0.5 rule.
   Joint parity is checked separately from outline parity because the
   feet batch attaches at `footAnchor`, the leg attaches to the torso at
   `hip`, and the ground line derives from `ankle`: an implementation
   could in principle skin correctly around wrong joints in pose A
   (everything is collinear) and only diverge at pose B. Cross-checks
   included, per backend, same tolerance:
   - its outline point 32 (ankle cap) must equal
     `joints.ankle + dirShin · (thickness · 0.60)`;
   - its outline point 65 (hip cap) must equal
     `joints.hip − dirThigh · thickness`;
   - the midpoint of its outline points 0 and 64 must equal
     `joints.hip`, and the midpoint of points 31 and 33 must equal
     `joints.ankle` (left/right points straddle the path point).
6. **Ground-line gate (same job, also blocking):** for each type, each
   backend's derived standing height — its pose-A `joints.ankle.y` —
   must equal the fixture's pose-A `ankle.y` within ≤ 0.5, and the two
   backends' derived values must agree with each other within ≤ 0.5.
   This is deliberately redundant with the joint gate: standing height is
   the number the assembly step consumes, so it is named and reported
   separately rather than buried as one joint among four.
7. The comparator prints, per fixture: max outline distance, worst point
   index and its side/segment (left-thigh, left-shin, cap, right-shin,
   right-thigh), per-joint distances, and (pose A) the ground-line value.
   This report is a required CI artifact; "failed" with no report is
   treated as a harness bug, not a pass.

Floating-point note: TS `number` and Rust `f64` are both IEEE-754 doubles
and the formulas use only `sin`, `cos`, lerp and multiplication, so a
correct pair of implementations should agree to ~1e-9. The 0.5 tolerance
is headroom for a future fixed-point or `f32` GPU-side path — it is
**not** permission for a different formula, a different perp pin, a
different taper knot, or the wrong sign in the shin angle. A max
distance between 0.01 and 0.5 should be investigated, not celebrated.

## 4. Contact-sheet visual gate (blocking for release, advisory on PRs)

Numbers prove the outline, the joints, and the ground line; they do not
prove the paint. Stroke width, join style at the knee kink, cap
rendering, anti-aliasing and colour can all differ while `points66` and
the joints match perfectly.

1. Each backend renders the 6 leg types × 2 poses into a contact sheet
   (3 columns × 4 rows: one row per type, pose A and pose B adjacent),
   hip joint at a fixed cell reference point, fixed scale
   (1 rig unit = 4 px), transparent background, PNG. Each cell also draws
   the default TORSO with the leg attached at the torso's hip anchor, a
   **ground line** drawn at the pose-A-derived `groundY` (pose-B cells
   draw the same line, from that type's pose A, so the lifted stepping
   ankle visibly clears it), and marks `knee`, `ankle` and `footAnchor`
   with 2-px crosses — the sheet is the first place a broken attach, a
   misplaced foot anchor, or a sunk/floating stance is visible.
2. The sheet additionally carries the programme's first **full-body
   assembly cell**: head + torso + arms + hands + both legs (left leg
   mirrored at the attach step) assembled on the default character, in
   pose A on both legs, standing on the derived ground line. This cell is
   the first end-to-end check that every part's anchors compose; a leg
   that passes its own cells but breaks the assembly (hip anchor
   mismatch, wrong standing height, mirror error) fails this gate.
3. CI compares the two sheets:
   - per-cell pixel difference: ≥ 99.5% of pixels must match within 8/255
     per channel (allowance is for anti-aliasing edges only);
   - no cell may have a connected differing region larger than 25 px²
     outside a 1-px band around the outline stroke (catches a
     smoothed-over knee kink, a cap drawn at the wrong end, a joint cross
     or ground line in the wrong place).
4. Both sheets are uploaded as CI artifacts on every run, pass or fail,
   so a human can eyeball identity: all six types must read as stickman
   legs — muscular visibly thicker than regular, elder-thin visibly
   thinnest, kid visibly shortest, long visibly longest — pose B's shin
   visibly swung inward from the thigh line (not bent forward like an
   arm), both ankles at pose A touching the same ground line, and the
   two sheets must be indistinguishable at normal viewing size.
5. The sheet is a **comparison between backends**, never a golden image
   to re-capture: if both backends change look intentionally, that is a
   spec / design change and goes through review, not a fixture refresh.

## 5. What a failure means (read the joints first)

| Symptom in the diff | Likely cause |
|---|---|
| Pose A knee/ankle not on the 8° line, or knee at `(thigh, 0)` | Angle measured from the +x axis instead of +y, or `sin`/`cos` swapped in `dirThigh` |
| Pose A right, pose B knee right but ankle wrong, swung *outward* instead of inward | **Sign law broken:** shin angle computed as `hipAngle + kneeBend` (43°) instead of `hipAngle − kneeBend` (−7°) — the arm's bend convention copied over; legs subtract |
| Pose B ankle right, footAnchor off by a rotated 6 units | `footAnchor` extended along `dirThigh` instead of `dirShin`, or stub length not 6 |
| Pose B ankle wrong by exactly the bend applied twice / not at all | Bend applied to the thigh too, or shin angle taken as `−kneeBend` alone (hip angle dropped) |
| Joints pass, outline mirrored left↔right in both poses (indices 0..31 match golden's 64..33) | `perpLeft` read as `(−dy, dx)` — the other reading of the spec's phrase. The pin is `(dy, −dx)`; see §6 |
| Joints pass, pose A outline matches, pose B outline bulges on the wrong side of the shin only | Perp computed from `dirThigh` for the whole path instead of per-bone — shin points used the thigh's perpendicular (the knee point alone uses `dirThigh`) |
| Outline smooth through the knee, golden has a kink | Perp or path interpolated across the knee as one straight/curved segment instead of two bones with per-bone perp |
| Width uniformly too fat/thin by the type multiplier | Thickness multiplier applied twice (registry *and* formula) or not at all — the input thickness is already the effective value |
| Drift grows along the path; ankle end worst | Arc-length mapping wrong: `s` split per bone (32 points shared as 16+16 regardless of lengths) instead of over total `Lt`, or taper knots placed at `s = 0.5` instead of the knee fraction `thighLength/Lt` |
| Hip and knee widths right, ankle too wide | Ankle taper not 0.60, or ankle cap extended by `halfWidth(0)` instead of `halfWidth(ankle)` |
| Character stands sunk/floating by ~`thickness·0.60` or ~6 units in the sheet, all numeric gates green | Ground line derived from the ankle cap's lowest point or from `footAnchor` instead of pose-A `ankle.y` — see §2 ground-line note; fix the assembly step, not the fixture |
| Standing height differs per backend but each passes its joint gate at ~0.5 | Ground-line gate (§3.6) exists for exactly this: the derived heights are compared directly, not only via the joints |
| Point count 64 or 65 | Caps omitted (ankle and/or hip cap missing) — the outline is `segments + 2`, not `segments` |
| Point count 67 | Duplicate closing point appended — the outline closes implicitly |
| `kid` too long | Multipliers computed from the defaults instead of the registry-pinned absolute 56 / 52 / 8.5 from `typeLaw` |
| `long` shin too short relative to thigh | Shin multiplier 1.18 dropped or thigh's 1.16 applied to both bones — long's two bones scale by *different* factors |
| `muscular` right length, regular width | Thickness multiplier 1.42 dropped — muscular differs from regular mainly in thickness (and slightly in lengths) |
| Outline gate passes, joint gate fails | Joints computed from a different FK path than the outline (e.g. joints in body space, outline in local space) — one source of truth must feed both |
| Numeric + joint + ground-line gates pass, contact sheet fails | Painter divergence, not geometry: stroke width/join, knee-kink join style, colour, AA, ground-line/attach placement on the torso hip anchor, or the assembly cell's mirror — fix the painter/attach, do not touch the fixture |
| Both backends fail golden identically | The fixture/formula is in question: stop, raise it as a spec amendment. Never fix by re-goldening from renderer output |

**Merge rule:** a red numeric gate (outline, joint, or ground-line)
blocks merge, full stop. A red contact sheet blocks release; on a PR it
requires a named human waiver recorded in the PR, with both sheets
attached.

## 6. The perpLeft pin (read before implementing)

`SPEC-LEGS.md` inherits the ARMS pin verbatim: `perpLeft = (dy, −dx)` for
a direction `(dx, dy)`, "rotated −90° in screen space" — a phrase whose
handedness can be argued either way in a +y-down space, which is exactly
why the fixture pins the formula, not the phrase.

**The fixture pins the formula: `perpLeft = (dy, −dx)`.** Concretely, for
a straight-down bone (`dir = (0,1)`) `perpLeft = (1, 0)`, so the "left"
outline points (indices 0..31) lie on the **+x (outward) side** of the
leg — the same side as the arms fixtures, so a character's arm and leg
outlines are built with one consistent convention.

An implementation that uses `(−dy, dx)` will produce an outline that is a
perfect mirror of the golden one — correct joints, correct widths, wrong
side — and will fail the numeric gate with a characteristic signature
(golden index *i* matching produced index 65−*i* region). That failure
means "wrong pin", not "wrong leg": fix the implementation to the pin.
If the pin itself is ever judged wrong, that is a **spec amendment**:
amend `SPEC-LEGS.md` (and `SPEC-ARMS.md`, which shares the pin),
recompute every fixture in the same PR, and update this section — never
let the two backends, or the two posed parts, quietly pick different
readings.

One leg-specific addition: a path point lying exactly at the knee uses
`dirThigh`'s perp (spec law). With the fixture sampling (`s_i = i/31`
over `Lt`) no sample lands exactly on the knee for any of the 6 types, so
this rule is currently unexercised by the fixtures — it is stated here so
a future sampling change does not silently fork the backends on it.

## 7. Changing the fixtures

- Fixtures change only when a leg formula changes, and a formula change
  is a **spec change**: amend `SPEC-LEGS.md` and the `formula` / law
  fields in the same PR, recompute the expected points and joints from
  the new formula, and state in the PR which joints and which outline
  regions moved and why.
- Re-generating expected points or joints from either renderer's output —
  for any reason, including "they agree with each other now" — is
  forbidden. Two renderers can be wrong together; the formula is the
  ground truth.
- New leg types are added as new fixtures (both poses) in the same PR
  that registers the type; a type without a golden fixture does not ship.
- New poses are **additive**: a pose C fixture must state its angles in
  the fixture's `formula` field and must not change pose A/B values.
  Pose A in particular is load-bearing beyond this file: its ankle
  defines the ground line (§2), so changing pose A is a character-wide
  standing-height change and must be reviewed as one.

## 8. Not covered by this gate (later batches)

Feet/shoes (they attach at `footAnchor` and get their own fixture file
following this same pattern; until then the character is footless and
stands on the ankle), non-default fixtures beyond poses A/B (e.g.
walking mid-stride pairs, kneeling, negative `hipAngle`, `kneeBend`
beyond 25°), the attach-step mirror for `side='left'` in body space
(local-space geometry is side-independent by law; the mirror is exercised
only in the contact sheet's assembly cell, §4.2, and gets its own gate in
the assembly batch), trousers/clothing over the leg shape, leg-on-torso
pixel parity beyond the contact-sheet region check, ground contact under
animation (foot planting / IK — legs here are FK only), and any
pose/animation timeline parity. Each follows the HEAD/TORSO/ARMS/HANDS
pattern: formula first, points computed, tolerance 0.5 rig units, no
re-goldening.
