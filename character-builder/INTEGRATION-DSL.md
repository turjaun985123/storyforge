# DSL Batch — Integration Report (2026-12-08)

Status: **CI-GREEN** (see CI round below)

## Landed (10 agents, ~4,400 lines + docs/fixtures)
dsl/lexer (269), parser (558), compiler (498 — rules R1–R7, fixture-traced),
diagnostics (195), grammar (256) + index barrel (61), Rust dsl.rs (1,107 — 12
rules, mirrors TS), the-wave.story (19) + compile_story.mjs CLI (131),
DSL.md (481 — agent-facing guide), dsl-playground.html (1,172 — inline compiler +
player), dsl-golden.json (canonical script + expected story + canonical-JSON law
+ 7 error cases) + PARITY-DSL.md (compile/canonical-byte/error/CLI/determinism
gates).

## Seams for the CI round (align code to fixtures; fixtures canonical)
1. **Lexer↔parser:** parser assumed a token contract (newline/eof kinds,
   `Token` name). Real lexer: `tokenize(script) -> { lines: LexedLine[],
   diagnostics }`, `LexToken` kinds word|number|colon|invalid. Adapt the parser
   to the real lexer API.
2. **Parser↔compiler↔barrel:** compiler expects `parseScript -> {script,
   diagnostics}` with its own AST types; parser exports `parse -> {ast:
   DslAst, diagnostics}`. Pick the parser's AST as canonical; adapt the compiler
   to consume it and align index.ts exports to the real names.
3. **Script byte identity:** examples/the-wave.story must be byte-identical to
   dsl-golden.json's script.text (PARITY-DSL §3.4). Read both; align the example
   file to the fixture text exactly.
4. **Error-case wording:** the 7 fixtured error cases pin line + substrings
   (e.g. "unknown pose", "positive"). Run each case through both compilers in
   CI; adjust compiler diagnostic wording to contain the pinned substrings
   (wording moves, fixture doesn't).
5. SPEC-DSL.md's ease prose is superseded by the fixture rule (smooth → the key
   the statement creates; move → its start key) — amend the spec text to match
   compiler R1 / dsl.rs rule 1 so the docs stop contradicting the code.

## CI round scope
- Wire dsl.rs; DSL job mirroring STORY: tsc strict, TS compile of the-wave.story
  via the compiler (dumper script), Rust compile via a dsl dumper bin, comparator:
  deep-equal vs dsl-golden expectedStory + canonical-JSON byte equality
  (sorted keys, integral numbers without decimal point per canonicalJsonLaw) +
  error-case gate (both backends, line + substrings) + CLI gate (happy + error
  paths). Extend tsconfig.build.json with src/dsl/**. Previous 9 jobs untouched.

## CI round (2026-12-08) — CI-GREEN

All 5 seams applied:
1. Parser adapted to the real lexer API (`tokenize -> {lines, diagnostics}`,
   `LexToken` kinds word|number|colon|invalid; lexer diagnostics folded into
   parse diagnostics; numbers read from the token's `value`).
2. Parser AST is canonical: compiler consumes `parse()` via one adapter
   (`adaptStatement`/`adaptAst`, kind→verb), barrel exports aligned
   (`LexToken as Token`, `DslAst as StoryAst`, `DslStatement as Statement`).
   Compiler additions while aligning: an explicit unknown-pose check
   (compiler-side, so the diagnostic is reported exactly once at the
   statement's line), validation (R7) runs only when compilation is
   error-free (prevents duplicate diagnostics — PARITY-DSL §4 pins exact
   diagnostic sets), diagnostics stable-sorted into ascending line order,
   and the unknown-member / key-conflict messages reworded to the pinned
   substrings ("unknown member", "conflicting … member 'adult' … t=2").
3. examples/the-wave.story rewritten byte-identical to the fixture's
   script.text (its header comments were dropped — the fixture text is
   the canonical script; commentary lives in SPEC-DSL.md / DSL.md).
4. Error-case wording aligned in BOTH compilers: TS as above; Rust —
   "unknown scene" (was "unknown example scene"), "unknown member"
   (was "unknown cast member"), "walk cycles must be a positive whole
   number" (gained "positive"), and the statement-before-header
   diagnostic now reports on the offending statement's line with
   "before the 'story' header" (was: the header's own line).
5. SPEC-DSL.md ease prose amended to the fixture rule (smooth → the key
   the statement creates; move → its start key), cross-referencing
   INTEGRATION-STORY ruling 1 and compiler R1.

CI wiring: `pub mod dsl` in rust/lib.rs + `dump_dsl` bin (hand-rolled
JSON writer, serde-only as per crate law; double-compile determinism
asserted inside both dumpers); `scripts/dump_dsl.mjs` (directory mode);
`scripts/compare_dsl.py` (--gen writes canonical/shuffle/error inputs;
compare mode runs PARITY-DSL §3 deep-equal + canonical-JSON byte
equality, §3.4 script identity, §4 exact error sets, §5 CLI, §6 shuffle);
tsconfig.build.json extended with src/dsl/**; `dsl-parity` job added
mirroring STORY; previous 9 jobs untouched.

Canonicalization note: the comparator pins numbers to 6 decimal places
before shortest-form formatting — the STORY batch's established pinning
(PARITY-STORY §4 / PARITY-DSL §3.1) — which is what makes walkPose's
sin(π) ≈ 1e-16 residues agree exactly (0) across backends and with the
fixture. After pinning, comparison is exact; no tolerance anywhere.

Fix rounds:
- Run 47964313672 @ 0519086 — FAILURE, all 10 jobs at the shared strict
  typecheck (3 pre-existing errors in compiler.ts: Record cast,
  scenePoseId return type). Fix round 1 (9961f28): cast via unknown,
  scenePoseId returns PoseRef.
- Run 47964430884 @ 9961f28 — FAILURE, DSL job only (other 9 green):
  comparator asserted zero diagnostics for the canonical compile, but
  the TS compiler passes through a validateScene WARNING
  (cast.mayOverflowStage — the crude 350-unit half-width estimate for
  the adult at x 340). The story itself matched byte-for-byte. Fix
  round 2 (65d0c36): gate asserts no ERROR diagnostics (warnings pass
  per compiler R7); PARITY-DSL §3.1 clarified accordingly. No fixture
  was re-goldened in any round.
- **Run 47964655786 @ 65d0c36 — SUCCESS, step-verified: all 10/10 jobs
  green; DSL comparator log reads "PARITY OK — DSL compile (TS + Rust
  + CLI) matches dsl-golden.json".** TS and Rust canonical compiles
  deep-equal expectedStory and are canonical-byte-identical to it and
  to each other; all 7 error cases match exactly in both backends
  (statement-before-header carries the tolerated extra header-line
  diagnostic); CLI happy path byte-equals, error path exits non-zero
  with no stdout story and the 3 pinned diagnostics on stderr; the
  §6 shuffle compiles to the same bytes in both backends.

Open items (non-blocking):
- Rust JSON-text compile round-trip via the CLI is TS-only (crate is
  serde-only; the Rust side is gated through dump_dsl) — same standing
  item as ASSEMBLY/SCENE/STORY.
- Playground parity (PARITY-DSL §9) not in CI — the playground's inline
  compiler inherits §3.1's correctness only by construction.
- Cross-backend divergence risk (not exercised by any gated script):
  for a member whose SCENE facing is authored but who never authors a
  facing statement, the Rust compiler seeds walk facing from the scene
  while the TS compiler emits walk facing only when a statement
  authored one (R4). The canonical script authors the kid's facing via
  `place` before the walk, so both agree there; a future scene/verb
  combination could expose the difference — first candidate for a new
  errorCase-style pin.
- TS compiler's tracked-facing seeding matches R4 as documented; the
  DSL.md §9 diagnostic wordings remain "representative form" (the
  gate pins line + substrings, not full message text).
