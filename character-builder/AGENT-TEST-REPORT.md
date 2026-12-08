# AGENT-TEST Report — Batch 11: can a fresh agent write stories from DSL.md alone?

Gate: `tests/PARITY-AGENT-TEST.md`. Spec: `SPEC-AGENT-TEST.md`.
Subjects: the four stories in `examples/agent-test/`, written by four
fresh author agents whose only repo input was `DSL.md`, plus a cold
review of `DSL.md` by a fifth agent under the same restriction.

## Headline verdict

**Agent-ready after guide fix-round.**

All four stories pass §§2–5 — honesty, compile in both backends,
canonical byte parity, and every author assertion — but only after
the fix round disclosed in §4 of this report: four compiler bugs
and one checker defect fixed in code, the F1 carried-pose
semantics aligned in both compilers, and 25 clarifying edits to
`DSL.md`. No story was edited. Per §6's labels, because the stories
pass only after guide edits, the honest headline is the
"after guide fix-round" label, with the edits named in §4.3.

Final CI evidence: run **47967330777** on commit `8859fbf` —
**11/11 jobs green, step-verified**, including the new
`agent-test` job (all 16 of its steps green) and all ten jobs from
batches 1–10 unchanged and green. The comparator's own verdict
line: *"PARITY OK — AGENT-TEST: 4 stories compile clean in TS +
Rust, canonical bytes identical, all assertion checks pass."*

## 1. Honesty record (§2 — blocking)

Each author agent's report, and the reading declaration inside each
notes file, states the same thing: **the author read exactly one
repo file, `DSL.md`**, and nothing else.

| Story | Author's declaration (from their report / notes) |
|---|---|
| morning-shift | "I read ONLY DSL.md from the repository. No other repo file was opened." |
| the-approach | "I read ONLY DSL.md … I did not read any other repo file — no spec files, no source code, no fixtures." |
| hide-and-seek | "I read ONLY DSL.md (the agent authoring guide). No SPEC files, no source code, no other repo files were opened." |
| the-farewell | "I read ONLY DSL.md, as instructed. No other repo file was opened." |
| cold review | Read `DSL.md` only, start to finish; "No story was written and no other file was read." |

Coordinator verification: every construct in the four scripts traces
to a construct `DSL.md` documents (verbs, suffixes, pose/scene ids,
the §8 example's patterns). No author used a feature, spelling, or
fact that appears only in a spec, fixture, or source file — the
strongest behavioural evidence available that the declarations are
accurate. No coaching reached any author mid-batch. **§2 passes for
all four stories and the cold review.**

## 2. Per-story verdicts (§§3–5)

All results below are from CI run 47967330777 (the fix-round head),
cross-checked in the comparator (both backends' samples) and in
`scripts/story_check.mjs` (TS sampling, geometry-read ground).
Every check passed with **diff 0** unless noted.

### morning-shift (worker-at-dawn, 12 s, 6 checks) — PASS after fix round

- Compile: TS clean, Rust clean, zero error diagnostics, no warnings.
- Canonical: byte-identical TS = Rust = CLI after the fix round
  (before it: compile error in both backends — failure F1; then a
  canonical x divergence — failure F5).
- Checks: x=120 @0 ✓ · ground @2.5 ✓ (**drawn sole** y = 1450 =
  groundLineY, diff 0 — the worker is shod; §5.1's shod rule) ·
  x=540 @4.5 ✓ · pose think @7.5 ✓ · x=540 @7.5 ✓ · x=950 @12 ✓.

### the-approach (first-meeting, 11 s, 8 checks) — PASS after fix round

- Compile: clean in both backends. One **warning** (permitted by
  §3.1, recorded verbatim): line 6 —
  `scene.cast[0].x: Cast member at x 340 with scale 1 may overflow a stage edge (estimated half-width 350 rig units) — check the assembled silhouette, or ignore if partial off-stage staging is intended.`
  (code `cast.mayOverflowStage`, from story validation; it fires on
  the scene's own cast placement, not on anything the author wrote.)
- Canonical: byte-identical after the fix round (before it: Rust
  walk keys carried a facing the TS keys did not — failure F2).
- Checks: adult x=340 @0 ✓ · adult ground @2 ✓ (support ankle
  1500, diff 0) · adult x=520 @3.5 ✓ · kid ground @5 ✓ · kid
  x=610 @5.5 ✓ · adult pose wave-right @7.5 ✓ · kid pose
  wave-right @9.5 ✓ · adult pose rest @11 ✓.

### hide-and-seek (first-meeting, 12 s, 7 checks) — PASS after fix round

- Compile: clean in both backends. One warning, verbatim as above
  except at line 2 (same `cast.mayOverflowStage` message).
- Canonical: byte-identical after the fix round (before it: walk
  key times differed in the 6th decimal — failure F3).
- Checks: kid x=700 @0 ✓ · kid x=950 @3.5 ✓ · adult pose think
  @1.5 ✓ · adult x=880 @8 ✓ · adult ground @8 ✓ (diff 0) · adult
  pose rest @12 ✓ · kid ground @12 ✓ (diff 0).

### the-farewell (first-meeting, 10 s, 6 checks) — PASS after fix round

- Compile: clean in both backends on the very first CI run. One
  warning, verbatim as above except at line 6.
- Canonical: **not** identical on the first run (the Rust hold key
  carried pose + x that the TS hold key did not — failure F4);
  byte-identical after the fix round.
- Checks: all 6 passed in both runs (sampling was never affected —
  resolution seeds missing fields from scene state identically in
  both shapes): adult x=140 @4 ✓ · adult pose wave-right @5.5 ✓ ·
  adult ground @2.5 ✓ (diff 0) · kid x=700 @8 ✓ · kid pose
  wave-right @7 ✓ · kid ground @0 ✓ (diff 0).

**Assertion coverage (§5):** each story declares ≥3 checks touching
every beat of its brief (walk targets at walk-end times, poses at
exact key/hold times, ground at standing and mid-walk times). No
pose assertion sits at an interpolated time; no ground check is
written against a swung foot. No author errors were found in any
assert file.

## 3. Failure classification (§7)

The first CI run (47965606371, commit `b647e20`) failed the
agent-test job: morning-shift did not compile in either backend,
and the other three stories each failed canonical byte parity
(their assertions all passed — sampling was never in dispute).
Two further defects surfaced inside the fix round. Every failure
is classified below; the benefit of the doubt went to the reader
in each borderline call, with the reasoning recorded.

### F1 — morning-shift did not compile in EITHER backend: `place` + `pose` at t=0 conflicted

Both compilers reported a key conflict at line 9: line 8's
`place 120 facing right` creates a key carrying the worker's scene
pose (`step`, per the place pin), and line 9's `pose rest` sets
`pose` at the same t. The compilers agreed with each other; the
story was un-compilable as written.

**Classification: guide gap** (with the remedy in the compilers).
Reasoning: DSL.md §3.7 says a place key "also carries the member's
scene pose id", and §5.1's merge rule is phrased over fields a
statement *sets*. Whether the compiler-*carried* pose participates
in conflict detection is nowhere defined — cold-review finding 19
flagged exactly this undefined area, and author friction MS1 shows
the author reasonably read `place` as setting position and `pose`
as setting pose, composing freely. Under §7's decisive test ("if
DSL.md doesn't forbid it and doesn't define it, it's a guide gap")
this cannot be an author error: the guide neither forbids the
combination nor defines the interaction. It is also not a §7
compiler bug in the divergence sense — both backends implemented
the same reading. The gap is in the *language definition* the
guide carries: the carried pose's status (authored set vs default)
was never pinned. The fix round pinned it as a **default** (see
§4.1), because that is the only reading under which the author's
natural composition works, and because a carried value the author
never wrote should not be able to veto a value the author did
write. The story was **not** edited (§8.2's spirit: the library
side absorbs the fix).

### F2 — the-approach: Rust walk keys carried `facing: 'left'` on the kid's walk; TS keys carried none

**Classification: compiler bug** (cross-backend byte divergence —
§7's signature). Root cause: the Rust compiler seeded its tracked
facing from the member's *scene* facing and passed it to the walk
generator unconditionally; the TS compiler's fixture-pinned rule
R4 passes a facing only when a *statement* authored one earlier in
the file. The kid (scene facing left) walks at t=4 with no prior
facing statement, exposing the difference. The Rust module header
even documented its deviating reading as its rule 7. Fix: Rust
gained the `facing_authored` flag and R4's exact rule (§4.1). The
story was not edited.

### F3 — hide-and-seek: Rust walk key times pinned to …334 where TS pinned …333

**Classification: compiler bug** (cross-backend byte divergence).
Root cause chain: the adult's walk (4.5 + 3.5 s, cycles 3) puts
keys at twelfths — t = 5.0833333… The Rust *story value* was the
f32 nearest the true value (5.083333492279053), but
`dump_dsl.rs` printed it with Rust's shortest-round-trip f32
formatting, which emits the text `5.0833335` — a string that sits
exactly on the canonical law's 6-decimal rounding boundary and
pins UP to 5.083334, while the TS f64 value pins DOWN to 5.083333.
The DSL batch never exposed this: its only walk uses eighths,
which are exact in binary. Fix: the dumper now rounds the stored
value to 6 decimals *before* printing (§4.1). The story was not
edited.

### F4 — the-farewell kid track: Rust's inserted hold key carried pose + x; TS's was plain, and the x-completion sat on a different key

**Classification: compiler bug** (cross-backend byte divergence).
The Rust compiler's rule 10 inserted a hold key carrying the
scene pose and seeded the t=0 key with the scene x; the TS
compiler's fixture-pinned R5 inserts a *plain* hold key, and its
R2 completes the member's *first created* key (here the kid's t=6
pose key) with the tracked x. The first run's bundle confirms the
canonical bytes differed (Rust keys[0] = {t:0, pose:'rest', x:700}
vs TS keys[0] = {t:0}, with x:700 on TS's t=6 key instead), so
the comparator flagged the-farewell alongside the-approach and
hide-and-seek. (The coordinator's first read of the failure list
truncated it at 12 lines and initially missed the the-farewell
line; the bundle diff caught it. Sampling was unaffected in both
shapes, which is why all 6 checks passed even in run 1.) Fix:
Rust aligned to R2/R5 exactly (§4.1). The story was not edited.

### F5 — morning-shift (fix round, second CI run): Rust walk x values diverged at the 5th decimal

After F1–F4 were fixed, morning-shift compiled in both backends
but its second walk (540 → 950 over 3.5 s, cycles 3) produced
x = 574.166687 in Rust vs 574.166667 in TS. **Classification:
compiler bug** (byte divergence). Root cause: at stage magnitudes
the f32 grid is coarse — near x = 574 one f32 step is ≈ 6.1e-5,
larger than the canonical law's 6-decimal pin can absorb, so the
Rust `Keyframe.x` (f32) simply cannot hold the value the f64 TS
compiler produces. Fix: Rust `Keyframe.t` and `Keyframe.x` are
now f64 (§4.1). Resolution/sampling already converted both to
f64 immediately, so no sampled value changed anywhere; all ten
prior batches' gates stayed green on the same commits. The story
was not edited.

### F6 — checker defect: `story_check.mjs` applied the footless ground rule to a shod member

**Classification: harness defect in this batch's own tooling**
(not a §7 story-failure class — no story, compiler, or sampler
misbehaved). The checker as first written read the support point
as max(ankleL.y, ankleR.y) unconditionally. PARITY-AGENT-TEST
§5.1 defines the support point for a *shod* member as the drawn
sole line; morning-shift's worker wears shoe feet, so the
ankle-based reading would have failed a correctly grounded
member (the bundle comparator already implemented §5.1
correctly). The checker was fixed to §5.1's own definition —
sole line when foot outlines are present, support ankle
otherwise. This is an alignment to the gate, not a loosening:
the tolerance stayed 1e-6 and the final run's morning-shift
ground check passes on the drawn sole (y = 1450, diff 0).

### Coordinator's own slip (disclosed, not a batch failure)

Fix-round run 47966793241 failed all 11 jobs at the strict
typecheck step: the coordinator's TS edit added a required field
to `KeyDraft` and missed the hold-key construction site
(compiler.ts:555). One-line fix (commit `415a916`); the next run
isolated the real remaining failure. Recorded here because the
batch's rule is that every CI verdict gets reported, including
the coordinator's own breakage.

## 4. The fix round (§8) — everything that changed, and why

One consolidated fix round (three commits: `fa81512`, `415a916`,
`8859fbf`), followed by this report with a second, documentation-only
wave of guide clarifications (§4.3 part 2). **No story file was
edited. No fixture was re-goldened. No tolerance was loosened, no
check weakened** — the DSL golden gate, the STORY gates, and all
other prior gates ran green on the fix-round commits unchanged.

### 4.1 Compiler / model fixes (code)

1. **Carried pose is a default (both compilers)** — fixes F1.
   `place`'s scene-pose field is now tracked as *implicit* in both
   `src/dsl/compiler.ts` (KeyDraft.implicitPose) and
   `src/wgpu/dsl.rs` (KeyBuilder.implicit_pose): an explicit pose
   statement at the same t overrides it in either order; two
   explicit poses at the same t still conflict. Minimal repro:
   morning-shift lines 8–9 themselves
   (`place 120 facing right` + `pose rest` at t=0).
2. **Rust walk facing aligned to TS R4** — fixes F2. `dsl.rs`
   gained `facing_authored`; the walk generator receives the
   tracked facing only when a statement authored one.
3. **Rust hold key + first-key completion aligned to TS R5/R2** —
   fixes F4. `dsl.rs` gained `first_key_created` (x-completion on
   the first created key, applied in the new `push_key` wrapper at
   every merge site) and `first_walk` (the hold key is plain
   unless the member's first statement is a walk starting at the
   track's earliest key). The old rule-10 scene-x seed on the t=0
   key was deleted, and both module headers (rules 3/5/7/9/10 in
   Rust, R3 in TS) now state the aligned rules.
4. **`dump_dsl.rs` numbers pinned before printing** — fixes F3.
   `num`/`num64` round the stored value to the canonical law's 6
   decimals before formatting, so a shortest-round-trip string can
   no longer land on the rounding boundary.
5. **Rust `Keyframe.t` / `Keyframe.x` are f64** — fixes F5.
   `src/wgpu/story.rs` (struct + walk generator stores),
   `src/wgpu/dsl.rs` (casts at the f32 statement boundary),
   `rust/bin/dump_dsl.rs` (`num64` in key_json),
   `rust/bin/dump_story.rs` (fixture builder + NaN literal).
   Sampling is unchanged: resolution already converted both to
   f64 on read.

**Regression coverage (§8.3):** the four unedited stories are now
permanent CI fixtures — the `agent-test` job compiles and gates
them on every run, so F1–F5 each have a standing regression test
(morning-shift covers F1/F5, the-approach F2, hide-and-seek F3,
the-farewell F4). The DSL batch's own fixture set was left
untouched: its gate structure supports exactly one canonical
script plus error cases, and the canonical script cannot express
these cases (its walk uses exact eighths and authored t=0 keys) —
the agent-test job is the regression home instead, which the
coordinator judges the stronger coverage.

### 4.2 Checker fix (harness)

6. **`scripts/story_check.mjs` ground rule aligned to §5.1** —
   fixes F6. Shod members are now read on the drawn sole line
   (new `soleLineOf` helper, mirroring the bundle producer);
   footless members still read the support ankle. Tolerance
   unchanged at 1e-6.

### 4.3 Guide edits to DSL.md (§8.1) — each with its motivating friction

Part 1 (commit `fa81512`):

| # | Edit | Motivated by |
|---|---|---|
| G1 | §3.7: a place key's scene pose is a default; an explicit `pose` at the same t overrides it (with the morning-shift-shaped example) | F1 / MS1 / CR19 |
| G2 | §4: the walk case — to smooth the first gesture after a walk, insert a `pose … smooth` key as ease carrier | MS2 / TF1 / TA1 |
| G3 | §5.1: holding a pose takes two keys (same pose at both ends); there is no `wait` verb — gaps are the pause mechanism | MS3 / MS6 / HS3 / TF2 / TA2 |
| G4 | §5.1: generated keys merge with authored keys at the same t under the disjoint-field rule; carried fields are defaults | MS4 / CR19 |
| G5 | §5.2: walk facing precision — keys carry facing only when a statement authored one; otherwise no facing field (the sampled result still shows the scene facing) | F2 / CR15 |
| G6 | §6: worker-at-dawn's worker starts frozen in `step`; `place` carries it; add `pose rest` to stand first | MS1 |
| G7 | §7.2: pose ids are character-space — `wave-right` raises the character's own right arm under either facing; there is no `wave-left` | TA5 / TF3 / CR28 |
| G8 | §9: diagnostic severities defined — errors block output, warnings (e.g. validation notes) do not | CR24 / CR17 |
| G9 | §10: the actual compile command (`node scripts/compile_story.mjs <file>`), stdout/stderr/exit-code behaviour | CR1 |

Part 2 (shipped with this report; documentation only):

| # | Edit | Motivated by |
|---|---|---|
| G10 | §2: keywords/ids are case-sensitive; member/pose ids match literally | CR4 / CR34 |
| G11 | §2: `duration` must be positive (fractions allowed) | CR3 |
| G12 | §3.2: write suffixes in the order shown (`smooth`, then `facing`) | CR9 |
| G13 | §3.3: a move's start x is the tracked x in file order; after a move the tracked x is the destination; `move` requires `over` > 0 | CR12 / CR13 / CR14 / CR23 |
| G14 | §3.5: worked micro-example of the facing step law (keys at 1 and 3) | CR16 |
| G15 | §3.7: `place` is not a reset — scale carries forward; omitted facing writes no facing field | CR18 |
| G16 | §4: there is no `linear` suffix; `smooth` on the last key is inert, not an error | CR11 / CR10 |
| G17 | §5.1: same field + same value merges silently (correcting the previous wording, which implied any same-field pair errors); ease merges/conflicts like any field | CR20 / CR21 / CR35 |
| G18 | §5.1: x may be any number — off-stage placement is legal and undiagnosed; a story with no `at` statements is legal | CR8 / CR33 |
| G19 | §5.2: statements inside a walk's span are reasserted by later walk keys; overlapping move/walk is not an error but rarely reads as intended | CR22 |
| G20 | §6: "waves forever" corrected — the adult holds the frozen `wave-right` pose, motionless | CR27 |
| G21 | §7.1: elder / round-belly-dad / tall-slim marked "not cast by any v0.1 scene" | CR32 |
| G22 | §7.2: `step` under a `move` glides with frozen legs; `sit-prep` has no seat in either built-in scene | CR30 / CR29 |
| G23 | §9: scale row now reads "validation **error** — blocks output"; rows added for missing `scene` header, `at` before `scene`, empty file | CR17 / CR25 |
| G24 | §10: the `.story` file name need not match the `story <name>` | CR2 |
| G25 | §5.4: a member's x is its ground point; distances are ground-point distances | CR31 |

Every part-2 sentence was checked against both compilers as
implemented (they state the language's rules as the compilers
enforce them today; G17 also corrects a sentence that misstated
the merge rule — a guide error, see §5).

## 5. Friction inventory (§6 pipeline) — every item, classified

Classes per §7. "Disposition" says where the item landed:
a guide edit (G# above), a v0.2 proposal (P# in §6), or both.

### 5.1 Author friction (25 items)

**morning-shift (MS):**
- MS1 Worker's scene pose is a frozen stride; `place` carries it;
  §6 warns for first-meeting but not worker-at-dawn. — **Guide
  gap.** → G6 (+G1 for the merge consequence).
- MS2 Cannot smooth the segment leaving a walk; §4 never discusses
  walk→pose transitions. — **Guide gap.** → G2.
- MS3 Hold semantics unstated: a single pose key lerps away across
  the gap; the duplicate-key pattern is only implicit in §8. —
  **Guide gap.** → G3.
- MS4 Authored statements vs generated walk keys at the same t
  unspecified; author avoided walk-boundary times rather than
  guess. — **Guide gap.** → G4.
- MS5 No character widths; edge margins and "left side" are
  guesses. — **Guide gap.** → P3.
- MS6 No `wait` verb; pauses are implicit gaps (minor). — **Guide
  gap.** → G3 (stated) + P2 (a real hold construct).

**the-approach (TA):**
- TA1 `smooth` placement is the hardest rule; every smooth
  transition costs an extra ease-carrier key, and the natural
  writing is silently wrong. — **Guide gap** (the rule is
  documented; the burden is real). → G2 (walk case) + P1
  (language-level relief).
- TA2 No "hold this pose for N seconds" statement. — **Guide
  gap.** → G3 + P2.
- TA3 `cycles` choice is guesswork: no stride length, step
  frequency, or speed guidance. — **Guide gap.** → P4.
- TA4 No character widths, so "close" is uncalibrated. — **Guide
  gap.** → P3.
- TA5 Pose mirroring under facing not stated (left-facing kid
  waving `wave-right`). — **Guide gap.** → G7.
- TA6 All timing absolute; retiming is manual arithmetic. —
  **Missing feature.** → P5.
- TA7 The auto-inserted t=0 hold key needs care with walks; a
  one-line "first statement is a later walk" example would remove
  the doubt. — **Guide gap.** → G5/G3 clarify the mechanics; the
  worked example itself → P9.
- TA8 Duration bookkeeping is entirely on the author; a
  "compute your timeline" checklist in §10 would help. — **Guide
  gap.** → P9.

**hide-and-seek (HS):**
- HS1 There is no actual hiding: no props, occlusion, crouch
  pose, or y verb; the brief's central beat was approximated in
  plain sight. — **Missing feature** (the author flagged it
  rather than inventing syntax — exactly right). → P6.
- HS2 The kid's scene facing-left is a trap: a naive walk right
  moonwalks; a walk defaulting to travel direction would remove
  it. — **Guide gap** (residual): the guide *does* warn (§5.2),
  so this is not an author error and not a plain gap — the
  friction is a language-design trap the warning only mitigates.
  Benefit of the doubt: recorded as guide gap with the design
  change going to v0.2. → P7.
- HS3 No `wait` verb; pauses are implicit and *leaky* (pose
  drifts across the gap). — **Guide gap.** → G3 + P2.
- HS4 "Together" is not expressible — only absolute x; widths
  unknown. — **Guide gap.** → P3 (+P5 for relative placement).
- HS5 All timing arithmetic is manual. — **Missing feature.**
  → P5.
- HS6 The adult's defensive `pose rest` at t=0 is boilerplate
  every calm story must carry. — **Guide gap** (minor; the guide
  does call it out, per the author). → P8 (scene defaults as
  defaults, not gotchas).

**the-farewell (TF):**
- TF1 No smooth arrival right after a walk (same root as MS2). —
  **Guide gap.** → G2.
- TF2 Holding a pose is implied, never stated as a technique. —
  **Guide gap.** → G3.
- TF3 `wave-right` on a left-facing member under-described. —
  **Guide gap.** → G7.
- TF4 `face` must precede `walk` in file order; documented but
  subtle; a turn-then-walk example would help. — **Guide gap.**
  → G5 (rule precision) + P9 (example).
- TF5 No way to pause mid-walk or turn while walking; beat
  arithmetic is manual. — **Missing feature.** → P5 (+P7 note).

**Author errors: none.** Every story compiled or failed only on
library-side defects (F1–F5); every assert file was well-formed
and brief-faithful. No story edit was needed or made.

### 5.2 Cold-review findings (35 items)

The cold review read only `DSL.md`. Severity (S/A/M) is the
reviewer's. Classification is the coordinator's, per §7.

| # | Finding (short form) | Class | Disposition |
|---|---|---|---|
| CR1 | §10: no compile command exists in the guide [S] | Guide gap | G9 — fixed |
| CR2 | §1/§10: output format & filename relationship unstated [A] | Guide gap | G9+G24 — fixed |
| CR3 | §2/§3.1: `duration` validity (positive? fractional?) unruled [A] | Guide gap | G11 — fixed |
| CR4 | §2: case sensitivity never stated [A] | Guide gap | G10 — fixed |
| CR5 | §2: number syntax edge cases (`.5`, `1e3`, signs) [M] | Guide gap | P9 (state the lexer's number form) |
| CR6 | §2: comments/blank lines before the `story` header [M] | Guide gap | P9 (one line in §3.1) |
| CR7 | §2: colon attachment (`at 1.5 :`) [M] | Guide gap | P9 (state the lexer's colon rule) |
| CR8 | §2/§9: out-of-stage x never ruled on [A] | Guide gap | G18 — fixed |
| CR9 | §3.2: `pose` suffix order unstated [A] | Guide gap | G12 — fixed |
| CR10 | §3.2/§4: `smooth` on the last key silently inert [M] | Guide gap | G16 — fixed |
| CR11 | §3.2: no `linear` keyword; guessing it errors, unstated [A] | Guide gap | G16 — fixed |
| CR12 | §3.3: `move`'s "current x" — file order or time order? [S] | Guide gap | G13 — fixed |
| CR13 | §3.3: after a `move`, is tracked x the destination? [A] | Guide gap | G13 — fixed |
| CR14 | §3.3/§9: is `move … over 0` legal? [A] | Guide gap | G13 — fixed |
| CR15 | §3.4/§5.2: `face` after a `walk` line doesn't affect that walk; the guide warns for `place` but not `face` [A] | Guide gap | G5 (rule precision) + P7 (a compiler warning would close it properly) |
| CR16 | §3.5: the `face` step-law explanation invites a misreading [A] | Guide gap | G14 — fixed |
| CR17 | §3.6/§9: is out-of-range `scale` fatal or a warning? [A] | Guide gap | G8+G23 — fixed |
| CR18 | §3.7: what `place` does *not* reset is unstated [M] | Guide gap | G15 — fixed |
| CR19 | §5.1: generated-key merging/conflict undefined [S] | Guide gap | G4 — fixed (and F1 proved it was load-bearing) |
| CR20 | §5.1: identical duplicate statements — error or merge? [A] | **Guide error** | G17 — the guide's "same field → error" wording misstated the compilers, which merge same-value silently; corrected |
| CR21 | §5.1: ease in merging — can two implied eases conflict? [A] | Guide gap | G17 — fixed |
| CR22 | §5.2: mid-walk `face`/`pose` reasserted by later walk keys; overlapping walks unaddressed [A] | Guide gap | G19 — fixed |
| CR23 | §5.1: hold-key insertion vs a first key that is a `move` start [M] | Guide gap | G13 — fixed (follows from the file-order rule) |
| CR24 | §9/§10: diagnostic severity undefined — do warnings exist? [S] | Guide gap | G8 — fixed |
| CR25 | §9: diagnostics table silent on missing `scene`, `at` before `scene`, empty file [A] | Guide gap | G23 — fixed |
| CR26 | §9: do unknown-id diagnostics always list the known ids? [M] | Guide gap | P9 (partly true today: TS lists for member+pose, Rust lists for member only — a diagnostic-consistency item, not just prose) |
| CR27 | §6: "waves forever" misdescribes a frozen pose [A] | **Guide error** | G20 — corrected |
| CR28 | §7.2: `wave-right` on a left-facing member — whose right? [A] | Guide gap | G7 — fixed |
| CR29 | §7.2: `sit-prep` documented against a seat no scene contains [A] | Guide gap | G22 — fixed |
| CR30 | §7.2: `step` + `move` (gliding frozen stride) unstated [M] | Guide gap | G22 — fixed |
| CR31 | §6: scene x is *where* on the character? [M] | Guide gap | G25 — fixed |
| CR32 | §6/§7.1: elder/round-belly-dad/tall-slim unreachable in v0.1 scenes [M] | Guide gap | G21 — fixed |
| CR33 | §5.1: story with no `at` statements — legal? [M] | Guide gap | G18 — fixed |
| CR34 | §2: id character sets / literal matching [M] | Guide gap | G10 — fixed |
| CR35 | §4: can a merged `pose … smooth` override a `move`'s ease at its start t? [M] | Guide gap | G17 — fixed (ease is a field; different eases conflict) |

Cold-review tally: 33 guide gaps, 2 guide errors (CR20, CR27),
0 author errors, 0 compiler bugs *as findings* — though CR19's
undefined area is exactly where F1 lived, and CR15's area is
where F2 lived. The reviewer's three most serious (CR1, CR19,
CR24) are all fixed in the guide; the runner-up (CR12) is fixed
too.

## 6. DSL v0.2 proposal list

Each proposal names the smallest change that would close its
friction source. Guide-only items are marked (guide); the rest
are language/compiler changes for a future batch — **not**
started here.

- **P1 — Ease on arrival.** Allow `smooth` to describe the
  segment *ending* at a key (e.g. an `arrive smooth` form, or
  ease-on-destination for `pose`), so a smooth gesture costs one
  key, not an ease-carrier plus the gesture. (Language.)
  Source: TA1, MS2, TF1.
- **P2 — A hold construct.** `at <t>: <member> hold <pose-id>
  until <t2>` (or a `wait` that pins the current pose), compiling
  to the duplicate-key pattern, so pauses read as pauses and
  cannot leak. (Language.) Source: MS3, MS6, HS3, TF2, TA2.
- **P3 — Character widths in the guide + placement sanity.**
  Publish per-preset widths (and the assembled half-width the
  validator already estimates) in §6/§7.1, with "close /
  conversation distance / edge margin" guidance in stage units.
  (Guide + data.) Source: MS5, TA4, HS4.
- **P4 — Walk pacing data.** Publish stride length and step
  frequency per preset (or a cycles-per-distance rule of thumb)
  so `cycles` is a choice, not a guess; consider an optional
  `speed` alternative to `cycles`. (Guide + data, maybe
  language.) Source: TA3.
- **P5 — Relative timing and placement.** An `after` form
  (sequenced statements / offsets from a prior statement's end)
  and relative placement (`place <member> near <other>` or
  x-offsets from another member), so retiming and "together"
  stop being hand arithmetic. (Language.) Source: TA6, HS4,
  HS5, TF5.
- **P6 — Hiding / occlusion.** Props with occlusion (stand
  behind), or a crouch/hide pose, so hide-and-seek's central
  beat is expressible. (Language + scene features.) Source:
  HS1. (Also unblocks honest `sit-prep` use: a seat prop —
  CR29's root cause.)
- **P7 — Facing ergonomics.** Two parts: (a) a compiler
  *warning* when a `face` statement cannot affect a walk it
  follows in the file (the silent file-order trap); (b) consider
  walk defaulting to facing its travel direction unless a facing
  was explicitly authored. (Compiler + language decision.)
  Source: HS2, CR15, TF4.
- **P8 — Scene starting poses as defaults, not gotchas.**
  Reconsider scenes whose cast starts in a motion/gesture pose
  (`step`, `wave-right`), or give `place`/first-key semantics
  that make the calm-start boilerplate unnecessary. (Scene
  design.) Source: HS6, MS1.
- **P9 — Guide completion pack.** The remaining one-liners:
  number syntax form (CR5), comments before headers (CR6),
  colon token rule (CR7), unknown-id diagnostics listing known
  ids consistently in both compilers (CR26), a worked
  turn-then-walk example (TF4), a "first statement is a later
  walk" example (TA7), and a §10 timeline-budget checklist
  (TA8). (Guide, + a small Rust diagnostic change for CR26.)

## 7. Gate compliance summary

- §2 honesty: verified and recorded (§1 above). **Pass.**
- §3 compile gate: zero error diagnostics in both backends for
  all four stories (final run); the three warnings are listed
  verbatim in §2. **Pass.**
- §4 canonical parity: byte-identical TS = Rust = CLI for all
  four stories (final run); double-compile determinism held in
  the producer. No golden fixture was created from compiler
  output. **Pass.**
- §5 assertions: 27/27 checks pass in the comparator (both
  backends' samples) and 27/27 in `story_check.mjs`; ground
  checks exact at 1e-6, read from geometry (drawn sole for the
  shod worker). **Pass.**
- §6 friction pipeline: all 25 author items and all 35
  cold-review findings collected and classified (§5); every
  guide-gap/guide-error item either fixed in the guide (§4.3)
  or converted to a v0.2 proposal (§6). **Done.**
- §8 fix-round rules: one consolidated round; stories unedited;
  compiler bugs fixed in the compilers with the stories
  themselves as standing regression fixtures; no re-goldening,
  no tolerance changes; batches 1–10 jobs green throughout the
  final run. **Held.**
- CI trail: `b647e20` run 47965606371 (agent-test failed: F1–F4)
  → `fa81512` run 47966793241 (all jobs red on the coordinator's
  typecheck slip, §3) → `415a916` run 47966913076 (10/11;
  agent-test failed on F5 only) → `8859fbf` run **47967330777
  (11/11 green, step-verified)**. This report and the part-2
  guide edits ship in one further commit; its CI run is the
  batch's closing verification and its number is recorded in the
  coordinator's handoff to the parent agent.

**Headline (repeated from the top): agent-ready after guide
fix-round** — the four stories pass every gate, and the price was
four compiler bugs, one checker defect, one shared semantics
alignment (F1), and 25 guide edits, all disclosed above. DSL
v0.2 work is proposed in §6 and explicitly **not** started.
