# INTEGRATION — Batch 22: EPISODE

Status: PENDING — completed at close-out with the CI evidence.

## What landed

- **The showcase episode** `examples/showcase/the-lost-kite.story`
  (45 s, 3 built scenes — park / home-yard / park-evening, cuts at
  16 and 29, 8 dialogue lines, a jump at the gust, two camera
  moves + a reset) with its 42-check assert file.
- **Agent-test round 2**: four fresh-author episodes in
  `examples/agent-test-2/` (15 / 19 / 17 / 18 assert checks) plus
  the cold guide review `DSL-REVIEW-2.md`. Full classification in
  `AGENT-TEST-2-REPORT.md`: no compiler bugs, no author-story
  edits, one disclosed brief deviation (author A), a guide fix
  round, and the language-gap backlog.
- **The EPISODE gate** (`tests/PARITY-EPISODE.md`,
  `tests/fixtures/episode-golden.json`): the showcase's
  expectedStory hand-derived by the coordinator (77 keys across
  3 tracks) and pinned; nine act-boundary sampling rows; the
  42-check storyCheckPins set; author stories gated DERIVE-IN-CI
  with sha256 evidence pins. New harness code:
  `scripts/dump_episode.mjs`, `rust/bin/dump_episode.rs`,
  `scripts/compare_episode.py`.
- **Five-compiler corpus**: `scripts/compare_inline.py`'s episode
  corpus (landed by the batch's agents) now gates all five
  stories through both inline page compilers; the INLINE job
  gained the TS build steps its canonical harness needs.
- **Preset measurements** (guide item g): `scripts/
  dump_measurements.mjs`, `rust/bin/dump_measurements.rs`,
  `scripts/compare_measurements.py` — all six presets assembled
  at REST in both backends; the agreed table fills
  `examples/v02/guide-data.md` and DSL.md §7.3.
- **DSL.md fix round** (guide gaps only): §10 assert-file
  documentation, §6.4 first-appearance seeding, §6.3 form-mixing
  = error + props-frozen law, §7.4 pacing reconciliation, §5.2
  walk-facing restated to the gated R10 law, §3.11 think/thinking
  note, §7.3 measured widths + heights.
- **RENDER**: the three showcase frames (gust 12.5, sad 23,
  final 43) staged in the render-parity job; adoption per
  PARITY-EPISODE §6 (agreement precondition + coordinator
  read-through) — the final frame is the programme's first
  pinned non-static-camera SVG.

## CI evidence

PENDING — run ids and the step-verified job table land here at
close-out, with the adoption record (frame bytes + sha256) and
the measured preset table.
