# INTEGRATION-PROPS — Batch 15 (props + custom scenes) close-out

Spec: `SPEC-PROPS.md`. Gate: `tests/PARITY-PROPS.md`. Fixture:
`tests/fixtures/props-golden.json`. Ten agents landed the batch;
this document records the coordinator integration, the rulings,
the CI rounds and the verdict.

## What shipped

- **Prop model (TS + Rust)**: 9 kinds (`tree`, `house`, `rock`,
  `bush`, `table`, `chair`, `lamp`, `box`, `fence`) as primitive
  lists (`rect`/`circle`/`poly`, field name `color`) in the local
  box (origin bottom-centre, x∈[−50,50], y∈[0,100] UP); placement
  stage = `(x + lx·scale, y − ly·scale)`, placed rect's stage
  (x,y) its TOP-LEFT; scale default 1 (0.25..4); layer
  `back`/`front`. 26 registry primitives total.
- **Scene layer**: `SceneSpec.props?: PropPlacement[]` (absent
  stays absent; the two example scenes author none). TS `SceneRig`
  always carries `backProps`/`frontProps` + `drawOrder`
  (`'background'`, back props as `prop:<id>`, cast, front props);
  Rust `SceneRig` carries one `props` list + `draw_order`.
- **DSL v0.3 scene block**: `scene new <name>` + `ground`
  (required) / `sky` / `groundcolor` / `horizon` / `sun` /
  `prop <kind> as <id> at <x> <y> [scale <s>] [front]` /
  `cast <preset> as <member> at <x> [pose] [facing]`, before the
  first `at`. Rule R13 (guide §6.3): custom scenes always compile
  to a `horizon` background; cast pose always emitted (default
  `rest`); prop layer always emitted, scale only when authored;
  prop/member ids are separate namespaces; `camera` rejected as a
  member id. Colour lexing law (both lexers): `#` + exactly six
  hex digits + non-word boundary is a colour token; every other
  `#` starts a comment.
- **Fixture story `homecoming`** (script identical at
  `examples/v03/homecoming.story`): scene `home-yard`, ground
  1500; house ×2.2 back, tree back, lamp front; kid walks
  700→620; adult says "Welcome home!" — compiles byte-equal in
  TS, Rust and the CLI; `homecoming.assert.json` story_check 5/5.

## Rulings

1. **ONE canonical Rust registry.** The batch landed two Rust
   registry copies (`src/wgpu/scene.rs` `prop_primitives` and
   `src/wgpu/prop.rs`), authored independently, both divergent
   from the canonical TS registry transcribed in the fixture.
   Ruling: `scene.rs` holds the canonical Rust table (aligned
   value-for-value to the fixture: numbers, colours, primitive
   order — e.g. fence rails before posts); `prop.rs`'s table was
   DELETED and its `prop_primitives` now DELEGATES to
   `crate::scene::prop_primitives` (kind mapped by name,
   field-for-field conversion). Both surfaces are gated against
   the fixture by the props job, so a future divergence fails CI.
   In the same pass, `prop.rs`'s placed-primitive type gained the
   `Rect` variant and its placement now emits the TS stage form
   (rect stays a rect with a stage TOP-LEFT corner) instead of
   converting rects to polys.
2. **Comparator-side normalization (item 5 finding).** The feared
   SceneRig shape leak does not exist: the scene/story
   comparators consume CURATED dump shapes (`dump_scene` emits
   only members/backgroundShapes/drawOrder; story dumps read
   `rig.cast`), so TS `backProps`/`frontProps` and Rust `props`
   never reach the old gates. No comparator changes were needed;
   recorded here as the finding. The one real dump gap was on the
   Rust side: `dump_dsl`'s hand-rolled scene writer did not emit
   `props` at all — fixed (emitted only when `Some`; absent stays
   absent).
3. **f64 stage coordinates (Rust).** `StagePropPrimitive`
   coordinates are f64 and `place_prop` computes in f64
   throughout, with authored f32 values (scale/x/y) pinned to 6dp
   as they widen (the `cam_num` doctrine). Root cause of the
   round-3/4 failures: 2.2f32 widens to 2.20000004768… and an f32
   round-trip represents 216.4 as 216.39999389648… — both beyond
   the canonical 6dp pinning the dumps compare at. TS computes in
   f64 throughout; Rust now matches at this layer too.
4. **Placed-rect JSON keys are `w`/`h`** in BOTH the local and
   stage forms (verified in the fixture; an early coordinator
   assumption of `width`/`height` was wrong and its fix round was
   reverted — the fixture is the only authority).

## Coordinator integration seams (pre-CI)

- `tsconfig.build.json` gained `src/props/**/*.ts`;
  `rust/lib.rs` registered `pub mod prop;`; `props: None` added
  to the `SceneSpec` literals in `rust/bin/dump_scene.rs` (×2)
  and `rust/bin/dump_story.rs` (×1).
- The three HTML pages' inline prop registries
  (`dsl-playground.html`, `story-viewer.html`,
  `agent-stories.html`) were aligned value-for-value to the
  canonical registry (numbers + colours; page structure and
  demo staging untouched — demos are not a parity surface).
- TS parser: the mixed-scene-forms diagnostic now carries the
  fixture-pinned substrings ("both scene forms", "scene new"),
  and a rejected `scene new` line's block lines are consumed
  silently (`rejectedSceneBlock`) so the pinned error set stays
  exactly one diagnostic.
- TS compiler: scene-block castings aligned to the landed types
  (`pose as PoseRef`; the local `PropPlacement.kind` is now
  `PropKind`; `scene.props` assigned directly).
- New harness: `scripts/dump_props.mjs`,
  `rust/bin/dump_props.rs`, `scripts/compare_props.py`
  (PARITY-PROPS §§3–6), and the 15th CI job `props-parity`.

## CI rounds (repo turjaun985123/storyforge)

| Run | Commit | Verdict |
| --- | --- | --- |
| 47975383308 | 37b0717 | FAILURE — shared strict typecheck: two errors in `src/dsl/compiler.ts` (see seams above) |
| 47975597033 | e1d8c36 | 14/15 — PROPS job: Rust rig `home` placed entry != fixture (f32 widening, Ruling 3) |
| 47976062193 | 990c5d3 | 14/15 — same gate, all three props (the width/height detour, Ruling 4) |
| 47976296008 | ae0e4fe | 14/15 — `home` only (f32 round-trip in stage values, Ruling 3) |
| 47976532808 | 0dcee38 | **SUCCESS — 15/15 jobs** |

Gate detail on the green run (from the comparator + story_check
in the props job): registry exact vs fixture on all three
surfaces (TS, Rust `prop.rs`, Rust `scene.rs`) with kind order
and the 26-primitive tripwire; homecoming compile byte-equal
TS + Rust + CLI vs `expectedStory` with an exact TS serialize
round-trip; placement exact (TS `place.ts` dump, TS rig
back=[home, tree1]/front=[lamp1], Rust rig entries, drawOrder
`["background","prop:home","prop:tree1","adult","kid","prop:lamp1"]`
both backends); the 4 error cases exact diagnostic sets both
backends (`unknown-prop-kind`, `duplicate-prop-id`,
`scene-block-missing-ground`, `both-scene-forms`); story_check
homecoming 5/5. All 14 prior jobs green and untouched in scope.

## Open items

- Per PARITY-PROPS §11: authored `sun`/`sky`/`groundcolor`/
  `horizon` lines are unfixtured (defaults pinned only); prop
  rendering pixels are review-only (no pixel gate); inline
  characters in `cast` are out of scope for v0.3; a DSL-level
  scale-range/layer validation error case is unpinned.
- `prop.rs`'s own placement helper is not exercised by the props
  gate (the gate drives `scene.rs`'s `assemble_scene`); it
  carries the same stage-form law but not the 6dp pin — a future
  consumer should pin first.
- Guide proposals P5 (relative timing/placement), P6 remainder
  (hiding/occlusion semantics beyond draw order) and P8 remainder
  stay v0.3+ candidates.
- Standing items from earlier batches unchanged (contact-sheet
  visual gates not in CI; TORSO non-zero bend/lean fixtures;
  CAMERA clamp/zoom<1 samples; DIALOGUE escaped-quote lines).
