# FEET Parity — How TS (Three.js) vs Rust (wgpu) Sameness Is Checked in CI

Status: `UNVERIFIED — CI pending`
Scope: FEET batch only (`SPEC-FEET.md`, Shared Contract v0.1, Batch 6).
Golden source: `tests/fixtures/foot-golden.json`
Pattern: mirrors `tests/PARITY-LEGS.md` exactly; read that file (and
`PARITY-HEAD.md` / `PARITY-TORSO.md` / `PARITY-ARMS.md` /
`PARITY-HANDS.md`) for the reasoning — this file states the feet-specific
contract, including the **sole-flatness gate** and the **ground-contact
cross-check against leg pose A**, which have no equivalent in earlier
batches.

## 1. The law being enforced

There is ONE shared foot model (`FootSpec`) and two renderers of the
same data: the TypeScript side (Three.js preview backend) and the Rust
side (wgpu final backend). Parity contract, from the spec:

> The foot outline is a superellipse blob **clamped at the sole**,
> sampled to exactly 48 points. TS and Rust must produce points
> agreeing **within 0.5 rig units** on the golden fixtures.

Feet are **optional** — characters are footless by default (standing
user law), and the LEGS gate already pins the footless standing height
(pose-A ankle). A foot changes where the character actually touches the
ground: contact moves from the ankle to the **sole line**. A foot can
therefore be locally correct in shape and still break the character in
two feet-specific ways — a sole that is not perfectly flat (the
character rocks on a rounded shoe) or a sole that lands at the wrong
height once attached (the character floats or sinks by exactly the
attach error). That is why this gate has three parts: the numeric
outline gate (§3), the sole-flatness gate (§4), and the ground-contact
cross-check with leg pose A (§5). If the backends draw different feet, a
story approved in preview ships with different ground contact in the
final render.

Feet have no joints and no pose of their own: a foot is a static local
silhouette attached at the leg's `footAnchor`. All fixtures are LOCAL
space, pre-mirror; the attach mirror for the left foot is exercised
only in the ground-contact cross-check (§5) and the contact sheet (§6).

## 2. Fixture format (`foot-golden.json`)

Top level:

| Field | Meaning |
|---|---|
| `fixtureVersion` | Format version (`0.1`). Bump on format change, not on value change. |
| `status` / `scope` | `UNVERIFIED — CI pending`; states that expected values were computed from the formulas, never captured from a renderer. |
| `toleranceRigUnits` | `0.5`. The only tolerance the numeric and ground-contact gates may use. The sole-flatness gate (§4) is stricter: it uses **exact equality**, not this tolerance. |
| `coordinateLaw` | Foot local space: origin = ankle attach point (the leg's `footAnchor` lands here), `+x` = forward (toe direction; the attach step mirrors for the left foot so toes point outward-forward), `+y` DOWN, rig units. Local geometry is side-independent before the attach mirror. |
| `soleLaw` | `ankleDrop = 4` (the ankle point sits 4 rig units above the sole line inside the shoe); `soleY = height − 4` in local space. Every sampled point with `p.y > soleY` is clamped to `p.y = soleY`. Fixtures pin local geometry only; the body-space ground line is derived from `soleY` by the attach step (§5). |
| `outlineLaw` | Centre `C = (0.16·length, soleY − height/2 + 4)`; radii `rx = 0.60·length`, `ry = height · typeRyFactor`; `θ = 2πi/48`, `p = C + (rx·sign(cosθ)·\|cosθ\|^(2/n), ry·sign(sinθ)·\|sinθ\|^(2/n))`, then the sole clamp. Exactly 48 points, closed implicitly. Point 0 = toe (θ=0°), 12 = sole mid (θ=90°), 24 = heel (θ=180°), 36 = top (θ=270°). |
| `defaultsLaw` | Base defaults length 27, height 12, fill `#4472C4`, outline `#111111`, outlineWidth 5 (matching the leg fixtures). Registry exceptions are **effective** values baked in at registry creation: boot height 26 (shaft included), kid-shoe length 19. The sampler consumes `input.length` / `input.height` directly — no second multiplier (effective-values law). |
| `typeLaw` | Per-type `(n, ryFactor)`: round-toe (2.4, 0.52); shoe (3.0, 0.55); sneaker (2.8, 0.62); boot (2.6, 1.05, height 26); kid-shoe (2.6, 0.55, length 19); sandal (3.4, 0.34). |

Per fixture (`fixtures[]`, **6 entries**: one per foot type at its
registry default spec — feet have no poses, so unlike legs/arms there
is one fixture per type, not per type × pose):

- `type` — the foot type id.
- `formula` — the outline equations the expected points were computed
  from, with this fixture's numbers substituted (centre, radii,
  exponent, `soleY`, and the clamped index list). **Expected points were
  computed from this formula, never captured from a renderer.**
- `params` — `n`, `ryFactor`, `ankleDrop` (4), `segments` (48) for this
  type.
- `input` — a complete `FootSpec` at the registry default for the type
  (see `defaultsLaw` / `typeLaw`).
- `expected.soleY` — `height − 4` for this type: 8 for every height-12
  type, 22 for boot (height 26). The single most load-bearing number in
  the fixture: the sole-flatness gate (§4) and the ground-contact
  cross-check (§5) both consume it.
- `expected.centre` — the blob centre `C`, and `expected.radii`
  (`rx`, `ry`). Read these first in a failure diff: a wrong centre or
  radius shifts every point; a wrong exponent or clamp does not.
- `expected.keyPoints` — structurally meaningful sampled points:
  `toe` (index 0, `(Cx + rx, Cy)`), `heel` (index 24,
  `(Cx − rx, Cy)`), `top` (index 36, `(Cx, Cy − ry)` — for boot this is
  the top of the shaft, well above the ankle origin), and
  `soleFront` / `soleMid` / `soleBack` (indices 6 / 12 / 18, all
  clamped, all with `y = soleY` exactly).
- `expected.clampedIndices` — the indices the sole clamp touched, and
  `expected.solePointCount` (their count): 21 for round-toe, shoe,
  sneaker, boot and kid-shoe; 19 for sandal (its thinner blob,
  `ryFactor 0.34`, crosses `soleY` later and re-emerges sooner — a
  sandal fixture with 21 clamped points is itself a bug signature).
  The clamped set is symmetric around index 12 in every fixture.
- `expected.first8` — outline points 0..7 (toe → over the top → down
  the front of the sole region; indices 2..7 are already clamped in
  most types).
- `expected.last` — outline point 47. Guards against an implementation
  appending a duplicate closing point (49 points) or dropping the final
  top-back segment point (47).
- `expected.points48` — the full 48-point outline, post-clamp. This is
  what the numeric gate compares.
- `expected.sampledBoundingBox` — min/max over `points48`; a cheap
  sanity check before the full comparison runs. Note `maxY` must equal
  `soleY` **exactly** in every fixture (the clamp guarantees it), and
  `minX` / `maxX` are `Cx ∓ rx` (heel / toe extremes, at `Cy` height,
  not at the sole).

## 3. Numeric gate (blocking, runs on every PR)

Harness contract (integrator wires the two dumpers; names follow the
HEAD/TORSO/ARMS/HANDS/LEGS pattern: `scripts/dump_outlines.mjs`,
`rust/bin/dump_outlines.rs`, `scripts/compare_outlines.py` — the foot
dumpers additionally emit `soleY` and the clamped index set):

1. **TS dumper** — runs `sampleFootOutline(input, 48)` from the TS
   geometry module for each fixture input, writes
   `{type, soleY, clampedIndices, points:[{x,y}×48]}` JSON.
2. **Rust dumper** — runs the mirrored Rust
   `sample_foot_outline(input, 48)`, writes the same JSON shape.
3. **Comparator — outline** — for each fixture, for each backend, for
   each point index:
   - point count must be exactly **48** (a count mismatch is an
     automatic fail, before any distance is measured — 49 means a
     closing duplicate was appended, 47 means a point was dropped);
   - no coordinate may be `NaN`/`Infinity`;
   - Euclidean distance between produced and expected point must be
     **≤ 0.5 rig units**.
4. The job also compares **TS directly against Rust** (same rule,
   ≤ 0.5) — passing against golden but drifting from each other in
   opposite directions is still a fail.
5. The comparator prints, per fixture: max outline distance, worst
   point index and its region (toe, top, heel, sole/clamped), the
   derived `soleY`, and the sole-flatness result (§4). This report is a
   required CI artifact; "failed" with no report is treated as a
   harness bug, not a pass.

Floating-point note: TS `number` and Rust `f64` are both IEEE-754
doubles and the formula uses only `powf`, multiplication and a clamp,
so a correct pair of implementations should agree to ~1e-9 on the
unclamped points. The 0.5 tolerance is headroom for a future
fixed-point or `f32` GPU-side path — it is **not** permission for a
different exponent, a different centre, or a different clamp. A max
distance between 0.01 and 0.5 should be investigated, not celebrated.

## 4. Sole-flatness gate (same job, also blocking — EXACT, no tolerance)

The sole is the one place this programme demands more than 0.5: a
character stands on it. The clamp assigns the constant `soleY`, so a
correct implementation reproduces it **bit-for-bit**, and any deviation
is a formula difference, not floating-point noise. Per fixture, per
backend, all of the following must hold:

1. **Clamped set equality:** the backend's clamped index set must equal
   `expected.clampedIndices` exactly — same indices, same count
   (`solePointCount`). One index more or less means the blob crosses
   `soleY` at a different angle: wrong `ry`, wrong centre, or wrong
   exponent, even if every point still passes §3 at ≤ 0.5.
2. **Shared sole height:** every clamped point's `y` must equal
   `expected.soleY` **exactly** (`==`, not ≤ 0.5). A clamped point at
   `soleY ± 0.2` passes the numeric gate and fails here — that is the
   gate working as designed (e.g. clamp applied to a rounded or
   pre-transform copy of the point).
3. **Nothing below the sole:** no unclamped point may have
   `y > soleY`, and the maximum `y` over all 48 points must equal
   `soleY` exactly. A rounded sole (clamp missing) fails here with
   `maxY = Cy + ry` — 14.24 for round-toe instead of 8 — before the
   numeric gate's per-point distances are even read.
4. **Sole run contiguity:** the clamped indices must form one
   contiguous run containing index 12 (the sole mid). A second,
   separate clamped run means the blob dips below `soleY` somewhere it
   should not (e.g. the boot shaft or the toe curving under).

This gate is deliberately redundant with §3 in the region where they
overlap: ground contact is the number the assembly step stands the
character on, so it is named and reported separately rather than buried
as a few points among 48.

## 5. Ground-contact cross-check with leg pose A (same job, also blocking)

Local parity does not prove the foot lands on the ground. This
cross-check consumes the LEGS gate's pinned joints — it does not
recompute leg FK, and it must not invent its own leg numbers:

1. **Reference joints:** leg pose A (`hipAngle 8°`, `kneeBend 0°`) from
   `tests/fixtures/leg-golden.json`, default `regular` leg:
   `ankle = (23.241908, 165.374767)`,
   `footAnchor = (24.076946, 171.316376)` (leg-local space). Pose A
   only: pose B is a stepping leg, its ankle is lifted, and it is
   **never** a ground reference (same law as PARITY-LEGS §2).
2. **Attach:** each backend attaches each of the 6 foot types at that
   `footAnchor` using the attach law documented in the attach file
   (SPEC-FEET.md defers the exact body-space ground computation to it;
   the foot's local origin lands on `footAnchor`, local `soleY` from
   this fixture). The expected body-space sole line is computed from
   those same pinned joints plus the fixture's `soleY` via that attach
   law — it is computed, not hardcoded here, because the attach offset
   is owned by the attach file.
3. **Agreement:** each backend's derived body-space sole line must
   equal the computed expected line within **≤ 0.5**, and the two
   backends' derived lines must agree with each other within ≤ 0.5.
4. **Coplanarity:** with the same foot type attached to both legs (left
   attach-mirrored, right as-is), the two soles must lie on the **same**
   body-space line (difference ≤ 0.5, and identical local `soleY` by
   §4). A left/right sole height split means the mirror touched `y` —
   the mirror flips `x` only.
5. **Contact sanity:** the derived sole line must lie **below** the
   footless ground line (pose-A `ankle.y`): a character wearing feet
   stands on the sole, not on the ankle, and the sole is below the
   ankle by construction (`soleY > 0` in local space for every type).
   A derived line at or above `ankle.y` means the attach placed the
   foot origin at the ankle instead of `footAnchor`, or dropped the
   `ankleDrop` offset — fix the attach step, not the fixture.
6. The cross-check prints, per foot type: each backend's derived sole
   line, the expected line, and the left/right split. This is part of
   the required CI artifact from §3.5.

## 6. Contact-sheet visual gate (blocking for release, advisory on PRs)

Numbers prove the outline and the sole; they do not prove the paint.
Stroke width, the toe/heel silhouette read, the boot shaft, and
anti-aliasing can all differ while `points48` matches perfectly.

1. Each backend renders the 6 foot types into a contact sheet
   (3 columns × 2 rows, one cell per type), each foot attached to the
   default `regular` leg at pose A on the torso assembly, ankle attach
   point at a fixed cell reference point, fixed scale
   (1 rig unit = 4 px), transparent background, PNG. Each cell draws the
   **ground line** at the §5 derived sole line for that type, and marks
   the ankle origin and `soleY` with 2-px crosses — the sheet is the
   first place a floating/sunk stance, a backward toe, or a sole that
   only touches at one point is visible. One extra cell shows the
   default character **footless** (standing on the ankle, per the LEGS
   ground-line law) so the with-feet / without-feet ground shift is
   visible side by side.
2. CI compares the two sheets:
   - per-cell pixel difference: ≥ 99.5% of pixels must match within
     8/255 per channel (allowance is for anti-aliasing edges only);
   - no cell may have a connected differing region larger than 25 px²
     outside a 1-px band around the outline stroke (catches a rounded
     sole painted under a flat outline, a missing boot shaft, a ground
     line in the wrong place).
3. Both sheets are uploaded as CI artifacts on every run, pass or fail,
   so a human can eyeball identity: all six types must read as simple
   stickman feet/shoes on the ground line — sneaker visibly chunkier
   than shoe, boot's shaft visibly rising above the ankle, sandal
   visibly thinnest and flattest, kid-shoe visibly smallest, round-toe
   visibly the plainest blob — every sole resting **flat** along the
   ground line (full clamped run in contact, not a toe or heel point),
   toes pointing forward, and the two sheets must be indistinguishable
   at normal viewing size.
4. The sheet is a **comparison between backends**, never a golden image
   to re-capture: if both backends change look intentionally, that is a
   spec / design change and goes through review, not a fixture refresh.

## 7. What a failure means

| Symptom in the diff | Likely cause |
|---|---|
| Sole rounded; `maxY = Cy + ry` instead of `soleY`; §4.3 fails first | **Sole clamp missing** — the raw superellipse was emitted; the clamp is part of the outline law, not a render-time nicety |
| Sole flat but at `y = height`; character sinks exactly 4 units in the sheet | Clamp applied at `height` instead of `soleY = height − 4` — `ankleDrop` dropped |
| Sole flat but at `y = height + 4` or above the ankle | `ankleDrop` sign flipped: `soleY = height + 4` |
| All points shifted down/up by the same amount, shape right | Centre law wrong: `Cy` computed without the `+4` term, or as `height/2` from a different `soleY` — read `expected.centre` first |
| All points shifted sideways; toe/heel asymmetric wrong | Centre law wrong in x: `Cx = 0` or `0.5·length` instead of `0.16·length` — the blob is deliberately ankle-biased, most of its length is forward of the ankle |
| Toe too short / heel too long (or mirrored) | `+x` read as backward, or the attach mirror applied inside the local sampler — local space always points the toe at `+x`; mirroring is the attach step's job, for the left foot only |
| Points right at 0°/90°/180°/270°, wrong at the diagonals | Exponent dropped: plain ellipse (`\|cos\|^1`) instead of the superellipse `\|cos\|^(2/n)` — the axes never see the exponent, the diagonals always do |
| Two types identical, or sneaker no chunkier than shoe | `n` / `ryFactor` swapped or shared between types — each type's pair is in `params` / `typeLaw` |
| Boot same height as shoe; no shaft above the ankle | Boot height default 12 used instead of the registry-pinned 26 — the input is the effective value; there is no sampler-side boot special case to forget, only the registry value to honour |
| Boot shaft present but sole at 8 instead of 22 | Boot `soleY` computed from the base height 12 instead of the fixture's own `height` 26 — `soleY` derives from the input, always |
| Kid-shoe same size as shoe | Registry length 19 dropped; defaults (27) used — registry exceptions are effective values, see `defaultsLaw` |
| Sandal thick / chunky, clamped count 21 instead of 19 | Sandal `ryFactor 0.34` dropped (a thicker factor both fattens the blob and widens the clamped run — §2's count is the tell) |
| Numeric gate passes, sole-flatness gate fails on one backend | Clamp applied approximately on that side: clamping before a transform/rounding step, clamping to a computed (not constant) `soleY`, or an `f32` sole constant — §4 is exact on purpose |
| Clamped set differs by one index at either end of the run | Blob crosses `soleY` at a slightly different angle: `ry` or `Cy` off by a fraction the numeric gate tolerates — §4.1 exists for exactly this |
| Local gates pass, ground-contact cross-check fails | Attach step, not the foot: origin placed at the ankle instead of `footAnchor`, `soleY` not carried into body space, or the left mirror applied to `y` — fix the attach, do not touch the fixture |
| Left and right soles on different lines in the sheet | Mirror flipped `y` (or the mirrored foot used a different type/spec) — the mirror is `x`-only and both feet share one spec |
| Point count 49 | Duplicate closing point appended — the outline closes implicitly |
| Point count 47 or 46 | A point dropped — commonly the last point or a clamped point deduplicated as "same as previous" along the flat sole; clamped points are distinct points with distinct `x`, never deduplicate the sole run |
| Outline gate passes, contact sheet fails | Painter divergence, not geometry: stroke width/join, sole painted rounded under a flat outline, colour, AA, ground-line placement — fix the painter/attach, do not touch the fixture |
| Both backends fail golden identically | The fixture/formula is in question: stop, raise it as a spec amendment. Never fix by re-goldening from renderer output |

**Merge rule:** a red numeric gate, a red sole-flatness gate, or a red
ground-contact cross-check blocks merge, full stop. A red contact sheet
blocks release; on a PR it requires a named human waiver recorded in
the PR, with both sheets attached.

## 8. Changing the fixtures

- Fixtures change only when a foot formula changes, and a formula
  change is a **spec change**: amend `SPEC-FEET.md` and the `formula` /
  law fields in the same PR, recompute the expected points from the new
  formula, and state in the PR which types and which outline regions
  moved and why. A change to `ankleDrop`, the centre law, or any
  type's `n` / `ryFactor` moves the sole or the silhouette for every
  character wearing that type — review it as a ground-contact change,
  not a cosmetic one.
- Re-generating expected points from either renderer's output — for any
  reason, including "they agree with each other now" — is forbidden.
  Two renderers can be wrong together; the formula is the ground truth.
- New foot types are added as new fixtures in the same PR that
  registers the type; a type without a golden fixture does not ship.
- New registry defaults (a changed default length/height for a type)
  are fixture changes: the fixture's `input` and every expected point
  are recomputed in the same PR, with the reason stated.

## 9. Not covered by this gate (later batches)

Non-default fixtures (authored length/height overrides, e.g. a long
narrow shoe on a kid leg), the left-foot attach mirror in body space
beyond the §5 coplanarity check and the contact sheet (the mirror gets
its own full gate in the assembly batch), ground contact under
animation (foot planting, heel lift, toe-off — feet here are static
silhouettes, legs are FK only), socks / trousers over the foot shape,
left/right pairs sold as a combined preset, and any pose/animation
timeline parity. Each follows the HEAD/TORSO/ARMS/HANDS/LEGS pattern:
formula first, points computed, tolerance 0.5 rig units (exact where
the sole is concerned), no re-goldening.
