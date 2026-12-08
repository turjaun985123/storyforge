# Agent-Test-3 Parity — How Agent Test Round 3 (Batch 29) Is Checked in CI

Scope: the agent-test layer of **SPEC-AGENT-TEST-3.md** (Batch 29) —
four fresh-agent episodes (round 3 of the Batch 11 protocol) plus one
guide-only showcase episode (`the-birthday`), all written against the
matured library: Batches 23–28 surface (props+/youngster/`bored`,
camera follow, weather + fade cuts, held props, interiors, poses 17,
registry derivation). Layered on everything before it: parts,
assembly, scenes, stories, DSL through v0.3, dialogue, camera +
follow, props, render, faces, expressions, poses+, scenes/cuts,
inline parity, episodes, props+, camera-follow, weather, held,
interiors, poses2 (Batches 1–28). This batch adds no language
feature; it proves the Batch 23–28 surface carries real stories
written by agents who read only the guide, and gates the showcase
to the standard of every earlier batch's example.

Status of this document: **CI-GREEN (Batch 29 closed).** The
gate below passed in full on run `48019170417` (28/28 jobs,
step-verified): five-compiler agreement on all five stories
(the showcase byte-equal to the fixture's hand-derived
expectedStory), brief censuses, the sampling gate, 176/176
story_check assertions, and the three showcase frames adopted
from that run's RENDER artifacts (byte-gated in full mode from
the confirming run on). Verdict and full classification:
`AGENT-TEST-3-REPORT.md` — AGENT-READY, ROUND 3; 1 compiler
bug found and fixed, 0 author errors, 18 guide findings
closed, 3 coordinator-side errors recorded openly.

Fixture: `tests/fixtures/agent-test-3-golden.json`.

## 1. The law being enforced

1. **Two kinds of story, two kinds of gate.** The SHOWCASE
   (`the-birthday`) is an artefact: hand-pinned in the fixture
   (script, expected story, samples, check pins, frame times) and
   reproduced byte-for-byte by every compiler. The four AUTHOR
   stories are evidence: no hand-pinned expectation exists or may
   be created — their gate is five-way compiler agreement plus
   their authors' own story_check asserts. Confusing the two
   (pinning an author story, or leaving the showcase unpinned)
   fails this batch's own law. (Batch 22 §1 law 1, restated.)
2. **Five compilers.** TS (`src/dsl`), Rust (`src/wgpu/dsl.rs`),
   the CLI (`scripts/compile_story.mjs`), and the two inline page
   compilers (playground + agent-stories, via the Batch 21
   extraction harnesses). One language, five implementations: the
   canonical JSON comparison (sorted keys, no whitespace, 6dp
   pinning, then exact byte equality) is the only comparison
   anywhere in this gate — no per-compiler exemptions.
3. **Honesty protocol (Batches 11/22, restated).** Author stories
   are edited after landing ONLY for author error or brief
   violation, never to dodge a compiler bug. A suspected bug is
   reported (author's notes, then `AGENT-TEST-3-REPORT.md`) and
   fixed in the compiler; the story stands. Guide edits happen
   only in the fix round, after classification. The showcase has
   no such protection — it was authored guide-only but is the
   batch's artefact, so a showcase/compiler disagreement is
   resolved on whichever side is wrong, with the reason recorded.
4. **Brief compliance is compiled, not read.** The showcase
   requirements (fixture `showcaseRequirements`: one room scene
   dressed with rug + window, a book held and given as a gift,
   a dance + clap celebration, happy/joyful faces, a camera zoom
   at the gift moment, ≥30 story_check checks) are counted from
   the COMPILED story — its `scenes` list, `dialogue` list, face
   keys, hold keys, pose keys and camera track — never from
   reading the script prose. Author-brief feature requirements
   (§2) are likewise counted from each author story's compiled
   output and recorded in the report; for author stories the
   counts are classification evidence (§7), not a second pin.
5. **The Batch 23–28 surface is the test target.** Every author
   brief mandates features from that surface (interiors, held
   give, weather + fade, camera follow, dance poses, youngster,
   multi-scene cuts). A story that avoids its brief's mandated
   features is a brief violation even if it compiles clean; a
   feature that cannot be expressed is a language-gap finding,
   recorded — never worked around by extending the language
   inside this batch.

## 2. Compile gate (blocking, runs on every PR)

- **Showcase (pinned).** Compile the fixture's `script.text`
  (byte-identical to `examples/showcase/the-birthday.story`)
  with all five compilers. Each result's canonical JSON must
  equal the fixture's `expectedStory` byte-for-byte — including
  the room scene's background value, the hold keys (book held,
  then the give: giver `hold: null` + receiver `hold: "book"`
  at the same t), the dance/clap pose keys, the face keys
  deep-equal to the expressions registry entries they name, and
  the camera track with the zoom at the gift moment.
- **Author stories (DERIVE-IN-CI).** Compile each of the four
  `examples/agent-test-3/*.story` files with all five compilers.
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
- **Brief census (authors).** For each author story, the
  mandated features of its brief are counted from the compiled
  story and recorded in `AGENT-TEST-3-REPORT.md`:
  - **A `the-new-room`** — ≥1 scene whose background kind is
    `room`; window, door and rug props all placed; ≥1 hold key
    and a same-t give pair; ≥1 of bow/clap/shrug in the pose
    keys; ≥1 dialogue line; ≥2 face keys.
  - **B `storm-dance`** — ≥1 scene with `weather` set; ≥1 cut
    carrying `fade`; dance-a AND dance-b both present in the
    pose keys (alternation is the author's assert to prove);
    ≥1 camera key beyond the seed; ≥1 dialogue line sampled
    active in each scene.
  - **C `the-long-walk`** — ≥1 camera key with `follow` set;
    a hold key whose kind stays resolved across the walk; ≥2
    scenes (a cut); a give pair after the cut; ≥1 joyful face
    key.
  - **D `gran-in-the-garden`** — 3 scenes with ≥1 room and ≥1
    outdoor; elder, kid and youngster all in the union cast;
    a `watering-can` hold key in an outdoor scene; ≥1 sit or
    kneel pose key; ≥1 dialogue line whose window spans a cut.

## 3. Sampling gate (blocking, runs on every PR — showcase only)

Sample the compiled showcase with both samplers at the fixture's
`sampling` rows (chosen by the coordinator at completion per the
fixture's `samplingLaw`: opening, the gift moment as before/at
pair, a dance-beat midpoint, the final-zoom sample, and
t = duration) and compare every pinned field: active scene name,
per-member presence, x, pose (id or exact inline pose), face
style ids + expression name, resolved `hold` where load-bearing
(the presence law: the field exists iff a hold key exists at or
before t), the active dialogue list, and the sampled camera
where load-bearing. The pins that carry the batch:

- **The give:** at the gift t the receiver's sampled `hold`
  flips from absent/null to the book and the giver's flips to
  `null` — the step track resolves at absolute t, on both
  members, in the same sample row pair.
- **Dance midpoint:** a sample strictly between a dance-a key
  and a dance-b key pins the lerped joint angles (pose is a
  lerp track, not a step) — the Batch 28 symmetric-midpoint
  precedent.
- **Finale:** the sampled camera at t = duration has the
  closing zoom in force with the Batch 14 clamp applied.

Author stories are not sampled by this gate (their §4 asserts
sample them through story_check, which is their evidence).

## 4. story_check gate (blocking, runs on every PR)

- **Showcase:** `scripts/story_check.mjs` against
  `examples/showcase/the-birthday.story` with its assert file
  must pass **≥30 checks** covering the key beats (room scene
  at t=0, hold before/at/after the give, dance poses at their
  key times, the gift-moment line active, final camera state).
  At completion the load-bearing checks are pinned in the
  fixture (`storyCheckPins`, the scenes-golden precedent) so
  the shipped assert file and this gate cannot drift apart.
- **Author stories:** each `examples/agent-test-3/*.assert.json`
  must carry **≥15 checks** (SPEC-AGENT-TEST-3 brief floor) and
  all must pass against its own story. These checks are the
  author's own reading of their brief; a failing check is
  classified (author error vs compiler bug vs guide gap) in
  `AGENT-TEST-3-REPORT.md` before anything is edited, per §1
  law 3.

## 5. Inline corpus gate (blocking, runs on every PR)

`scripts/compare_inline.py`'s corpus grows by all five stories
of this batch (the Batch 21 mechanism, PARITY-INLINE §2): the
showcase cell compares both pages against this fixture's
`expectedStory`; the four author cells compare both pages
against the TS/Rust/CLI agreement output of §2. The INLINE job
stays green only if the extended corpus passes whole — a page
that cannot compile a round-3 story (e.g. a `wall` line, a
`hold` verb, a fade cut or a follow key the port missed) fails
here, which is precisely the drift Batch 21 exists to catch.

## 6. SVG frame adoption (blocking for the render surface; the batch's adoption run)

Three new golden frames, all from the showcase (fixture
`frames`): `the-birthday-gift.svg` (the give moment),
`the-birthday-dance.svg` (a dance beat), `the-birthday-finale.svg`
(the final zoom). Times are chosen by the showcase author and
pinned in the fixture at completion. Each frame is adopted under
the PARITY-RENDER §2 protocol via the §10 fixture-change path:

1. In the adoption CI run, both renderers generate each frame
   fresh (the showcase compiled, sampled/rendered at its t).
2. **Precondition: TS and Rust outputs agree byte-for-byte**
   per frame; a divergent frame adopts nothing.
3. The coordinator READS each generated SVG in full and
   verifies it against its fixture `pins` — in particular: the
   gift frame shows the `held:book` entry immediately after the
   receiver's hand entries and no held entry on the giver; the
   dance frame's celebrating member is in the pinned dance
   state with the room background (wall/floor bands, NO sun)
   behind the cast; the finale frame's world-group transform
   is NON-identity with the clamped zoomed camera, caption
   state matching the dialogue windows at that t.
4. Only then are the bytes copied to `tests/fixtures/render/`
   and each frame's `sha256`/`byteLength` filled — in this
   fixture AND in the matching `render-golden.json` entries
   (which also gain the `theBirthdayScript` block; coordinator
   wiring, the theLostKiteScript pattern) — and the
   pinned-verification run must pass with PARITY-RENDER §3's
   byte gate extended to all three frames. Until that run
   passes, the render surface for these frames is not green
   and the batch report must say so.

## 7. Classification rules (the round-3 honesty protocol)

Every failure, friction item and post-landing edit in this batch
is classified in `AGENT-TEST-3-REPORT.md` under exactly one class
before anything is fixed:

| Class | Meaning | Permitted response |
| --- | --- | --- |
| **Compiler bug** | A compiler/sampler/checker disagrees with the pinned laws or with the other four compilers on a lawful script | Fix the compiler (both backends + pages as applicable); the story stands untouched |
| **Author error** | The script/assert violates the DSL's own laws as documented in DSL.md (bad syntax, impossible check, misread law) | The story/assert may be edited; the edit and its reason are recorded |
| **Brief violation** | The story compiles and its asserts pass, but a §2 mandated feature of its brief is absent | The story may be edited to meet the brief; recorded |
| **Guide gap** | DSL.md is unclear, incomplete or contradictory on a point the author needed (incl. the cold review's findings) | DSL.md is edited in the fix round; the story is re-run as-is |
| **Language gap** | The brief's intent cannot be expressed in the language at all | Recorded in the fixture's `languageGaps` for a later batch; NO language extension inside this batch |

- Author agents read ONLY `DSL.md` plus their brief. What they
  could not express is data (their `.notes.md`), classified per
  the table — the friction loop is a deliverable of this batch,
  not a by-product.
- The cold review (`examples/agent-test-3/DSL-REVIEW-3.md`) is
  guide-only by construction: a fresh reader, DSL.md only, the
  Batch 23–28 surface in scope. Its findings enter the same
  classification table; the review itself is evidence and is
  not edited after landing.
- An author story that fails to compile is a FINDING, not a
  defect to be edited away: the failure is classified first.
- The five `.notes.md` files (four authors + showcase), the
  cold review, and each story's landed sha256 (recorded in the
  fixture at completion) are the audit trail: any post-landing
  change to an author story without a recorded classification
  fails this gate on review.

## 8. Regression gate (blocking, runs on every PR)

All earlier gates re-run unchanged: PARITY-HEAD through
PARITY-POSES2, including the agent-test gates (Batches 11/22's
nine stories stay exactly as they were) and the Batch 28
registry tripwire. This batch is additive — new stories, new
fixture, new frames; no earlier fixture's canonical bytes move,
no earlier story gains or loses a field. If an earlier compile
or sample moves, the failure belongs to that batch's gate;
fixtures are not re-derived to match a drifted model.

## 9. What a failure means

| Failure | Likely cause | Fix |
| --- | --- | --- |
| Five compilers disagree on an author story | A compiler (usually an inline page) missed a Batch 23–28 verb/feature the story uses, or a real canonical-compiler divergence | Classify per §7: fix the compiler that diverges from the pinned laws; never edit the story to the majority |
| Showcase compile ≠ fixture `expectedStory` | Showcase edited without re-deriving the fixture, or a compiler regression | Re-derive per §10 if the script change was intended; otherwise the failing batch's gate owns it (§8) |
| Brief counts short (showcase) | Showcase author error | Fix the SCRIPT, re-derive the fixture, record the reason (§2 brief gate) |
| Author brief census short (§2) | Brief violation, guide gap, or language gap — unknown until classified | Classify in AGENT-TEST-3-REPORT.md FIRST (§7); the fix follows the class |
| Receiver holds nothing at the gift sample, or the giver still holds the book | Hold step track resolved per-scene instead of at absolute t, or the give pair compiled to one member only | Batch 26 law: `hold` is a global step track; both statements at the give t are ordinary keys on their own members' tracks |
| Room frame shows a sun, or horizon sky/ground colours | Room background rendered through the horizon path | Batch 27 law: a room is wall/floor bands and never a sun — the model variant, not a colour choice |
| Follow camera static during the long walk (author C) | Follow key sampled as a static centre | Batch 24 law: a follow key's centre is a function of t, evaluated at sample time |
| An author assert fails | Author error, guide gap, or compiler bug — unknown until classified | Classify FIRST (§7); the fix follows the class, not the symptom |
| Frame adoption read-through fails (wrong scene/hold/camera in the SVG) | Sampler or renderer divergence the byte-agreement precondition cannot see | Adoption refused for that frame; fix the surface, regenerate, re-read (§6) |

## 10. Completing and changing these fixtures

This fixture starts as a SKELETON by design (the five stories,
the cold review and this gate are sibling deliverables of this
batch; the stories had not landed when the skeleton was
written). The coordinator completes it in this order, recording
each step in the batch report: (1) copy each landed story's
`script.text` verbatim + line map (author stories AND the
showcase); (2) run the §2 brief gate (showcase) and brief
census (authors) against the compiled stories; (3) HAND-DERIVE
the showcase `expectedStory` from the script under the pinned
compiler laws and cross-check against the TS compiler — a
disagreement is a derivation error or a compiler bug, resolved
with the reason recorded (the Batch 18 §5 / Batch 20 §3
precedent); blind capture of a compiler's output as the
expectation is forbidden; author stories keep
`expectedStory: "DERIVE-IN-CI"` permanently; (4) fill the
sampling rows per the fixture's `samplingLaw`; (5) pin the
showcase story_check set + the three frame times; (6) run the
§6 adoption; (7) record every story's landed sha256; (8) flip
the status lines of fixture and this document to CI-green with
run ids only after a step-verified green AGENT-TEST-3 run.

After completion, the laws, story source and expectations in
`agent-test-3-golden.json` change only with a SPEC-AGENT-TEST-3
(or upstream spec) change, with the change note stating which
law moved. The author-story entries change only to record
evidence (new sha256 after a §7-classified edit). The three
frames, once adopted, change only by re-running the §6 protocol
in full. Re-deriving any expectation from a failing run's output
to turn this gate green is forbidden.

## 11. Not covered by this gate (later batches / review-only)

- **Author-story sampling pins.** Author stories are gated by
  compile agreement + their own asserts (§§2/4); no sampling
  table is pinned for them, by design (evidence, not artefact).
- **Guide-gap fixes.** `DSL.md` edits from the friction loop
  (incl. DSL-REVIEW-3 findings) are verified by the report's
  classification and the NEXT agent test, not by this gate;
  this gate never re-authors a story against an edited guide
  within the same round.
- **Players beyond the inline compilers.** Story-viewer /
  export-template playback of the round-3 stories is
  review-only, as with every player surface in this programme;
  the machine gates are §§2–6.
- **Held-prop orientation.** The Batch 27 open item (a held
  prop's authored asymmetry vs the holder's facing) stays a
  design question for a future batch; round 3 gates the hold
  track and the entry placement, not prop handedness.
- **Audio, timing-to-voice, and MP4 export.** Round-3 episodes
  are gated as compiled/sampled/rendered-frame stories; the
  production pipeline (voice, final render on the user's PC)
  is outside this library gate.
