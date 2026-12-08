# INTEGRATION — Batch 22: EPISODE

Status: **CI-GREEN** — run 47995739625 step-verified 22/22 jobs
success on commit `0fb3bcc`; close-out run re-verifies the
adopted frames as pinned golden.

## What landed

- **The showcase episode** `examples/showcase/the-lost-kite.story`
  (45 s, 3 built scenes — park / home-yard / park-evening, cuts at
  16 and 29, 8 dialogue lines, a jump at the gust, two camera
  moves + a reset) with its 42-check assert file.
- **Agent-test round 2**: four fresh-author episodes in
  `examples/agent-test-2/` (15 / 19 / 17 / 18 assert checks) plus
  the cold guide review `DSL-REVIEW-2.md`. Full classification in
  `AGENT-TEST-2-REPORT.md`: one compiler bug found BY THE GATE
  (the inline page compilers' superseded walk-facing rule — the
  canonical compilers were never wrong), two story_check harness
  bugs, four coordinator derivation errors in the hand-derived
  fixture, nine T1-induced assert key errors, no `.story` file
  edited, one disclosed brief deviation (author A), a guide fix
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

| Commit | Run | Verdict |
|---|---|---|
| `60cb009` (batch) | 47993784621 | FAILURE — colon in an INLINE step name broke the workflow YAML; zero jobs ran. Fixed in `3431b0c`. |
| `3431b0c` | 47993851457 | FAILURE — 20/22 jobs success incl. RENDER; INLINE + EPISODE comparators failed (inline walk-facing bug; 4 derivation errors). |
| `5dfabbd` (fix 1) | 47994593466 | FAILURE — EPISODE story_check step: ground check read the opening scene's ground line (harness bug). |
| `543abac` (fix 2) | 47995008236 | FAILURE — EPISODE author-A step: assert key `value` vs canonical `poseId` (author errors, T1). Showcase 42/42 passed. |
| `c95dce1` (fix 3) | 47995376646 | FAILURE — EPISODE author-B step: checker member registry opening-scene-only (harness bug). A 15/15 passed. |
| `0fb3bcc` (fix 4) | **47995739625** | **SUCCESS — 22/22 jobs, step-verified.** EPISODE steps 15–23 all success: comparator, story_check ×5 (42 + 15 + 19 + 17 + 18), measurement dumpers + comparator. |

**Adoption record** (frames produced byte-agreeing TS == Rust
by run 47993851457's RENDER job; each read in full by the
coordinator against its pins before pinning):

| Frame | t | Bytes | sha256 |
|---|---|---|---|
| `the-lost-kite-gust.svg` | 12.5 | 45,517 | `a2556c23e18f4244c954072336bb326a6765f273cc97fb3b637c441bdc3881bb` |
| `the-lost-kite-sad.svg` | 23 | 28,225 | `3cb69ab247f6e58ad5223357f1c0ad9d13c88a69369f48fa61db0064865503eb` |
| `the-lost-kite-final.svg` | 43 | 42,648 | `bd32e2d1872a2d95e55662340c259f54b83624aa7c44d8afa0bfda426ff0f514` |

Gust: park scene, camera scale 1.2625 NON-identity, kid airborne
−110 with surprised face, no caption. Sad: home-yard, identity
camera, kid seated + sad face, caption "adult: Wait here. I have
an idea." Final: park-evening, zoom-2 transform, all three
members happy, no caption (windows close before t=43).

**Measured preset table** (CI run 47995739625, EPISODE job,
TS/Rust agreement ≤ 0.5; now in `examples/v02/guide-data.md` and
DSL.md §7.3): heights — regular-adult 408.175, kid 304.749,
elder 445.802, broad-worker 419.185, round-belly-dad 408.175,
tall-slim 499.459; widths — 160.409, 120.000, 146.438, 188.904,
155.209, 157.169 (fixture-pinned widths for adult/kid match
exactly).

## Open items carried forward

- Visual/pixel parity gates remain outside CI (numeric/exact
  gates only); the two gated inline compilers are the only
  page compilers under test (`story-viewer.html` has no story
  compiler).
- Language-gap backlog from DSL-REVIEW-2 (no kite/custom or held
  props, no weather, no interiors, no second child preset,
  expression steps only, no camera follow verb, props frozen
  within a scene, no time-passing device, no `bored` expression,
  chair prop not sittable, joyful vs happy indistinguishable by
  style-id checks) — proposals for a later batch, not this one.
- The eventual full episode pipeline (audio/voice, final MP4 on
  the user's PC) is not built yet.
