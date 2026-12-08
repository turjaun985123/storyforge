# Episode Parity — How the First Episodes (Showcase + Agent Test Round 2) Are Checked in CI

Scope: the episode layer of **SPEC-EPISODE.md** (Batch 22) — one
fully gated showcase episode (`the-lost-kite`) and four fresh-agent
episodes (agent test round 2, the Batch 11 protocol run against the
matured library). Layered on everything before it: parts,
assembly, scenes, stories, DSL, dialogue, camera, props, render,
faces, expressions, poses+, scenes/cuts, inline parity (Batches
1–21). This batch adds no language feature; it proves the whole
stack carries real stories, written by agents who read only the
guide, and gates one of them to the standard of every earlier
batch's example.

Status of this document: **CI-GREEN (Batch 22).** The EPISODE
job passed step-verified in run **47995739625** (22/22 jobs
success on commit `0fb3bcc`): five-compiler agreement on all 5
stories, the showcase compile byte-equal to the fixture's
hand-derived `expectedStory`, brief requirement counts, all 9
act-boundary sampling rows, story_check 42 + 15 + 19 + 17 + 18
checks all passing, and the preset-measurement comparator. The
three showcase frames were adopted under §6 from run
47993851457's byte-agreeing RENDER output after full coordinator
read-throughs, and the close-out run re-verifies them as pinned
golden. The completion protocol of §10 was followed throughout:
the expectedStory was hand-derived (four derivation errors found
by the first cross-check were corrected with their laws cited,
never by capture), and every CI failure in the batch was
classified before it was fixed — see `INTEGRATION-EPISODE.md`
and `AGENT-TEST-2-REPORT.md`.

Fixture: `tests/fixtures/episode-golden.json`.

## 1. The law being enforced

1. **Two kinds of story, two kinds of gate.** The SHOWCASE is an
   artefact: hand-pinned in the fixture (script, expected story,
   samples, check pins, frame times) and reproduced byte-for-byte
   by every compiler. The four AUTHOR stories are evidence: no
   hand-pinned expectation exists or may be created — their gate
   is five-way compiler agreement plus their authors' own
   story_check asserts. Confusing the two (pinning an author
   story, or leaving the showcase unpinned) fails this batch's
   own law.
2. **Five compilers.** TS (`src/dsl`), Rust (`src/wgpu/dsl.rs`),
   the CLI (`scripts/compile_story.mjs`), and the two inline page
   compilers (playground + agent-stories, via the Batch 21
   extraction harnesses). One language, five implementations:
   the canonical JSON comparison (sorted keys, no whitespace,
   6dp pinning, then exact byte equality) is the only comparison
   anywhere in this gate — no per-compiler exemptions.
3. **Honesty protocol (Batch 11, restated).** Author stories are
   edited after landing ONLY for author error or brief
   violation, never to dodge a compiler bug. A suspected bug is
   reported (author's notes, then `AGENT-TEST-2-REPORT.md`) and
   fixed in the compiler; the story stands. The showcase has no
   such protection — it was authored with full spec access, so a
   showcase/compiler disagreement is resolved on whichever side
   is wrong, with the reason recorded.
4. **Brief compliance is compiled, not read.** The showcase
   requirements (fixture `showcaseRequirements`: 3 scenes,
   ≥6 dialogue lines, ≥4 expression changes, a walk inside each
   scene, ≥1 jump, a camera move, a zoomed finale, ≥3
   characters, registered props only) are counted from the
   COMPILED story — its `scenes` list, `dialogue` list, face
   keys, walk-generated keys, yOff keys and camera track — never
   from reading the script prose.
5. **No invented props.** The kite is not a prop kind and must
   not compile as one (the closed Batch 15 registry). It is
   carried by dialogue + the jump/reach beat; the gap is
   recorded in the fixture's `languageGaps` for a later batch.
   A green made by extending the registry inside this batch is
   a props-gate failure, not an episode-gate pass.

## 2. Compile gate (blocking, runs on every PR)

- **Showcase (pinned).** Compile the fixture's `script.text`
  (byte-identical to `examples/showcase/the-lost-kite.story`)
  with all five compilers. Each result's canonical JSON must
  equal the fixture's `expectedStory` byte-for-byte — including
  the 3-entry `scenes` list with both cuts, the ≥6-line sorted
  `dialogue`, the face keys deep-equal to the expressions
  registry entries they name, the jump's three yOff keys
  (Batch 19 shapes), the walk keys inside each scene, and the
  camera track (move + zoom keys, Batch 14 shapes).
- **Author stories (DERIVE-IN-CI).** Compile each of the four
  `examples/agent-test-2/*.story` files with all five compilers.
  All five canonical outputs must be byte-identical to EACH
  OTHER, and each compiler must be deterministic (compiling
  twice gives identical bytes — the house determinism law).
  No output is pinned in the fixture; agreement among five
  independent implementations, plus §4's author asserts, is the
  evidence. A five-way disagreement is investigated as a
  compiler bug or an author error — never resolved by editing
  the story to the majority output (§1 law 3).
- **Brief gate (showcase).** The §1 law 4 counts are computed
  from the compiled showcase and checked against
  `showcaseRequirements`. Any shortfall is a showcase author
  error: the script is fixed and the fixture re-derived, with
  the reason recorded.

## 3. Sampling gate (blocking, runs on every PR — showcase only)

Sample the compiled showcase with both samplers at the fixture's
`sampling` rows (act boundaries, per the fixture's
`samplingLaw`: opening, both cut boundaries as before/at pairs,
the jump apex, a mid-camera-move sample, and t = duration) and
compare every pinned field: active scene name, per-member
presence, x, pose (id or exact inline pose), face style ids +
expression name, yOff where load-bearing, the active dialogue
list, and the sampled camera where load-bearing. The pins that
carry the batch:

- **Cut boundaries:** the scene flips exactly at each cut's t
  (Batch 20 law), and the kid's sad face + grounded state at the
  second cut are the global track's values carried across it —
  not the home cast's defaults and not a residual yOff from the
  park jump (per-key yOff law, Batch 19).
- **Jump apex:** yOff equals exactly −height at the apex key,
  the pose is the segment's value at that t, and the surprised
  face (keyed at the gust) is active.
- **Finale:** the sampled camera at t = duration has the
  closing zoom in force with the Batch 14 clamp applied, and
  the closing dialogue line is the active one.

Author stories are not sampled by this gate (their §4 asserts
sample them through story_check, which is their evidence).

## 4. story_check gate (blocking, runs on every PR)

- **Showcase:** `scripts/story_check.mjs` against
  `examples/showcase/the-lost-kite.story` with its assert file
  must pass **≥20 checks** covering the key beats (scene at each
  act, surprised face at the gust, yOff at the apex, sad face
  after the cut, closing line active, final camera state). At
  completion the load-bearing checks are pinned in the fixture
  (`storyCheckPins`, the scenes-golden precedent) so the shipped
  assert file and this gate cannot drift apart.
- **Author stories:** each `examples/agent-test-2/*.assert.json`
  must carry **≥10 checks** and all must pass against its own
  story. These checks are the author's own reading of their
  brief; a failing check is classified (author error vs
  compiler bug) in `AGENT-TEST-2-REPORT.md` before anything is
  edited, per §1 law 3.

## 5. Inline corpus gate (blocking, runs on every PR)

`scripts/compare_inline.py`'s corpus grows by all five stories
of this batch (the Batch 21 mechanism, PARITY-INLINE §2): the
showcase cell compares both pages against this fixture's
`expectedStory`; the four author cells compare both pages
against the TS/Rust/CLI agreement output of §2. The INLINE job
stays green only if the extended corpus passes whole — a page
that cannot compile an episode (e.g. a verb the port missed)
fails here, which is precisely the drift Batch 21 exists to
catch.

## 6. SVG frame adoption (blocking for the render surface; the batch's adoption run)

Three new golden frames, one per act beat (fixture `frames`):
`the-lost-kite-gust.svg` (jump apex, surprised, park),
`the-lost-kite-sad.svg` (sad, grounded, home after the cut),
`the-lost-kite-finale.svg` (zoomed happy ending). Times are
chosen by the showcase author and pinned in the fixture at
completion. Each frame is adopted under the PARITY-RENDER §2
protocol via the §9 fixture-change path:

1. In the adoption CI run, both renderers generate each frame
   fresh (the showcase compiled, sampled/rendered at its t).
2. **Precondition: TS and Rust outputs agree byte-for-byte**
   per frame; a divergent frame adopts nothing.
3. The coordinator READS each generated SVG in full and
   verifies it against its fixture `pins` — in particular: the
   gust frame's kid is airborne by exactly the jump height
   with the surprised face entries after its head; the sad
   frame's scene is home with the sad face and no residual
   yOff; the finale frame's world-group transform is
   NON-identity with the clamped zoomed camera (the programme's
   first pinned non-static-camera frame, closing the item open
   since Batches 14/16), caption state matching the dialogue
   windows at that t.
4. Only then are the bytes copied to `tests/fixtures/render/`
   and each frame's `sha256`/`byteLength` filled — in this
   fixture AND in the matching `render-golden.json` entries
   (which also gain the `theLostKiteScript` block; coordinator
   wiring, the theOutingScript pattern) — and the
   pinned-verification run must pass with PARITY-RENDER §3's
   byte gate extended to all three frames. Until that run
   passes, the render surface for these frames is not green
   and the batch report must say so.

## 7. Honesty protocol for author stories (the round-2 rules)

- Author agents read ONLY `DSL.md` plus their brief. What they
  could not express is data (their `.notes.md`), classified in
  `AGENT-TEST-2-REPORT.md` as compiler bug / guide gap /
  language gap — the friction loop is a deliverable of this
  batch, not a by-product.
- An author story that fails to compile is a FINDING, not a
  defect to be edited away: the failure is classified first.
  Compiler bug → fixed in the compiler (both backends + pages
  as applicable), story untouched. Guide gap → `DSL.md` is
  edited; the story is re-run as-is. Author error / brief
  violation → the story may be edited, with the edit and its
  reason recorded in the report.
- The four `.notes.md` files and each story's landed sha256
  (recorded in the fixture at completion) are the audit trail:
  any post-landing change to an author story without a recorded
  classification fails this gate on review.

## 8. Regression gate (blocking, runs on every PR)

All earlier gates re-run unchanged: PARITY-HEAD through
PARITY-INLINE, including the agent-test gate (Batch 11's four
stories stay exactly as they were). This batch is additive —
new stories, new fixture, new frames; no earlier fixture's
canonical bytes move, no earlier story gains or loses a field.
If an earlier compile or sample moves, the failure belongs to
that batch's gate; fixtures are not re-derived to match a
drifted model.

## 9. What a failure means

| Failure | Likely cause | Fix |
| --- | --- | --- |
| Five compilers disagree on an author story | A compiler (usually an inline page) missed a verb/feature the story uses, or a real canonical-compiler divergence | Classify per §7: fix the compiler that diverges from the pinned laws; never edit the story to the majority |
| Showcase compile ≠ fixture `expectedStory` | Showcase edited without re-deriving the fixture, or a compiler regression | Re-derive per §10 if the script change was intended; otherwise the failing batch's gate owns it (§8) |
| Brief counts short (dialogue / faces / walks) | Showcase author error | Fix the SCRIPT, re-derive the fixture, record the reason (§2 brief gate) |
| Kid grounded at the gust sample, or sad face missing after cut 2 | yOff/face state reset at the cut, or the jump keys misplaced | Global-track law (Batch 20 §1 law 3) + per-key yOff (Batch 19): state resolves at absolute t |
| Finale camera at zoom 1 | Camera track dropped, or the move/zoom keys compiled as a `set` | Batch 14 law: move interpolates from the tracked state; verify the compiled camera track first |
| A `kite` prop kind compiles | The closed registry was extended inside this batch | Revert the registry change; the kite is dialogue + jump (§1 law 5) |
| An author assert fails | Author error, guide gap, or compiler bug — unknown until classified | Classify in AGENT-TEST-2-REPORT.md FIRST (§7); the fix follows the class, not the symptom |
| Frame adoption read-through fails (wrong scene/face/camera in the SVG) | Sampler or renderer divergence the byte-agreement precondition cannot see | Adoption refused for that frame; fix the surface, regenerate, re-read (§6) |

## 10. Completing and changing these fixtures

This fixture starts as a SCAFFOLD by design (the showcase and
author stories are sibling deliverables of this batch). The
coordinator completes it in this order, recording each step in
the batch report: (1) copy the landed showcase `script.text`
verbatim + line map; (2) verify `showcaseRequirements` against
the compiled story (§2 brief gate); (3) HAND-DERIVE
`expectedStory` from the script under the pinned compiler laws
and cross-check against the TS compiler — a disagreement is a
derivation error or a compiler bug, resolved with the reason
recorded (the Batch 18 §5 / Batch 20 §3 precedent); blind
capture of a compiler's output as the expectation is
forbidden; (4) fill the sampling rows per the fixture's
`samplingLaw`; (5) pin the story_check set + the three frame
times; (6) run the §6 adoption; (7) record the author stories'
landed sha256 values; (8) flip the status lines of fixture and
this document to CI-green with run ids only after a
step-verified green EPISODE run.

After completion, the laws, story source and expectations in
`episode-golden.json` change only with a SPEC-EPISODE (or
upstream spec) change, with the change note stating which law
moved. The author-story entries change only to record evidence
(new sha256 after a §7-classified edit). The three frames, once
adopted, change only by re-running the §6 protocol in full.
Re-deriving any expectation from a failing run's output to turn
this gate green is forbidden.

## 11. Not covered by this gate (later batches / review-only)

- **The kite as an object.** No prop, no held item, no string —
  the language gap is recorded in the fixture; a custom-prop /
  held-object batch is the natural successor, not a fix round
  here.
- **Author-story sampling pins.** Author stories are gated by
  compile agreement + their own asserts (§§2/4); no sampling
  table is pinned for them, by design (evidence, not artefact).
- **Guide-gap fixes.** `DSL.md` edits from the friction loop
  are verified by the report's classification and the NEXT
  agent test, not by this gate; this gate never re-authors a
  story against an edited guide within the same round.
- **Players beyond the inline compilers.** Story-viewer /
  export-template playback of the episodes is review-only, as
  with every player surface in this programme; the machine
  gates are §§2–6.
- **Audio, timing-to-voice, and MP4 export.** Episodes here are
  gated as compiled/sampled/rendered-frame stories; the
  production pipeline (voice, final render on the user's PC)
  is outside this library gate.
