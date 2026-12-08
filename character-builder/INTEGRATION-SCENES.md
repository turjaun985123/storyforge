# Integration Report — Batch 20: Multi-Scene Stories (Cuts)

**Status: CI-GREEN — Batch 20 closed.** Runs `47988717844`
(adoption) and `47989157484` (pinned verification) both
SUCCESS, **20/20 jobs step-verified** (the 19 prior jobs
untouched and green, plus the new SCENES parity job). Two
coordinator fix rounds preceded them (below). Spec:
`SPEC-SCENES.md`; gate: `tests/PARITY-SCENES.md`; fixture:
`tests/fixtures/scenes-golden.json` (canonical).

## What landed

- **Model:** `StorySpec.scenes?: SceneCut[]` (`{t, scene}`),
  present only for 2+ scenes; sorted by t; the first cut sits
  at t=0 and deep-equals the legacy `scene` field, which stays
  authoritative as the opening scene. Single-scene stories keep
  `scenes` absent — every prior byte unchanged. Sampling picks
  the active scene (last cut with `cut.t <= t`); members are
  sampled within the active scene only; the sampled frame
  exposes `sceneName`.
- **Global tracks:** member tracks stay global and
  absolute-time — pose/x/face/facing/yOff resolve from the
  track at absolute t regardless of cuts. Tracked state seeds
  from the **opening** scene's cast; the active scene's cast
  seats only fields the track never set. A member absent from
  the active scene is not drawn; their track still resolves if
  they return. Dialogue and camera remain global.
- **DSL:** several scene blocks before the statements (all
  example-id form or all `scene new` form — the forms do not
  mix, per the props batch's pinned `both-scene-forms` case);
  block names unique. `at <t>: cut to <scene-name>` — story-
  level, t must be > 0, unknown names error listing the defined
  scenes, two cuts at one t conflict, re-cutting the active
  scene is legal. `cut` is a reserved member id (like
  `camera`). Canonical JSON emits `scenes` after `scene`,
  before `tracks`.
- **Checker:** `story_check.mjs` gained the `scene` check kind
  (`{t, field: 'scene', value}`).
- **Example:** `examples/v06/the-outing.story` (duration 12) —
  custom `home` (ground 1500, house prop, adult 400 / kid 620)
  → `cut to park` at t=6 (ground 1450, sky #CDEAC0, ground
  #74C365, tree + bush props, adult 300 / kid 480). The kid
  says nothing, gets a happy face at t=3, and walks 620→700
  over t=7–9 (`over 2 cycles 1`, facing right); the adult says
  "Let's go to the park!" (t=1) and "Lovely day!" (t=10).

## Parity numbers (run 47989157484, SCENES job)

- **Compile:** TS canonical == Rust canonical == CLI stdout ==
  the fixture's `expectedStory`, byte-exact (scenes list
  included).
- **Sampling (t = 0, 5.9, 6, 8, 11):** scene names home/home/
  park/park/park in both backends. State-carry pins exact: at
  t=6 the kid stands at x **620** in the park (track value, not
  the park cast 480) with the happy face carried across the
  cut; the untracked adult re-seats 400→300; at t=8 the kid is
  at x **660** exactly (the walk's middle key) in walkPose(0.5)
  facing right; at t=11 the kid holds walkPose(1) at x 700 with
  "Lovely day!" active.
- **Cut semantics (§5, both backends):** re-cut to the active
  scene is legal and changes nothing; cut-back to home restores
  home seating without rewinding tracks; example-form blocks
  (first-meeting → worker-at-dawn) cut correctly with absent
  members undrawn; a member cast only in the second scene
  carries its earlier face key into that scene.
- **story_check:** the-outing 13/13 checks pass in CI,
  including the five `scene` checks.
- **Errors (§7):** the four cut diagnostics (cut at t=0,
  unknown cut scene, duplicate scene name, two cuts at one t)
  match the pinned wording **exactly** in both backends, TS
  codes exact. Wording was pinned by the coordinator from the
  landed compilers' source (the scheduled PARITY-SCENES §7
  exception); both backends had independently converged on
  identical text.

## Frame adoption (PARITY-SCENES §6 / PARITY-RENDER protocol)

`the-outing-t8.svg` adopted from run `47988717844`: TS and
Rust agreed byte-for-byte (28498 bytes; verified again by the
coordinator with `cmp` on the downloaded artifact). Full
read-through verified: identity world-group transform; the
**park** background (sky #CDEAC0, ground #74C365, horizon
1450 — not home's); tree + bush props present, home's house
absent; draw order background → back props → adult → kid; the
kid at head-centre x **660** in walkPose(0.5) facing right,
grounded on 1450, happy face (entries `[9, 9, 17, 17, 21]`
immediately after its head); the adult at x 300 in rest with
the neutral face (`[2, 2, 24, 24, 17]`); **caption absent**
(both dialogue windows miss t=8); canonical numbers; final
newline. sha256
`e2ddd7879aa5b53533e3dc49125bace0721d1d7fb7c076d6c90a6da9c429cead`
and byteLength pinned in `tests/fixtures/render-golden.json`;
run 47989157484 byte-gates all 8 frames.

## Fix rounds (disclosed)

1. **Run 47988279030 (first push `b8c79a1`): all 20 jobs red**
   at `cargo check` — `error[E0063]: missing field 'scenes'`
   in `rust/bin/dump_story.rs`'s `the_wave()` StorySpec literal.
   Fixed with `scenes: None` (commit `f638ecd`) — the same
   wiring class as the Batch 18 face / Batch 19 y_off literal
   fixes. The DSL compiler's own literal already carried the
   field.
2. **Run 47988476886: 19/20 green; SCENES sampling failed** on
   the fixture's t=5.9/t=6 pose pins. The fixture had pinned
   the kid's pose as `rest`; both backends independently
   produced the segment lerp rest → walkPose(0) (hip 2.2 /
   bend 0.029 at t=5.9, hip 2 / bend 0.03 at t=6), because the
   kid's t=3 face key and t=7 walk key bound a pose segment
   and the SPEC-STORY segment law — pinned by the POSES+ gate's
   mid-segment lerps — interpolates across it, cut or no cut.
   That was a **fixture hand-derivation error**; the rows now
   pin the exact inline poses, with the reason recorded in the
   fixture and in PARITY-SCENES §3 (the Batch 18 §5 precedent).
   No code byte moved (commit `195b25a`).

## Coordinator alignment (fixture canonical)

The worker example/assert and DSL.md §6.4 disagreed with the
fixture (house scale, park colours, prop positions, walk
cycles, mid-walk x). Per the fixture-wins law the coordinator
aligned: `the-outing.story` is byte-identical to the fixture's
script text; the assert carries the fixture's scene checks,
kid x 620@6 / 660@8 (tol 1) / 700@11 and the happy-face check
(13 checks); §6.4's script, state-carry prose and beats were
rewritten to the fixture's numbers (including the corrected
explanation that the kid's t=3 face key carries x=620, so the
walk starts from 620). `render-golden.json`'s
`theOutingScript.text` was filled verbatim. The Rust
`dump_dsl.rs` gained its `scenes` writer (after `scene`,
before `tracks`).

## Recorded divergences (not fixed, by instruction)

- **Story-viewer's hand-authored the-outing demo** uses its
  own walk numbers and colours (park sky #A5DCF9 / ground
  #6FBF5E, house scale 3.5, tree ×2.4, bush ×1.4; its demo
  samples kid x 647 mid-walk at t=8 vs the model's 660).
  Review-only surface; the gated model is canonical.
- **Playground / agent-stories inline compilers lack the
  Batch-18 expression `face` verb** (pre-existing debt, not
  introduced here): agent-stories cannot compile the-outing's
  `at 3: kid face happy` on that page; the playground's outing
  demo omits the face beat. The canonical `src/` compiler
  accepts it. This is the next batch's subject.

## Open items

- Presence variation is exercised by the comparator's §5 cases,
  not by the pinned story (both its members are in both
  scenes). Cuts landing mid-walk are unpinned; camera-across-
  cuts is unobservable (all scenes share the 1080×1920 stage);
  stories with more than two scenes are unpinned.
- Rust DSL ordering note (unpinned cases only): the generic
  time-range check precedes the cut t=0 check, and multi-block
  stray-line wording differs between backends.
