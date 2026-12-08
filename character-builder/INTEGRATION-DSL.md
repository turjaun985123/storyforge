# DSL Batch — Integration Report (2026-12-08)

Status: **LANDED — UNVERIFIED (CI round pending)**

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
