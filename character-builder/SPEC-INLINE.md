# Character Builder — Batch 21: INLINE COMPILER PARITY

Two surfaces carry their own inline DSL compilers: the playground
(examples/dsl-playground.html) and the agent-stories page
(examples/agent-stories.html). They have drifted behind the canonical
src/ compiler — most visibly the Batch-18 expression `face` verb is
missing from both, so the-outing does not even compile on agent-stories.
This batch closes the drift and puts the inline compilers under CI gate
for the first time.

## Port law
- Both inline compilers gain the `face` verb in BOTH forms (named
  expression + granular eyes/mouth/brows), with the same tracked-face
  state, same-time aspect merge/conflict, and the same expression table
  (embed the registry values — the pages are self-contained).
- Face keys flow through each page's track resolution/sampling/drawing:
  playground already resolves/draws sampled faces (Batch 18 player
  wiring) — verify and fix if the compiler port exposes gaps;
  agent-stories needs the full chain (compiler → sampler face track →
  head-group face override), plus its `jump` verb if missing (check).
- Error WORDING on the pages may follow each page's own diagnostic style
  (they are authoring surfaces, not the canonical compiler) — but the
  accept/reject VERDICT and the compiled output must match canonical.

## The gate (new)
- Extraction harnesses: node scripts that load a page's inline compiler
  in isolation (extract the module script, stub the DOM/fetch surface it
  touches at import time, call its compile entry) and compile the four
  canonical scripts: the-wave, the-news, the-jump, the-outing.
- Each page's compiled output must equal the canonical fixture's
  expectedStory (from dsl/expressions/poses-plus/scenes goldens) under
  the canonical JSON comparison (sorted keys, 6dp pinning). Where a
  page's compiler legitimately omits a field the canonical model carries
  (e.g. a page-specific field ordering), the comparator normalises ONLY
  via the canonical comparison — no page-specific exemptions without a
  recorded ruling.
- Error verdict parity: the expressions error cases (unknown expression,
  unknown style) must be rejected by both pages (verdict only).

## Coverage audit
- A written coverage table (tests/PLAYER-COVERAGE.md): for each player
  surface (story-viewer, playground, agent-stories, export template) ×
  each feature (parts/presets, poses 11, walk, dialogue captions, camera,
  props, scenes/cuts, expressions, yOff/jump, SVG-identical frames n/a),
  mark gated / implemented-review-only / missing — with the missing
  cells either fixed in this batch (compiler parity scope) or recorded
  as open items with reasons.
