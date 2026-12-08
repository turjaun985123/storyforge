# Transitions Parity — How Face Blends, the Dance Sugar and Camera Cuts Are Checked in CI

Status: **CI-GREEN — Batch 30 closed** (run 48051641760 SUCCESS,
29/29 jobs step-verified; the fixture's `pendingCoordinator` items
are all discharged — see `transitions-golden.json` and
INTEGRATION-TRANSITIONS.md; `the-recital-t5.svg` is adopted and
pinned in `render-golden.json`).

Batch 30 (SPEC-TRANSITIONS.md) adds three smoothness features:
(1) **face blends** — a face key may carry `faceBlend` seconds, and
sampling cross-fades the face instead of stepping it; (2) **dance
sugar** — `dance for <dur>` writes the alternating dance-a/dance-b
pose keys as ordinary keys; (3) **camera cut** — a camera key may
carry `cut: true`, and the segment ENDING at it holds its start
state instead of gliding. The example story is `the-recital`. This
gate covers all three.

## 1. The laws being enforced

- **Blend law (SPEC-TRANSITIONS §1):** the latest face key ≤ t
  governs. If it carries `faceBlend: b` and t ∈ [t_key, t_key + b),
  the sampled face blends from the PREVIOUS resolved face (the prior
  face key's face, else the scene character's own face) to the key's
  face: every numeric field lerps linearly with u = (t − t_key)/b;
  style ids are the SOURCE's while u < 0.5 and the TARGET's from
  u = 0.5. At/after t_key + b the face is exactly the key's face.
  Absent `faceBlend` = the Batch-18 step law, unchanged. Blending is
  sampling-only: keyframes store the plain face + blend seconds.
- **Dance law (§2):** `dance for <dur>` at t writes plain pose keys
  at t + k while t + k < t + dur, alternating dance-a first. Keys are
  not marked generated; same-time collisions follow the ordinary
  merge/conflict law; tracked pose ends as the last written pose.
- **Cut law (§3):** a segment whose END key carries `cut: true`
  holds the START key's resolved centre/zoom for the whole segment;
  at the end key's t the new state applies. A cut key's OUTGOING
  segment glides normally. **Leading-cut reading (pinned, §5):** a
  first camera key that is a cut does not reach backwards — before
  it, the state is the compiler's tracked static seed
  {540, 960, 1}. **Coordinator ruling (Batch 30):** the reading is
  realised by compiler seeding — a cut that is the script's first
  camera statement at t > 0 first writes the seed as a key
  {t: 0, x: 540, y: 960, zoom: 1} in all five compilers, so the
  compiled track is [seed@0, cut@7, reset@10]; SPEC-TRANSITIONS §3
  carries the amendment and INTEGRATION-TRANSITIONS.md records it.
- **Regression laws:** stories without `faceBlend`, `dance` or
  `cut` compile and sample byte-identically to Batch 29 (the
  expressions, story, camera and camera-follow fixtures are the
  oracles and are not edited by this batch).

## 2. Compile gate (blocking, runs on every PR)

`the-recital` compiles under all five compilers (TS, Rust, CLI +
both inline pages via the Batch-21 extraction harnesses; the story
joins the INLINE corpus as a pinned story) and every output must
equal `transitions-golden.json` `expectedStory` under the canonical
JSON comparison. The expected story was HAND-DERIVED (see the
fixture's `expectedStoryDerivation`: bare {t: 0} seed keys, R2
first-key x-completion on each track's first created key — including
on the adult's t=1 FACE key — full registry FaceSpecs on face keys,
the dance expansion 2a/3b/4a/5b/6a as plain pose keys, the leading
cut's seed key {x: 540, y: 960, zoom: 1} at t=0 (the coordinator
ruling's compiler seeding — see §1/§5), the cut key
{cut: true, x: 620, y: 1100, zoom: 1.7} at t=7, reset as a plain set
key at t=10). A disagreement is resolved by the laws: if the
derivation is shown wrong, the fixture is corrected with the reason
recorded in the fixture (the Batch 20/22/27 precedent); if a backend
disagrees with the law, the backend is fixed — never a silent
re-golden.

## 3. Blend sampling gate (blocking, runs on every PR)

The fixture's `sampling` rows are checked against both backends'
samplers exactly (full FaceSpec objects — a blended face is not a
named expression). The adult's sad → happy blend (key at t=4,
faceBlend 2) is pinned at four points:

- **t=4 (u=0):** the SOURCE face exactly. Catches samplers that jump
  to the target at the key time, and samplers that blend from the
  character's own (neutral) face instead of the previous resolved
  face (sad).
- **t=4.5 (u=0.25):** SOURCE styles (dot / sad / worried) with
  numerics a quarter of the way (mouth openness 0.125, brow raise
  0.125). Catches early style switching.
- **t=5 (u=0.5):** TARGET styles (happy-arc / grin / raised) with
  numerics exactly halfway (0.25 / 0.25). The style switch happens
  AT u = 0.5, not after it.
- **t=6 (u=1):** the happy combo exactly; the window [4, 6) is
  closed.

For this pair the only numeric fields that differ are mouth
openness and brow raise (both expressions pin eyes openness 1,
gaze 0/0 and identical placement), so the pins are fully determined
by the registry values in `expressions-golden.json` — which this
batch does not edit.

## 4. Dance + pose sampling gate (blocking, runs on every PR)

- The expansion itself is compile-gated (§2): five plain pose keys
  at 2/3/4/5/6, dance-a first, the first carrying x-completion.
- Sampling rows pin dance-a at t=2, the symmetric dance-a→dance-b
  midpoint angle object at t=2.5 (both arms −95/5, both legs
  2.5/25, bend 0.06 — the Batch-28 midpoint reached through the
  sugar's keys; a pose-stepping sampler fails it), dance-b at t=5,
  dance-a at t=6 (the expansion's last key), bow at t=10.5.

## 5. Camera cut gate (blocking, runs on every PR)

The fixture's `cameraSampling` rows are checked against both
backends' camera samplers exactly:

- **t=0 and t=6.9 — OLD CENTRE {540, 960, 1}.** The segment ending
  at the cut key holds its start state; before the leading cut key
  the static seed holds. This is the batch's principal DERIVE risk
  (fixture `openDerivationRisks`): the plain Batch-14 "before the
  first key, the first key's state holds" law, applied mechanically
  to a leading cut key, would show (620, 1100, 1.7) from t=0 and
  make the cut invisible. The pinned reading completes the
  before-first case from the cut law + the compiler's tracked seed.
  **Landed-state note (fixture agent, before handoff):** this is
  not hypothetical — the landed TS compiler (R23) writes the single
  cut key with no seed, and the landed sampler's before-first
  branch returns the first key's state, so as landed the cut DOES
  reach backwards and these rows (and the t=5 frame's identity
  pin) FAIL against it. The coordinator reconciles BEFORE the
  first push — in the sampler/compiler and, if the law itself is
  amended, in SPEC-TRANSITIONS §3 — recorded openly in the batch
  report; never by silently editing these rows to the
  backwards-reaching values.
  **Discharge (coordinator):** reconciled exactly so — the parent
  ruling adopted this pinned reading and prescribed compiler
  seeding; all five compilers now write the seed key (TS R23,
  Rust rule 26, both inline pages; CLI via TS), SPEC-TRANSITIONS
  §3 is amended, the fixture's expectedStory gained the seed key
  (its derivation note records the supersession), and these rows
  were NOT edited. The example author's assert t=6.5 camera check
  (which had pinned the backwards-reaching value) was corrected
  to {540, 960, 1} as an author derivation error under the ruling;
  the story file is untouched. See INTEGRATION-TRANSITIONS.md.
- **t=7 — NEW CENTRE {620, 1100, 1.7}** exactly (the sample-time
  clamp is a no-op at this centre/zoom; the fixture's row records
  the clamp arithmetic).
- **t=8.5 — the glide back:** the segment [7, 10] ends at the reset
  key (no cut), so it lerps linearly with the cut key's (absent)
  ease: midpoint (580, 1030) zoom 1.35. Catches samplers that hold
  a cut key's outgoing segment too.
- **t=10 — the reset key holds** {540, 960, 1}.

## 6. SVG frame adoption (blocking for the render surface; the batch's adoption run)

One frame: `the-recital-t5.svg`, adopted under the PARITY-RENDER
§2 protocol (TS == Rust byte-agreement FIRST, then the coordinator
reads the frame in full against the `render-golden.json` pins
before pinning sha256/byteLength). The pins require: the adult's
face drawn from the u=0.5 BLENDED spec (target styles, halfway
numerics — neither the sad nor the happy face geometry); the kid
on the exact dance-b key at x 700; identity world-group transform
(the t=7 cut must not leak backwards); NO caption (the dialogue
window is [8, 10)); first-meeting horizon + sun; both members
grounded on the 1500 line.

## 7. story_check gate (blocking, runs on every PR)

`scripts/story_check.mjs` runs the shipped
`examples/v13/the-recital.assert.json` (≥ 12 checks per
SPEC-TRANSITIONS §4) against both backends; all must pass. The
fixture's `storyCheckPlan.requiredCoverage` is part of the gate:
the blend midpoint MUST be asserted through the checker's numeric
face aspects (mouthOpenness 0.25 / browRaise 0.25 at t=5, and
0.125 / 0.125 with source styles at t=4.5) — a styles-only face
check cannot see a blend and does not satisfy the plan.

## 8. Error gate (blocking, runs on every PR)

The fixture's three error cases (dance with duration 0, blend with
0 seconds, cut with zoom 9) must fail with an error and no story in
both canonical compilers (verdict parity). The two new-verb cases
pin verdict only — their diagnostic codes are DERIVE until the
coordinator pins them from the landed compilers (the fixture's
`errorMatchLaw`); the zoom case rides the existing Batch-14
validation law.

## 9. Regression gate (blocking, runs on every PR)

All 28 previous jobs untouched and green (Batch 29 closed at 28
jobs; the TRANSITIONS wiring adds the 29th).
Specifically: stories with face keys but no `faceBlend` sample
step-wise exactly as Batch 18 pinned (expressions fixture
byte-unchanged); camera tracks without `cut` sample exactly as
Batches 14/24 pinned (camera + camera-follow fixtures
byte-unchanged); hand-authored dance alternation (the-talent-show)
compiles byte-identically — the sugar is a compiler surface, not a
model change.

## 10. What a failure means

- Compile gate: compiler divergence on the new surface (blend field
  spelling/placement, dance expansion boundaries — the strict
  `t + k < t + dur` inequality — cut key shape, first-key
  x-completion on a face key).
- Blend gate: the sampler steps when it should blend, blends from
  the wrong source face, switches styles at the wrong u, or lerps
  a field that should step (or vice versa).
- Dance gate: the expansion wrote generated/marked keys, the wrong
  alternation phase, or an endpoint key at exactly t + dur.
- Camera gate: the cut glides, the glide holds, or the leading cut
  reaches backwards (see §5 — read the DERIVE note before touching
  any number).
- Adoption: TS/Rust frame bytes disagree, or the read-through finds
  the beat wrong (an unblended face, a zoomed frame at t=5, a
  caption that should not be there).

## 11. Changing these fixtures

The laws change only by amending SPEC-TRANSITIONS.md first, then
the implementations, then this fixture — in that order, with the
reason recorded. Sampling values are never re-goldened to match a
backend; the spec's blend/cut arithmetic is the arbiter. The one
sanctioned exception class is a fixture DERIVATION error (the
Batch 20/22/27 precedent): both backends agreeing against a
hand-derived row, with the governing law cited in the fixture —
the leading-cut rows in §5 are the known candidate, and any such
correction must also amend the spec note that left the case open.

## 12. Not covered by this gate (later batches / review-only)

- Blends between faces whose placement fields differ (impossible
  today — every expression pins the same placement — so placement
  lerp vs step is unobservable and unpinned).
- A blend window overlapped by a later face key (the latest-key
  law is stated in SPEC-TRANSITIONS §1 but the-recital does not
  exercise it; unfixtured).
- Blend on the FIRST face key (blending from the character's own
  face) — stated in the spec, unfixtured here; the t=4 row pins
  the harder previous-key source case.
- `dance` with a non-integer duration (e.g. `dance for 3.5` writes
  keys at 0/1/2/3 offsets) — the law is pinned in the fixture's
  danceLaw but the-recital uses an integer duration; the §2
  boundary is compile-gated only through the integer case.
- Camera cut onto a FOLLOW key / cut with a follow target — the
  spec explicitly excludes it this batch.
- Face geometry of blended faces on non-round heads (placement is
  registry-pinned identically across expressions; pixels
  review-only, as with all frames).
