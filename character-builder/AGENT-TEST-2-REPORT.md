# AGENT-TEST-2 Report — Batch 22 (EPISODE): can fresh agents write a full episode from DSL.md alone?

Gate: `tests/PARITY-EPISODE.md`. Spec: `SPEC-EPISODE.md`.
Subjects: the showcase episode `examples/showcase/the-lost-kite.story`
(45 s, 3 scenes, authored with full spec access) and the four
agent-test-2 stories in `examples/agent-test-2/`, written by four
fresh author agents whose only repo input was `DSL.md`, plus a
cold review of `DSL.md` (`examples/agent-test-2/DSL-REVIEW-2.md`)
under the same restriction.

## Headline verdict

**PENDING — CI evidence is recorded in the close-out addendum at
the end of this file.** The classification below (§§1–4) is
complete on the landed evidence: **no compiler bugs were found
by any author**, no author story was edited by the coordinator,
and every fixable finding was a **guide gap**, closed by the
DSL.md fix round in §3. What remains open is the language-gap
backlog in §4 — recorded, not fixed, per SPEC-EPISODE.

## 1. Honesty record

Each author worked from `DSL.md` alone (their notes files carry
the declarations; the cold review read `DSL.md` only, start to
finish). The showcase author worked with full spec access and
carries no such protection: where the showcase and the compiler
law disagreed, whichever side was wrong would be fixed with the
reason recorded (PARITY-EPISODE §10.2). The coordinator's
expectedStory for the showcase was **hand-derived** from the
landed script under the pinned compiler laws (walk-key
generator, merge law, R2 first-key completion, camera key law,
dialogue sort; face objects are the pinned expressions-golden
registry entries) and cross-checked against TS + Rust + CLI in
CI — never captured from a compiler run. The four author stories
are evidence, not artefacts: their gate is five-compiler
agreement (TS + Rust + CLI + the two inline page compilers) plus
each author's own story_check asserts; no expectedStory is
pinned for them, and their landed sha256 values are recorded in
`tests/fixtures/episode-golden.json` as evidence pins.

Assert counts (shipped files): showcase **42** checks; author A
(the-lost-kite) **15**; author B (first-day) **19**; author C
(the-rainy-day) **17**; author D (grandpas-garden) **18** — all
above the required minimums (showcase ≥ 20, authors ≥ 10).

## 2. Classification of every finding

### 2.1 Compiler bugs — ONE, in the two inline page compilers (found by the gate, fixed at the root)

No author suspected a compiler bug (author D, in terms: "No
compiler bugs suspected: every construct I used is documented in
the guide"; authors A–C report the same in substance) — and the
canonical compilers (TS, Rust, CLI) indeed agreed with each
other on all five stories. The bug the gate caught lives in the
**two inline page compilers** (`examples/dsl-playground.html`,
`examples/agent-stories.html`):

- **The pages implemented the superseded walk-facing rule.**
  Their walk code always stamped the travel direction on every
  generated walk key and always moved the tracked facing to the
  travel direction. The canonical law (R4 + R10, pinned by
  every fixture since Batch 12) is narrower: keys carry facing
  only on an explicit suffix, on an opposition turn, or when a
  facing was authored earlier in the file. The Batch 21 corpus
  never exposed the difference — every walk in it had a suffix,
  an authored facing, or an opposition turn. The Batch 22
  stories are the first with plain agreeing walks (the
  showcase's adult; grandpas-garden's walks), and both pages
  diverged from the canonical compile on exactly those keys
  (INLINE run 47993851457: showcase hold key carried a spurious
  `facing: "right"`; grandpas-garden walk keys likewise).
- **Fix (root cause, both pages):** each page's member state
  gained the canonical `facingAuthored` flag, set by `place`,
  `face left|right`, pose-facing, a walk suffix, and an
  opposition turn; the walk block now resolves facing by the
  R10+R4 rule verbatim. No story was edited to dodge this bug,
  and the canonical compilers were not touched.
- The story-viewer's inline compiler was checked for the same
  defect: it contains no walk compiler (hardcoded demos only,
  per PLAYER-COVERAGE) — nothing to fix there.

Separately, the first CI cross-check caught **four errors in
the coordinator's own hand-derived fixture** (not compiler
bugs — TS and Rust agreed with each other at every differing
byte): (1) the adult's inserted hold key carries the scene
pose + the walk's fromX under R5's walk-first rule, not a plain
`{t: 0}`; (2) gran's pose between her t=8 and t=34.5 keys is a
lerp across the gap (the two-key hold law), not a hold at rest;
(3) the camera lerps across its key gaps like any track — at
t=12.5/15.9 it is already travelling from the zoom back toward
the t=16 reset key, not holding the zoom; (4) gran's x in
park-evening is her tracked 800, not her 820 cast line there.
Each was fixed in the fixture with its law cited (see the
fixture's `expectedStoryDerivation`).

### 2.2 Author errors — NONE; one disclosed brief deviation, accepted

No author story was edited by the coordinator. One deviation is
on the record:

- **Author A (the-lost-kite): the adult never exits and
  returns.** Brief A says "adult returns with a repaired/new
  kite"; the author kept the adult on stage repairing at a table
  instead, and flagged the choice in their notes with reasons
  (no exit/enter helper exists; the repair beat reads better in
  view). The story still contains the loss, the repair and the
  happy re-flight. **Coordinator ruling: accepted as a disclosed
  deviation, not an author error** — the beats the brief exists
  to exercise (multi-scene cuts, the jump, the expression arc,
  the final zoom) are all present, and rewriting an evidence
  story to force an exit would damage the evidence more than
  the deviation does. Recorded here per the honesty protocol.

### 2.3 Guide gaps — the fix round (§3)

The cold review's top findings (T1–T5) and the four notes files
agree: the language was sufficient for every brief; the guide
was not. All fixable items were guide text and reference data —
no language change. See §3 for the edit list.

### 2.4 Language gaps — recorded, NOT fixed this batch

From the fixture's `languageGaps`, the review and the notes
(roughly by how many authors hit them):

1. **No custom props, no held/carried objects** (all 4 authors +
   review A1/T4). The kite — the showcase brief's title object —
   cannot be drawn, held, or flown; it is carried by dialogue
   and the jump/reach beat. A custom-prop or held-object
   mechanism is the top language-gap candidate for a later
   batch. The registry stayed closed this batch, per
   SPEC-EPISODE.
2. **No weather** (A, C): no rain, wind, or clouds; a "rainy
   day" is a grey sky band plus dialogue.
3. **No interiors** (C + review C1): a custom scene's background
   is always the horizon kind; a room is a coloured band plus
   furniture props.
4. **No second child preset** (B + review B1): one `kid` preset;
   author B's friend is a `tall-slim` scaled 0.65 via an
   `at 0: pal scale 0.65` statement — brief-satisfying, visually
   a shrunk adult.
5. **Expressions are steps** (A, B): no transitions or blends
   between expressions.
6. **No camera follow/focus verb** (A, C): every framing is
   hand-computed against the §3.10 clamp.
7. **Props are frozen within a scene** (D): growth/change is
   only expressible as a cut to a re-dressed block.
8. **No time-passing device** (A, D): cuts are hard only; no
   fade/dissolve/"later…" idiom.
9. **No `bored` expression** (C): approximated with
   `worried`/`sleepy`.
10. **Smaller items**: no look-up/head-tilt control (A); poses
    are whole-body only — no two-handed or reach-while-standing
    beats (A, D); no repeat construct for repeated beats (C);
    `joyful` vs `happy` differ only in scalars, so style-id face
    checks cannot distinguish them (D); a `chair` prop cannot be
    sat on — the `sit` pose does not lift (C, now stated in the
    guide, §3 item (d)); scale's interaction with the width and
    stride tables is unstated (B); caption length / reading-speed
    guidance absent (D); per-kind typical prop scales absent
    (A, D — partially answered by the §6.3 scale note added in
    this round).

## 3. The DSL.md fix round (guide gaps only — no language change)

| # | Finding | Fix |
|---|---|---|
| (a) | **T1 (BLOCKER)** — the story_check assert format was nowhere in the guide; all four authors inferred the shapes | New §10 step 7 + "The assert file — `story_check`" subsection: file shape, the run command, and all nine check kinds (x, pose, ground, say, nosay, camera, face, yoff, scene) with shapes, defaults and a worked example |
| (b) | **T2** — later-scene-only member seeding undefined | §6.4: plain statement of first-appearance seeding (a member cast only in a later block seeds from THAT block's cast line, in block order; sampling seeds from the active scene's cast line) — verified against the compiler source before writing |
| (c) | **T5** — form-mixing across blocks ambiguous (guide implied legal; compiler law: error) | §6.3: all blocks of one story use the same form; mixing is an error |
| (d) | **T4** — props frozen at block time, no held objects, never stated | §6.3: props fixed at block time; no prop verbs; no held/carried objects; the chair/sit consequence and the per-kind scale note stated |
| (e) | **G1** — §7.4 self-contradiction (≈120 rule vs exact 114.235 stride; "round" vs "rounded UP") | §7.4 rewritten: ≈120 labelled a rough cross-preset guess, the per-preset table is the truth, one rounding rule (round UP, minimum 1) matching guide-data.md |
| (f) | **C2** — `think` pose vs `thinking` expression naming trap | §3.11 naming-trap note: different verbs, different ids; `face think` is an error; use both statements for a pondering beat |
| (g) | **T3** — widths for only 2/6 presets, heights for none | Measured in CI (see close-out addendum): all six presets assembled at REST by both backends (`scripts/dump_measurements.mjs`, `rust/bin/dump_measurements.rs`, agreed by `scripts/compare_measurements.py`); the values fill `examples/v02/guide-data.md` and DSL.md §7.3, marked measured-in-CI Batch 22 |
| +1 | **Coordinator-found** — §5.2's walk-facing paragraph still stated the pre-ruling law (keys always carry the travel facing), contradicting the gated R10 opposition-only law and the scenes fixture | §5.2 rewritten to state R10 + R4 exactly: keys carry facing only on an opposition turn or when a facing was authored earlier in the file; the explicit suffix wins |
| +2 | **G2** — §5.2's "mid-walk `face`" sentence read as contradicting §3.11 | §5.2 clarified: the sentence is about the `face left\|right` verb and poses; expressions are a separate track walk keys never touch |
| +3 | **G8** — §6.3 "member ids must be unique among members" read as forbidding the cross-block reuse §6.4 requires | §6.3: "unique **within a block**", with the same-id-same-member pointer |

Not fixed (recorded for a later guide round): G3 (§9 error rows
for scene blocks), G4 (§10 preview tool unnamed), G5 (episode-
scale pacing + caption-length guidance), G6, G7 (`#` inside say
strings), G9 (token rules for scene/member ids), G10 (§4 ease
table omits camera), G11 (walk spanning a cut), G12 (§1 framing
a version behind), A4 (exit-and-return pattern), D2 (time-passes
pattern — partially answered by author D's own worked example).

## 4. Frame adoption (PARITY-EPISODE §6)

PENDING — recorded in the close-out addendum. The three
showcase frames (gust t = 12.5, sad t = 23, final t = 43) ride
the RENDER job's adoption branch: TS == Rust byte agreement is
checked in CI first; the coordinator then reads all three SVGs
in full against the fixture pins (gust: kid airborne at
yOff −110 wearing surprised, camera zoom 1.3 transform
non-identity; sad: home-yard scene, sad face, sit pose, grounded;
final: zoom 2 transform, happy faces) before pinning bytes +
sha256 into `tests/fixtures/render/` and both fixtures. One
naming amendment is already recorded: the episode fixture's
third frame was scaffolded as `the-lost-kite-finale.svg`; it is
adopted under render-golden's prepared name
`the-lost-kite-final.svg`, and the episode fixture was amended
to match.

## Close-out addendum (Batch 22, 2026-12-08)

**Verdict: CI-GREEN.** Run **47995739625** (commit `0fb3bcc`)
step-verified **22/22 jobs success**, including the new EPISODE
job and the extended INLINE job (9 stories). The close-out
commit's own run re-verifies the adopted frames as pinned
golden in the RENDER job.

**Five-compiler results (per story).** For each of the 5 stories
the TS, Rust and CLI compilers produce the canonical story and
the two inline page compilers (playground + agent-stories)
agree with the canonical fixture — gated in the EPISODE job
(comparator step) and the INLINE job respectively:

| Story | Compilers | story_check |
|---|---|---|
| showcase `the-lost-kite` | TS == Rust == CLI == hand-derived `expectedStory` (byte-exact); inline pages agree | **42/42 pass** |
| A `the-lost-kite` | TS == Rust == CLI byte-exact; inline pages agree | **15/15 pass** |
| B `first-day` | TS == Rust == CLI byte-exact; inline pages agree | **19/19 pass** |
| C `the-rainy-day` | TS == Rust == CLI byte-exact; inline pages agree | **17/17 pass** |
| D `grandpas-garden` | TS == Rust == CLI byte-exact; inline pages agree | **18/18 pass** |

Showcase brief requirements verified from the compiled story:
45 s, exactly 3 built scenes with cuts at 16 and 29, 8 dialogue
lines, ≥1 walk per scene, jump + surprised beat, camera move +
reset + final zoom.

**Failures found by the gate, classified (honesty protocol):**

1. **One real compiler bug — the two inline page compilers**
   (`examples/dsl-playground.html`, `examples/agent-stories.html`)
   implemented the superseded walk-facing rule (stamp travel
   facing on every walk key). Batch 21's corpus never exposed it;
   Batch 22's plain agreeing walks did. Fixed at the root in both
   pages (canonical `facingAuthored` flag + the R4/R10 walk rule
   verbatim). No story was edited; the canonical compilers were
   never wrong.
2. **Two story_check harness bugs** (checker predates
   multi-scene stories): (a) the ground check read the OPENING
   scene's `groundLineY` — showcase check 25 (t=20, home-yard
   1500) was judged against the park's 1450 while the kid's
   support ankle was correctly at 1500; fixed with an
   active-scene `groundLineYAt(t)` helper. (b) the member
   registry read the opening scene's cast only and rejected
   author B's `pal` (first cast in scene 2); fixed by building
   the registry from all scenes, first appearance winning (the
   SPEC-SCENES seeding law).
3. **Four coordinator derivation errors** in the hand-derived
   `expectedStory` (R5 walk-first hold key; gran's pose gap-lerp;
   camera gap-lerp; gran's tracked x in park-evening). TS, Rust
   and CLI agreed with each other at every differing byte — the
   fixture was wrong, not the code. Each correction cites its
   law in the fixture's `expectedStoryDerivation`. Never
   re-captured.
4. **Author errors (guide-gap T1 induced):** 9 assert checks
   across the four author files used the uniform key `value`
   where the canonical format names `poseId` (pose) or `text`
   (say) — the format was undocumented when the authors wrote.
   Fixed by key rename only; every pose id, line text, time and
   member is unchanged in intent. No `.story` file was edited
   for any failure in this batch. Author A's disclosed brief
   deviation (adult stays on stage repairing) stands as
   accepted, recorded in A's notes.

**Guide fix round (g) — measured preset table.** The EPISODE
job's measurement dumpers (TS + Rust, agreement within 0.5)
measured all six presets at REST in CI (run 47995739625,
`episode-parity` artifact): heights regular-adult 408.175, kid
304.749, elder 445.802, broad-worker 419.185, round-belly-dad
408.175, tall-slim 499.459; widths 160.409 / 120.000 / 146.438 /
188.904 / 155.209 / 157.169 (the two fixture-pinned widths match
exactly). The table is now in `examples/v02/guide-data.md` and
DSL.md §7.3, marked measured-in-CI.

**Adoption record.** The 3 showcase frames (gust t=12.5 /
sad t=23 / final t=43) were produced byte-agreeing (TS == Rust)
by run 47993851457's RENDER job and read in full by the
coordinator before pinning: gust 45,517 B sha256
`a2556c23…81bb` (kid airborne −110, surprised, camera scale
1.2625 NON-identity); sad 28,225 B sha256 `3cb69ab2…03eb`
(home-yard, sad face, sit pose, caption active); final
42,648 B sha256 `bd32e2d1…f514` (zoom-2 transform, all happy,
no caption — the last dialogue windows close before t=43).
Bytes pinned in `tests/fixtures/render/`; hashes recorded in
`render-golden.json` and `episode-golden.json`.

**Run history.** 47993784621 (workflow YAML colon — zero jobs
ran; fixed), 47993851457 (INLINE + EPISODE comparators failed:
items 1 + 3 above), 47994593466 (story_check ground bug, item
2a), 47995008236 (author assert keys, item 4), 47995376646
(member registry, item 2b), 47995739625 **GREEN 22/22**.
