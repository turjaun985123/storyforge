# Integration Report — Batch 23: PROPS+ / CASTING+ (SPEC-PROPS-PLUS)

Status: **CI-GREEN.** Batch commit `8b12adc`; fix round 1 `61e9e9d`;
close-out commit follows this report. Gate doc:
`tests/PARITY-PROPS-PLUS.md`.

## CI verdicts (step-verified at job level)

| Run | Commit | Verdict |
|---|---|---|
| `47997897166` | `8b12adc` | FAILURE — 19/22. INLINE comparator, PROPS story_check (kite-day), RENDER export_frames (kite-day) failed — ONE root cause (below). Every comparator section of the PROPS job passed, incl. the 15-kind registry and kite placement. |
| `47998190014` | `61e9e9d` | **SUCCESS — 22/22 jobs**, incl. the RENDER adoption-mode run that produced the kite-day frame (TS == Rust byte-identical). |

## The one fix round

The TS DSL compiler carried its **own hardcoded prop-kind list**
(`src/dsl/compiler.ts` `PROP_KINDS`, 9 ids), separate from the
registry it mirrors. It rejected `prop kite …`, which surfaced in
three jobs (canonical compile in INLINE; story_check in PROPS;
export_frames in RENDER). Fix: the list now carries all 15 ids.
The Rust compiler's list, the registry, and all page tables were
already aligned — this was the last stale surface. Lesson recorded:
a validation list duplicated outside the registry is a divergence
waiting for a batch to find it; the compiler's list is now the only
hand-kept copy left (grammar.ts already reads the registry's
`PROP_KIND_IDS`).

## Reconciliation (landed TS = canonical for the new content)

The fixture agent and two sibling agents pinned/drafted the new
kinds blind, before the TS registry landed. The coordinator aligned
every other surface to `src/props/registry.ts`:

- **Rust `scene.rs`**: flower / umbrella / watering-can arms
  replaced point-for-point with the TS values (kite / ball / book
  already matched — verified). Watering-can is FOUR primitives in
  TS (handle band, body, spout, rose head); the drafts had three.
- **Rust `prop.rs`**: enum + `ALL` + `name()` + `scene_kind()` —
  9 → 15 kinds (the flagged gap).
- **Rust `dsl.rs`**: `parse_prop_kind` + `PROP_KINDS` const — 15.
- **Rust `dump_props.rs`**: scene-surface kind list 9 → 15;
  `placedPropsPlus` (kite1) dumped through `assemble_scene`.
- **Pages/templates** (playground, agent-stories, story-viewer,
  export template): all six kinds replaced with the TS bytes
  (kite tail triangles and several colours had drifted).
- **props-golden.json**: the six entries, labels/descriptions,
  counts (**48 total**, watering-can 4, new total 22),
  `kindDerivations` rewritten as transcriptions, and
  `placedPropsPlus` recomputed from the TS tail (bottom at local
  y 2 → stage **1498**, not the derived 1499). Ruling recorded in
  `propsPlusExtension.derivationStatus` (now TRANSCRIBED).
- **expressions-golden.json**: bored eyes openness **0.5 → 1** —
  the landed registry pins openness 1 (the tired-half style carries
  the half-lidded read; cf. happy-arc at openness 1). Ruling in
  `statusNoteBatch23`. All nine old combos byte-unchanged.
- **PARITY-PROPS-PLUS.md**: counts, tail figure, and the bored
  ruling updated to match.

Pre-existing fixtures were not touched: the old nine kinds, all
placedProps, the homecoming expectedStory, error cases, and the
nine old expression combos are semantically identical to HEAD
(verified programmatically before the push).

## Gates widened

- **PROPS**: comparator tripwire reads the fixture's pinned total
  (48); new §5b checks `placedPropsPlus` in both backends; a
  story_check step runs kite-day's **19 checks** (incl. both bored
  face checks, the jump yoff apex, the walk x) — all pass.
- **EXPRESSIONS**: registry probe now steps through **10** combos
  (probe duration 11); the amended unknown-expression message
  (`…, thinking, bored`) passes in both backends.
- **FACES / ASSEMBLY / MEASUREMENTS**: preset iteration widened
  6 → 7 (compare_face EXPECTED_PRESETS + a new explicit check that
  youngster's REST face dump **differs from kid's** in each backend;
  check_assembly_roundtrip EXPECTED_IDS; Rust dump_face /
  dump_measurements PRESET_IDS). Youngster's carried face
  (happy-arc / smile / raised at oval-tall placements) matches in
  TS and Rust.
- **INLINE**: corpus 9 → 10 stories — kite-day added as a
  DERIVE-IN-CI entry read from `examples/v07/kite-day.story`; both
  page compilers agree with the canonical compile byte-for-byte.
  This required the pages to learn `youngster`: both inline pages
  gained the preset (with its carried face; agent-stories'
  `sceneFaceSeed` and head draw now honour `preset.face`, as the
  playground already did) and the export player template gained
  the preset + `p.face ??` resolution.
- **EPISODE (measurements)**: the dumpers now emit 7 presets;
  comparator EXPECTED widened.

## Measurements (CI-measured, never invented)

From run `47998190014` (EPISODE job artifacts; TS/Rust agree
≤ 0.000001 on youngster):

| Preset | Height | Width | Half-width |
|---|---|---|---|
| `youngster` | **343.149** | **107.614** | **53.807** |

(bbox minX −53.807103 / maxX 53.807103, x-symmetric at REST.)
Filled into `examples/v02/guide-data.md` and DSL.md §7.3,
replacing the placeholders. The other six presets' measured
values re-verified unchanged.

## Frame adoption (PARITY-PROPS-PLUS §7 / PARITY-RENDER §2)

`kite-day-t10.5.svg` — **adopted**. Agreement precondition: TS ==
Rust byte-identical in run `47998190014` (verified by `cmp` on the
downloaded artifacts). Coordinator read-through (full text in the
fixture entry's pins): park scene with authored sun/ground; the
**kite reads as a kite** — red diamond (#E03131, 840,1330 →
885.6,1375.6 → 840,1433.2 → 794.4,1375.6 at scale 1.2) with three
darker tail triangles; kid grounded at x 700 wearing **joyful**;
youngster airborne at the 1360 ground point (1450 − 90) in the
jump pose wearing **happy**, its oval-tall head visibly taller
than the kid's round head; face entries after each head path; no
caption (no dialogue window covers t = 10.5). Pinned:
sha256 `3c06573f2319b02b1536302838ddb10e24219dfe6e0493797de1d7a018f0885d`,
29191 bytes, committed at `tests/fixtures/render/kite-day-t10.5.svg`;
the close-out run re-verifies it as golden.

## Open items (non-blocking)

- The five non-kite new kinds are gated as data only; their
  readability is review-only (no adopted frame shows them) —
  PARITY-PROPS-PLUS §11.
- Story-viewer still carries only 3 of 7 presets (pre-existing
  coverage gap O1 from Batch 21); its prop table is current.
- Weather, interiors, camera follow, held props — the rest of the
  Batch-22 language-gap backlog — remain unbuilt by design.
- The TS compiler's hand-kept `PROP_KINDS` list (compiler.ts) is
  now the one remaining duplicate of the registry's kind ids;
  grammar.ts already derives from the registry. Aligning the
  compiler to derive from `PROP_KIND_IDS` too is a small future
  cleanup, deliberately not folded into this batch's fix round.
