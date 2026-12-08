# Poses+ Parity — How the New Poses and Vertical Motion Are Checked in CI

Scope: the poses-plus layer of **SPEC-POSES-PLUS.md** (Batch 19) —
six new pose-library entries (`sit`, `kneel`, `crouch`, `point-right`,
`run`, `jump`), `Keyframe.yOff` and its sampling/placement law, the
DSL `jump` sugar, the example story `the-jump`, and the story_check
`yoff` kind. Layered on everything before it: parts, assembly,
scenes, stories, DSL, dialogue, camera, props, render, faces,
expressions (Batches 1–18). Until this batch the pose library had
five poses and every member was glued to the ground line; this gate
pins the new poses' assembled geometry, the compiled jump arc, and
the sampled vertical offset at its boundaries.

Status of this document: **CI-GREEN — Batch 19 closed** (runs
47986332418 pinned verification + the confirming report run,
19/19 jobs step-verified; assembled joints worst distance
0.000000, sampling angle pins worst diff 3.33e-07). One item was
open at authoring and remains open, named not hidden: the `jump`
pose's assembled height/bbox is unpinned (§3). The second
authoring-open item — the jump error cases' exact diagnostic
wording (§8) — was closed by the coordinator completion pin
recorded in §8: both landed compilers' wording was read from CI
(run 47986004254, TS and Rust in verbatim agreement) and pinned
into the fixture with the match law extended to message equality.

Fixture: `tests/fixtures/poses-plus-golden.json`.

## 1. The law being enforced

1. **Poses are data, appended never edited.** The library holds
   eleven poses; the five originals keep their exact values and
   order, the six new ids append. A pose is per-limb angles plus
   torso bend/lean, applied to COPIES of part specs — authored specs
   are never mutated.
2. **FK is the part batches' FK.** Arms: `dirUpper = (sin a, cos a)`,
   forearm at `a + elbowBend`, `handAnchor = wrist + 6·dirFore`.
   Legs: shin angle `= hipAngle − kneeBend` (the sign law),
   `footAnchor = ankle + 6·dirShin`. Assembly mirrors the left side
   at attach. No new geometry is invented at this layer.
3. **Anchors do not move with bend.** Assembly's torso anchors are
   formula-only at spine t=0 and t=1; bend curves the spine's
   middle, never an anchor. All six poses therefore share the REST
   shoulder/hip/neck anchors and head centre — including `crouch`
   (bend 0.18) and `jump` (bend −0.02).
4. **Ground is derived, footless = ankles.** `groundY =
   max(ankleL.y, ankleR.y)`. `kneel` is the stress case: its shin is
   exactly horizontal, so `ankle.y == knee.y == groundY` — an
   equality pin, not just a value pin.
5. **yOff is a keyframe field, not a carry-forward.** `yOff`
   (stage px, negative = up) resolves per key as the authored value
   or 0 when the key carries none, then lerps exactly like `x` with
   the STARTING key's ease. Canonical JSON emits `yOff` only on
   keys that carry it — including the jump sugar's explicit 0s.
   Placement puts the member's ground point at
   `(x, groundLineY + yOff)`.
6. **jump is sugar over ordinary keys.** `jump for <dur>
   [height <n>]` (default height 90) writes a launch key at t
   (`yOff 0`, ease smooth), a peak key at t+dur/2 (`yOff −height`,
   ease smooth — the mid key carries smooth too, SPEC-POSES-PLUS's
   pinned choice), and a landing key at t+dur (`yOff 0`, no ease).
   The keys merge/conflict under the ordinary same-time law on the
   `yOff` field. `pose jump` alone carries no `yOff`.

## 2. Pose registry gate (blocking, runs on every PR)

- `listPoseIds()` returns exactly the eleven ids, the original five
  first and in order, then `sit`, `kneel`, `crouch`, `point-right`,
  `run`, `jump`.
- Each new pose's full value (all four limbs + torsoBend +
  torsoLean 0) deep-equals the fixture's `poseFixtures[].pose`.
- The Rust pose library embeds the same eleven values (checked via
  the §3 assembly gate, which consumes them by id).
- The five original poses' values are re-checked against
  `assembly-golden.json` / the pose pins of earlier fixtures —
  unchanged bytes, unchanged values.

## 3. Assembled joints gate (blocking, runs on every PR)

For each of the six poses: assemble the regular-adult input
(`assembly-golden.json` fixtures[0].input.character, by reference)
with that pose in BOTH backends (TS `assembleCharacter`, Rust
`assemble_character`) and compare against
`poseFixtures[].expected`:

- Every joint in `expected.joints` (neck, shoulderL/R, hipL/R,
  elbowL/R, wristL/R, handAnchorL/R, kneeL/R, ankleL/R,
  footAnchorL/R) within **0.5 rig units** per coordinate
  (programme tolerance; the derivation is exact arithmetic, so a
  healthy run agrees to ~1e-6 — anything near the bound is a smell
  and must be reported, not silently passed).
- `headCentre` (0, −52.8) and the shared anchors are identical
  across all six poses (§1.3) — a bend-shifting backend fails all
  six at once.
- `groundY` exact within tolerance; for `kneel`, additionally
  `ankleL.y == kneeL.y` and `ankleR.y == kneeR.y` to 6dp.
- `height` where pinned (five poses: `groundY + 112.8`, head top
  being the outline minimum). For `jump`, height/bbox are **not
  pinned** — the raised hands pass above the head top
  (handAnchor y −125.569397), so the outline minimum belongs to
  the hand/arm samplers, not to any joint; see the fixture's
  `heightPending`. A coordinator may complete this pin only from
  a verified derivation, never by capturing a backend's output.
- Cross-checks the derivation itself: `kneel`'s arm joints equal
  the assembly-golden REST arm joints exactly, and `point-right`'s
  leg joints equal the REST leg joints exactly (same angles in,
  same joints out — a mismatch indicts the fixture, not the code,
  and must be resolved before any code change).

## 4. Compile gate (blocking, runs on every PR)

- The fixture's `script.text` is byte-identical to
  `examples/v05/the-jump.story` on disk.
- TS compiler, Rust compiler, and the CLI each compile the script
  to a story whose canonical JSON equals `expectedStory`
  byte-for-byte: the first-meeting scene verbatim, `dialogue: []`,
  camera absent, adult keys `[{t:0}, {t:1, pose, x:340},
  {t:4, pose}]`, kid keys `[{t:0}, {t:2, pose, x:700, yOff:0,
  ease:smooth}, {t:2.5, yOff:−90, ease:smooth}, {t:3, yOff:0},
  {t:3.5, pose}]`.
- The load-bearing details: the t=2 merge of the pose statement
  and the jump launch into ONE key; the launch ease `smooth`
  coming from the sugar, not the pose statement; the peak key
  carrying `ease: smooth`; the landing key carrying NO ease; the
  explicit `yOff: 0`s present (not omitted); the first-created-key
  x-completion on both members' first statement keys.
- A compile of the same script with the height omitted
  (`kid jump for 1` at t=2) must produce the identical story —
  90 is the default, and the landed script writes it explicitly
  only for readability.

## 5. Sampling gate (blocking, runs on every PR)

Both samplers (TS `sampleStory`, Rust `sample_story`) are sampled
at t = 0, 1, 2, 2.5, 3, 3.5 and compared against the fixture's
`sampling` table:

- `yOff` exact at every sample for both members (tolerance 0.001,
  the story_check pin): kid 0, 0, 0, **−90**, 0, 0; adult 0
  throughout. The three boundaries (launch/peak/landing keys) must
  land exactly on their authored values — no pre-firing, no
  approach values.
- Pose: where the table pins a `poseId`, the sampled pose
  deep-equals that library pose; where it pins `poseAngles` or a
  single limb's angles, those fields match to 6dp. The t=1 kid
  sample is the interpolation tripwire: the exact midpoint lerp
  rest→jump under the hold key's linear ease.
- Placement: each member's ground point is
  `(x, 1500 + yOff)` — the kid's is **1410** at t=2.5, on the line
  (1500) at every other sample; the adult's is 1500 throughout.
- `x` holds (340 / 700) at every sample — the jump moves nobody
  horizontally.

## 6. story_check gate (blocking, runs on every PR)

- `scripts/story_check.mjs` runs `examples/v05/the-jump.story`
  against `examples/v05/the-jump.assert.json`: all checks pass,
  including the seven `yoff` checks mirrored in the fixture's
  `storyCheckYoff` (kid −90 at 2.5, 0 at 0/1/2/3/3.5, adult 0 at
  2.5; tol 0.001).
- The assert file's pose checks (kid rest at 0, adult point-right
  at 1, kid jump at 2, kid rest at 3.5, adult rest at 4) pass in
  both backends' sampling paths the checker uses.

## 7. SVG frame adoption (blocking for the render surface; the batch's adoption run)

One new golden frame, under the PARITY-RENDER §2 adoption protocol
(agreement precondition, coordinator read-verify, then pin):

- `the-jump` at **t=2.5**, added to `render-golden.json`. TS and
  Rust renders must agree byte-for-byte BEFORE adoption; the
  coordinator reads the frame and verifies: the kid airborne —
  its ground point 90px above the ground line (placement y 1410),
  in the jump pose with arms up; the adult mid-transition at
  u = 0.5 between point-right and rest (armR at −40/4); no
  caption (the story has no dialogue).
- The five previously pinned frames and the §3–§6 gates of
  PARITY-RENDER / PARITY-FACES / PARITY-EXPRESSIONS are unchanged:
  faces/expressions did not alter this story's surfaces.

## 8. Error gate (blocking, runs on every PR — completion pin LANDED)

The fixture's three error cases (`jump-zero-duration`,
`jump-zero-height`, `jump-negative-height`) follow the shared
error-match law (no story; diagnostics matched by line and
`contains` substrings, in ascending line order, exact count; both
backends independently), extended by the completion pin to
message EQUALITY (and TS code equality):

- Each case pins line 3 and the offending value as a substring
  (`0`, `0`, `-30`) — SPEC-POSES-PLUS requires the message to name
  the value written.
- **Completion pin (landed by the Batch 19 coordinator):** the
  exact `code`/`message` fields are pinned in the fixture —
  `dsl.parse` / `jump duration must be positive (got 0)`,
  `dsl.parse` / `jump height must be positive (got 0)`, and
  `dsl.parse` / `jump height must be positive (got -30)`. The
  wording was read from the CI dumps of run 47986004254, where
  the TS and Rust compilers agreed verbatim; the comparator
  requires message equality in both backends and code equality
  on the TS side, and fails outright while any pin still reads
  PENDING-COORDINATOR.
- The rejecting layer is the PARSER in both backends for all
  three cases — including the negative height, which the parser's
  positivity check catches (the number lexer accepts `-30` as a
  number token first).

## 9. Regression gate (blocking, runs on every PR)

- No earlier fixture's bytes move: all Batches 1–18 gates run
  unchanged and green. In particular, `yOff` appears in NO prior
  story's canonical compile (the field is emitted only when a key
  carries it, and only `jump` authors it), and the pose-library
  growth does not renumber or reorder anything (ids are strings;
  lists are append-only).
- Prior stories sampled at their pinned times produce identical
  states (their keys carry no `yOff`, so every resolved yOff is 0
  and placement is untouched).

## 10. What a failure means

| Symptom | Likely cause |
|---|---|
| All six poses' shoulders/hips off by a bend-shaped amount | A backend let torsoBend shift the t=0/t=1 anchors (§1.3) |
| kneel ankle.y ≠ knee.y, or groundY off by ~82 | Shin angle sign flipped (hip + kneeBend instead of hip − kneeBend), or ground taken from footAnchor |
| point-right armR along y=0 but wrist x positive | Local-space mirror applied twice (or not at all) for the right arm |
| Kid yOff at 2.5 is −45 or 0 | Peak key not landed, or yOff carried forward / eased from the wrong key |
| Kid yOff at 3 is a small non-zero | Landing treated as an approach segment instead of an authored key value |
| Compiled t=2 kid key lacks ease, or t=3 carries one | Sugar's ease placement wrong (launch + peak smooth, landing none) |
| Compiled keys show yOff on the t=3.5 pose key | yOff emitted by presence in the resolved state instead of by authored field |
| t=1 kid pose is rest or jump, not the midpoint | Pose sampling steps instead of lerping, or the hold key's ease was taken as smooth |
| A prior fixture's bytes moved | yOff leaked into a non-jump compile, or a pose value/order changed — regression, never re-golden to match |

## 11. Changing these fixtures

- Pose values change only by spec amendment to SPEC-POSES-PLUS,
  with the FK derivation redone and the reason recorded in the
  fixture. Never capture a backend's output as the expectation.
- The §8 completion pin (error wording) is the one scheduled
  exception: it pins the landed compilers' wording once, with the
  reason stated in the fixture's `errorMatchLaw`.
- The `jump` height pin may be completed from a verified outline
  derivation; it may not be completed by reading a renderer's
  bbox.
- The script text changes only if `examples/v05/the-jump.story`
  changes, and then `expectedStory` and the sampling table are
  re-derived in the same commit.

## 12. Not covered by this gate (later batches / review-only)

- Players' (story-viewer, playground, export template) pose/yOff
  rendering — review-only surfaces, as in every prior batch.
- Poses on non-regular-adult presets: the values are preset-
  independent data and the FK is shared, but only regular-adult
  assembly is pinned here (kid/elder/etc. in these poses are
  unpinned).
- `jump` combined with `walk`/`move` in one story, overlapping
  jumps on one member, and a story ending mid-jump — legal or not
  per the merge law, but unfixtured.
- Non-default jump heights' geometry (the arc is pinned at
  height 90 only; the sampling law is height-linear by
  construction).
- Sitting ON something: `sit`/`kneel` change the rig, not the
  ground law — a seated character's groundY is its ankle line
  (219.096203 for sit), and staging a seat under it is the scene
  author's business (the sit-prep precedent).
