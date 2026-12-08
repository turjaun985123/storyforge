# Inline Parity — How the Pages' Own DSL Compilers Are Checked in CI

Scope: the inline-compiler layer of **SPEC-INLINE.md** (Batch 21) —
the two self-contained example pages that carry their own DSL
compilers, `examples/dsl-playground.html` and
`examples/agent-stories.html`. Every other compiler surface in this
programme (the TS `src/dsl` compiler, its Rust mirror, the CLI) has
been gated since its batch landed; the pages were not, and they
drifted — most visibly the Batch-18 expression `face` verb was
missing from both, so `the-outing` (which sets `kid face happy`)
did not compile at all on agent-stories. This gate puts both page
compilers under the same discipline as the canonical ones: for the
four canonical stories, a page's compiled output must equal the
canonical fixture's `expectedStory`, byte-for-byte under the
canonical JSON comparison, and the two expressions error cases must
be rejected by both pages.

Status of this document: **CI-GREEN** — the INLINE job is wired
and green: run `47991309057` (21/21 jobs, step-verified, artifact
comparator output `PARITY OK`), after three disclosed fix rounds
and one disclosed false-green run (`47990285505`, verdict
withdrawn — the `tee` pipe masked the comparator's exit code;
the step now propagates it). Full trail: `INTEGRATION-INLINE.md`.

Fixtures: this gate owns **no** expected stories of its own. Its
expectations are the `expectedStory` fields of the four canonical
fixtures, one per story:

| Story | Fixture | Example file |
| --- | --- | --- |
| `the-wave` (6s) | `tests/fixtures/dsl-golden.json` | `examples/the-wave.story` |
| `the-news` (7s) | `tests/fixtures/expressions-golden.json` | `examples/v04/the-news.story` |
| `the-jump` (6s) | `tests/fixtures/poses-plus-golden.json` | `examples/v05/the-jump.story` |
| `the-outing` (12s) | `tests/fixtures/scenes-golden.json` | `examples/v06/the-outing.story` |

## 1. The law being enforced

1. **One language, every compiler.** The `.story` language has one
   canonical meaning, defined by the src/ compiler and pinned by
   the batch fixtures. A page compiler is a port of that compiler,
   not a dialect: for any script in the gate corpus it must accept
   exactly what the canonical compiler accepts, reject what it
   rejects, and — on acceptance — produce the same story.
2. **Output equality is byte equality.** "The same story" means
   the canonical JSON of the page's compiled output equals the
   canonical JSON of the fixture's `expectedStory` exactly, under
   the programme's canonical comparison (sorted keys, no
   whitespace, numbers pinned to 6 decimals first, then exact byte
   equality — the `canonicalJsonLaw` every other compile gate
   uses). There is no tolerance and no field-level "close enough":
   a missing `dialogue: []`, an extra field, a face key carrying a
   partial face, or a `yOff` dropped from a jump key all fail.
3. **No page-specific exemptions.** The comparator normalises
   ONLY through the canonical comparison of law 2. If a page
   legitimately cannot emit some part of the canonical story, that
   is a divergence to be recorded as a ruling in this document
   (with the reason and the exact field scope) before the gate may
   pass — never a silent comparator special case. At the time of
   writing, **no exemptions are recorded**; the gate as defined
   expects full equality on all eight cells of the §2 matrix.
4. **Verdicts match even where wording may differ.** The pages
   are authoring surfaces and keep their own diagnostic style
   (SPEC-INLINE port law): their error message text, codes, and
   formatting are NOT pinned by this gate. What is pinned is the
   accept/reject verdict (§3) and, on acceptance, the compiled
   output (§2).
5. **Determinism.** Each page compiles each corpus script TWICE
   in fresh state; the two canonical outputs must be identical
   (the house determinism law, as in `dump_dsl.mjs` /
   `dump_agent_stories.mjs`). A page whose compiler leaks state
   between compiles fails even if the first output matched.

## 2. Compile gate (blocking, runs on every PR)

The matrix is 2 pages × 4 stories = 8 cells, all blocking:

|  | the-wave | the-news | the-jump | the-outing |
| --- | --- | --- | --- | --- |
| **playground** | == dsl-golden | == expressions-golden | == poses-plus-golden | == scenes-golden |
| **agent-stories** | == dsl-golden | == expressions-golden | == poses-plus-golden | == scenes-golden |

For each cell:

1. The harness (§5) feeds the page compiler the fixture's
   `script.text` (byte-identical to the listed example file; the
   fixture text is what is fed, so the gate cannot drift from the
   fixtures by reading a diverging file).
2. The page must ACCEPT the script (zero error diagnostics — a
   page that rejects a canonical story fails the cell, whatever
   its diagnostic says).
3. The canonical JSON of the page's compiled story must equal the
   canonical JSON of the fixture's `expectedStory`, byte-for-byte
   under law 2.

What each story exercises on the pages (why these four):

- **the-wave** — the base language: scene examples, pose/move/walk
  statements, generated walk keys, facing. The regression floor:
  both pages compiled this before the gate existed.
- **the-news** — the Batch-18 `face` verb in both forms' reach:
  named expressions on two members, face keys merged with a pose
  key at the same t, the dialogue list. The cell that was
  impossible on agent-stories before this batch.
- **the-jump** — the Batch-19 `jump` sugar: the three generated
  `yOff` keys (explicit `yOff: 0` on launch/landing, `−height` at
  the apex, ease placement) must survive the page compilers
  exactly, plus the Batch-19 pose ids (`point-right`, `jump`).
- **the-outing** — the Batch-20 multi-scene form: two custom scene
  blocks, the `scenes` cut list with the opening scene mirrored in
  `scene`, a `cut` statement, cross-scene tracked state (the kid's
  face key carrying its home-scene x into the park walk), props in
  both scenes, and dialogue on both sides of the cut. The fullest
  compile surface any page must reproduce.

## 3. Error-verdict gate (blocking, runs on every PR)

The two expressions error cases from `expressions-golden.json`
must be REJECTED by both pages:

| Case id | Script defect | Canonical diagnostic (for reference) |
| --- | --- | --- |
| `face-unknown-expression` | `face ecstatic` — unknown expression id | `dsl.unknownExpression` |
| `face-unknown-style` | `face eyes sparkly` — unknown style id | `dsl.unknownFaceStyle` |

For each case, on each page: the harness compiles the case's
script text and the gate requires (a) **no story** is produced,
and (b) **at least one error diagnostic** is reported. Nothing
else is checked: not the message text, not the code, not the line
number, not the diagnostic count (law 4). A page that silently
ignores the bad statement, treats `ecstatic` as a facing word, or
produces a story with a default face substituted fails — those
are wrong verdicts, not wording differences.

The other two expressions error cases (empty `face` statement,
same-aspect same-time conflict) are NOT gated here: the canonical
verdicts are pinned by PARITY-EXPRESSIONS §8 against the src/
compilers, and SPEC-INLINE scopes this gate's error parity to the
two id-validation cases. A page that also rejects them is
conforming; a page that accepts them is a recorded divergence for
the coverage audit (tests/PLAYER-COVERAGE.md), not a failure of
this gate.

## 4. Regression gate (blocking, runs on every PR)

1. All earlier gates re-run unchanged: PARITY-HEAD through
   PARITY-SCENES (20 jobs). This batch adds the 21st; it changes
   no earlier gate's fixtures or comparators.
2. The four source fixtures are inputs, not property of this
   gate: if one of them changes under its own batch's
   fixture-change rules, this gate's expectations move with it
   automatically (the comparator reads `expectedStory` at run
   time; nothing is copied into a second fixture). A failure
   caused by such a move is investigated against the source
   batch's change note, not "fixed" here.
3. The pages' non-compiler behaviour is untouched by this gate's
   definition: porting the `face` verb must not change what the
   pages draw for stories they already compiled (the-wave on both
   pages is the canary — its compiled output is pinned by §2, and
   its drawing remains review-only per §6).

## 5. How the harnesses run in CI

A dedicated **INLINE** job (the 21st job in
`.github/workflows/ci.yml`), Node-only — the canonical side of
every comparison is a fixture that the DSL / EXPRESSIONS /
POSES+ / SCENES jobs already gate against both src backends, so
this job needs no Rust toolchain:

1. Checkout; set up Node; install JS dependencies (the same
   steps as the other Node jobs).
2. For each page, run its **extraction harness** (a Node script
   under `scripts/`, one per page, landed with this batch): read
   the page's HTML, extract its inline module script, evaluate it
   in isolation with the DOM/fetch surface it touches at import
   time stubbed out, and call its compile entry
   (`compileStoryScript`) on each of the four fixture script
   texts (twice each, law 5) and the two §3 error-case texts.
   The harness emits a bundle JSON: per story, the page's
   canonical output string (or its rejection), per error case
   the verdict. A harness that cannot load the page or find the
   compile entry fails loudly — a page restructure that breaks
   extraction is a gate failure, not a skip.
3. Run the comparator (`scripts/compare_inline.py`, house style):
   it re-canonicalises every bundle entry with its own Python
   canon (the second-implementation check used by the other
   comparators), compares each cell against the fixture's
   `expectedStory` read live from the four fixture files, checks
   the §3 verdicts, and prints `PARITY OK` or the itemised
   failures with the first differing byte offset per failed cell.
4. Upload the bundle + comparator output as the job's parity
   artifact (`inline-parity`), as every other job does.

Local builds/tests are not run for this gate (workspace law): the
CI job is the only judge, and its verdict is reported at job/step
level like every other batch.

## 6. What a failure means

| Failure | Likely cause | Fix |
| --- | --- | --- |
| Page rejects the-outing / the-news | The `face` verb port is missing or partial on that page (the pre-batch state) | Port both face forms with tracked-face state per SPEC-INLINE; the page compiler is the fix site |
| Face keys differ (partial face, wrong combo values) | The page embedded an expression table typed from memory, or writes only the authored aspects | Keys carry complete FaceSpecs; align the page's embedded table to the expressions registry (fixture-pinned) |
| the-jump output drops `yOff` or the apex key | The page's `jump` sugar or its key-field list predates Batch 19 | Port the three-key sugar exactly (explicit 0s, apex `−height`, ease on launch+apex) |
| the-outing output lacks `scenes`, or its first entry ≠ `scene` | The page compiles only the opening scene block | Port multi-block scenes + `cut` (Batch 20 law); `scenes` present only when 2+ scenes |
| One cell differs by a single field | A page-specific omission (e.g. `dialogue` absent when empty) | Fix the page to emit the canonical field; an exemption needs a recorded ruling in §1 law 3 first — there are none |
| Error case accepted by a page | The bad id fell through to a default (facing fallback, silent ignore) | Validate expression/style ids in the page's face statement; verdict parity is §3 |
| Two compiles of one script differ | Page compiler keeps state between compiles (tracked faces, scene drafts) | Reset per-compile state in the page compiler; extraction order is not the fix |
| Harness cannot extract / entry missing | The page was restructured (script split, entry renamed) | Update the harness to the page's new shape in the same commit; the gate never skips |

## 7. Changing these fixtures

This gate has no fixtures of its own to change (§0 table): the
script texts and `expectedStory` values live in the four source
fixtures and change only under their own batches' rules
(PARITY-DSL / PARITY-EXPRESSIONS / PARITY-POSES-PLUS /
PARITY-SCENES §fixture-change sections). The corpus itself —
which stories the pages must compile — changes only with a
SPEC-INLINE change: adding a canonical story to the matrix means
adding its row/column here and naming its source fixture in the
same commit. Re-deriving any expectation from a page's failing
output to turn this gate green is forbidden, exactly as in every
other gate: the fixtures are canonical, the pages move.

## 8. Not covered by this gate (honest non-coverage)

- **Page diagnostic wording.** Message text, diagnostic codes,
  line numbers, and diagnostic counts on the pages are NOT
  pinned — §3 gates verdicts only. (The canonical compilers'
  wording stays pinned by their own batches' error gates.) A
  page whose message misleads the author while rejecting
  correctly passes this gate; wording quality is a review matter.
- **Page sampling and drawing.** This gate compares compiled
  output only. How a page samples tracks, draws faces/props,
  plays captions, or moves its camera is review-only, as with
  every player surface in this programme; the per-feature audit
  of those surfaces is tests/PLAYER-COVERAGE.md (Batch 21's
  companion deliverable), whose "implemented — review-only"
  marks are not machine claims.
- **Scripts beyond the corpus.** Only the four canonical stories
  and the two error cases go through the page compilers in CI.
  The agent-test stories, the DSL v0.2/v0.3 examples, and any
  future canonical story are gated against the src/ compilers by
  their own batches; they reach this gate only if §7's corpus
  change adds them.
- **Page UI behaviour.** Buttons, editors, file loading, playback
  transport, and the pages' fetch of example files are untested
  here; the harnesses stub that surface away (§5 step 2) by
  design.
- **The story-viewer and the export template.** Neither carries
  a compiler (the viewer plays compiled stories; the template
  embeds one), so neither appears in the §2 matrix. Their
  feature coverage is the PLAYER-COVERAGE audit's subject, not
  this gate's.
