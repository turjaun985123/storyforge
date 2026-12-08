# HANDS Parity — How TS (Three.js) vs Rust (wgpu) Sameness Is Checked in CI

Status: `UNVERIFIED — CI pending`
Scope: HANDS batch only (`SPEC-HANDS.md`, Shared Contract v0.1, Batch 4).
Golden source: `tests/fixtures/hand-golden.json`
Pattern: mirrors `tests/PARITY-ARMS.md` exactly; read that file (and
`PARITY-TORSO.md` / `PARITY-HEAD.md`) for the reasoning — this file states
the hands-specific contract, including the centre/tip anchor gate and the
mitten merge pin, which have no arms equivalent.

## 1. The law being enforced

There is ONE shared hand model (`HandSpec`) and two renderers of the same
data: the TypeScript side (Three.js preview backend) and the Rust side
(wgpu final backend). Parity contract, from the spec:

> `sampleHandOutline(spec, segments=48)` is THE parity contract. TS and
> Rust must produce points agreeing **within 0.5 rig units** on the golden
> fixtures — and the hand's centre and tip must agree under the same
> tolerance, because the hand attaches at the wrist (the arm's
> `handAnchor`) and the whole batch's overlap law is stated in terms of
> the centre.

A hand is a closed shape in its own LOCAL space, like a head — but unlike
a head it is defined relative to an attach point it does not contain as
its centre: the origin is the wrist, the shape centre sits at
`(0, size·0.72)` along the forearm direction, and the shape deliberately
crosses the wrist line so the joint never gaps. A backend can therefore
be wrong in two independent ways — wrong outline, or a right outline
around a wrong centre (hand floating off the wrist, or sunk into the
forearm) — so this gate checks the outline and the centre/tip anchors
**separately** (§3). The mitten adds a third way to be wrong: the thumb
merge (§6).

## 2. Fixture format (`hand-golden.json`)

Top level:

| Field | Meaning |
|---|---|
| `fixtureVersion` | Format version (`0.1`). Bump on format change, not on value change. |
| `toleranceRigUnits` | `0.5`. The only tolerance the numeric and anchor gates may use. |
| `coordinateLaw` | Hand local space: origin = wrist attach point `(0,0)` (the arm's `handAnchor` lands here at attach), `+y` = along the forearm pointing OUTWARD (hand grows +y from the wrist; +y is DOWN on screen), `+x` = `perpLeft` of the forearm direction (ARMS pin: `perpLeft=(dy,−dx)`), rig units. Local geometry is pose-, side- and forearm-direction-independent before the attach transform. |
| `samplingLaw` | `sampleHandOutline(spec, 48)`: exactly **48 points**, point *i* at `θ_i = 2πi/48` around the centre C (θ=0 at +x, index 12 at +y = tip, index 24 at −x, index 36 at −y = top). Ellipse/circle types sampled parametrically; soft-square by the signed-power superellipse form; mitten radially (see `mittenLaw`). Closed implicitly, no duplicate closing point. |
| `centreLaw` | `C = (0, size·0.72)` exactly, every type, any squash. Squash scales radii around C; it never moves C. |
| `effectiveValuesLaw` | Input `size` is the final hand radius, consumed directly (ARMS ruling). Type differences are the intrinsic factors (and kid-round's size) — never a second multiplier inside a sampler. |
| `squashLaw` | Fixtures all use squash 1.0/1.0. Non-default squash multiplies type radii: `rx = size·factorX·squashX`, `ry = size·factorY·squashY`. Mitten thumb geometry is in size units, unsquashed in these fixtures. |
| `mittenLaw` | The max-radius-per-angle merge, pinned — see §6. |
| `defaultsLaw` | Base defaults size 13, squashX/Y 1.0, outlineWidth 5; fill `#4472C4`, outline `#111111` (matching ARMS/TORSO fixtures). kid-round exception: registry default **size 10**. |
| `typeLaw` | round: circle 1.0/1.0 · oval: ellipse 0.88/1.12 · mitten: ellipse 0.95/1.05 + thumb · soft-square: superellipse n=3.2 · kid-round: circle, size 10 · long: ellipse 0.80/1.30. |

Per fixture (`fixtures[]`, **6 entries**: one per hand type at its default
spec — hands have no poses in local space, so unlike ARMS there is one
fixture per type, not per type×pose):

- `type` — the hand type id.
- `formula` — `kind`, `params` (size, factors, radii, and for mitten the
  thumb centre/radius) and the full `equation` the expected points were
  computed from, with this fixture's numbers substituted. **Expected
  points were computed from these formulas, never captured from a
  renderer.**
- `input` — a complete `HandSpec` for the type at default (fill/outline/
  outlineWidth are paint, they do not affect points). Anchors are
  computed, not authored, so they are not in the input.
- `expected.centre` — `(0, size·0.72)`: `(0, 9.36)` at size 13,
  `(0, 7.2)` for kid-round. The first thing to read in a failure diff
  (see §5).
- `expected.anchors` — `wrist (0,0)`, `centre`, `tip` (= outline
  point 12, the +y extreme: the fingertip end), `top` (= point 36, the
  −y extreme, back toward the wrist). Checked by the anchor gate (§3).
- `expected.keyOutlineIndices` — `right` 0, `tip` 12, `left` 24,
  `top` 36.
- `expected.labelledPoints` — points at 0°/45°/90°/135°/180°/225°/270°/
  315° (indices 0/6/12/18/24/30/36/42). The diagonals are where a wrong
  curve family (or a mitten merge error) shows first.
- `expected.first8` — outline points 0..7.
- `expected.last` — outline point 47 (θ=354.375°). Guards against an
  implementation returning 47 points, or appending a duplicate closing
  point (49).
- `expected.points48` — the full 48-point outline. This is what the
  numeric gate compares.
- `expected.sampledBoundingBox` — min/max over `points48`; a cheap sanity
  check before the full comparison: every type's box must have
  `minY < 0` (the shape crosses the wrist line — the overlap law) and,
  mitten excepted, `minX = −maxX` (symmetry about the y axis; mitten's
  box is asymmetric on +x by design, maxX ≈ 15.549 at size 13).

## 3. Numeric gate + centre/tip anchor gate (blocking, runs on every PR)

Harness contract (integrator wires the two dumpers; names follow the
HEAD/TORSO/ARMS pattern: `scripts/dump_outlines.mjs`,
`rust/bin/dump_outlines.rs`, `scripts/compare_outlines.py` — the hand
dumpers additionally emit centre and tip):

1. **TS dumper** — runs `sampleHandOutline(input, 48)` from the TS
   geometry module for each fixture input, writes
   `{type, centre, tip, points:[{x,y}×48]}` JSON, where `centre`/`tip`
   are whatever the module itself reports/uses (not re-derived by the
   harness — a backend may not pass by having the harness compute its
   anchors for it).
2. **Rust dumper** — runs the mirrored Rust `sample_hand_outline(input,
   48)`, writes the same JSON shape.
3. **Comparator — outline** — for each fixture, for each backend, for
   each point index:
   - point count must be exactly **48** (a count mismatch is an automatic
     fail, before any distance is measured — 47 means a point was
     dropped, 49 means a closing duplicate was appended);
   - no coordinate may be `NaN`/`Infinity`;
   - Euclidean distance between produced and expected point must be
     **≤ 0.5 rig units**.
4. The job also compares **TS directly against Rust** (same rule,
   ≤ 0.5) — passing against golden but drifting from each other in
   opposite directions is still a fail.
5. **Anchor gate (same job, also blocking):** each backend's reported
   centre and tip are compared against `expected.anchors`, same ≤ 0.5
   rule. Anchor parity is checked separately from outline parity because
   the attach step and the overlap law are stated in terms of the
   centre: an outline could in principle be internally correct around a
   centre at `(0, size)` or `(0,0)` and only the wrist joint would know.
   Cross-checks included, per backend, same tolerance:
   - its outline point 12 (tip) must equal its reported `tip`, and its
     point 12 must have `x = 0` and the maximum y of its outline (the
     tip is the +y extreme — a tip at point 36 means the hand grows
     *into* the forearm);
   - its reported centre must satisfy
     `centre = ((points[12].x + points[36].x)/2, (points[12].y + points[36].y)/2)`
     — the tip/top midpoint. (Point 0/24 midpoint is **not** used: for
     mitten, point 0 lies on the thumb bulge, not on the base ellipse.)
   - **Overlap check:** its point 36 must have `y < 0` and its
     point 12 `y > 0`, and the wrist `(0,0)` must lie strictly inside
     its outline polygon (ray-casting). A hand whose top does not cross
     the wrist line will gap at the joint when the forearm rotates —
     that is a fail here, not a visual nit.
6. The comparator prints, per fixture: max outline distance, worst point
   index and its region (right/tip/left/top quadrant), and the
   centre/tip distances. This report is a required CI artifact;
   "failed" with no report is treated as a harness bug, not a pass.

Floating-point note: TS `number` and Rust `f64` are both IEEE-754
doubles and the formulas use only `sin`, `cos`, `sqrt`, powers and
multiplication, so a correct pair of implementations should agree to
~1e-9 (the mitten ray-circle solve included). The 0.5 tolerance is
headroom for a future fixed-point or `f32` GPU-side path — it is **not**
permission for a different formula, a different centre, or a different
mitten merge. A max distance between 0.01 and 0.5 should be
investigated, not celebrated.

## 4. Contact-sheet visual gate (blocking for release, advisory on PRs)

Numbers prove the outline and the anchors; they do not prove the paint —
and they do not prove the hand reads as *grown from the arm*, which is
the batch's charter point.

1. Each backend renders the 6 hand types into a contact sheet
   (3 columns × 2 rows, one cell per type, labels under each cell),
   wrist point at a fixed cell reference point, fixed scale
   (1 rig unit = 4 px), transparent background, PNG. Each cell also
   draws a forearm stub: a rectangle of the default arm wrist width
   (`thickness·0.62` half-width law from ARMS, default thickness 9)
   running from the wrist point in −y (back along the forearm) to the
   cell edge, with the hand outline on top — the sheet is the first
   place a wrist gap, a floating hand, or a hand sunk too deep into the
   forearm is visible. `wrist`, `centre` and `tip` are marked with 2-px
   crosses in each cell.
2. CI compares the two sheets:
   - per-cell pixel difference: ≥ 99.5% of pixels must match within
     8/255 per channel (allowance is for anti-aliasing edges only);
   - no cell may have a connected differing region larger than 25 px²
     outside a 1-px band around the outline stroke (catches a mitten
     thumb painted on the wrong side, a stub drawn over the hand
     instead of under it, an anchor cross in the wrong place).
3. Both sheets are uploaded as CI artifacts on every run, pass or fail,
   so a human can eyeball identity: all six types must read as simple
   stickman hands grown along the forearm — kid-round visibly smallest,
   long visibly longest, soft-square visibly squarer than round, the
   mitten's single thumb bump visible on the +x side and **no individual
   fingers anywhere** — and the two sheets must be indistinguishable at
   normal viewing size.
4. The sheet is a **comparison between backends**, never a golden image
   to re-capture: if both backends change look intentionally, that is a
   spec / design change and goes through review, not a fixture refresh.

## 5. What a failure means (read the centre first, then the mitten)

| Symptom in the diff | Likely cause |
|---|---|
| Centre at `(0,0)`, outline shifted −y by `0.72·size` everywhere | Centre law ignored — shape built around the wrist origin instead of `(0, size·0.72)`; the wrist then sits at the shape's edge and the joint gaps |
| Centre at `(0, size)` or `(0, size·0.5)` | Wrong centre fraction — 0.72 is pinned in the spec and in `centreLaw`; a different overlap fraction is a spec amendment, not a tuning choice |
| Outline right, reported centre wrong (or vice versa) | Centre computed in a different place from the sampler (e.g. dumper/harness re-derived it) — one source of truth must feed both, and the dumper must report the module's own centre |
| Tip at point 36, top at point 12; bbox `maxY` at the top point | +y read as UP / angle direction flipped — in local space +y is outward/down-screen and the tip is index 12 |
| Tip x ≠ 0, or tip not the max-y point | Outline sampled around a point other than C, or angles offset (θ starting at −90°/top instead of 0/+x) — every index then sits one quadrant off |
| Hand does not cross the wrist line (point 36 `y ≥ 0`), wrist outside the outline | Shape shrunk toward the tip or centre pushed too far +y — the overlap (~28% of size) is missing; the hand will visibly detach at the wrist in motion |
| Width/height swapped (round right, oval looks like a rotated oval, long looks wide) | factorX/factorY swapped, or squashX/squashY applied to the wrong radii |
| Size uniformly too big/small by the type's registry factor | Size multiplier applied twice (registry *and* sampler) or not at all — the input size is already the effective value |
| kid-round same size as round | Registry default size 10 dropped — kid-round differs from round *only* in size |
| soft-square identical to round, or corners pinched inward | Superellipse exponent wrong: the form is `sign(v)·|v|^(2/n)` with n=3.2 (exponent 0.625); using `2−2/n`, `n/2`, or a plain ellipse gives a different curve that shows at the 45° diagonals first |
| **Mitten = plain ellipse: maxX ≈ 12.35 instead of ≈ 15.549, points 44..47/0..4 too small** | **Thumb circle omitted, or thumb radius/offset wrong — the merge never engages. Check T=(+0.78·size, C.y−0.10·size), rt=0.42·size** |
| **Mitten bulge on −x (points ~18..28 fat, +x side plain)** | **Thumb centre x sign flipped, or thumb placed by the attach-side/perp mirror inside the sampler — local space always puts the thumb on +x; mirroring is the attach step's job** |
| **Mitten has a notch/dent where the thumb meets the base (points pull inward at ~indices 42..44 or 5..7)** | **Merge used thumb-wins-always (r = r_thumb wherever the ray hits) instead of max: at the bulge's edge angles the thumb's far intersection is *inside* the base ellipse and must lose. The rule is `r = max(r_base, r_thumb)`** |
| **Mitten bulge dented/flattened, worst near index 0** | **Near ray-circle intersection used (`−b − √disc`) instead of the far one (`−b + √disc`) — the near side of the thumb circle is inside the hand; the outline is its far side** |
| **Mitten point count ≠ 48, angles non-monotonic, or outline not star-shaped around C** | **Boolean-union / per-shape sampling: base ellipse and thumb circle sampled separately and concatenated, or the union traced in shape space. The pinned merge is per-angle around C: exactly one point per θ_i, on whichever shape is farthest from C in that direction** |
| **Mitten matches at 0° but not at the neighbouring diagonals** | **Thumb merged parametrically (base parametric point vs thumb parametric point compared by length) instead of radially — the merge compares radial distances from C in the *same* direction θ, per `mittenLaw`** |
| Point count 47 | A point dropped — commonly the last point, or a mitten implementation skipping angles where the thumb ray misses |
| Point count 49 | Duplicate closing point appended — the outline closes implicitly |
| Outline gate passes, anchor gate fails | Anchors computed from a different centre/size than the outline (e.g. anchors in arm/body space, outline in local space) — one source of truth must feed both |
| Numeric + anchor gates pass, contact sheet fails | Painter divergence, not geometry: stroke width, colour, stub drawn over the hand, finger-like detail crept in, or AA — fix the painter, do not touch the fixture |
| Both backends fail golden identically | The fixture/formula is in question: stop, raise it as a spec amendment. Never fix by re-goldening from renderer output |

**Merge rule:** a red numeric gate (outline or anchor) blocks merge,
full stop. A red contact sheet blocks release; on a PR it requires a
named human waiver recorded in the PR, with both sheets attached.

## 6. The mitten merge pin (read before implementing)

`SPEC-HANDS.md` defines the mitten as the base ellipse (0.95/1.05) plus a
thumb circle (radius `0.42·size`, centre `(+0.78·size, C.y−0.10·size)`)
"merged by taking, per sampled angle, the FARTHEST of the two shapes'
boundary points from the hand centre", and instructs: if that rule
proves ill-defined at some angles, use max-radius-per-angle around the
centre and say so.

**It does need the radial reading, and this fixture pins it.** A
parametric base-ellipse point and a parametric thumb-circle point at the
same θ are points in *different directions* from C, so "farthest of the
two" is not a well-defined outline point. The pinned rule — the one
every expected mitten point was computed with — is:

> For each θ_i: let `d = (cos θ_i, sin θ_i)`. `r_base` = radial distance
> from C to the base ellipse along d, `1/sqrt((d.x/rx)² + (d.y/ry)²)`.
> `r_thumb` = far intersection of the ray `C + r·d` with the thumb
> circle (`v = C−T`, `b = v·d`, `c = |v|²−rt²`, `disc = b²−c`;
> `r_thumb = −b + sqrt(disc)` when `disc ≥ 0` and the result is > 0,
> otherwise no thumb candidate). `r = max(r_base, r_thumb)`;
> point `= C + r·d`.

Consequences an implementation must reproduce: the outline is
star-shaped around C with exactly one point per θ_i; the thumb appears
only at angles roughly −30°..+35° (indices ~44..47 and 0..4, peaking
near index 47/0, maxX ≈ 15.549 at size 13); at 90° (tip) and 270°
(top) the thumb never engages, so mitten's tip and top equal the base
ellipse's. An implementation producing a boolean-union outline, a
two-shape concatenation, or a thumb on −x may look plausible in a
contact sheet but is a different formula and will fail this gate with
the signatures in §5. If the merge rule itself is ever judged wrong,
that is a **spec amendment**: amend `SPEC-HANDS.md`, recompute the
mitten fixture in the same PR, and update this section — never let the
two backends quietly pick different merges.

## 7. Changing the fixtures

- Fixtures change only when a hand formula changes, and a formula
  change is a **spec change**: amend `SPEC-HANDS.md` and the `formula` /
  law fields in the same PR, recompute the expected points and anchors
  from the new formula, and state in the PR which types and which
  outline regions moved and why.
- Re-generating expected points or anchors from either renderer's
  output — for any reason, including "they agree with each other now" —
  is forbidden. Two renderers can be wrong together; the formula is the
  ground truth.
- New hand types are added as new fixtures in the same PR that
  registers the type; a type without a golden fixture does not ship.
- New sizes/squash values are **additive**: a non-default fixture must
  state its size/squash in the fixture's `formula` field and must not
  change the default-fixture values.

## 8. Not covered by this gate (later batches)

The attach step itself (placing local space at the arm's `handAnchor`,
rotating +y onto `dirFore`, mirroring for `side='left'` — local-space
geometry is side-independent by law; the mirror and rotation are an
attach-batch concern, and the ARMS joint gate already pins the anchor
the hand lands on), fingers/thumb articulation (a later batch — this
batch's mitten has exactly one static thumb bump), non-default sizes
and squash beyond the defaults, hand-on-arm pixel parity beyond the
contact-sheet stub region, gloves/sleeves/clothing over the hand shape,
and any pose/animation timeline parity. Each follows the
HEAD/TORSO/ARMS pattern: formula first, points computed, tolerance 0.5
rig units, no re-goldening.
