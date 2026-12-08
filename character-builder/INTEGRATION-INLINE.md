# Batch 21 — INLINE COMPILER PARITY: Integration Report

Status: **CI-GREEN.** The two inline page compilers (playground +
agent-stories) are under CI gate for the first time: both compile
the four canonical stories byte-identically to the canonical
fixtures and reject both gated expression error cases. The INLINE
job is the 21st job; all 20 prior jobs are untouched and green.

## CI verdicts (repo `turjaun985123/storyforge`, all step-verified)

| Run | Commit | Verdict |
| --- | --- | --- |
| `47990285505` | `c062014` | **FALSE GREEN — disclosed** (see fix round 0) |
| `47990672951` | `ccac023` | FAILURE — INLINE job only; other 20 SUCCESS |
| `47991046340` | `d27ae98` | FAILURE — INLINE job only; other 20 SUCCESS |
| `47991309057` | `03ddc14` | **SUCCESS — 21/21 jobs**; comparator printed `PARITY OK` |

## The gate result (run `47991309057`)

- **Compile matrix (2 pages × 4 stories):** playground and
  agent-stories each compile `the-wave`, `the-news`, `the-jump`,
  and `the-outing` to output byte-equal to the source fixture's
  `expectedStory` under the canonical JSON comparison — no
  page-specific exemptions (the one normalisation applied is the
  programme-wide SPEC-DIALOGUE comparator law, below).
- **Error verdicts:** both pages reject both gated cases
  (`face-unknown-expression`, `face-unknown-style`): no story,
  at least one error diagnostic. Wording unpinned by design.
- **Determinism:** each harness compiles each script twice and
  requires byte-identical results (PARITY-INLINE law 5).

## What the batch landed (worker deliverables)

- **Playground compiler:** the Batch-18 `face` verb in both forms
  (named expression + granular eyes/mouth/brows), tracked-face
  state, aspect-granularity merge/conflict, embedded expression
  table; the page's bundled the-outing demo regained its
  `at 3: kid face happy` beat (previously omitted with a comment
  blaming the missing verb).
- **Agent-stories compiler:** the same `face` port; plus the
  sampler face step-track and head-group face override (the page
  previously always drew the head-type default face), and the
  `jump` verb (the page had the pose and yOff plumbing but no
  verb). `the-outing` now compiles on this page at all.
- **Extraction harnesses** (`scripts/inline_playground.mjs`,
  `scripts/inline_agent_stories.mjs`): each lifts the page's own
  `compileStoryScript` out of its HTML (DOM/fetch/THREE stubbed
  at import time), compiles a script with the PAGE's compiler,
  and emits the result. No transcription of compiler code.
- **Comparator** (`scripts/compare_inline.py`) + gate doc
  (`tests/PARITY-INLINE.md`): expectations are read live from the
  four source fixtures; the gate owns no fixtures of its own.

## Coordinator round

1. **Coverage audit assembled** as `tests/PLAYER-COVERAGE.md`
   from the batch's two read-through audits (story-viewer;
   playground + export template), with agent-stories' post-port
   state. Headline: export template 10/10 features implemented;
   playground and agent-stories complete for the gated corpus;
   story-viewer partial on presets/part types (open item O1).
2. **Story-viewer yOff divergence FIXED.** Its `resolveTrack`
   carried `yOff` forward across keys (contradicting its own
   comment); the canonical SPEC-POSES-PLUS law is per-key
   (absent = 0, never carried). Code and comment aligned. The
   divergence was masked for DSL-compiled stories by the `jump`
   sugar's explicit launch/landing 0s (PLAYER-COVERAGE F1).
3. **Harness/comparator contract aligned.** The comparator
   consumes one wrapped JSON result per invocation
   (`{story, diagnostics}`, exit 0 for every compile outcome);
   the harnesses as landed printed a bare story and exited 1 on
   diagnostics. Both harnesses now emit the wrapped contract
   (harness-level failures — unreadable input, extraction
   failure, compiler throw, nondeterminism — still exit 1), and
   the agent-stories harness gained the determinism
   double-compile.
4. **INLINE CI job wired** (21st): generates the six gate inputs
   from the fixtures, runs the comparator, uploads the
   `inline-parity` artifact.

## Fix rounds (all disclosed)

- **Round 0 — the false green.** Run `47990285505` reported
  SUCCESS 21/21, but step-level verification of the INLINE job
  found `INLINE PARITY FAILURES:` in the comparator's output:
  the step piped the comparator through `tee`, whose exit code
  masked the comparator's exit 1. The step now captures output
  without a pipe and propagates the exit code. The run's green
  verdict is withdrawn; it is recorded here and in the fix
  commit, not silently superseded.
- **Round 1** (from the false-green run's real failures):
  playground prop-line length bound `< 8` rejected the minimum
  7-token prop form (the-outing's three prop lines) → `< 7`.
  Agent-stories' comment stripper predated the Batch-15 colour
  law and ate `#hex` colours as comments, breaking
  `sky`/`groundcolor` lines → the page gained the playground's
  colour-aware `stripSceneLine` routing for scene-block lines.
  Comparator gained first-diff byte offset + context reporting
  (PARITY-INLINE §5 step 3, previously unimplemented).
- **Round 2** (run `47990672951`): the comparator gained the
  SPEC-DIALOGUE normalisation mirrored from `compare_dsl.py`
  (a pre-dialogue fixture's missing `dialogue` key defaults to
  `[]` in the comparator — never in compilers or fixtures).
  Both pages' embedded first-meeting tables carried adult pose
  `rest`; the canonical registry pins `wave-right` — aligned.
  Both pages' finalise stamped the scene pose on EVERY inserted
  t=0 hold key; canonical R5 inserts a plain `{t: 0}` hold,
  carrying scene pose + walk fromX + facing only when the
  earliest key is the member's first walk's start — both pages
  now record `firstWalk` (the canonical mechanism) and implement
  the conditional hold.
- **Round 3** (run `47991046340`): R2 first-key x-completion
  existed on both pages only in the face funnel. Canonical law
  (insertKey / insertFaceKey / transition path): the member's
  FIRST created key through ANY funnel is completed with the
  tracked x. Playground: completion at `addKeyFields` (all its
  funnels route through it). Agent-stories: at `addKeyFields`
  plus the fresh-key branch of `addTransitionStartKey`. This
  closed the last cells (the-wave / the-jump adult keys).

In every round the pages and the comparator moved toward the
canonical model; **no fixture byte changed**.

## Coverage summary (from tests/PLAYER-COVERAGE.md)

- **Export template:** 10/10 features implemented (playback
  basis — it carries no compiler).
- **Playground:** all features implemented; compile output gated
  for the corpus. Inline CharacterSpecs unsupported (O2).
- **Agent-stories:** full after this batch's ports; compile
  output gated for the corpus.
- **Story-viewer:** poses/walk/move/dialogue/camera/props/cuts/
  faces/mirroring implemented; yOff fixed this batch (F1);
  presets 3/6, hand types 3/6, foot types 1/6, no inline
  CharacterSpec support (O1).

## Open items (non-blocking)

- **O1** Story-viewer preset/part-type gaps (elder,
  round-belly-dad, tall-slim presets; oval/mitten/soft-square
  hands; five foot types; inline specs) — outside this batch's
  compiler-parity scope; the viewer's five built-in stories
  exercise only the implemented types.
- **O2/O3** Inline CharacterSpecs on the playground (compiler +
  player) and unaudited on agent-stories — the canonical DSL
  authors cast members by preset, so no `.story` script can
  produce an inline spec; the export template covers that
  surface.
- **O4** The story-viewer's hand-authored the-outing demo keeps
  its own walk numbers (kid x ≈ 647 mid-walk vs the model's
  660), recorded since Batch 20; a demo literal, not a compiler
  output.
- **O5** Page diagnostic wording unpinned by design
  (PARITY-INLINE §3 gates verdicts only).
- **Colour-token edge:** both pages' scene-line strippers treat
  `#` + 3/4/6/8 hex digits as a colour token, where the
  canonical lexer admits exactly 6 hex digits followed by a
  non-word boundary. A divergence on non-corpus input only
  (e.g. a `#abc` comment on a scene-block line); the gated
  corpus exercises 6-digit colours, where both readings agree.
- Carried forward: players remain review-only for everything
  drawn; page sampling/drawing has no pixel gate.
