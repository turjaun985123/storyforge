# AGENT-TEST-3 Report — Batch 29 (AGENT TEST ROUND 3): can fresh agents use the Batch 23–28 surface from DSL.md alone?

Gate: `tests/PARITY-AGENT-TEST-3.md` (name to be confirmed by
the coordinator). Spec: `SPEC-AGENT-TEST-3.md`.
Subjects: the showcase episode `examples/showcase/the-birthday.story`
(~45 s, authored guide-only like the authors — see §1) and the
four agent-test-3 stories in `examples/agent-test-3/`, written
by four fresh author agents whose only repo input was `DSL.md`,
plus a cold review of `DSL.md` (`examples/agent-test-3/DSL-REVIEW-3.md`)
under the same restriction. The round exists to stress the
surface added since Batch 22: interiors (Batch 27), held props
and the give exchange (Batch 26), weather + fade cuts
(Batch 25), camera follow (Batch 24), the youngster preset and
the `bored` expression (Batch 23), and the 17-pose library
(Batch 28).

## Headline verdict

**PENDING — CI evidence is recorded in the close-out addendum
at the end of this file.** The classification tables in §2 are
skeletons: the coordinator fills every cell from landed CI
evidence (five-compiler agreement per story, story_check
results, the cold review, and the author notes files). No cell
in this report may be filled from a local run or from an
author's own claim alone.

## 1. Honesty record

Each author worked from `DSL.md` alone (their notes files carry
the declarations; the cold review read `DSL.md` only, start to
finish). Per SPEC-AGENT-TEST-3 the showcase author is ALSO
guide-only this round (unlike Batch 22, where the showcase
carried full spec access): the-birthday is evidence on the same
footing as the four author stories, and where it and the
compiler law disagree the disagreement is classified in §2 like
any other finding — whichever side is wrong is fixed with the
reason recorded, and no story is edited to dodge a compiler
bug. The gate for every story is five-compiler agreement
(TS + Rust + CLI + the two inline page compilers) plus each
story's own story_check asserts; whether an expectedStory is
pinned for the showcase is the coordinator's call, recorded
here when made (if pinned, it is hand-derived under the pinned
compiler laws and cross-checked in CI — never captured from a
compiler run). The landed sha256 of every `.story` file is
recorded in the batch fixture as an evidence pin (coordinator:
name the fixture here).

Assert counts (shipped files; coordinator fills from the
landed files): showcase `the-birthday` **TBD** checks
(required ≥ 30); author A (the-new-room) **TBD**; author B
(storm-dance) **TBD**; author C (the-long-walk) **TBD**;
author D (gran-in-the-garden) **TBD** — authors required ≥ 15
each.

Brief coverage the coordinator verifies from the compiled
stories (not from the notes):

| Story | Required beats (SPEC-AGENT-TEST-3) |
|---|---|
| A `the-new-room` (~40 s) | interior room scene with window/door/rug dressed; a held object given from one character to another; ≥ 1 Batch-28 pose (bow/clap/shrug); dialogue; ≥ 2 expression changes |
| B `storm-dance` (~40 s) | weather (rain or snow); a fade cut; a dance sequence (dance-a/dance-b alternation); a camera move; dialogue in both scenes |
| C `the-long-walk` (~40 s) | camera FOLLOW for a long walk; a held prop carried the whole way; a second scene reached by cut; the prop given away near the end; a joyful face somewhere |
| D `gran-in-the-garden` (~45 s) | three scenes (room → outdoors → room or evening variant); elder + kid + youngster cast variety; watering-can held outdoors; sit or kneel somewhere; dialogue spanning a cut |
| Showcase `the-birthday` (~45 s) | room scene with rug + window; a book given as a gift; dance + clap celebration; happy/joyful faces; camera zoom at the gift moment; ≥ 30 story_check checks |

## 2. Classification of every finding

### 2.1 Compiler bugs — TBD

Coordinator: one row per suspected bug, with the evidence that
classifies it (which compilers disagreed, on which story and
key). A bug is real only when the canonical compilers disagree
with the pinned law or with each other; a page-compiler-only
divergence is recorded as such (Batch 22 precedent). Fixes are
at the root, in the compiler at fault; no story edits.

| # | Story / surface | Symptom | Compilers disagreeing | Root cause | Fix |
|---|---|---|---|---|---|
| TBD | | | | | |

### 2.2 Author errors — TBD

Coordinator: one row per author error (a story or assert that
misuses a documented construct). Disclosed brief deviations
are recorded here too and ruled on explicitly (accepted /
error), per the Batch 22 precedent — a deviation the author
flagged in their notes with reasons is not silently an error.

| # | Story | Error / deviation | Guide evidence it contradicts | Ruling |
|---|---|---|---|---|
| TBD | | | | |

### 2.3 Guide gaps — TBD (fix round in §3)

Coordinator: findings from the cold review (DSL-REVIEW-3) and
the four notes files that are the GUIDE's fault — unclear laws,
missing examples, contradictions — restricted to the Batch
23–28 surface the review was scoped to (interiors, held,
poses 17, weather, follow, youngster, bored). Each row names
the fix in §3 or records why it is deferred.

| # | Finding | Raised by | Severity | Disposition |
|---|---|---|---|---|
| TBD | | | | |

### 2.4 Language gaps — recorded, NOT fixed this batch

Coordinator: constructs authors needed that the language does
not have at all (as opposed to §2.3, where the language has it
and the guide failed to say so). Carried-forward candidates
from Batch 22 §2.4 still open at this round's start: custom
prop kinds; expression transitions/blends; weather intensity/
wind; a time-passing device beyond fade cuts; held-prop
orientation (the watering-can spout question, Batch 27);
two-hand/left-hand holds; hold across cuts. New items found
this round are appended with their raisers.

| # | Gap | Raised by | Notes |
|---|---|---|---|
| TBD | | | |

## 3. The DSL.md fix round (guide gaps only — no language change)

Coordinator: one row per §2.3 finding closed by a guide edit.
Same discipline as Batches 11/22: guide text and reference
data only; if a finding needs a language change it moves to
§2.4 instead.

| # | Finding (§2.3) | Fix (DSL.md section) |
|---|---|---|
| TBD | | |

Not fixed (recorded for a later guide round): TBD.

## 4. Frame adoption (showcase frames)

PENDING — recorded in the close-out addendum. The three
showcase frames (gift moment, dance beat, final zoom — exact
times read from the landed `examples/showcase/the-birthday.story`
and prepared in `tests/fixtures/render-golden.json` with
sha256/byteLength null) ride the RENDER job's adoption branch:
TS == Rust byte agreement is checked in CI first; the
coordinator then reads all three SVGs in full against the
fixture pins before pinning bytes + sha256 into
`tests/fixtures/render/` and the fixture. Frame times (chosen
by the render-prep agent from the landed story and prepared in
render-golden): gift **t = 7** (the exchange keys land at this
t and the camera glide to (480, 1160, zoom 1.8) completes);
dance **t = 16** (all three members on exact pose keys: kid
dance-a, youngster dance-b, adult clap); final zoom **t = 42**
(kid wave-left + adult bow inside the held (620, 1160, zoom 2)
framing, the final-zoom move having completed at t = 32).

## Close-out addendum (Batch 29)

**Verdict: TBD** (coordinator fills after the green run is
step-verified; name the run id and commit).

**Five-compiler results (per story).** Coordinator completes
this table from the gated jobs (five-compiler comparator +
story_check):

| Story | Compilers | story_check |
|---|---|---|
| showcase `the-birthday` | TBD | TBD |
| A `the-new-room` | TBD | TBD |
| B `storm-dance` | TBD | TBD |
| C `the-long-walk` | TBD | TBD |
| D `gran-in-the-garden` | TBD | TBD |

**Failures found by the gate, classified (honesty protocol):**
TBD — every failure this round, each classified as compiler
bug / harness bug / coordinator derivation error / author
error, with its fix and the law cited. "None" is a valid entry
only if the first full run was green.

**Adoption record.** TBD — the 3 showcase frames (gift /
dance / final zoom): byte sizes, sha256 prefixes, and the
read-through facts verified per frame (room bands + window,
held book at the gift, dance midpoint pose, final zoom
transform, caption states).

**Run history.** TBD — every CI run of the batch, one line
each, with its verdict and what it caught.
