# Props+ / Casting+ Parity — How the Six New Prop Kinds, the `youngster` Preset, and the `bored` Expression Are Checked in CI

Scope: the PROPS-PLUS batch (**SPEC-PROPS-PLUS.md**, Batch 23) — three
extensions layered on the closed batches it touches: (1) six new prop
kinds (`kite`, `ball`, `book`, `flower`, `umbrella`, `watering-can`)
in the Batch-15 registry, which grows from 9 kinds / 26 primitives to
**15 kinds / 48 primitives**; (2) a seventh character preset,
`youngster`, a second child distinguishable from `kid` at rest; and
(3) a tenth expression, `bored`. The batch also lands one example,
`examples/v07/kite-day.story`, and adopts one SVG frame from it. Each
extension is gated where it lives: the registry gates of
PARITY-PROPS / PARITY-EXPRESSIONS / PARITY-ASSEMBLY keep their shape
and simply widen — this document pins the widened expectations and
the few places where a coordinator ruling is still owed.

Status of this document: **CI-GREEN** (Batch 23: run 47997897166
carried the batch at 19/22 with this gate's comparator sections
passing; fix round 1 — the TS compiler's stale PROP_KINDS list —
closed in run **47998190014, SUCCESS 22/22 step-verified**, which
also produced the adopted kite-day frame). Derivation status is stated
per surface below and nowhere hidden: the six new kinds and
`bored`'s one judgement scalar were pinned DERIVE-FROM-REGISTRY and
have since been **resolved by the coordinator reconciliation** —
the landed TS registry is canonical for the new content, and every
other surface was aligned to it (see §2 and §5); the `youngster`
face scalars remain **DERIVE-FROM-REGISTRY** (see §4). Everything
else reuses already-landed, already-gated machinery.

## 1. The law being enforced

1. **The registry only grows by appending.** The Batch-15 nine kinds
   (`tree, house, rock, bush, table, chair, lamp, box, fence`) are
   byte-unchanged, in the same order, with the same primitives. The
   six new kinds append after `fence` in SPEC-PROPS-PLUS §1 order:
   `kite, ball, book, flower, umbrella, watering-can`. `kindOrder`
   has exactly 15 entries; the primitive total is exactly 48
   (kite 4, ball 2, book 2, flower 7, umbrella 3, watering-can 4 —
   22 new). Any edit to an old kind, a reordering, or a count other
   than 48 fails §2. (Coordinator reconciliation: the landed TS
   registry's watering-can carries four primitives — handle band,
   body, spout, rose head — where the blind fixture derivation
   authored three; the count moved 47 → 48 with the registry, see
   §2's derivation-status note.)
2. **One registry, every surface.** As in Batch 15, the kind →
   primitives lists are IDENTICAL in TS (`src/props/registry.ts`)
   and Rust (`src/wgpu/scene.rs`, with `src/wgpu/prop.rs`
   delegating). Batch 23 adds the page surfaces to the same law: the
   prop tables embedded in `examples/dsl-playground.html`,
   `examples/agent-stories.html`, the export player template, and
   `examples/story-viewer.html` must know all 15 kinds — a page that
   rejects `prop kite …` or silently drops it has diverged, exactly
   as if a backend had. The fixture's `registry` dump is the oracle
   for every surface.
3. **The local box is unchanged.** Every new primitive lives in
   x ∈ [−50, 50], y ∈ [0, 100], bottom-centre origin, y up; `rect`
   (x, y) is the bottom-left corner; primitives draw in list order.
   The kite is honest about what it is: a kite RESTING at its anchor
   (diamond apex at y 100, tail down to y 2) — no string, no
   held-height illusion (SPEC-PROPS-PLUS §1).
4. **`youngster` is a preset, not a new part.** It is built from
   existing registry parts: head `oval-tall`, torso `kid`, arms
   `kid`, legs `kid`, NO feet (footless is the default; the preset
   authors no foot spec). Its identity is its carried default face:
   eyes `happy-arc`, mouth `smile`, brows `raised` in its head spec,
   where `kid` carries the registry default face — the two children
   are distinguishable at rest without any pose or statement
   (Batch-22 finding B1, the reason this preset exists).
5. **`bored` is a registry combo like the other nine.** Eyes
   `tired-half`, mouth `flat`, brows `neutral` with raise −0.2, and
   the shared placement pins (eyes spacing 0.38 / y −0.10, mouth
   width 0.42 / y 0.38, brows y −0.38): an expression changes how
   features are drawn, never where they sit. A keyframe's `face` is
   still always a complete FaceSpec, and sampling is still the step
   law.
6. **The one amended wording pin is recorded, not silent.**
   Adding `bored` changes the `dsl.unknownExpression` message's
   known-ids list. The expressions fixture's `face-unknown-expression`
   case is amended to list `…, thinking, bored` (registry order:
   bored appended last), with the amendment recorded in the case's
   note — the scheduled wording-pin exception, named per batch as
   the programme law requires. No other pinned byte in any earlier
   fixture moves.

## 2. Registry gate — six new kinds (blocking, runs on every PR)

Extends PARITY-PROPS §3; the PROPS job's comparator gains the
extension expectations from `props-golden.json`'s
`propsPlusExtension` block.

- Per backend (TS dump + Rust dump), the registry dump deep-equals
  the fixture's `registry` for all **15** kinds — every primitive,
  every number, every vertex, every colour, in list order — and the
  canonical JSON of both dumps and the fixture is byte-identical.
- The tripwire counts hold: 15 kinds, 48 primitives total, per-kind
  counts as in §1.1.
- The nine old kinds compare byte-identically to the pre-batch
  fixture (the regression half of this gate, §8).
- Every new primitive is inside the local box (mechanical check over
  the dump: rect corners, circle centre ± r, poly vertices).
- **DERIVE-FROM-REGISTRY status — RESOLVED by the coordinator
  reconciliation (Batch 23):** the TS registry had not landed when
  the fixture was extended, so the six kinds were first pinned from
  SPEC-PROPS-PLUS §1's shapes by the fixture author. The batch's
  reconciliation law names the LANDED TS registry
  (src/props/registry.ts) canonical for the new content, so the
  coordinator aligned the fixture, the Rust registry, and all four
  page/template tables TO the landed registry, and recorded the
  alignment in the fixture's `propsPlusExtension.derivationStatus`
  (now TRANSCRIBED) and its rewritten `kindDerivations`. The nine
  old kinds never moved. Once this gate passes in CI, the batch
  report cites the run.
- The page surfaces (§1.2) are checked by the INLINE job's widened
  corpus (§6): a page whose prop table lacks a new kind cannot
  compile kite-day, and fails there — there is no separate page
  registry dump.

## 3. Placement gate — the kite on stage coordinates (blocking)

Extends PARITY-PROPS §5 with the fixture's `placedPropsPlus`:

- `kite1` (kite at (620, 1500), effective scale 1, layer `back`)
  places, per backend, to exactly the pinned stage primitives: the
  diamond (620,1400) (658,1438) (620,1486) (582,1438) and the three
  tail triangles stepping down to (620,1498) — two units above the
  ground line, because the local box bottom maps to the ground line
  and the landed registry's tail ends at local y 2.
- The three Batch-15 placements (home / tree1 / lamp1) still pass
  unchanged (§8).

## 4. Preset gate — `youngster`, seven presets (blocking)

The gates that iterate all presets widen from 6 to 7. Nothing about
the six existing presets changes.

- **Round-trip (assembly + scene + story harnesses):** the
  serialize → deserialize round-trip reproduces `youngster`'s
  CharacterSpec EXACTLY, as it does the other six — including the
  carried face in its head spec and the ABSENCE of a foot spec
  (a round-trip that grows feet, or drops the face, fails).
- **Spec pin:** the resolved preset equals: head type `oval-tall`
  with face style ids eyes `happy-arc` / mouth `smile` / brows
  `raised`; torso, arm, and leg types all `kid`; no feet. The face's
  scalar fields (openness, gaze, raise, placement) are pinned by the
  face-dump equality below, and are **DERIVE-FROM-REGISTRY**: the
  coordinator pins the landed preset's full FaceSpec into the batch
  report once both backends' dumps agree on it — the style ids above
  are the authored, non-negotiable part; a dump whose youngster
  wears `dot` eyes has built the wrong preset.
- **Face-dump gate (PARITY-FACES machinery):** the REST face dump
  covers 7 presets. youngster's sampled face at rest equals its
  carried face (happy-arc / smile / raised), kid's equals the
  registry default — the dump must show the two children DIFFERENT
  at rest, in both backends, points equal under the face gate's
  exact-after-6dp law.
- **Measurements:** the measurements dump gains youngster; TS and
  Rust agree within 0.5 rig units, and the coordinator adds the
  measured height/width to `examples/v02/guide-data.md` and DSL.md
  §7.3 alongside the other six (measured in CI, never invented —
  the Batch-22 (g) precedent). No measurement value is pinned in a
  fixture by this batch.
- **Scene/story surfaces:** a scene cast line naming `youngster`
  validates and places like any preset (the kite-day gate, §6,
  exercises exactly this in both compilers and both pages).

## 5. Expression gate — `bored` (blocking)

Extends PARITY-EXPRESSIONS §§2–4 and §8.

- **Registry:** both backends' expression dumps (and both pages'
  expression tables, via §6) include `bored` with exactly the
  fixture's combo: eyes {style `tired-half`, openness 1, gaze
  0/0, spacing 0.38, y −0.1}, mouth {style `flat`, openness 0,
  width 0.42, y 0.38}, brows {style `neutral`, raise −0.2,
  y −0.38}. The nine old combos are byte-unchanged (§8).
  **DERIVE-FROM-REGISTRY — RESOLVED by coordinator ruling:** the
  blind derivation's one judgement call was eyes.openness 0.5 (the
  half-open reading of `tired-half`); the landed registry
  (src/story/expressions.ts) pins openness 1 — the tired-half style
  carries the half-lidded read while openness stays at the full
  registry value, as with happy's happy-arc at openness 1. Per the
  batch's reconciliation law (landed TS registry canonical for the
  new content), the fixture's 0.5 yielded to 1; the ruling is
  recorded in the fixture's `statusNoteBatch23`. Every other bored
  field was spec-exact and did not move.
- **Sampling:** in kite-day (§6), the kid's `face bored` key steps
  the sampled face to the bored combo at its t and holds it until
  the next face key — asserted through story_check's `face` kind
  (eyes `tired-half`, mouth `flat`, brows `neutral`) in the
  example's assert file, in both backends.
- **Error gate (amended pin):** the `face-unknown-expression` case
  passes in both backends against the AMENDED message
  (`… (known: neutral, happy, joyful, sad, surprised, angry,
  worried, sleepy, thinking, bored)`) under the expressions
  fixture's exact-message law. The other three error cases are
  unchanged. A backend whose known-list omits bored — or orders it
  anywhere but last — fails here, which is how the gate proves both
  compilers actually registered the new id.

## 6. Example gate — `kite-day` (blocking)

`examples/v07/kite-day.story` + `examples/v07/kite-day.assert.json`:

- **Content law (from SPEC-PROPS-PLUS §4):** a park scene with a
  `kite` prop placed in it; cast = `kid` + `youngster`; a `bored`
  beat before the fun; the kid walks; the youngster jumps; at least
  one `say` line. A story missing any element fails review, not
  just CI.
- **Compile agreement:** the story compiles byte-identically in TS,
  Rust, and the CLI, AND in both inline page compilers (the INLINE
  corpus widens by this one story; its expectation is the canonical
  compile under the Batch-22 DERIVE-IN-CI mode for example stories,
  with the coordinator pinning the compiled story into the batch
  report). This is the gate that forces the pages' prop, preset,
  and expression tables to carry kite / youngster / bored (§1.2,
  §4, §5) — a page missing any one of them rejects the story.
- **story_check:** the assert file carries **≥ 10 checks** and all
  pass in both backends, including at least: a `face` check pinning
  the bored beat, an `x` check on the kid's walk, a `yoff` check on
  the youngster's jump apex (negative, per the jump law), a `say`
  check on the dialogue line, and a `scene`/ground check on the
  park scene. The kite prop's presence is pinned by the compile
  gate (the compiled scene's `props` contains the kite placement)
  and by the frame (§7) — story_check has no prop kind, and none is
  invented here.

## 7. Frame adoption — the kite, drawn (blocking for the render surface; the batch's adoption run)

One frame: `kite-day-stage.svg` in `render-golden.json` (story
`kite-day`; the entry was prepared with `t` / `sha256` /
`byteLength` null and the frame time PENDING — the example author
chooses the beat, the coordinator fills `t` and may rename the file
to the `kite-day-t<time>` form).

The adoption follows PARITY-RENDER §2 exactly:

1. **Agreement precondition:** TS and Rust render the frame
   byte-identically at the chosen t. No agreement, no adoption.
2. **Coordinator read-through** of the agreed bytes, element by
   element, against the entry's pins — in particular: the kite
   prop's elements are present at the authored position/layer and
   READ as a kite (red diamond + darker tail — this read is the
   registry's readability verdict for the new kind, per
   SPEC-PROPS-PLUS §1's derivation law); BOTH children are drawn,
   the youngster distinguishable by its oval-tall head and carried
   default face, the kid by the registry default face, face entries
   immediately after each head path; the sampled member states and
   caption state match the compiled story at t.
3. **Pinning:** only then are `sha256` / `byteLength` filled from
   the verified bytes and the frame committed under
   `tests/fixtures/render/`. A null hash outside the adoption run
   is a gate failure, not a skip (the render fixture's standing
   law). After adoption, the RENDER job verifies the pinned frame
   byte-for-byte on every PR, like the other eleven frames.

## 8. Regression gate (blocking, runs on every PR)

- All 22 previous CI jobs pass; the widened jobs (PROPS,
  EXPRESSIONS, ASSEMBLY/FACES preset iterations, INLINE) pass with
  their new expectations and their old ones.
- The Batch-15 registry nine kinds, the homecoming compile +
  placements, the nine old expression combos, the-news / the-
  granular compiles, sampling, and geometry, and the six old
  presets' round-trips and face dumps are all byte-identical to
  before the batch. The ONLY amended pins in the programme are the
  two recorded in §1.6 / §5 (the unknown-expression known-list) and
  the unknown-prop-kind case's note text (9 → 15 kinds; its pinned
  substrings are unchanged).

## 9. What a failure means

| Failure | Likely cause |
|---|---|
| Registry dump differs on an OLD kind | Someone edited a Batch-15 kind — revert; the registry only appends (§1.1) |
| Registry dump differs on a NEW kind | A surface (TS / Rust / a page) didn't take the fixture's pin, or the derivation was wrong — align to the fixture, or record a derivation ruling (§2) |
| Primitive count ≠ 48 | A primitive was dropped or duplicated in one surface's table |
| Kite placement off by a y-flip | The placement transform was re-derived instead of reused — the Batch-15 law (§3) is the only transform |
| youngster round-trip grows feet or loses its face | The preset was built from defaults instead of its authored spec (§4) |
| youngster and kid face dumps identical at rest | The preset's carried face was not wired into sampling — B1 is not closed |
| `face bored` rejected / wrong combo | A surface's expression table lacks bored, or openness moved without a recorded ruling (§5) |
| Unknown-expression message lacks `, bored` | That compiler's registry did not gain the id (§5) |
| kite-day rejected by a page only | That page's prop/preset/expression table is stale (§6) — the canonical compilers passing proves it |
| Frame bytes disagree TS vs Rust | Render divergence — adoption is blocked; fix the renderer, never pin one side (§7) |
| Frame adopted but the kite doesn't read as a kite | Registry shape failure — the coordinator refuses adoption and the kind's primitives are re-derived (§7.2) |

## 10. Changing these fixtures

- The six new kinds and `bored` change only by a recorded derivation
  ruling (what was wrong, which law or source proves it, which bytes
  move) appended to the fixture's extension/status notes — never by
  re-capturing a backend's output.
- A future kind or expression appends the same way this batch did:
  spec shapes first, fixture pin, every surface aligned, counts
  updated in §1 and the fixture together.
- The `youngster` spec pin (part types + face style ids) changes
  only by a spec amendment; its face scalars change only by the
  §4 DERIVE-FROM-REGISTRY pin being replaced by the landed values
  with the coordinator's note.

## 11. Not covered by this gate (later batches / review-only)

- Weather, interiors, camera follow, and held props — the rest of
  the Batch-22 language-gap backlog — remain unbuilt and ungated;
  this batch closes only the kite / second-child / bored items.
- The five non-kite new kinds (ball, book, flower, umbrella,
  watering-can) are gated as DATA (registry + box + counts) but
  their readability is review-only: no adopted frame shows them.
  Only the kite's readability is gated, via §7, because the frame
  exists.
- youngster's measured height/width are guide data (§4), not
  fixture pins; a measurement drift inside the 0.5 tolerance does
  not fail this gate.
- Prop animation, prop state changes mid-scene, and props carried
  by characters do not exist in the model (props are frozen at
  block time, Batch-22 guide law) and are not gated here.
