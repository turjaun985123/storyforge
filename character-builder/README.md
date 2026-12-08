# StoryForge — character-builder

An agent story-animation library. An agent writes a short declarative
`.story` script; the library turns it into a deterministic animated scene of
2D stickman characters in a 9:16 stage (1080×1920), identically in two
backends over **one shared data model**:

- **TypeScript** — the authoring/preview backend (Three.js players in
  `examples/`).
- **Rust** (`src/wgpu/`) — the final-render backend, on the TaleRender/wgpu
  line.

Neither backend is the agent-facing surface. The agent writes the DSL
(`DSL.md`); everything below it is machinery that must produce the *same*
numbers in both languages, proven by golden fixtures in CI.

## The layer stack

```
parts → characters → scenes → stories → DSL → exports
```

| Layer | What it is | Where |
|---|---|---|
| **Parts** | Six body parts, each a separate module with several types: head (6), torso (6), arm (6), hand (6), leg (6), foot (6, optional — characters are footless by default). Each part is a spec → sampled outline, with anchors for assembly. Hands are connected geometry grown along the forearm, never floating sprites. | `src/parts/{head,torso,arm,hand,leg,foot}/`, mirrored in `src/wgpu/{head,torso,arm,hand,leg,foot}.rs` |
| **Characters** | One `CharacterSpec` assembles a full body-space rig (outlines, joints, ground line, draw order). Seven presets (`regular-adult`, `kid`, `elder`, `broad-worker`, `round-belly-dad`, `tall-slim`, `youngster`) and a seventeen-pose library (the original five — `rest`, `wave-right`, `step`, `sit-prep`, `think` — plus Batch 19's `sit`, `kneel`, `crouch`, `point-right`, `run`, `jump` and Batch 28's `bow`, `clap`, `shrug`, `wave-left`, `dance-a`, `dance-b`). | `src/character/` (`assemble.ts`, `presets.ts`, `poses.ts`), `src/wgpu/character.rs` |
| **Scenes** | Stage + background (flat or horizon, optional sun) + a cast of placed, ground-snapped characters. Two built-in scenes (`first-meeting`, `worker-at-dawn`). Batch 15 added props: 9 kinds (`tree`, `house`, `rock`, `bush`, `table`, `chair`, `lamp`, `box`, `fence`) as a canonical primitive registry, in back/front layers. | `src/scene/`, `src/props/`, `src/wgpu/scene.rs`, `src/wgpu/prop.rs` |
| **Stories** | A scene + time: keyframed pose/position tracks per member, sampled deterministically (carry-forward state, starting-key ease, canonical walk-cycle generation). Plus dialogue lines (`say`) and a keyframed camera (centre + zoom, sample-time clamped; captions stay screen-space). Batch 20: a story may hold several scenes with hard cuts between them — member tracks stay global and absolute-time, so state carries across a cut. | `src/story/` (`interpolate.ts`, `sample.ts`, `walk.ts`, `camera.ts`), `src/wgpu/story.rs` |
| **DSL** | A tiny line-based text language (currently v0.3) that compiles to `StorySpec`. Verbs: `pose` (with `in <dur>` transition sugar), `move`, `walk` (auto-facing), `face`, `scale`, `place`, `hold`, `say`, `camera set/move/reset`, `jump` (Batch 19 vertical-motion sugar), `cut to` (Batch 20 scene cuts), and the scene block (`scene new` + `ground`/`sky`/`groundcolor`/`horizon`/`sun`/`prop`/`cast`). Compilers in both backends emit byte-identical canonical JSON. | `src/dsl/` (`lexer.ts`, `parser.ts`, `compiler.ts`, `grammar.ts`), `src/wgpu/dsl.rs`, guide: `DSL.md` |
| **Exports** | A story becomes files: deterministic SVG frames (both backends render the *same* SVG bytes) and a single self-contained HTML player. Frames and players draw the characters' authored faces (eyes, mouth, brows — the HEAD face model), not bare head outlines. | `scripts/export_frames.mjs`, `scripts/export_html.mjs`, `SPEC-RENDER.md`, `SPEC-FACES.md` |

Supporting pieces: Three.js preview/contact-sheet pages and interactive
players in `examples/`; per-layer parity harnesses in `scripts/`
(`dump_*.mjs` / `dump_*.rs` producers, `compare_*.py` comparators);
golden fixtures in `tests/fixtures/` with a `PARITY-*.md` gate document per
layer in `tests/`.

## Quickstart

Write a story (full language guide: [`DSL.md`](DSL.md)):

```
story the-wave duration 6
scene first-meeting

at 0: kid place 940 facing left
at 0: adult pose rest smooth
at 1.5: adult pose wave-right
at 0.5: kid walk to 700 over 3 cycles 2
at 6: kid pose rest facing left
```

Then, from this directory:

```sh
# Compile a .story script to its canonical StorySpec JSON (stdout;
# all diagnostics collected, errors → stderr + exit 1, no partial output)
node scripts/compile_story.mjs examples/the-wave.story

# Check a story against declared assertions (position / pose / ground /
# dialogue / camera checks sampled from the compiled story)
node scripts/story_check.mjs examples/v03/homecoming.story examples/v03/homecoming.assert.json

# Export a single self-contained HTML player for a story
node scripts/export_html.mjs <story.story> <out.html>

# Export deterministic SVG frames + manifest.json (fps default 8, 1..30)
node scripts/export_frames.mjs <story.story> <outDir> [fps]
```

To *watch* stories instead: open `examples/dsl-playground.html` (write and
play scripts live), `examples/agent-stories.html` (the agent-test and
showcase stories), or `examples/story-viewer.html` in a browser — serve the
`examples/` directory over HTTP so the pages can fetch the `.story` files.

## Batch history

Built one layer per batch, 10 agents per batch, each batch gated by its own
CI job with golden-fixture parity between the TS and Rust backends.

| Batch | Layer | Status |
|---|---|---|
| 1 | Head — 6 head types, face styles, anchors | CI-green |
| 2 | Torso — 6 types, spine/bend/lean model | CI-green |
| 3 | Arms — 6 types, two-bone FK outlines | CI-green |
| 4 | Hands — 6 types, grown along the forearm | CI-green |
| 5 | Legs — 6 types, two-bone FK, ground line | CI-green |
| 6 | Feet — 6 optional shoe/foot types, sole gate | CI-green |
| 7 | Assembly + presets — `CharacterSpec` → full rig, 6 presets, 5 poses | CI-green |
| 8 | Scene — stage, backgrounds, ground-snapped cast | CI-green |
| 9 | Story / timeline — keyframes, easing, walk generation | CI-green |
| 10 | DSL v0.1 — `.story` language, TS + Rust compilers, `DSL.md` guide | CI-green |
| 11 | Agent test — 4 fresh agents wrote new stories from `DSL.md` alone: 27/27 assertions, zero author errors (verdict: agent-ready after a guide fix-round; 4 compiler bugs found and fixed) | CI-green |
| 12 | DSL v0.2 — `pose … in <dur>`, `hold`, walk auto-facing, guide width/pacing tables; no v0.1 output moved a byte | CI-green |
| 13 | Dialogue — `say` verb, caption bar in every player | CI-green |
| 14 | Camera — keyframed centre/zoom, screen-space captions | CI-green |
| 15 | Props + custom scenes — 9 prop kinds, DSL scene block (DSL v0.3) | CI-green |
| 16 | Render / export — deterministic SVG frames, `export_html`, `export_frames` | CI-green — golden SVGs adopted under PARITY-RENDER §2 (see INTEGRATION-RENDER.md) |
| 17 | Faces in render — face features (brows, eyes, mouth from the HEAD face model) enter the render list, SVG frames, players and the export template; existing golden frames re-adopted under PARITY-RENDER §2/§9 | **Done — CI green** (`INTEGRATION-FACES.md`) |
| 18 | Expressions — named expressions (`happy`, `sad`, `surprised`, …) + granular eye/mouth/brow overrides as step-tracked keyframe face state; DSL `face` statements (§3.11 of `DSL.md`) | **Done — CI green** (`INTEGRATION-EXPRESSIONS.md`) |
| 19 | Poses+ & vertical motion — six new poses (`sit`, `kneel`, `crouch`, `point-right`, `run`, `jump`; library now 11), `Keyframe.yOff` vertical-offset track, DSL `jump for <dur> [height <n>]` sugar (§3.12 of `DSL.md`) | Done — CI green |
| 20 | Multi-scene stories — several scene blocks per story (built-in or custom) + `cut to <scene>` statements; active-scene sampling with global absolute-time member tracks, so pose/x/face/facing state carries across a cut; example `the-outing` (home → park) (§3.13, §6.4 of `DSL.md`) | ✅ CI-green |
| 21 | Inline compiler parity — the Batch-18 expression `face` verb ported to the playground and agent-stories inline compilers; both page compilers gated in CI by extraction harnesses against the canonical fixtures; player coverage audit (`tests/PLAYER-COVERAGE.md`) | **Done — CI green** (`INTEGRATION-INLINE.md`) |
| 22 | First episodes — agent test round 2: 4 fresh agents write full episodes from `DSL.md` alone (the-lost-kite, first-day, the-rainy-day, grandpas-garden), plus a gated showcase episode (`examples/showcase/the-lost-kite.story`: 3 scenes, dialogue, expressions, camera, jump; 3 adopted SVG frames); friction classified in `AGENT-TEST-2-REPORT.md` | CI-green |
| 23 | Props+ / casting+ — language-gap round 1: 6 new prop kinds (`kite`, `ball`, `book`, `flower`, `umbrella`, `watering-can`; registry now 15), 7th preset `youngster` (second child, distinct default face), 10th expression `bored`; example `examples/v07/kite-day.story` with the first adopted frame showing a kite on stage | Done — CI green |
| 24 | Camera follow + story-viewer completion — `camera follow <member> [zoom <z>] [smooth]`: centre tracks the member's sampled x at ground − 400, gliding on/off at segment boundaries; story-viewer tables completed to 7/7 presets and 6/6 hand + foot types; example `examples/v08/the-follow.story`; `the-follow-t3` adopted (first follow frame) | Done — CI green |
| 25 | Weather + fade cuts — `weather rain\|snow` scene-block line: deterministic screen-space streak/flake fields (`weatherElements`, a pure function of kind + t) drawn over the world, governed by the active scene; `cut to <scene> fade <dur>` fade-through-black transitions (`fadeAlphaAt` triangle peaking at the cut); example `examples/v09/the-storm.story`; `the-storm-t2` frame adopted (first weather frame; 90/90 rain streaks point-for-point, snow parity exact) | CI-green — 24/24 jobs (runs 48002865128 + 48003612524) |
| 26 | Held props — `hold <kind>` / `hold none` statements (§3.14 of `DSL.md`): a step-tracked `hold` key field (kind id, explicit `null`, or absent) puts a registry prop in a member's right hand, drawn as a `held:<kind>` render-list entry at the hand anchor (scale 0.55 × member scale, facing-mirrored); a give is two statements at one `t`; story_check gains the `hold` kind; example `examples/v10/the-gift.story`; `the-gift-t6.5` frame adopted (first held-prop frame) | CI-green — 25/25 jobs (runs 48006196410 + 48006733696) |
| 27 | Interiors — the `wall <#hex>` scene-block line (§6.3 of `DSL.md`) makes a block a room: wall/floor background bands (floor = the block's `groundcolor`, indoor default `#C89B6D`), never a sun (`wall` + `sun` in one block is the `dsl.sunIndoors` error); three indoor prop kinds (`window`, `door`, `rug`; registry now 18 kinds / 58 primitives); example `examples/v11/the-visit.story`; `the-visit-t8.5` frame adopted (first room frame, first held watering-can) | **Done — CI green** (`INTEGRATION-INTERIORS.md`) |
| 28 | Poses+2 + registry derivation — six new poses (`bow`, `clap`, `shrug`, `wave-left`, `dance-a`, `dance-b`; library now 17, append-only) and the root fix for the twice-lagged hand-kept `PROP_KINDS` lists: both DSL compilers derive their prop-kind lists from the canonical registry, with a CI tripwire (the PROPS job generates `prop`/`hold` acceptance checks from the registry itself); example `examples/v12/the-talent-show.story`; `the-talent-show-t4.5` frame adopted (first dance frame) | CI-green — 27/27 jobs (runs 48014388500 + close-out) |
| 29 | Agent test round 3 — 4 fresh guide-only authors + the showcase `the-birthday` stress the Batch 23–28 surface (interiors, held props + the give, weather + fade cuts, camera follow, youngster, 17 poses): five-compiler agreement, 176/176 story_check assertions as shipped, zero author errors, 1 inline-compiler bug found and fixed at root; the checker completed (`weather`/`fade`/`present`/`background` kinds, numeric face aspects, follow-aware fail-loud camera fallback); 17-item `DSL.md` fix round closed all 18 cold-review findings; 3 birthday frames adopted (20 pinned frames total) | CI-green — 28/28 jobs (runs 48019170417 + 48020133063) |
| 30 | Transitions — face blends (`face <expression-id> blend <dur>`: the sampled face's numeric settings lerp across the window from the previous face, style ids switch at the midpoint; steps unchanged without `blend`), `dance for <dur>` sugar (ordinary alternating `dance-a`/`dance-b` pose keys every 1s), `camera cut to <x> <y> zoom <z>` (the cut key holds the starting key's framing for the whole incoming segment — no glide in; a leading cut seeds the static key so it never reaches backwards); example `examples/v13/the-recital.story`; `the-recital-t5` frame adopted (21 pinned frames total) | CI-green — 29/29 jobs (runs 48051641760 + 48052082934) |
| 31 | Refinements — weather intensity (`weather rain\|snow [light\|heavy]` scene-block token → `SceneSpec.weatherIntensity`; only the element count and fall speed change — rain 45/90/140 streaks, snow 40/70/110 flakes — and no token compiles byte-identically to Batch 25), hold flip (`hold <kind> flip` → `Keyframe.holdFlip`: the held prop's local x mirrors before the facing mirror, so the watering-can's spout can pour forward), story_check `facing` kind (+ optional `intensity` on `weather` checks, optional `flip` on `hold` checks); example `examples/v14/the-garden-shift.story`; `the-garden-shift-t10` frame adopted | **CI-green — 30/30 jobs** (run `48057503600`) |

Per-batch contracts live in `SPEC-*.md`; integration rulings and CI
evidence in `INTEGRATION-*.md`; the Batch 11 evidence in
`AGENT-TEST-REPORT.md`.

## Standing laws

- **CI is the only judge.** No local builds, linters, or tests — GitHub
  Actions verifies every batch, and a claim is only "proven" when CI is
  green on the exact commit.
- **Fixtures are canonical.** Golden files in `tests/fixtures/` win over
  both implementations. Fixtures are never silently re-goldened to match
  code; a disagreement is a bug to fix at the root.
- **Parity is the product.** TS and Rust must agree — outlines and joints
  within tolerance (0.5 rig units unless a gate pins tighter), compiled
  stories byte-identical under canonical JSON.
- **Stickman charter.** Every character stays a recognisable stickman —
  2D camera-facing characters in dimensional environments. Never generic
  3D, never modelled 3D characters. Characters may differ in colour, head
  style, proportions, clothing and accessories; identity stays consistent
  across scenes. Footless by default; hands are connected geometry.
- **Effective values.** Spec fields hold final effective values; type
  multipliers are applied once, at creation time in registries — samplers
  never re-apply them.
- **Additive language evolution.** New DSL versions must compile every
  older script to byte-identical output; the older stories are permanent
  regression fixtures.
