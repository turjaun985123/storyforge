# Integration — DIALOGUE Batch (Batch 13)

**Verdict: CI-GREEN.** Run **47971797992** (commit `295e970`) — SUCCESS,
**13/13 jobs**, step-verified: the new `dialogue-parity` job's comparator
printed `PARITY OK — DIALOGUE compile + sampling + error cases
(TS + Rust + CLI) match dialogue-golden.json`, and the story checker
passed all 6 checks on `the-wave-talk`. All 12 prior jobs green and
unchanged in behaviour. This document records the integration rulings
and seams; the gate itself is `tests/PARITY-DIALOGUE.md`.

## What the gate proved

- **Compile (§3):** the canonical script (the-wave + 3 `say` lines)
  compiles in TS, Rust and the CLI to canonical bytes identical to
  `dialogue-golden.json`'s expectedStory — dialogue array included,
  tracks byte-identical to the-wave's (`say` touches no track).
- **Sampling (§4):** active lines at all 7 pinned times (0, 1, 2.75,
  4, 4.5, 5.5, 6) deep-equal the fixture in BOTH samplers — including
  the end-exclusive empty gap at t=4, the cross-member overlap at
  t=5.5 (both lines active, story order), and the empty set at t=6.
- **Error cases (§5):** all 4 cases (same-member overlap, past
  duration end, empty text, unterminated string) produce no story
  and exactly the pinned error diagnostics in both backends.
- **Showcase:** `examples/v02/the-wave-talk.story` passes
  `story_check.mjs` 6/6 (say/nosay/ground assertions).

## Rulings

### Ruling 1 — Item 4 resolution: the `dialogue: []` regression is fixed on the comparator side, twice

Both compilers now emit `dialogue: []` for no-`say` scripts (the field
is part of the StorySpec). Two pre-dialogue gates compared compiler or
registry output against fixtures that predate the field:

- `scripts/compare_dsl.py` (DSL job): a missing `dialogue` field in
  dsl-golden's `expectedStory` is read as `[]` before canonicalization.
- `scripts/check_story_roundtrip.mjs` (STORY job §2): the same
  normalization for story-golden's pinned story — this one surfaced
  only in CI (`dialogue: [] !== undefined`), because the round-trip
  gate deep-compares the registry story against the fixture.

In both places: the fixtures were NOT edited, the compilers were NOT
made asymmetric, and each normalization is documented at the site and
here. A fixture that pins `dialogue` explicitly (dialogue-golden
itself) is compared exactly, with no normalization. The agent-test
bundle path needed no normalization: it compares TS-canonical vs
Rust-canonical, and both sides gained the field symmetrically once
Ruling 2 landed.

### Ruling 2 — Rust `dump_dsl` emits the dialogue array

The hand-rolled JSON writer in `rust/bin/dump_dsl.rs` gained a
`dialogue` field writer (start/duration via the 6-decimal-pinning
`num64`, like keyframe t/x). Without it the Rust canonical bytes
silently lacked the array the TS compiler emits — the asymmetry
PARITY-DIALOGUE §7 calls a §3 failure of this batch.

### Ruling 3 — Required-field construction sites

`StorySpec.dialogue` is required in the TS types, so
`src/story/exampleStories.ts`'s THE_WAVE literal gained `dialogue: []`;
the Rust `dump_story.rs` `the_wave()` literal gained `dialogue: vec![]`
(the struct field is `#[serde(default)]` for documents, but a struct
literal still names every field). The DSL compilers already populated
the field. No other construction sites exist (grep-verified).

### Ruling 4 — An 'invalid' token is diagnosed once, by the lexer (TS parser)

The fixture pins exactly ONE diagnostic for the unterminated-string
case. The Rust tokenizer drops such a line with its single diagnostic,
but the TS parser additionally reported each follow-on expectation
that tripped over the lexer's 'invalid' token ("expected a dialogue
text…", "expected 'for'…", …). Ruling: `LineCursor.fail` still poisons
the line but does not push a diagnostic when the offending token is
'invalid' — the lexer already reported that problem. Regression
safety: no pinned v0.1/v0.2 error case contains an invalid token
(verified against both golden fixtures), and both prior DSL jobs are
green unchanged.

### Ruling 5 — R7 attributes dialogue issues to the authoring `say` line

`validateStory` dialogue issues carry fields like `dialogue[0].text`,
which R7's line attribution did not recognise — they fell back to the
story header line, while the fixture pins the empty-text diagnostic at
the `say` statement's line. The compiler now keeps the drafts' source
lines in canonical (sorted) order alongside the dialogue array, and
R7 maps `dialogue[i]` issues to that line. (Rust checks empty text
inline in its `say` arm, so it already reported the statement line.)

### Ruling 6 — Diagnostic wording alignments (pinned substrings)

- Rust `say` past-end: now names the member ("say for member 'adult'
  ending at 7 exceeds the story duration 6") — the fixture pins both
  `adult` and `duration`, and the landed wording had only the latter.
- No other wording needed to move: overlap (`overlaps`/`adult`, both
  lines named, both backends), empty (`empty`, both backends),
  unterminated (`unterminated`, both lexers) already matched.

### Ruling 7 — Error-case exactness counts ERROR diagnostics; warnings pass through

For `say-empty-text`, TS compilation reaches validation (R7), which
also passes through the first-meeting scene's `cast.mayOverflowStage`
warning. The comparator therefore applies the exact-set law to error
diagnostics and prints warnings as notes — the same clarification the
DSL batch applied to its own gate, and the only reading consistent
with R7's "warnings do not block". The CI log shows exactly this: one
warning note on the canonical compile, one on say-empty-text, and the
pinned single error per case.

## Fix rounds (all disclosed)

1. Run 47971336072 (batch commit `4a5df32`): ALL jobs failed at cargo
   check — 4× E0308 in the landed Rust `say` arm, which compared f32
   statement times against the f64 `DialogueLine` fields in the
   overlap check. Fixed in `4076150`: the comparison runs in f64 (the
   values the pushed line stores); the diagnostic formats the f64
   fields via `as f32` for `fmt_num`, values unchanged at the pinned
   precision.
2. Run 47971585953 (`4076150`): 12/13 — only STORY's round-trip gate
   failed on Ruling 1's second site. Fixed in `295e970` (comparator
   normalization only).
3. Run 47971797992 (`295e970`): **13/13 green**, step-verified.

Housekeeping note: mid-run, another programme switched the active
`gh` account back to cocthree494-sudo, which 404'd run/job views under
that account until re-switched — same phenomenon as the AGENT-TEST
closeout; no CI impact.

## Open items (non-blocking)

- Escaped-quote dialogue lines (`\"` in text) remain unfixtured —
  PARITY-DIALOGUE §10's first candidate for a second dialogue script.
- Equal-start caption ties are specified (later in story order wins)
  but unfixtured; caption styling/pixels remain review-only, as for
  every player in this project.
- The Rust crate remains serde-only (no serde_json), so Rust-side
  JSON-text round-trip stays ungated, per the standing note from the
  ASSEMBLY/SCENE/STORY batches; the dialogue sampling gate uses the
  new `dump_dialogue` bin instead.
- `validate_dialogue` exists on the Rust story model but is not wired
  into the Rust compiler (which checks the same rules inline in its
  `say` arm); observable behaviour is identical and gated.
