# Integration Report — Batch 24: CAMERA FOLLOW + STORY-VIEWER COMPLETION (SPEC-CAMERA-FOLLOW)

Status: **CI-GREEN.** Batch commit `6e1b554`; fix round 1 `2afd153`
(the §3.1 DERIVE resolution); close-out commit follows this report.
Gate doc: `tests/PARITY-CAMERA-FOLLOW.md`.

## CI verdicts (step-verified at job level)

| Run | Commit | Verdict |
|---|---|---|
| `47999910009` | `6e1b554` | FAILURE — 21/23. CAMERA-FOLLOW + INLINE comparators failed on ONE shared byte (below). Everything else passed, incl. the sampling table exact in both backends, the round-trip gate, both error cases, and the RENDER adoption-mode agreement for the pending frame. |
| `48000374689` | `2afd153` | **SUCCESS — 23/23 jobs**, incl. the RENDER adoption run (frame TS == Rust byte-identical) and the Batch-14 CAMERA regression byte-unchanged. |

## The one fix round — a DERIVE resolution, not a code fix

Every compiler — TS, Rust, CLI, playground, agent-stories —
compiled `the-follow` to identical bytes, and both samplers matched
all 8 pinned sampling rows exactly (camera + kidX, clamp biting at
t=0/1/5/7). The single divergent byte was the **t=1 follow key's
nominal x**: the fixture's hand derivation pinned 300 (the walk's
first generated key), all five compilers stored **820**.

This is exactly the case PARITY-CAMERA-FOLLOW §3.1 pre-registered.
The compilers' reading is the DSL's own tracked-state law: "tracked
x" everywhere else in the language (`move` start keys, `pose in`,
`hold`) is the FILE-ORDER tracked state, and the walk statement —
which precedes the follow in the file — leaves that state at its
target, 820. The fixture derivation's claim that "both statement
orders agree on 300" was simply wrong under that law. Resolution,
in the §10 order:

1. **SPEC-CAMERA-FOLLOW amended** to pin the file-order reading of
   the nominal x.
2. **Fixture derivation + expected bytes corrected** (300 → 820 on
   the t=1 key only; the resolutions recorded in
   `openDerivationRisks`). No sampling row moved — sampling never
   reads nominal values, and the table had already passed exactly.
3. **No implementation changed** — the condemned side was the
   fixture.

The other DERIVE item closed the opposite way: the t=6 move start
key IS a follow key in all five compilers, exactly as the fixture
derived — risk closed with no change.

## Serialization check (coordinator duty 3)

- **TS:** `storyToJSON` passes camera keys through as plain data;
  the round-trip gate proves `follow` survives
  serialize → deserialize exactly, and that the pre-follow
  camera-pan story round-trips follow-free (no synthesized field,
  not even in the serialized text).
- **Rust:** the serde struct already carried
  `follow: Option<String>`, but the canonical-bytes writer
  (`rust/bin/dump_dsl.rs::camera_json`) did NOT emit it — a follow
  story's Rust canonical bytes would have lacked the field. Fixed
  in the batch commit (emit `,"follow":…` when present; absent
  stays absent). The first CI run's Rust canonical output confirms
  the field is now emitted.

## Sampling verdict

**8/8 rows exact in both backends** (tolerance 1e-6), including the
four rows where the clamp bites (t=0 and t=1 left edge 337.5, t=5
right edge 742.5, t=7 mid-glide at the sampled zoom 1.3 →
664.615385) and the stored ≠ sampled finale (t=8: stored y 1000,
sampled 960 at zoom 1). kidX matched at every row. This closes the
"clamp that actually bites" gap PARITY-CAMERA §11 left open.

## Adoption — the-follow-t3.svg

Adoption protocol followed (agreement precondition + full
read-through): TS == Rust byte-identical in run `48000374689`;
the coordinator read the frame in full and verified — world
transform `translate(540 960) scale(1.6) translate(-560 -1100)`
(the SAMPLED followed centre, not a nominal); kid ground point
(560, 1500) → screen (540, 1600), horizontally centred mid-walk in
the walkPose(0) stance; adult at stage x 340 in wave-right, ground
point → screen x 188, inside the window; sun element emitted
(off-frame under the transform — invisibility is not absence);
face entries immediately after each head path; NO caption (the
story has no dialogue); canonical number formatting; trailing
newline present. Pinned: sha256
`09dc09fa03d7295104a2667711200a62bf74a0ffb57a1c51db56e259e4bd9d55`,
28,149 B, at `tests/fixtures/render/the-follow-t3.svg`. The
programme's first frame whose camera centre is member-tracked
rather than keyframed.

## Part 2 — story-viewer completion + coverage

- Tables completed from canonical data: presets 7/7 (elder,
  round-belly-dad, tall-slim, youngster incl. its carried face),
  hand types 6/6 (mitten merge + soft-square samplers ported),
  foot types 6/6. The five built-in stories use only
  previously-supported types — playback unchanged by construction.
- **Prop-table dedupe (found by the Part-2 agent's read-through):**
  the viewer's `PROP_KINDS` carried the six Batch-23 kinds twice;
  the second block (a sibling agent's spec drafts) won under JS
  object semantics, so the viewer drew ball/book/flower/umbrella/
  watering-can with non-canonical values. The duplicate block is
  removed; the canonical registry block (verified entry-by-entry
  against `src/props/registry.ts`) now governs. Recorded as F2 in
  `tests/PLAYER-COVERAGE.md`.
- `tests/PLAYER-COVERAGE.md` updated: camera-follow row for all
  surfaces (compile **gated** for the two page compilers via the
  pinned INLINE corpus entry; Implemented playback for
  story-viewer + export template), story-viewer preset/part rows
  flipped to Implemented with Batch 24 cited — **O1's table gaps
  are closed**; the inline-CharacterSpec residual stays open with
  its reason, as do O2–O5. Stale counts corrected (presets 7,
  props 15 kinds).

## Open items (non-blocking, recorded)

- Follow with omitted zoom, a glide segment whose member is still
  moving, and follow across a scene cut are specified but
  unfixtured (PARITY-CAMERA-FOLLOW §12) — first fixture-extension
  candidates for a later batch.
- Story-viewer inline CharacterSpecs (O1 residual), playground
  inline specs (O2), agent-stories inline specs unaudited (O3),
  viewer demo numbers (O4), page diagnostic wording (O5) — all
  pre-existing, unchanged.
- Player pixels for follow framing remain review-only (§7); the
  model + renderer surfaces are gated.
- TS `validate.ts` does not check that a hand-built story's
  `follow` names a cast member (the DSL compilers reject unknown
  members at compile time; both samplers fall back to the key's
  nominal centre for an unsampleable member). Recorded by the
  model agent; a validator rule is a future-batch candidate.
