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

**AGENT-READY, ROUND 3 — CI-green (run `48019170417`,
28/28 jobs, step-verified).** Four fresh authors and the
showcase author, reading `DSL.md` only, used the whole
Batch 23–28 surface (interiors, held props + the give,
weather + fade cuts, camera follow, the youngster, `bored`,
the 17-pose library) and produced five stories that compile
identically under all five compilers and pass all 176 of
their story_check assertions as shipped — **zero author
errors, no story or assert file edited after landing**. The
gate caught one real compiler bug (an inline page's glide-off
nominal, §2.1) and three coordinator-side errors (one CI
harness call, two fixture derivation pins, §2.5), all fixed
openly. The guide fix round (§3) closed the cold review's
18 findings. Full evidence in the close-out addendum.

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
compiler run). **Coordinator's call: PINNED** — the showcase's
expectedStory is hand-derived in
`tests/fixtures/agent-test-3-golden.json` (derivation recorded
in the fixture's `expectedStoryDerivation`), and CI proved the
derivation exact against all three canonical compilers. The
landed sha256 of every `.story` file is recorded in the same
fixture as an evidence pin.

Assert counts (shipped files, all passing in CI): showcase
`the-birthday` **43** checks (required ≥ 30); author A
(the-new-room) **33**; author B (storm-dance) **31**; author C
(the-long-walk) **28**; author D (gran-in-the-garden) **41** —
authors required ≥ 15 each. Total 176 checks, zero failures,
zero edits after landing.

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

### 2.1 Compiler bugs — 1 found, fixed at root

| # | Story / surface | Symptom | Compilers disagreeing | Root cause | Fix |
|---|---|---|---|---|---|
| 1 | `the-long-walk` / agent-stories inline page compiler | The glide-off camera key at t=21 carried nominal x=180 | Page vs TS + Rust + CLI + playground (INLINE gate, run `48017876777`) | The page's `camera move` branch copied the tracked follow state verbatim, freezing the nominal x from when the follow began (t=4, kid at 180); R17 requires the start key's nominal x/y **refreshed at the move's t** (kid at 900 by t=21) | Fixed in `examples/agent-stories.html`'s move branch: when the tracked state follows, x is recomputed from the followed member's tracked x at t and y from the active scene's groundLineY − 400, mirroring the canonical compiler. No story edited. |

### 2.2 Author errors — NONE

No story or assert file misused a documented construct: all
five stories compiled clean under all five compilers and all
176 story_check assertions passed as shipped. **No `.story`
or `.assert.json` file was edited after landing.** One
disclosed deviation, ruled on explicitly:

| # | Story | Error / deviation | Guide evidence it contradicts | Ruling |
|---|---|---|---|---|
| 1 | D `gran-in-the-garden` | The author shortened `pose kneel in 1` to `in 0.5` so the arrival's start key would not collide with the generated walk key at t=19 | None — both forms are legal; the collision rule is documented (§5/§3.2) but the guide offered no workaround | **Accepted** (author's reasoning sound and disclosed in their notes); the guide now documents the workaround (§3 item 16) |

### 2.3 Guide gaps — 18 cold-review findings + author-note items, all closed in §3

The cold review (`DSL-REVIEW-3.md`) filed 18 findings
(1 High, 7 Medium, 10 Low); the author notes raised the same
themes from the writing side. Every finding is closed by a
guide edit in §3 (fix numbers refer to §3's rows):

| # | Finding | Raised by | Severity | Disposition |
|---|---|---|---|---|
| 1 | §1 said "15-kind registry" while the registry has 18 kinds | cold review + showcase author | High | Fixed (§3.1) |
| 2 | §9 worked diagnostic listed only 11 poses | cold review | Medium | Fixed (§3.2) |
| 3 | §7.2 `clap` wording ("repeat the key to keep applauding") contradicts the §5.1 identical-keys-are-a-hold law | cold review | Medium | Fixed (§3.3) |
| 4 | follow + `smooth` ease-direction trap unflagged in §3.10 | cold review | Medium | Fixed (§3.4) |
| 5 | Follow across a cut to a scene not casting the member undefined | cold review + author C | Medium | Fixed (§3.5) — the law was verified in `src/story/camera.ts` first |
| 6 | Weather-in-room hedge ("do not rely on it") | cold review | Medium | Fixed (§3.6) — stated plainly: background-independent, allowed |
| 7 | §9 missing error rows (unknown prop kind in `prop` + `hold`, same-t hold conflict, duplicate block scalars, missing `ground`, prop scale range, duplicate prop/member ids) | cold review | Medium | Fixed (§3.7) |
| 8 | story_check face checks are style-only (happy ≡ joyful indistinguishable) | cold review + checker audit G3 + authors | Medium | Fixed on both sides: checker gained numeric face aspects (§3.8) and §10 documents them + the style-blindness warning |
| 9 | §3.11 youngster carried-face exception missing; §7.1 "not cast" note missing | cold review | Low | Fixed (§3.9) |
| 10 | Hold persistence across verbs unstated; all-18-kinds holdable unconfirmed; no proximity law for gives unstated; held prop rides the POSED hand unstated (§3.14) | cold review + authors A/C/D | Low | Fixed (§3.10) |
| 11 | Granular face form cannot reproduce scalar-only qualities (bored's browRaise, joyful's openness) | cold review | Low | Fixed (§3.11) |
| 12 | `sky` silently unused in a wall block (vs `sun` a hard error); block scalar order unstated | cold review | Low | Fixed (§3.12) |
| 13 | Interiors guidance missing: window-y vs wall band, door entrance recipe, evening-room idiom, sit-on-rug, indoor scale arithmetic | cold review + authors A/D | Low | Fixed (§3.13) |
| 14 | Later-scene cast x near-decorative for tracked members; re-seat remedy (`place` at the cut) unnamed; forgotten cast line silently removes a member | cold review + authors B/D | Low | Fixed (§3.14) |
| 15 | Dialogue spanning a cut documented only in §6.4, no §3.9 cross-reference | cold review + author D | Low | Fixed (§3.14) |
| 16 | Cast-line facing vs generated walk-key facing unclear (§5.2) | cold review + author D | Low | Fixed (§3.15) — verified in the compiler: a cast facing seeds tracked facing but does not set `facingAuthored` |
| 17 | `pose … in` collision with generated walk keys lacks a workaround example | cold review + author D | Low | Fixed (§3.16) |
| 18 | No worked dance snippet; no camera framing recipe (§3.10) | cold review + author B | Low | Fixed (§3.17) |

Checker-side gaps from the audit (`CHECKER-NOTES.md` G1–G6)
are not guide gaps; they were closed by the checker completion
recorded in the addendum (weather/fade/present/background
kinds, face numeric aspects, follow-aware camera fallback).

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
| 1 | Weather intensity / wind (weather is all-or-nothing per scene) | authors B + showcase | Carried from Batch 22 §2.4; still open |
| 2 | Crossfade between scenes (fade is through-black only) | author B | New this round |
| 3 | Expression transitions / blends (face is a step track) | carried | Batch 22 §2.4; still open |
| 4 | Dance / repeat sugar (celebrations are hand-written pose keys) | authors B + showcase | New this round; guide now shows the worked pattern (§3.17) but the language has no repeat construct |
| 5 | No `facing` story_check kind (facing cannot be asserted) | authors + cold review | New this round; documented in §10 as absent — a checker/language decision for a future batch |
| 6 | No camera cut verb (`camera set` is not a cut; a jump cut needs a same-t key pair) | author B | New this round |
| 7 | No proximity law for gives (authors must stage spacing by hand) | authors A/C | New this round; guide now says so plainly (§3.10) |
| 8 | Chair is not sittable (sit happens at the ground line) | carried (Batch 22) | Still open; rug case documented (§3.13) |
| 9 | Held-prop orientation (watering-can spout trails −x) | carried (Batch 27) | Still open — a registry/design decision, not a doc fix |
| 10 | Two-hand / left-hand holds; held-prop animation; custom prop kinds; a time-passing device beyond fades | carried | Batch 22 §2.4; still open |

### 2.5 Coordinator-side errors (harness + fixture derivation) — 3, all fixed openly

Not story findings: errors in the coordinator's own gate
machinery, recorded under the same honesty protocol.

| # | Error | Evidence | Fix |
|---|---|---|---|
| 1 | CI harness bug: the new job invoked `dump_dsl` with five file arguments; both dumpers take an `<inputs-dir>` | Run `48017876777`, AGENT-TEST-3 job failed at the TS dump step (`ENOTDIR … scandir 'at3-inputs/the-birthday.story'`) | Job steps pass the inputs directory (TS + both Rust runs) |
| 2 | Fixture derivation error: the t=43 sampling row pinned poseIds `wave-left`/`bow` | Run `48018399512`: both samplers agreed with each other on the u=0.5 linear midpoints of the closing lerps (keys at 42 → rest at 44) | Row corrected to the exact midpoint poseAngles, law cited in the fixture's `samplingLaw`; no code moved |
| 3 | Fixture derivation error: fix round 2's row rewrite pinned the adult's t=43 face as the default | Run `48018800730`: both samplers agreed the adult wears HAPPY (its t=9 face key; face is a step track, no later adult key) | Row corrected to happy-arc/grin/raised + openness 0.5 / raise 0.5, recorded in `samplingLaw` |

## 3. The DSL.md fix round (guide gaps only — no language change)

Coordinator: one row per §2.3 finding closed by a guide edit.
Same discipline as Batches 11/22: guide text and reference
data only; if a finding needs a language change it moves to
§2.4 instead.

| # | Finding (§2.3) | Fix (DSL.md section) |
|---|---|---|
| 1 | §1 stale kind count | §1: "the registry (§6.3), currently eighteen kinds" |
| 2 | §9 pose list stale | §9: worked diagnostic regenerated with all seventeen poses |
| 3 | `clap` vs identical-keys law | §7.2: repeating the identical key HOLDS the pose; alternate `clap` with `rest` per beat |
| 4 | follow + `smooth` trap | §3.10: `smooth` on a follow key shapes the segment STARTING at it (the glide-off), not the approach; ease onto via the preceding key |
| 5 | follow across a cut | §3.10: new paragraph — tracks global-track x into the next scene (even one not casting the member), re-aims at the active scene's ground line; nominal fallback only when the member is in no scene; the glide-off-move-ending-at-the-cut pattern named as intended |
| 6 | weather-in-room hedge | §6.3: plain law — weather is background-independent, compiles in a wall block, falls indoors as outdoors |
| 7 | §9 error rows | §9: eight new diagnostic rows (unknown prop kind in `prop` line and in `hold`, hold conflict, duplicate block scalars, missing `ground`, prop scale range, duplicate prop/member ids) |
| 8 | face-check blindness | §10: numeric face aspects documented (mouthOpenness/browRaise/eyesOpenness/gazeX/gazeY) + the happy-vs-joyful style-blindness warning + "no facing check kind" + the pose-at-exact-key-time rule |
| 9 | youngster notes | §3.11 pre-first-key parenthetical gains the youngster exception; §7.1 row gains "(Not cast by any v0.1 scene.)" + its cast face |
| 10 | hold laws unstated | §3.14: four bullets — persistence across walk/pose/jump/cuts; the prop rides the POSED right-hand anchor; all eighteen kinds holdable at hand scale; no distance check for a give |
| 11 | granular-face limits | §3.11: scalar-only qualities (bored's −0.2 brow raise, joyful's openness 1) are reachable only via the named form |
| 12 | `sky` in a wall block; scalar order | §6.3: `sky` row marked "(ignored in a `wall` block)"; block scalar order is FREE |
| 13 | interiors guidance | §6.3 "More interior laws": window wholly-on-wall rule (y + 100·scale ≤ horizon), door entrance recipe (cast/`place` at the door's x), evening room = darker colours + a lamp, sit on a flat rug unchanged, indoor scale arithmetic vs §7.3 heights |
| 14 | re-seating + presence + dialogue-across-cut | §6.4: "Re-seating a tracked member" paragraph (`place` at the cut time; first key completed with the FIRST-appearance cast x) + the forgotten-cast-line presence warning; §3.9 gains the dialogue-spans-a-cut cross-reference |
| 15 | cast facing vs walk keys | §5.2: a cast line's `facing` seeds tracked facing but does NOT by itself make generated walk keys carry a facing field |
| 16 | `pose … in` after a walk | §3.2: workaround — shorten `in` so the arrival starts after the walk's final key, or use a plain `pose` for the first gesture |
| 17 | dance snippet + framing recipe | §7.2: worked dance-a/dance-b alternation snippet; §3.10: framing recipe (centre y ≈ groundLineY − 400) |

Not fixed (recorded for a later guide round): nothing from
this round's findings — all 18 are closed above. The §2.4
language gaps are not guide-fixable and carry forward.

**Checker completion (companion to this round, not a guide
edit):** `scripts/story_check.mjs` gained the `weather`,
`fade`, `present` and `background` check kinds; `face` checks
gained the optional numeric aspects; the camera fallback
derivation was rewritten to the follow function law and fails
loud on an unknown follow member. Coordinator ruling recorded:
a `background` check may spell the flat colour field `color`
or `colour` (the model spells it `colour`). All pre-existing
assert files pass unchanged (the full assert corpus ran green
in the batch's CI runs).

## 4. Frame adoption (showcase frames)

**ADOPTED** — from run `48019170417`'s RENDER job artifacts,
after TS == Rust byte agreement in CI and the coordinator's
read-verify of all three SVGs against the fixture pins
(details in the addendum's adoption record). Frame times are
the **showcase author's** (pinned in
`examples/showcase/the-birthday.notes.md`, per
PARITY-AGENT-TEST-3 §6): gift **t = 7.5** (the instant after
the exchange — the kid holds the book, the adult is empty-
handed, the camera glide to (480, 1160, zoom 1.8) complete);
dance **t = 16** (all three members on exact pose keys: kid
dance-a, youngster dance-b, adult clap); finale **t = 43**
(the closing midpoint under the held (620, 1160, zoom 2)
framing). Reconciliation recorded: the render-prep agent had
prepared entries at t = 7 / 16 / 42 under t-suffixed file
names; those were superseded by the author's pinned times and
the gate doc's file names (`the-birthday-gift.svg`,
`the-birthday-dance.svg`, `the-birthday-finale.svg`) before
the batch's first push — the adopted set is the author's.

## Close-out addendum (Batch 29)

**Verdict: AGENT-READY, ROUND 3 — CI-green on run
`48019170417` (commit `bb6563c`), 28/28 jobs step-verified;
confirmed on run `48019811863` (close-out commit `09db39e`),
28/28 step-verified, with the adopted frames byte-gated in
full mode.**

**Five-compiler results (per story).** From the gated jobs in
run `48019170417` (AGENT-TEST-3 job: TS + Rust + CLI;
INLINE job: both page compilers):

| Story | Compilers | story_check |
|---|---|---|
| showcase `the-birthday` | 5/5 agree; == the hand-derived expectedStory exactly | 43/43 pass |
| A `the-new-room` | 5/5 agree (DERIVE-IN-CI) | 33/33 pass |
| B `storm-dance` | 5/5 agree (DERIVE-IN-CI) | 31/31 pass |
| C `the-long-walk` | 5/5 agree after the §2.1 page fix | 28/28 pass |
| D `gran-in-the-garden` | 5/5 agree (DERIVE-IN-CI) | 41/41 pass |

**Failures found by the gate, classified (honesty protocol):**
four failing runs preceded the green one — 1 compiler bug
(the agent-stories page's glide-off nominal, §2.1), 1
coordinator harness bug and 2 coordinator fixture derivation
errors (§2.5). Zero author errors; no story or assert file
was edited after landing; no check was weakened, skipped or
loosened at any point.

**Adoption record.** The 3 showcase frames, adopted from run
`48019170417`'s RENDER job (TS == Rust byte-identical in CI;
the coordinator re-verified byte equality, sizes and hashes
from the downloaded artifact before pinning):
- `the-birthday-gift.svg` (t=7.5) — 43,605 B, sha256
  `73621639…`. Read-verify: world transform
  `translate(540 960) scale(1.8) translate(-480 -1160)`;
  wall rect (0,0,1080,1560) #F3D9C8 over floor rect
  (0,1560,1080,360) #C89B6D; the only circle in the frame is
  the door knob (no sun); window/door geometry exact at their
  scales; the kid's held book rects at the SPEC-HELD anchor
  (cover (564.104115, 1435.485606, 28.6×35.2) #6741D9, pages
  #FFF4E6) and NO book rects for the empty-handed adult;
  rug drawn after the cast; no caption (the thank-you line
  starts at t=8).
- `the-birthday-dance.svg` (t=16) — 43,896 B, sha256
  `84896a05…`. Identity world transform; book rects moved to
  the dance-a right-hand anchor (cover at (616.55,
  1434.732582)); room bands, rug front, no caption (the
  youngster's line starts at 16.5).
- `the-birthday-finale.svg` (t=43) — 44,053 B, sha256
  `33861aee…`. World transform `translate(540 960) scale(2)
  translate(-620 -1160)`; book rects byte-identical to the
  gift frame's — correct, because wave-left and its rest
  midpoint move only the LEFT arm while the book rides the
  right hand; no caption (the closing line ended at t=41).

**Run history.**
- `48017876777` (commit `1686792`) — FAILURE, 26/28: the
  AGENT-TEST-3 job died at its TS dump step (coordinator
  harness bug, §2.5.1) and INLINE caught the page compiler
  bug (§2.1). The other 26 jobs green.
- `48018399512` (fix round 1, `9bc2337`) — FAILURE, 27/28:
  INLINE green; the AGENT-TEST-3 compile gate, censuses and
  story_check steps passed; two t=43 sampling pins were
  coordinator derivation errors (§2.5.2).
- `48018800730` (fix round 2, `60407aa`) — FAILURE, 27/28:
  one remaining t=43 pin (the adult's face) was a derivation
  error introduced by fix round 2 itself (§2.5.3).
- `48019170417` (fix round 3, `bb6563c`) — **SUCCESS, 28/28
  step-verified**: the full gate green; the RENDER job's
  adoption branch proved TS == Rust agreement on the three
  pending birthday frames (adopted above).
- `48019811863` (close-out commit `09db39e`) — **SUCCESS,
  28/28 step-verified**: the confirming run; the three adopted
  frames are byte-gated in full mode and hold.
