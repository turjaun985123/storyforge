# PARITY — AGENT-TEST Batch (Batch 11): the agent-readiness gate

Status: **UNVERIFIED — CI pending** (gate definition only; the batch verdict is
recorded by the coordinator in `AGENT-TEST-REPORT.md` once CI has run)

This batch is an experiment, not a feature. Batches 1–10 proved the library is
internally consistent: parts, assembly, scenes, stories, and the DSL compile
identically in TypeScript and Rust against golden fixtures. None of that
proves the thing the library exists for — that an agent who has never seen
this repository can sit down with `DSL.md` alone and write a working story.

Batch 11 tests exactly that. Four fresh author agents, who have read nothing
but the guide, write four new stories. This document is the gate those
stories must pass, the honesty protocol that makes the experiment meaningful,
and the rules for classifying and fixing whatever goes wrong. A story that
fails is not automatically a failed batch: honest friction, correctly
classified, is the batch's main product — it becomes the DSL v0.2 roadmap.

---

## 1. Subjects under test

Four stories, authored fresh for this batch, each with three files in
`examples/agent-test/`:

| # | Story | Scene | Brief (beats the story must realise) |
|---|-------|-------|--------------------------------------|
| 1 | `morning-shift` | `worker-at-dawn` | worker walks in from the left → stops mid-stage → thinks → walks on to the right and leaves |
| 2 | `the-approach` | `first-meeting` | adult walks toward the kid → stops → kid steps closer → adult waves (smooth) → kid waves back |
| 3 | `hide-and-seek` | `first-meeting` | kid walks off to the right edge → adult thinks (looks) → adult walks after the kid → both end at rest together at the right side |
| 4 | `the-farewell` | `first-meeting` | both start together → adult walks away to the left → adult turns (`face`) back → adult waves → kid waves back and stays |

Per story, the deliverables under test are:

- `examples/agent-test/<name>.story` — the DSL script, written by the author
  agent from `DSL.md` alone.
- `examples/agent-test/<name>.assert.json` — the author's own assertion file:
  `{ "story": "<name>", "checks": [ ... ] }` with **at least 3 checks**
  covering the story's main beats.
- `examples/agent-test/<name>.notes.md` — the author's friction notes (see
  §6). A notes file that says "no friction" is acceptable only if the story
  compiled clean on the author's first attempt; otherwise the notes must
  describe what actually happened.

No other files are authored by the author agents. In particular, authors do
not write fixtures, expected outputs, or compiled JSON — every expectation in
this gate is either the author's own declared assertions or a property of the
library itself (compilation, parity, ground contact).

---

## 2. Honesty protocol (blocking)

The experiment is worthless if the authors peeked. These rules are part of
the gate, not etiquette:

1. **Authors read exactly one repository file: `DSL.md`** (at the
   character-builder root). They must not read any `SPEC-*.md`, any file
   under `src/`, `tests/`, `examples/` (other than their own outputs in
   `examples/agent-test/`), `INTEGRATION-*.md`, or any golden fixture.
2. **Every author report must state what it read.** The report for each
   story lists the files the author opened. The expected list is `DSL.md`
   plus the author's own three output files. Any other entry — or a report
   that omits the reading list — fails the honesty gate for that story,
   regardless of whether the story compiles.
3. **The coordinator verifies the reading lists** against the author
   reports before running the rest of the gate, and records the verification
   in `AGENT-TEST-REPORT.md`. Verification is by report inspection; if an
   author's story uses a feature, spelling, or convention that appears
   nowhere in `DSL.md`, that is prima facie evidence of either a guide gap
   (see §7 — the author may have guessed reasonably) or an honesty breach,
   and the coordinator must resolve which before crediting the story.
4. **No coaching mid-batch.** Once an author is spawned with its brief, no
   hints, corrections, or examples beyond the brief and `DSL.md` may be
   passed to it. Questions from an author are answered only by pointing at
   `DSL.md` — and the question itself is recorded as friction.
5. **Cold review counts too.** The batch's independent cold review of
   `DSL.md` (an agent asked to find ambiguities in the guide without
   writing a story) follows the same reading rule: `DSL.md` only.

A story that passes §3–§5 but fails this section is recorded as
**INVALID — honesty**, not as a pass and not as a library failure.

---

## 3. Compile gate (blocking, per story)

For each of the four stories:

1. **TS compile:** the TypeScript DSL compiler compiles the `.story` file
   with **zero error diagnostics**. Warning diagnostics are permitted but
   must be listed in `AGENT-TEST-REPORT.md` verbatim.
2. **Rust compile:** the Rust DSL compiler compiles the same `.story` file
   with **zero error diagnostics**, under the same warning rule.
3. **The compiled story validates:** the resulting StorySpec passes
   `validateStory` with no errors in both backends.
4. **No partial output counts.** A compile that emits a story alongside any
   error diagnostic is a failure of this gate, per the DSL batch's
   no-partial-output law.

## 4. Canonical parity gate (blocking, per story)

1. **Byte-identical canonical JSON.** The canonical JSON of the compiled
   story (sorted keys, no whitespace, integral numbers without a decimal
   point, numbers pinned to 6 decimals before serialisation — the canonical
   form pinned in `PARITY-DSL.md`) must be **byte-identical** across:
   the TS compiler, the Rust compiler, and the `compile_story.mjs` CLI.
2. **Determinism.** Compiling the same script twice in the same backend
   produces identical bytes both times.
3. There is **no golden fixture for these stories and none may be created
   from a compiler's output during this batch.** Cross-backend agreement is
   the oracle; a disagreement is a compiler bug (§7), never material for a
   new fixture. (A story may be promoted to a golden fixture in a later
   batch by the usual change rules, with the promotion recorded.)

## 5. Assertion & sampling gate (blocking, per story)

The compiled story is sampled with `sampleStory` (TS) and `sample_story`
(Rust) at every time `t` named in the story's own `.assert.json`. Every
declared check must pass **in both backends**:

| Check form | Pass condition |
|---|---|
| `{ "t", "member", "field": "x", "value", "tol" }` | the member's sampled `x` differs from `value` by at most `tol` (`tol` defaults to 1 when omitted) |
| `{ "t", "member", "field": "pose", "poseId" }` | the member's sampled pose equals the named library pose on **every** pose field. Only meaningful at exact key times or during holds — an assertion of this form at an interpolated time is an author error (§7), not a sampler bug |
| `{ "t", "member", "field": "ground" }` | see §5.1 — exact, no tolerance |

Additional sampling rules:

- **Coverage:** at least 3 checks per story, and together they must touch
  every beat named in the story's brief (§1). A story whose assertions all
  sit at `t = 0` fails coverage even if every check passes.
- **Cross-backend agreement at samples:** at each asserted time, the two
  backends' sampled member states agree within the STORY batch tolerances
  (pose fields ≤ 0.01°, `x`/`scale` ≤ 0.001, placed joints ≤ 0.5 rig units).
- **No NaN, ever:** any NaN or infinite value in any sampled pose field,
  position, or joint at an asserted time fails the story outright.
- **Unknown member or pose id in an assertion file** is an author error;
  the check is recorded as failed, not silently skipped.

### 5.1 Ground checks are EXACT

A `ground` check passes only if the member stands exactly on the scene's
ground line at time `t`, read from sampled geometry — not from the rig's
reported `groundY`:

- The member's support point (the maximum, over its two ankles, of the
  placed ankle geometry; for a shod member, the drawn sole line) equals the
  scene `groundLineY` within **1e-6** — the SCENE/STORY batches' exact
  ground-contact tolerance.
- Mid-stride samples are legitimate ground checks only for the *support*
  leg; a check written against a swung foot is an author error, and the
  failure signature (support ankle exact, checked ankle lifted) must be
  recorded as such rather than "fixed" in the sampler.
- A member reported as grounded whose geometry disagrees is a sampler or
  placement bug (§7), however small the gap.

## 6. Friction notes → AGENT-TEST-REPORT → DSL v0.2 (blocking deliverable)

The four `.notes.md` files and the cold review are inputs, not verdicts.
The coordinator must:

1. **Collect** every friction item from the four notes files and the cold
   review into `AGENT-TEST-REPORT.md`, quoted or closely paraphrased, each
   attributed to its story/reviewer.
2. **Classify** each item under the §7 taxonomy (guide gap, guide error,
   author error, compiler bug, sampler bug, missing feature).
3. **Convert** every guide gap, guide error, and missing-feature item into
   a concrete **DSL v0.2 proposal**: the guide section or language rule that
   would change, and the smallest change that removes the friction. Items
   are proposals, not silent edits — `DSL.md` changes only in the fix round
   (§8) or a later batch, and the report must keep the original friction
   wording visible next to each proposal.
4. **Record the batch verdict per story** (PASS / FAIL + class / INVALID —
   honesty) and overall: the library is **agent-ready for DSL v0.1** only
   if all four stories pass §§2–5, with any fix-round changes disclosed.
   A batch where stories pass only after guide edits is recorded honestly
   as **agent-ready after guide fix-round**, naming the edits.

## 7. Failure classification (the heart of this gate)

When anything fails, classify before fixing. The classes:

| Class | Definition | How to recognise it |
|---|---|---|
| **Guide gap** | The author used (or wanted) something `DSL.md` does not define, forbid, or disambiguate, and a reasonable reader could not have known better from the guide alone | The decisive test: **if `DSL.md` doesn't forbid it and doesn't define it, it's a guide gap** — not an author error. Invented-but-plausible syntax, a verb used with an argument the guide never mentions, a reasonable reading of an ambiguous sentence |
| **Guide error** | `DSL.md` states something the compilers do not do (wrong ease rule, wrong default, wrong id list, …) | Compile a minimal script that follows the guide's statement literally; if the result contradicts the guide, the guide is wrong. Fixtures and the STORY/DSL laws outrank the guide |
| **Author error** | The story contradicts what `DSL.md` clearly states | The guide defines the rule, the story breaks it: misspelled known id after the guide lists it, a `pose` assertion at an interpolated time, a ground check on a swung foot, keys the brief didn't ask for changing the beats |
| **Compiler bug** | A script that is valid per `DSL.md` and the DSL laws fails to compile, compiles to different bytes across backends, or compiles to a story that violates the compilation law | Reproduce with a minimal script; the same input must be run through both backends — divergence between them is itself the bug signature |
| **Sampler bug** | A correctly compiled story samples wrong: ground not exact, pose at a key time not equal to the key's pose, NaN, cross-backend sample disagreement beyond §5 tolerances | The compiled canonical JSON is agreed and correct, but `sampleStory`/`sample_story` output disagrees with the STORY sampling law |
| **Missing feature** | The brief (or the story the author tried to tell) needs something DSL v0.1 deliberately does not have (dialogue, camera, a second scene, a new verb) | The author names it in friction notes, or contorts the story around its absence. Not a failure of the author or the guide — a v0.2 input |

Borderline rule: **when a failure can be read as either author error or
guide gap, it is a guide gap.** The experiment's premise is that the guide
must carry the whole burden of clarity; benefit of the doubt goes to the
reader, every time. The coordinator records the reasoning for each
borderline call in `AGENT-TEST-REPORT.md`.

## 8. Fix-round rules (blocking)

1. **Fixing the GUIDE is allowed.** In the fix round, `DSL.md` may be
   edited to close guide gaps and guide errors found by this batch. Every
   guide edit is listed in `AGENT-TEST-REPORT.md` with the friction item
   that motivated it. After a guide edit, affected stories are recompiled
   and re-gated unchanged — if a story then passes as written, it is
   credited as a pass-after-guide-fix.
2. **Fixing a story to dodge a compiler bug is FORBIDDEN.** If a story
   trips a compiler or sampler bug, the story stays exactly as written and
   the bug is fixed in the compiler/sampler. Rewriting the script to avoid
   the buggy construct — different verb, reordered statements, inlined
   walk, anything — converts a library defect into invisible friction and
   invalidates the experiment for that story.
3. **Compiler bugs are fixed as compiler bugs.** A fix lands with: the
   minimal reproducing script, the fix in the deviating backend (or both),
   and a regression case added to the DSL batch's error/compile fixtures
   under that batch's change rules — so the bug can never silently return.
   The fix is then verified by recompiling the *original, unedited* story.
4. **Story edits are allowed only for author errors** (the author — or the
   coordinator, recording the change as an author-error fix — corrects the
   script to match what the guide already said) **and for brief violations**
   (the story does not realise its assigned beats). Every story edit in the
   fix round is diffed in `AGENT-TEST-REPORT.md` with its classification.
   An edit that cannot be classified as one of these two does not happen.
5. **No re-goldening, no tolerance loosening, no check weakening.** This
   batch creates no golden fixtures (§4.3); existing fixtures, the §5
   tolerances, and the exact ground rule may not be adjusted to make a
   story pass.
6. **One consolidated fix round**, per the standing programme law: all
   guide edits, compiler fixes, and permitted story edits land together,
   CI re-runs in full, and every job from batches 1–10 must stay green —
   a fix for Batch 11 that breaks an earlier batch's gate is a regression,
   not a fix.

## 9. CI wiring expected for this gate

- A story-checker step compiles all four stories with the TS compiler, the
  Rust compiler (via the DSL dumper), and the CLI; compares canonical
  bytes; samples both backends at every asserted time; and evaluates every
  check in every `.assert.json` — reporting per story, per check, per
  backend, so a failure names its story, time, member, and backend.
- The honesty section (§2) is **not** machine-checked; the coordinator's
  verification is recorded in `AGENT-TEST-REPORT.md` and the CI verdict
  must not be reported as a full batch pass until that record exists.
- Previous batches' jobs (HEAD through DSL) run untouched and must remain
  green.

## 10. Non-coverage (explicitly not gated here)

- **Visual quality.** No pixel gate runs on these stories. Whether a story
  *looks* good is a human verdict item for the user, via the agent-stories
  viewer — recorded in `AGENT-TEST-REPORT.md` if given, never inferred
  from a green gate.
- **Story quality as writing.** The gate checks that stories realise their
  briefs' beats and that the authors' own assertions pass — not that the
  beats were well chosen or the timing well judged. Weak-but-valid stories
  pass; their weakness is friction data, not failure.
- **Performance.** Compile and sample times for four short stories are not
  measured in this batch.
- **DSL v0.2 itself.** This batch produces the v0.2 proposal list (§6.3);
  implementing any proposal is a later batch's work, apart from the guide
  clarifications permitted by §8.1.
