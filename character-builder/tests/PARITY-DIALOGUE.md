# Dialogue Parity — How `say` and Captions Are Checked in CI

Scope: the dialogue layer of **SPEC-DIALOGUE.md** (Batch 13) — the `say`
verb, the `StorySpec.dialogue` array, active-line sampling, and the caption
player law — layered on the v0.2 language (SPEC-DSL.md + SPEC-DSL-V02.md,
Batches 10/12). The canonical script (the-wave plus three `say` lines) must
compile in **both** backends to exactly the story pinned in
`tests/fixtures/dialogue-golden.json`; `sampleStory` must report exactly
the pinned active lines at the pinned times; four broken scripts must
produce the pinned diagnostics in both backends; and every pre-dialogue
script must compile to **byte-identical** output. Speech is the first
story data that is not a keyframe: if the two compilers disagree about a
line's text, timing, or order — or if adding speech perturbs a single
keyframe — subtitled renders in preview (TS) and final render (Rust)
would show different words, and every prior gate's bytes would be void.

Status of this document: **UNVERIFIED — CI pending** (written with the
batch; no local builds/tests were run). The expected story in the fixture
is copied from `dsl-golden.json` (the CI-green the-wave expectation) plus
the hand-pinned dialogue array; the sampling table and error expectations
are derived by hand from SPEC-DIALOGUE's interval law — never captured
from a compiler or sampler run.

## 1. The law being enforced

1. **Dialogue is additive and inert.** `say` appends a `DialogueLine`
   `{memberId, text, start, duration}` and nothing else: it never touches
   a member track, never creates a key, never changes tracked state
   (SPEC-DIALOGUE compilation law). A script without `say` compiles to
   the identical story as before, with `dialogue: []`.
2. **One canonical order.** `StorySpec.dialogue` is sorted by
   `(start, memberId)` regardless of file order. File order is authoring
   convenience; the sorted array is the contract both backends emit and
   the order `sampleStory` reports active lines in.
3. **Half-open intervals.** A line is active at `t` iff
   `start <= t < start + duration` — start inclusive, end exclusive.
   Back-to-back lines (`end == next start`) never double-show, and a
   line ending exactly at the story duration is legal and inactive at
   `t == duration`.
4. **Same-member exclusivity, cross-member freedom.** Lines of one
   member never overlap (compile error naming both lines). Lines of
   different members may overlap; both are active, and the *player*
   picks the caption (§6) — the sampler never drops one.
5. **The hand computation is the oracle.** The fixture's derivations cite
   the rule behind every line, sample, and diagnostic. A compiler or
   sampler that disagrees is wrong until a spec change says otherwise;
   expected values are never edited to match current output
   (no re-goldening, §8).
6. **Compiled stories must pass `validateStory`** including the dialogue
   rules (member exists, text non-empty after trim, duration > 0,
   start >= 0, end within duration + 1e-9, no same-member overlap);
   validation errors become diagnostics and block the story.

## 2. Fixture format (`dialogue-golden.json`)

- `script.text` — the pinned script: dsl-golden's canonical the-wave
  text verbatim, then the three `say` lines appended in start order.
- `expectedStory` — dsl-golden's `expectedStory` verbatim (same
  normalization: `_` annotations stripped, `scene.resolvedCast` omitted)
  plus the `dialogue` array. Tracks are byte-for-byte the-wave's.
- `dialogue` / `dialogueDerivation[]` — the three lines and the
  step-by-step derivation (intervals, sort, legality checks).
- `sampling[]` — `{t, active[], caption, why}` at
  t = 0, 1, 2.75, 4, 4.5, 5.5, 6. `active` is the sampler gate;
  `caption` records the player-law pick (§6) and is informational here.
- `errorCases[]` — `{id, name, script, expectStory: null,
  expectDiagnostics: [{line, contains[]}], note}` in the v0.1 fixture's
  format, matched under `errorMatchLaw`.
- `canonicalJsonLaw` — by reference from `dsl-golden.json`, including
  the 6-decimal pinning before comparison.

## 3. Compile gate (blocking, runs on every PR)

For the canonical script, independently per backend (TS `src/dsl/`,
Rust `src/wgpu/dsl.rs`):

- compilation succeeds with no error diagnostics;
- the StorySpec deep-equals `expectedStory` — **including** the
  `dialogue` array: three lines, exact `memberId`/`text`/`start`/
  `duration`, in `(start, memberId)` order
  (`adult "Hello!" 1.5/2.5`, `kid "Hi!" 4.2/1.5`,
  `adult "Let's play!" 5/1`);
- every track deep-equals the-wave's tracks from `dsl-golden.json` —
  this is §1.1 made mechanical: if `say` leaks into a track (an extra
  key, a moved ease, a tracked-x/facing change), deep-equal fails here
  even if the dialogue array itself is right;
- the canonical JSON of both backends' outputs and of `expectedStory`
  is byte-identical (the PARITY-DSL §3 comparison, same law) — a
  backend that emits dialogue in file order, omits the array, or
  formats `4.2` differently fails here even if deep-equal was lenient;
- the compiled story passes `validateStory` with zero errors, and its
  serialize → deserialize round-trip reproduces it exactly, dialogue
  included (SPEC-DIALOGUE data model).

### 3.1 Determinism

Compiling the canonical script twice per backend yields identical
canonical bytes (the inherited determinism law).

## 4. Sampling gate (blocking, runs on every PR)

For each row of the fixture's `sampling[]`, sample the compiled story
(both backends' samplers, where a sampler exists per backend as in the
STORY batch) and assert `sampleStory(story, t).dialogue` deep-equals
`active` — full line objects, in story order:

| t | Active | What it pins |
|---|---|---|
| 0 | — | Nothing has started; no line is pre-activated. |
| 1 | — | Before the first start (1.5): no rounding of starts. |
| 2.75 | adult "Hello!" | Interior of [1.5, 4.0); kid's line not started. |
| 4 | — | **End-exclusive boundary**: "Hello!" is over at exactly its end; "Hi!" (4.2) not yet. The empty gap is pinned. |
| 4.5 | kid "Hi!" | Interior of [4.2, 5.7); adult's second line (5) not yet. |
| 5.5 | kid "Hi!", adult "Let's play!" | **Cross-member overlap**: both active, in story order (start 4.2 before 5). A sampler that keeps only one line — or sorts by member — fails. |
| 6 | — | Story end: "Let's play!" [5, 6) is end-exclusive at t = duration; clamping t does not extend lines. |

Dialogue sampling is exact — no tolerance. The lines are authored
literals and interval comparisons; any numeric drift is a bug, not a
rounding allowance. Poses/joints at these times remain gated by
PARITY-STORY, unchanged.

## 5. Error-case gate (blocking, runs on every PR)

For each case in the fixture's `errorCases`, compile with **each**
backend and assert under `errorMatchLaw`: no StorySpec; every pinned
diagnostic matched at the same 1-based line with every substring;
ascending line order; exact diagnostic set (no case below tolerates
extras).

| Case | Line | What it pins |
|---|---|---|
| `say-overlap-same-member` | 4 | Adult lines [1, 4) and [2, 3) overlap: error on the second statement's line, naming the member (`overlap`, `adult`) and — per the case note — both source lines. Touching intervals would be legal; different members would be legal. |
| `say-past-duration-end` | 3 | 5 + 2 = 7 > duration 6: error naming the member and the duration. No clamping. Ending exactly at duration is legal (the canonical script proves it). |
| `say-empty-text` | 3 | `say ""` parses, then fails the non-empty-after-trim validation (`empty`). A compile/validation error, not a parse error. |
| `say-unterminated-string` | 3 | The quote opened on line 3 never closes: a lexer/parser error (`unterminated`) — the statement never reaches compilation. Strings cannot span lines; escapes are only `\"` and `\\`. |

Cross-backend diagnostic identity is asserted at (line, substrings)
level, as in v0.1: wording may differ only outside pinned substrings.

## 6. Player law (rendering; checked by review, not by the sampler gate)

Every HTML player (story viewer, DSL playground, agent-stories page)
renders captions from the **sampled** active lines:

- a rounded, semi-transparent black bar at the bottom of the stage,
  above the ground area, white text, speaker prefix
  `<memberId>: ` in a muted colour span;
- the bar shows ONE line: among the active lines, the one with the
  **latest start** (tie: later in story order) — at t = 5.5 that is
  adult "Let's play!", even though kid "Hi!" is also active;
- no active line → no bar at all.

The caption choice is rendering-only: it must not feed back into
sampling, compilation, or any pinned value. A player that hides the
non-caption active line from its own state (instead of merely not
drawing it) is indistinguishable here but wrong in principle — the
sampler's `dialogue` array is the full active set, always.

## 7. Regression gate (blocking, runs on every PR)

Dialogue must not move a single byte of any pre-dialogue compilation:

- **PARITY-DSL §3** re-run unchanged: the-wave compiles to
  `dsl-golden.json`'s expected bytes in both backends — now with
  `dialogue: []` present in the model; the gate's canonical comparison
  decides whether the empty array is part of those bytes (it is part of
  the StorySpec, so both backends must emit it identically — an
  asymmetry here is a §3 failure of this batch, fixed in the compilers,
  never by editing dsl-golden).
- **PARITY-DSL-V02 §§3–5** re-run unchanged: the three v0.2 feature
  scripts, their error cases, and the five regression stories
  (the-wave + the four agent-test stories) byte-identical.
- **PARITY-STORY / PARITY-AGENT-TEST** sampling and assertion gates
  re-run unchanged: `sampleStory` gains a field; no existing sampled
  value (pose, x, joints, ground) may move.
- All 12 prior CI jobs pass unchanged; the dialogue gate is additive
  CI, as every batch's gate has been.

## 8. What a failure means (read the section that failed first)

| Symptom | Likely cause | Where to look |
|---|---|---|
| §3: dialogue array missing or empty | `say` parsed but never compiled, or the model field not serialized | SPEC-DIALOGUE data model; compiler's statement handling for `say` |
| §3: dialogue in file order, not (start, memberId) order | Sort skipped on one side | SPEC-DIALOGUE compilation law (canonical sort) |
| §3: a track differs from the-wave's | `say` leaked into tracked state (x/facing/pose bookkeeping shared with key verbs) | §1.1 — dialogue does NOT touch tracks or tracked state |
| §3: text differs (`Lets play!`, stray backslash) | Escape handling wrong: only `\"` and `\\` are escapes; `'` is an ordinary character | SPEC-DIALOGUE DSL verb (escapes) |
| §3 deep-equal passes, canonical bytes differ | Float formatting (`4.2` vs `4.2000000000000002`), key order, or dialogue emitted by one backend only | `canonicalJsonLaw`; PARITY-DSL §3.3 |
| §4 t=4: "Hello!" still active | Interval implemented as `t <= start + duration` (end-inclusive) | §1.3 half-open law; fixture sampling derivation |
| §4 t=5.5: only one line active | Sampler deduplicates to the caption line, or filters per member | §1.4 — the sampler returns ALL active lines; §6 is rendering-only |
| §4 t=5.5: order adult-then-kid | Active lines sorted by member or by cast order | §1.2 — story order (the sorted dialogue array) |
| §4 t=6: "Let's play!" still active | t clamped and the line extended to the clamp, or end-inclusive again | §1.3; fixture t=6 row |
| §5 `say-overlap…`: compiles clean | Overlap check missing, or it compares only adjacent-in-file lines instead of the member's whole line set | SPEC-DIALOGUE compilation law (same-member overlap vs ANY existing line) |
| §5 `say-overlap…`: different members rejected too | Overlap check applied across members | §1.4 — cross-member overlap is legal (t=5.5 sample) |
| §5 `say-past-duration-end`: line clamped to duration | End-beyond-duration silently clamped instead of diagnosed | SPEC-DIALOGUE (end beyond duration → error) |
| §5 `say-empty-text`: compiles clean, or a parse error instead | Validation missing, or the lexer rejects `""` before validation can name the rule | Fixture case note (parses fine; validation error) |
| §5 `say-unterminated-string`: compiles, or errors on a later line | Lexer lets a string run past end-of-line, or reports the error where the next quote happens to appear | Fixture case note (no newlines in text; error on the opening line) |
| §7: a prior fixture's bytes moved | The dialogue field or a `say`-adjacent change altered an existing compilation path | §7 stop-and-fix rule — fix the compilers; do not edit prior fixtures or stories |

## 9. Changing the fixtures

- The canonical script, the dialogue array, the sampling table, and
  their derivations change **together**, in one commit, and only when
  SPEC-DIALOGUE changes. Never edit an expected value to match a
  compiler's or sampler's current output — that is re-goldening; the
  fixture's authority is the hand derivation from the spec.
- New error cases are appended, never edited in place (a pinned
  line/substring expectation is a regression test forever). A
  deliberate diagnostic rewording updates `contains` in the same
  commit and says so in the commit message.
- If a derivation and an implementation disagree and the *spec* is
  genuinely ambiguous, the fix order is: amend SPEC-DIALOGUE to pin
  the reading, amend the derivation, then fix the implementation —
  in that order, in the open, in one commit series.

## 10. Not covered by this gate (later batches)

- **Escapes beyond the pinned minimum** — `\"` and `\\` are specified;
  no fixture line exercises an escaped quote in the canonical script
  (first candidate for a second dialogue script).
- **Caption styling/pixels** — bar position, colours, and text layout
  are player law (§6), reviewed by eye; no pixel gate exists for any
  player in this project.
- **Overlapping-line caption ties at equal starts** — specified (later
  in story order wins) but unfixtured; the canonical overlap has
  distinct starts.
- **Dialogue in Rust-side sampling** — gated where the Rust sampler
  exists per the STORY batch's arrangement; if a backend has no
  sampler, §4 runs on the sampler(s) that exist and §3 still binds
  both compilers.
- **Speech timing vs. pose beats** (lip sync, emphasis) — no such
  model exists; `say` is timed text only.
- **Performance, fuzzing** — as in prior batches, unmeasured and
  ungated.
