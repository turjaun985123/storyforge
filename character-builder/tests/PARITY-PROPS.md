# Props + Custom Scenes Parity — How the Registry, the Scene Block, and Placed Props Are Checked in CI

Scope: the props + custom-scenes layer of **SPEC-PROPS.md** (Batch 15) —
the 9-kind prop registry, `SceneSpec.props`, the DSL scene block
(`scene new` + `ground`/`sky`/`groundcolor`/`horizon`/`sun`/`prop`/`cast`
lines), and the placement transform — layered on the v0.2 language plus
dialogue and camera (Batches 10/12/13/14). Three surfaces must agree
across the TS and Rust backends: the registry itself (it is geometry,
authored once in each codebase), the compiled `homecoming` StorySpec
(a scene no example registry contains, built by the compiler from the
block), and the placed-primitive dump (the transform proof). If the
registries drift by one number, or one compiler builds the scene
differently, every custom scene renders differently in preview (TS)
and final render (Rust) — and the drift would be invisible until a
user compared frames.

Status of this document: **UNVERIFIED — CI pending** (written with the
batch; no local builds/tests were run). The fixture's registry dump is
transcribed verbatim from the landed `src/props/registry.ts`; the
expected story is derived statement by statement from the compilation
law (compiler rules R13 + R4/R5/R10/R11); the placed primitives are
computed by hand from the placement law in `src/props/place.ts` —
never captured from a compiler, registry, or placement run.

## 1. The law being enforced

1. **One registry, two copies.** The kind → primitives lists are
   IDENTICAL in TS (`src/props/registry.ts`) and Rust
   (`src/wgpu/prop.rs`): same kinds, same order, same primitives in
   the same order, same numbers, same colours. The fixture's
   `registry` dump (transcribed from the TS source) is the oracle for
   both. Labels/descriptions are part of the TS descriptor; the
   geometry (primitives) is the cross-backend surface.
2. **The local box.** Every kind lives in the same local box: origin
   at bottom-centre, x in [−50, 50], y in [0, 100] pointing UP.
   `rect` (x, y) is the bottom-left corner; `circle` is centre +
   radius; `poly` vertices are in drawing order and close implicitly.
   Primitives draw in list order (later = on top). 26 primitives
   total: tree 3, house 3, rock 1, bush 3, table 3, chair 4, lamp 2,
   box 2, fence 5.
3. **A script uses exactly one scene form.** `scene <example-id>` OR
   a scene block, never both (`dsl.sceneBothForms`). Example-scene
   scripts compile byte-identically to before this batch.
4. **The block builds the scene (R13).** Stage is always 1080×1920.
   `ground <y>` is REQUIRED (`dsl.missingGround`, attributed to the
   `scene new` line). A custom scene ALWAYS compiles to a `horizon`
   background, never `flat`: sky defaults `#BFE7FF`, ground colour
   defaults `#8ED081`, horizon defaults to the ground line, and the
   sun appears only when a `sun` line was authored.
5. **Cast emission (R13).** A `cast` line's member carries the preset
   id as `character` (resolution is the assembly layer's job, never
   the compiler's); the pose is emitted ALWAYS — the authored id or
   `'rest'`; facing is emitted only when authored (absent = 'right').
   Unknown preset/pose, a member id of `camera`
   (`dsl.reservedMemberId`), and duplicate member ids are errors.
6. **Prop emission (R13).** A `prop` line compiles to
   `{id, kind, x, y, layer}` with `scale` emitted ONLY when authored
   (absent = effective 1); layer is `'front'` only when the `front`
   flag was authored, else `'back'`. Unknown kinds
   (`dsl.unknownPropKind`) and duplicate prop ids
   (`dsl.duplicatePropId`, on the reusing line) are errors. Prop ids
   and member ids are SEPARATE namespaces. The scene's `props` field
   is ABSENT when a block authors no props.
7. **Placement transform.** A local point (lx, ly) lands at stage
   `(x + lx·scale, y − ly·scale)` — the minus is the y-flip (local y
   up, stage y down). A placed `rect`'s stage (x, y) is its TOP-LEFT
   corner: the local bottom-left (lx, ly) with height h lands at
   stage `y − (ly + h)·scale`, w/h scaled. A `circle`'s centre
   transforms as a point, its radius scales. A `poly`'s vertices
   transform as points, order preserved. Colours pass through.
   Draw order: background → back props (authored order) → cast →
   front props.
8. **The walk in a custom scene follows the same law as anywhere.**
   The kid's walk keys are `generateWalkKeys` output (quarter-cycle
   boundaries, whole-walk x lerp, `walkPose` poses, ease 'linear'),
   preceded by the R5 hold key. Facing: the kid's `left` comes from
   the cast line — scene state, not a statement — and travel agrees
   with it, so under R4 + the v0.2 opposition-only ruling (R10) the
   generated keys carry NO facing field. This pins the TS reading of
   the known facing-seeding divergence; a backend that stamps the
   scene facing onto the keys fails §3, and that failure is a
   compiler divergence to fix, not a fixture error.
9. **Dialogue is unchanged by the scene form.** The adult's `say`
   appends its line (R11) and produces NO track: tracks holds exactly
   the members with key-producing statements, in scene cast order.
   No camera statements → no `camera` field (R12).
10. **The hand derivation is the oracle.** Every pinned value cites
    the rule behind it (the fixture's `expectedStoryDerivation` and
    `placedPropsDerivation`). Expected values are never edited to
    match current output (no re-goldening, §8).

## 2. Fixture format (`props-golden.json`)

- `registry` / `kindOrder` — the registry dump: every kind's
  descriptor (`id`, `label`, `description`, `primitives`) in
  `PROP_KIND_IDS` order (tree, house, rock, bush, table, chair,
  lamp, box, fence), transcribed from `src/props/registry.ts`.
- `script.text` — the pinned `homecoming` script; identical text
  lives at `examples/v03/homecoming.story`.
- `expectedStory` — the full StorySpec the script must compile to:
  built scene (horizon background from defaults, 3 props, 2 cast),
  ONE track (the kid's: R5 hold key + 5 walk keys), one dialogue
  line, no `camera` field.
- `expectedStoryDerivation[]` — the statement-by-statement derivation
  (background decision, emission rules, hold key, walk keys, facing
  ruling, dialogue, absent camera).
- `placedProps` / `placedPropsDerivation[]` — the placed-primitive
  dump for the story's three props in the `dumpPlacedProp` shape
  (`id`, `kind`, `x`, `y`, EFFECTIVE `scale`, `layer`,
  `primitives`), computed from the placement law.
- `errorCases[]` — `{id, name, script, expectStory: null,
  expectDiagnostics: [{line, contains[]}], note}` in the established
  fixture format, matched under `errorMatchLaw`.
- `canonicalJsonLaw` — by reference from `dsl-golden.json`, including
  the 6-decimal pinning before comparison.

## 3. Registry gate (blocking, runs on every PR)

Independently per backend, dump the prop registry and assert:

- the kind set and order equal `kindOrder` exactly (9 kinds);
- each kind's primitive list deep-equals the fixture's — type, every
  numeric field, every poly vertex, every colour, in list order;
- the canonical JSON of both dumps and of the fixture's `registry`
  is byte-identical (a backend that emits `216.39999999999998`-style
  float noise, reorders primitives, or renames a field fails here);
- the total primitive count is 26 (a cheap tripwire against a
  silently dropped or duplicated primitive).

## 4. Compile gate (blocking, runs on every PR)

For the pinned `homecoming` script, independently per backend:

- compilation succeeds with no error diagnostics;
- the StorySpec deep-equals `expectedStory` — including the built
  scene: horizon background with the DEFAULT sky/ground/horizon
  (the script authors none of those lines — a compiler that requires
  them, defaults differently, or emits `flat` fails), the three prop
  placements (scale present ONLY on `home`, layer `'front'` ONLY on
  `lamp1`), and the two cast members (pose `'rest'` spelled out on
  both, facing present ONLY on the kid);
- the tracks are exactly one: the kid's 6 keys — the R5 hold key
  `{t:0, pose:'rest', x:700}` (no facing) and the 5 walk keys with
  the pinned `walkPose` poses, x 700→620, ease 'linear', and NO
  facing field on any key (§1.8);
- the dialogue array is exactly
  `[{adult, "Welcome home!", 3.5, 2}]`, and there is NO `camera`
  field;
- the canonical JSON of both backends' outputs and of
  `expectedStory` is byte-identical;
- the compiled story passes `validateStory` (which includes scene
  validation: known kinds, unique prop ids, scale range
  0.25..4, valid layers) with zero errors, and its serialize →
  deserialize round-trip reproduces it exactly, props included.

### 4.1 Determinism

Compiling the pinned script twice per backend yields identical
canonical bytes (the inherited determinism law).

## 5. Placement gate (blocking, runs on every PR)

For each entry of the fixture's `placedProps`, place the placement
(per backend, via that backend's placement code) and assert the
placed primitives deep-equal the pinned ones, and their canonical
JSON is byte-identical:

| Prop | What it pins |
|---|---|
| `home` (house, scale 2.2) | Non-unit scale on every shape kind at once: body rect top-left (216.4, 1385.6) at 167.2×114.4; roof poly apex (300, 1315.2); door (280.2, 1434) at 39.6×66. Float products of 2.2 must pin cleanly at 6 decimals. |
| `tree1` (tree, scale 1) | The rect top-left conversion at unit scale: trunk (814, 1455) — a placement that treats the local bottom-left as the stage top-left puts it at y 1500 and fails. Circles: centres (804, 1438) and (834, 1426) — y flipped, radius unchanged. |
| `lamp1` (lamp, scale 1, FRONT) | The dump carries `layer: 'front'` and effective `scale: 1` (authored scale absent → resolved in the dump, unlike the StorySpec where scale stays absent). Pole (617, 1422); head centre (620, 1414). |

Draw-order is asserted at the scene level: the scene rig's draw
order must read background → `home`, `tree1` (back, authored order)
→ cast → `lamp1` (front).

## 6. Error-case gate (blocking, runs on every PR)

For each case in the fixture's `errorCases`, compile with **each**
backend and assert under `errorMatchLaw`: no StorySpec; every pinned
diagnostic matched at the same 1-based line with every substring;
ascending line order; exact diagnostic set (no case below tolerates
extras).

| Case | Line | What it pins |
|---|---|---|
| `unknown-prop-kind` | 4 | Kind `castle` is not in the registry: error on the prop line, naming the kind (`unknown prop kind`, `castle`) and — per the compiler's message — the known kinds. A compiler that silently substitutes a default kind fails. |
| `duplicate-prop-id` | 5 | The error lands on the REUSING line (the second `t1`), not the first. A member named `t1` in the same scene would be legal — separate namespaces. |
| `scene-block-missing-ground` | 2 | `ground` is required; the diagnostic is attributed to the `scene new` line that opened the block (`missing`, `ground`). Building a best-effort scene internally does not rescue the story — no partial StorySpec. |
| `both-scene-forms` | 3 | `scene first-meeting` (line 2) plus a scene block: error on the `scene new` line (line 3), naming both forms. Exactly one scene form per script. |

Cross-backend diagnostic identity is asserted at (line, substrings)
level, as in v0.1: wording may differ only outside pinned substrings.

## 7. Showcase gate (blocking, runs on every PR)

`scripts/story_check.mjs` runs `examples/v03/homecoming.story`
against `examples/v03/homecoming.assert.json` — 5 checks:

- kid `x` = 700 at t=0 (the R5 hold key holds the cast position);
- kid `ground` at t=3 (walk end: the support ankle is exactly on
  the custom scene's ground line 1500 — placement in a built scene
  snaps exactly like in an example scene);
- kid `x` = 620 at t=3 (the walk arrived);
- adult `say` "Welcome home!" at t=4 (inside [3.5, 5.5));
- kid `ground` at t=7 (story end; the kid still stands on the line).

## 8. Regression gate (blocking, runs on every PR)

Props + custom scenes are additive; nothing pre-existing may move:

- **PARITY-DSL / PARITY-DSL-V02 / PARITY-DIALOGUE / PARITY-CAMERA**
  re-run unchanged: every example-scene script compiles to
  byte-identical output — in particular the example scenes gain NO
  `props` field (absence is part of their bytes), and no existing
  scene fixture's draw order changes (props entries appear only in
  scenes that author props).
- **PARITY-SCENE** re-run unchanged: the example scenes assemble
  identically; `SceneSpec.props` absent → the rig's prop lists are
  empty and the draw order is exactly the pre-props order.
- **PARITY-AGENT-TEST** re-run unchanged: the four agent stories
  (all example-scene) compile and assert identically.
- All 14 prior CI jobs pass unchanged; the props gate is additive
  CI, as every batch's gate has been.

## 9. What a failure means (read the section that failed first)

| Symptom | Likely cause | Where to look |
|---|---|---|
| §3: a primitive differs by a small amount | One registry was edited without the other, or a constant was "improved" on one side | §1.1 — the fixture dump is the oracle; align the registries, never the fixture |
| §3: primitive order differs within a kind | Draw order treated as cosmetic on one side | §1.2 — list order IS draw order (the fence's rails-before-posts depends on it) |
| §4: background is `flat`, or horizon ≠ 1500 | The background decision or the horizon default misread | R13: custom scenes are ALWAYS horizon; horizon defaults to the ground line |
| §4: sky/ground colours differ | Defaults taken from an example scene instead of the spec | R13 defaults: `#BFE7FF` / `#8ED081` |
| §4: `scale: 1` present on tree1/lamp1, or missing on home | Scale emission law inverted | §1.6 — scale emitted ONLY when authored |
| §4: kid's cast entry lacks `pose`, or adult carries `facing` | Cast emission defaults misread | §1.5 — pose ALWAYS, facing only when authored |
| §4: walk keys carry `facing: 'left'` | The backend seeds walk facing from the scene (cast) facing | §1.8 — R4 authorship + R10 opposition-only; the divergence is the compiler's to fix |
| §4: an adult track exists (or the kid's is missing) | `say` treated as key-producing, or tracks emitted per cast member instead of per animated member | §1.9 / R5 — members with no key statements get no track |
| §4: hold key missing, or carries facing/x ≠ 700 | R5 hold-key law misapplied for a walk-first member | Fixture derivation: scene pose id + walk fromX + walk facing only when one was used |
| §5: house primitives off by the scale on one axis | Transform applied per-shape ad hoc instead of per-point | §1.7 — one point transform; rect top-left derives from it |
| §5: trunk at y 1500 instead of 1455 | Local bottom-left used as stage top-left (the y-flip missed) | §1.7; place.ts placed-shape law |
| §5: dump shows `scale` absent for lamp1 | The DUMP resolves the effective scale even though the StorySpec omits it | §5 table — dump shape ≠ authored shape, deliberately |
| §6 `unknown-prop-kind`: compiles clean | Kind validated against a list that includes unregistered kinds, or not validated | R13 `dsl.unknownPropKind`; the registry is the kind list |
| §6 `duplicate-prop-id`: error on line 4, or a same-named member also rejected | First-use line reported, or the namespaces merged | §6 table — reusing line; separate namespaces |
| §6 `scene-block-missing-ground`: compiles with ground 1500 | The best-effort default leaked into a returned story | §1.4 — any error withholds the story |
| §6 `both-scene-forms`: compiles (one form wins silently) | Precedence given to one form instead of an error | §1.3 — exactly one form, both = error |
| §7: ground check fails in the custom scene only | Built scenes take a different placement path than example scenes | §7 — one placement law for every scene |
| §8: an example scene gained `props` or a moved byte | The props field emitted unconditionally, or draw order rebuilt for all scenes | §8 — absence is part of the old bytes |

## 10. Changing the fixtures

- The registry dump changes ONLY when the registry itself changes
  deliberately — and then TS registry, Rust registry, and this
  fixture change in the same commit, with the commit message saying
  the geometry changed on purpose. Never edit the dump to match a
  registry's current output after the fact — that is re-goldening;
  the dump's authority is the landed registry source, transcribed.
- The script, the expected story, the placed dump, and their
  derivations change **together**, in one commit, and only when
  SPEC-PROPS changes. If a derivation and an implementation
  disagree and the *spec* is genuinely ambiguous, the fix order is:
  amend SPEC-PROPS to pin the reading, amend the derivation, then
  fix the implementation — in that order, in the open, in one
  commit series.
- New error cases are appended, never edited in place (a pinned
  line/substring expectation is a regression test forever). A
  deliberate diagnostic rewording updates `contains` in the same
  commit and says so in the commit message.

## 11. Not covered by this gate (later batches)

- **Prop rendering pixels** — how the placed primitives are painted
  (Three.js preview shapes, wgpu fill) is reviewed by eye; no pixel
  gate exists for any layer in this project. The gate pins the
  geometry both painters consume.
- **`sun`, `sky`, `groundcolor`, `horizon` lines authored** — the
  canonical script authors none of them, so the defaults are pinned
  but the authored paths are not (first fixture-extension candidate:
  a second custom scene with a sun and a non-default horizon).
- **Front-layer interaction with captions/camera** — captions stay
  screen-space and the camera transform applies to the whole stage;
  their composition with front props is player law, not gated here.
- **Inline characters in `cast`** — v0.3 casts presets only
  (SPEC-PROPS); an inline `CharacterSpec` in a cast line is out of
  scope, not an error case.
- **Scale-range and layer validation via the DSL** — invalid scales
  in a `prop` line are scene-validation findings surfaced through
  R7; no error case pins one yet.
- **Performance, fuzzing** — as in prior batches, unmeasured and
  ungated.
