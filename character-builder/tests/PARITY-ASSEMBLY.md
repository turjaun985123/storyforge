# ASSEMBLY Parity — How TS (Three.js) vs Rust (wgpu) Sameness Is Checked in CI

Status: `UNVERIFIED — CI pending`
Scope: ASSEMBLY batch only (`SPEC-ASSEMBLY.md`, Shared Contract v0.1, Batch 7).
Golden source: `tests/fixtures/assembly-golden.json`
Pattern: mirrors `tests/PARITY-LEGS.md` (and HEAD/TORSO/ARMS/HANDS/FEET
before it); read those for the per-part reasoning — this file states the
assembly-specific contract: how the parts compose into ONE character, and
the gates that prove both backends compose them identically.

## 1. The law being enforced

Every part batch proved one part at a time: same spec in, same outline
out, in TS and in Rust. Assembly is the first layer where the parts
*interact* — anchors computed by one part feed the attach transforms of
three others, a mirror is applied (or forgotten) per side, and the
character's standing height is a derived number that no single part
owns. A backend can therefore pass every part gate and still build a
different character: shoulders on the seed anchors instead of the
computed ones, a left arm reaching the wrong way, a head floating a
neck-gap above the torso, a stance sunk by the ankle cap.

The parity contract, from the spec:

> `assembleCharacter(spec, pose = REST_POSE)` returns body-space
> outlines, body-space joints, a derived `groundY`, a derived `height`,
> a `bbox`, and a `drawOrder`. TS and Rust must agree **within 0.5 rig
> units** on all of it, on the golden fixtures — and the composition
> order is part of the contract (§2, assembly law), because two of the
> transforms do not commute with the mirror.

This is also the layer the story agent will author against. If preview
and final render assemble differently, every story approved in preview
ships with different characters.

## 2. Fixture format (`assembly-golden.json`)

Top level:

| Field | Meaning |
|---|---|
| `fixtureVersion` | Format version (`0.1`). Bump on format change, not on value change. |
| `status` / `scope` | `UNVERIFIED — CI pending`; states that expected values were computed from the part formulas and attach transforms, never captured from a renderer. |
| `toleranceRigUnits` | `0.5`. The only tolerance the numeric gates may use. |
| `coordinateLaw` | Body space = torso local space: origin = torso neck point `(0,0)`, `+x` right (screen), `+y` DOWN. Left/right in joint names are SCREEN sides. |
| `poseLaw` | `REST_POSE`: arms `(shoulderAngle 10, elbowBend 8)` both sides, legs `(hipAngle 8, kneeBend 0)` both sides, torso bend/lean 0. Pose application copies specs and overwrites pose fields; inputs are never mutated. Mirroring is the attach step's job, never the pose's — both sides carry the SAME pose values. |
| `assemblyLaw` | The canonical composition chain (below). |
| `groundLaw` | Footless fixtures: `groundY = max(ankleL.y, ankleR.y)` in body space. Ankle cap / `footAnchor` are never the ground (carried up from PARITY-LEGS). |
| `heightLaw` | `height = groundY − bbox.minY` over ALL part outlines. |
| `drawOrderLaw` | `drawOrder = [legLeft, legRight, footLeft?, footRight?, torso, armLeft, armRight, handLeft?, handRight?, head]`, absent parts omitted; compared exactly. |
| `presetLaw` | Fixture inputs are the preset `CharacterSpec`s exactly as built from the part registries — including the consequences: registry fills `#FFFFFF` (not the part fixtures' `#4472C4`), kid torso `widthTop 0.40` (not torso-golden's `0.42`), kid pinned absolutes. |

**The canonical composition chain** (order is load-bearing):

1. **Torso anchors** from `computeTorsoAnchors` on the posed torso spec
   — the formula anchors (the PARITY-TORSO keyPoints), *not* the
   registry's seeded approximations.
2. **Head** via `placeHeadOnTorso(head, torsoAnchors)`: the head's neck
   anchor lands on the torso neck, pushed down by the
   `0.12 * radius` overlap.
3. **Arms**: FK joints + outline in arm LOCAL space, then
   `placeArmOnTorso` (translate = `shoulderL`/`shoulderR`,
   `mirrorX = −1` left / `+1` right).
4. **Hands**: hand local → **arm local** via `placeHandOnArm` /
   placement (origin = the arm-LOCAL `handAnchor`; basis
   `perpLeft(dirFore)` / `dirFore` recovered from the arm-local
   joints), then the arm's attach transform into body space.
   Recomputing the hand basis from BODY-space joints is a *different*
   transform for the left hand — the mirror flips the handedness of
   `perpLeft` — and is the single most likely assembly bug (§5).
5. **Legs**: FK joints + outline in leg LOCAL space, then
   `placeLegOnTorso` (translate = `hipL`/`hipR`, `mirrorX` by side).
6. **Feet** (when present): at the body-space `footAnchor`, ground
   law per FEET ruling 2 — not exercised by these fixtures (both
   presets are footless; see §8).

Per fixture (`fixtures[]`, **2 entries**: the `regular-adult` and `kid`
presets, each at REST):

- `id` / `preset` / `pose` — which preset, which pose (`'REST'`).
- `formula` — the full composition chain with this fixture's numbers
  substituted. **Expected values were computed from these formulas,
  never captured from a renderer.**
- `input.character` — the complete preset `CharacterSpec` (registry
  defaults verbatim; computed fields — head anchors, torso anchors,
  arm/leg joints — are NOT authored and appear only as notes).
- `input.pose` — `REST_POSE`, verbatim.
- `expected.joints` — all 17 body-space joints: `neck`, `shoulderL/R`,
  `elbowL/R`, `wristL/R`, `handAnchorL/R`, `hipL/R`, `kneeL/R`,
  `ankleL/R`, `footAnchorL/R`, computed through the parts' own anchor
  functions and the attach chain.
- `expected.headCentre` — the head centre in body space (the
  `placeHeadOnTorso` translation); pins the head placement
  independently of the outline's first point.
- `expected.groundY` / `expected.height` — the derived stance numbers
  (ground law / height law above).
- `expected.bbox` — min/max over ALL part outlines. Note `bbox.maxY`
  is the ankle CAP point (adult 301.316376, kid 196.999319), which
  sits *below* `groundY` by design — the bbox is skin, the ground is
  stance; confusing them is a named failure (§5).
- `expected.outlinePointCounts` — exact point count per part outline
  (head 64, torso 64, arms 66, hands 48, legs 66). A count mismatch
  is an automatic fail before any distance is measured.
- `expected.firstPoints` — outline point 0 of every part, in body
  space. Point 0 is structurally pinned per part (head: rightmost
  point; torso: `shoulderL` corner; arm/leg: the `perpLeft` edge at
  the proximal joint; hand: rightmost point of the hand circle), so
  one point per part catches a wrong translate, a wrong mirror, or a
  wrong basis — cheaply, before the full-outline comparison exists.
- `expected.drawOrder` — the exact draw-order array (draw-order law).

**Symmetry note.** At REST both fixtures are mirror-symmetric in x
(same pose both sides, attach mirrors): every `…L` joint is the
x-negation of its `…R` twin, and `bbox.minX = −bbox.maxX`. A backend
whose output is *almost* symmetric — off by a shoulder width on one
side — has a one-sided bug (seed anchors, a dropped mirror, an
unmirrored hand), and the diff will show exactly which side.

**Cross-checks already pinned by earlier batches** (the fixture was
built to agree with them, and CI re-derives them): torso regular
keyPoints (shoulder ±27.3, hip ±20.995 — PARITY-TORSO), leg pose-A
local joints for regular and kid (PARITY-LEGS), hand local point 0
`(13, 9.36)` / `(10, 7.2)`, head local point 0 `(60, 0)`. Where a
preset input *differs* from a part fixture input (kid torso
`widthTop`), the preset law wins and the part fixture's keyPoints
must not be reused — see §5.

## 3. Numeric gate (blocking, runs on every PR)

Harness contract (integrator wires the two dumpers; names follow the
established pattern — `scripts/dump_assembly.mjs`,
`rust/bin/dump_assembly.rs`, `scripts/compare_assembly.py`):

1. **TS dumper** — for each fixture, builds the preset spec from the
   part registries, applies `input.pose` by copying, runs
   `assembleCharacter`, writes `{preset, joints, headCentre, groundY,
   height, bbox, outlinePointCounts, firstPoints, drawOrder}` JSON.
2. **Rust dumper** — the mirrored Rust assembly, same JSON shape.
3. **Comparator — joints** — for each fixture, for each backend, all
   17 joints + `headCentre`: Euclidean distance to expected
   **≤ 0.5 rig units**; no coordinate may be `NaN`/`Infinity`.
   Cross-checks included, per backend, same tolerance:
   - `shoulderL/R` must equal the torso anchors exactly as computed by
     `computeTorsoAnchors` (they are the same numbers — a shoulder
     that disagrees with the backend's own torso anchors means the
     arm was attached somewhere else);
   - `hipL/R` likewise against the torso anchors;
   - `handAnchorL/R` must equal `wristL/R + dirFore_body * 6` is NOT a
     valid check (the body-space forearm direction is the mirrored
     local one) — instead: the distance `|handAnchor − wrist|` must
     equal 6 and `|footAnchor − ankle|` must equal 6, per side.
4. **Comparator — derived numbers** — `groundY` and `height` within
   ≤ 0.5 of expected, per backend, AND the two backends' values must
   agree with each other within ≤ 0.5 (passing golden in opposite
   directions is still a fail). `bbox`: all four edges within ≤ 0.5,
   per backend and cross-backend.
5. **Comparator — outlines (shape)** — per part: point count must
   equal `expected.outlinePointCounts` EXACTLY (automatic fail,
   before distances), and outline point 0 must be within ≤ 0.5 of
   `expected.firstPoints`. (Full-outline comparison is the part
   batches' gates' job — every part outline here is a rigid
   transform of a part-local outline those gates already pin; point 0
   plus the joints pin the transform. A future full-body outline
   fixture may extend this to all points without changing the law.)
6. **Comparator — draw order** — the produced `drawOrder` array must
   equal `expected.drawOrder` EXACTLY, element by element (no
   tolerance, no set comparison). Draw order is paint semantics, not
   geometry: two backends with identical points and different order
   render different characters wherever parts overlap (neck seam,
   torso hem over the hips, hands over wrists).
7. The comparator prints, per fixture: per-joint distances (worst
   joint named), groundY/height/bbox diffs, per-part count and
   first-point results, and the draw-order verdict. This report is a
   required CI artifact; "failed" with no report is a harness bug,
   not a pass.

Floating-point note: as in every prior batch, TS `number` and Rust
`f64` are both IEEE-754 doubles and the assembly math is only
`sin`/`cos`, multiplication and addition composed from the part
formulas, so a correct pair of implementations should agree to
~1e-9. The 0.5 tolerance is headroom for a future fixed-point or
`f32` GPU-side path — it is **not** permission for seed anchors, a
different composition order, or a skipped overlap.

## 4. Serialize round-trip gate (blocking, runs on every PR)

Assembly is where a character becomes *data the agent authors* — a
`CharacterSpec` that does not survive serialization is a character
that changes between the story file and the render. This gate covers
**all 6 presets** (`regular-adult`, `kid`, `elder`, `broad-worker`,
`round-belly-dad`, `tall-slim`), not only the 2 numeric fixtures:

1. **Preset registry gate** — `listCharacterPresetIds()` (or the
   Rust equivalent) must return exactly the 6 spec'd ids, no more,
   no fewer; every preset must build without error from the part
   registries. Presets ship FOOTLESS except `broad-worker` (shoe
   feet) — a preset that gains or loses feet fails here.
2. **Round-trip** — for each preset: `spec2 = deserialize(serialize(spec))`
   (JSON, the story-file format) must deep-equal `spec` on every
   authored field. Computed fields (head anchors, torso anchors,
   arm/leg joints) are exempt *only* if the serializer omits them by
   design — and then the deserializer must recompute them to the
   same values, which step 3 checks.
3. **Rig stability** — `assembleCharacter(spec2, REST_POSE)` must
   produce a rig identical to `assembleCharacter(spec, REST_POSE)`:
   all joints, `groundY`, `height`, `bbox` within ≤ 0.5 (in practice
   ~1e-9 — serialization must not round, reorder, or drop a field),
   point counts and `drawOrder` exact. Run in BOTH backends.
4. **Pose is data too** — `REST_POSE` itself round-trips through the
   same serializer with exact equality (it is numbers all the way
   down; any drift here is a serializer bug, full stop).
5. **Mutation check** — assembling must not mutate the input spec or
   the pose: deep-compare both against a pristine copy after
   assembly, in both backends. A backend that writes posed angles
   back into the shared preset spec poisons every later assembly of
   that preset (the failure surfaces one character later, which is
   why it is gated here and not left to the story layer).

## 5. What a failure means (read the joints first)

| Symptom in the diff | Likely cause |
|---|---|
| Shoulders at ±27.3 but hips at ±22.1 (adult) — or any hip off by exactly the profile multiplier | **Seed anchors used:** the registry's `seedAnchors` approximation (no profile multiplier: `130*0.34/2 = 22.1`) instead of `computeTorsoAnchors` (`130*0.34*0.95/2 = 20.995`). Shoulders agree either way (top multiplier is 1.0), which is why the signature is hips-only |
| Kid shoulders at ±16.957 instead of ±16.15 | Torso-golden's kid keyPoints reused: that fixture's input authored `widthTop 0.42`; the kid PRESET is built from the registry, whose kid `widthTop` is **0.40**. Different input, different correct answer — fix the assembly input, never the fixture |
| Head centre at `(0, -60)` (adult/kid) instead of `(0, -52.8)` | **Neck overlap dropped:** head placed neck-on-neck with no `0.12 * radius` push into the torso — a visible neck gap opens under any later bend/lean |
| Head centre at `(0, -45.6)` | Overlap applied twice (once in attach, once in assembly), or the head's neck anchor taken as the chin of a *seeded* anchor set with the overlap added on top of an already-shifted value |
| Head outline right, `headCentre` wrong (or vice versa) | Outline and centre produced by two different placements — one source of truth (`placeHeadOnTorso`) must feed both |
| Left arm is a translate-only copy of the right (both reach screen-right), joints mirrored but outline not (or vice versa) | **Mirror dropped or applied to only one output:** `mirrorX = −1` for `side='left'` must transform joints AND outline through the same attach transform |
| Both arms reach outward correctly, but the LEFT HAND is rotated/flipped relative to its forearm while the right hand is correct | **Hand basis recomputed from body-space joints:** `perpLeft` re-derived after the mirror has flipped handedness. The canonical chain composes hand→arm-local FIRST (`placeHandOnArm` on arm-local joints), THEN the arm attach transform — fix the composition order, not the hand |
| Left hand correct, right hand flipped | Basis built from the arm-local joints of the wrong side, or `dirFore` recovered from `(wrist − handAnchor)` (sign flip) on one path |
| Elbow/wrist right, `handAnchor` off by a rotated 6 units on one side | Hand anchor taken from the OTHER side's joints, or the stub extended along `dirUpper` instead of `dirFore` in body space |
| `groundY` equals `bbox.maxY` (301.316376 / 196.999319) or `footAnchor.y` | **Ground derived from skin/stub:** the ankle cap (or the 6-unit foot stub) used as the stance line instead of `max(ankleL.y, ankleR.y)` — the character sinks by exactly that difference (PARITY-LEGS ground-line law) |
| `groundY` right, `height` wrong by ~60 | `height` measured from `y = 0` (the neck) instead of `groundY − bbox.minY` — the head above the neck is half the character |
| `bbox.minY` at −60 instead of −112.8 | Bbox computed over joints or over torso-space parts only — the head outline (translated to centre y −52.8, top at −112.8) was left out |
| `bbox` asymmetric at REST (minX ≠ −maxX) with all joints symmetric | One outline (usually a hand) transformed by a different path than its joints — outlines and joints must come out of the SAME attach transforms |
| Torso first point ≠ `shoulderL` joint | Torso outline not in body space as-is (body space IS torso local space — any extra transform here is a bug), or the outline was sampled from the unposed torso while anchors came from the posed one |
| Arm/leg first point on the wrong side of the bone (mirrored within the part) | The part-local outline was built with the other `perpLeft` reading — the part batches pin `perpLeft = (dy, −dx)`; assembly inherits the pin, it does not re-choose it |
| Point count for a part differs (64 vs 66, 48 vs 49…) | The part sampler was called with the wrong `segments`, or a closing duplicate was appended during the body-space mapping — counts are the part contracts (head/torso 64, arm/leg 66, hand 48) |
| **Draw order differs** — e.g. head before torso/arms, legs after torso, hands before arms | **Painter semantics fork:** identical geometry, different picture — the neck overlap seam shows (head under torso), the torso hem covers the hip caps wrongly (legs over torso), or the wrist seam shows (hands under arms). The canonical order is legs → feet → torso → arms → hands → head; fix the render list, never "fix" it by moving geometry |
| Draw order right in TS, right in Rust, but the SHEET still shows a seam | Z/fighting or stroke-order issue in one painter (e.g. head fill painted but its outline stroked in a separate earlier pass) — a painter bug, not an assembly bug; the numeric gate is the alibi |
| Round-trip gate: one field differs after serialize→deserialize | Serializer drops or renames a field (classic: `squashY` on the head, `side` on a leg, the face sub-object). The rig-stability step (§4.3) names the part whose rig moved |
| Round-trip gate: rig differs but the spec deep-equals | Computed fields were serialized stale (anchors/joints written into the JSON by an earlier assembly) and the deserializer trusted them over recomputation — computed fields are recomputed, never trusted |
| Second assembly of the same preset differs from the first | **Input mutation:** pose application wrote into the shared preset spec instead of a copy (§4.5). REST on a mutated 'regular' arm reads shoulderAngle 10 as the new default and compounds from there |
| Numeric gates pass, contact sheet fails | Painter divergence, not assembly: stroke widths, join style, colour, AA — or a draw-order bug visible only where parts overlap (§5 row above). Fix the painter/render list, do not touch the fixture |
| Both backends fail golden identically | The fixture/formula is in question: stop, raise it as a spec amendment. Never fix by re-goldening from renderer output |

**Merge rule:** a red numeric gate (§3) or a red round-trip gate (§4)
blocks merge, full stop. A red contact sheet blocks release; on a PR
it requires a named human waiver recorded in the PR, with both sheets
attached.

## 6. Contact-sheet visual gate (blocking for release, advisory on PRs)

Numbers prove the rig; they do not prove the paint — and assembly is
where paint order becomes visible.

1. Each backend renders all **6 presets** as full-body characters at
   REST into a contact sheet (one cell per preset, plus the 2 golden
   fixtures repeated as the first two cells if layout requires),
   fixed scale (1 rig unit = 2 px), transparent background, PNG.
   Each cell draws: the character assembled per the canonical
   `drawOrder`, a **ground line** at the derived `groundY`, and 2-px
   crosses at `neck`, both shoulders, both hips, both ankles.
2. CI compares the two sheets:
   - per-cell pixel difference: ≥ 99.5% of pixels must match within
     8/255 per channel (allowance is for anti-aliasing edges only);
   - no cell may have a connected differing region larger than 25 px²
     outside a 1-px band around the outline strokes (catches a head
     painted under the torso, a leg over the hem, a hand under the
     wrist — the draw-order failure class, which the numeric gate
     catches as data and this gate catches as paint).
3. Both sheets are uploaded as CI artifacts on every run, pass or
   fail, so a human can eyeball identity: all six presets must read
   as distinct, recognisable stickmen — kid visibly shortest with the
   same-size head (child proportions), elder stooped-thin, worker
   broad with the programme's only shoes, dad's belly over regular
   limbs, tall-slim visibly tallest — both ankles of every character
   touching the ground line, no neck gaps, no floating hands, and the
   two sheets indistinguishable at normal viewing size.
4. The sheet is a **comparison between backends**, never a golden
   image to re-capture: an intentional look change is a spec/design
   change and goes through review, not a fixture refresh.

## 7. Changing the fixtures

- Fixtures change only when an assembly formula changes, and a
  formula change is a **spec change**: amend `SPEC-ASSEMBLY.md` (or
  the owning part spec, if the change is really there) and the
  `formula` / law fields in the same PR, recompute the expected
  values from the new formula, and state in the PR which joints and
  which derived numbers moved and why.
- Re-generating expected values from either renderer's output — for
  any reason, including "they agree with each other now" — is
  forbidden. Two renderers can be wrong together; the composed
  formulas are the ground truth.
- New presets are added to the round-trip gate (§4) in the same PR
  that registers them; a preset without round-trip coverage does not
  ship. A new preset becomes a *numeric* fixture (§3) when it
  exercises a composition path the existing fixtures do not (first
  preset with feet, first preset with a non-round head, first preset
  with torso bend in its default spec…) — that judgement is recorded
  in the PR.
- New poses are **additive**: a second pose fixture must state its
  angles in the fixture's `formula` field and must not change the
  REST values. REST is load-bearing beyond this file: it is the
  pose the story layer's defaults, the contact sheet, and the
  round-trip gate all stand on.

## 8. Not covered by this gate (later batches)

Presets with feet as *numeric* fixtures (only `broad-worker` has
feet, and it is round-trip-only here — the drawn-sole ground law for
a footed character, FEET ruling 2, gets its numeric fixture when the
first footed preset is promoted per §7), non-REST poses (walk cycle,
wave, sitting — pose parity follows this same pattern when the pose
library lands), head types other than `round` in assembly (the
attach law is type-independent but only round is fixture-proven
here), torso bend/lean under assembly (REST is straight; the spine
under pose is proven at part level only), face rendering parity
(eyes/mouth/brows are painted by the HEAD batch's face layer — the
assembly fixture pins the head outline and centre, not the face),
accessories/props at the hand and chest anchors, character scale /
placement in a scene (camera space is the story layer's problem),
and any animation/timeline parity. Each follows the established
pattern: formula first, values computed, tolerance 0.5 rig units,
no re-goldening.
