# Poses-2 Parity — How the Six New Poses and the Registry Derivation Are Checked in CI

Status: **CI-GREEN — Batch 28 closed 2026-12-08** (runs `48014388500` +
the close-out run, 27/27 jobs step-verified both times). The coordinator
wired the POSES2 job as the 27th job, discharged the DERIVE cross-checks
in `poses2-golden.json` (assembled-joints worst distance 0.000000; one
sampling-row derivation correction at t=8.5, recorded in the fixture),
wired the §7 tripwire into the PROPS job, and adopted
`the-talent-show-t4.5.svg` under §6 (28,404 B, sha256 `e5340990…`).

Batch 28 (SPEC-POSES2.md) does three things: (1) appends six poses —
`bow`, `clap`, `shrug`, `wave-left`, `dance-a`, `dance-b` — to the pose
library (11 → 17, existing 11 byte-untouched); (2) kills the hand-kept
`PROP_KINDS` copies in the DSL compilers by deriving them from the prop
registry (the list lagged the registry in Batches 23 and 27); (3) adds the
example story `the-talent-show`. This gate covers all three.

## 1. The law being enforced

- **Pose values (SPEC-POSES2 §1, canonical):** bow legs (8,0)/(8,0),
  arms (15,10)/(15,10), bend 0.35 · clap legs (8,0)/(8,0), arms
  (−65,55)/(−65,55), bend 0.03 · shrug legs (8,0)/(8,0), arms
  (38,118)/(38,118), bend 0 · wave-left legs (8,0)/(8,0), armL
  (−150,−15), armR (10,8), bend 0 · dance-a legL (20,10), legR (−15,40),
  armL (−160,−20), armR (−30,30), bend 0.06 · dance-b = dance-a with the
  sides swapped. The pose registries (TS `src/character/poses.ts`, Rust
  mirror, both inline pages, export template, story-viewer) must carry
  exactly these values under exactly these ids.
- **Append-only:** the existing 11 poses' values and ids do not move;
  the Batch-19 fixture (`poses-plus-golden.json`) is the regression
  oracle and is not edited by this batch.
- **FK / anchor / ground laws** are by reference from
  `poses-plus-golden.json` (canonical FK + leg sign law; formula-only
  torso anchors — bend never moves an anchor; footless groundY =
  max ankle y). bow at bend 0.35 — the largest bend in the library —
  is the anchor stress case.
- **Derivation law (SPEC-POSES2 §2):** no hand-kept copy of the prop
  kind id list may remain in either DSL compiler. TS
  `src/dsl/compiler.ts` derives from `src/props/registry.ts`; Rust
  `src/wgpu/dsl.rs` derives from the canonical kind table (prop.rs
  `ALL` / scene.rs ids). Any other hand-kept id list found by the sweep
  is either derived or survives only with a comment at the site saying
  why it must be a copy (§8 census).

## 2. Pose registry gate (blocking, runs on every PR)

The pose dumpers (TS + Rust) dump all 17 poses for both gated presets'
libraries; the comparator asserts:

- the id set is exactly the 17 (11 old + 6 new), in registry order;
- each new pose's six angle fields + torsoBend equal SPEC-POSES2 §1
  exactly (integers, no tolerance);
- the 11 old poses equal `poses-plus-golden.json`'s pinned values
  (append-only regression);
- both inline pages + the export template + story-viewer pose tables
  carry the 6 new ids with the same values (page tables are data; the
  census in §8 machine-checks them like the prop tables).

## 3. Assembled joints gate (blocking, runs on every PR)

For each of the 12 entries in `poses2-golden.json` `poseFixtures`
(6 poses × regular-adult + kid), the TS and Rust assembly dumpers
assemble the preset's assembly-golden input character with the pose
applied, and the comparator checks every joint, `headCentre`, and
`groundY` within the fixture tolerance (0.5 rig units; the programme's
exactness record means a healthy run agrees to ~1e-6).

- **DERIVE status:** the fixture's joints were hand-derived from the
  FK laws by the fixture author, NOT captured from a dumper. The
  coordinator cross-checks all 12 × 17 joints against both dumpers in
  the batch's first CI round. A disagreement is resolved by the laws
  (fkLaw / anchorLaw in the fixture): if the derivation is shown
  wrong, the fixture is corrected with the reason recorded in the
  fixture (the Batch 20/22 precedent); if a backend disagrees with the
  law, the backend is fixed — never the reverse, and never a silent
  re-golden.
- **height:** pinned only for bow/clap/shrug (head top stays the
  outline minimum). For wave-left (adult) and dance-a/dance-b (both
  presets) height/bbox are `heightPending` — outline-derived, the
  poses-plus jump precedent; joints + groundY are pinned there too.

## 4. Compile gate (blocking, runs on every PR)

`the-talent-show` compiles under all five compilers (TS, Rust, CLI +
both inline pages via the Batch-21 extraction harnesses; the story
joins the INLINE corpus as a pinned story) and every output must equal
`poses2-golden.json` `expectedStory` under the canonical JSON
comparison. The expected story was hand-derived (see the fixture's
`expectedStoryDerivation`: first-key x-completion on each track's
first created key, restated clap keys carry pose only, the face key
carries the full joyful FaceSpec and no x) — the same DERIVE
cross-check duty as §3 applies.

## 5. Sampling + story_check gates (blocking, runs on every PR)

- The fixture's `sampling` rows (t = 2, 4.5, 8.5, 8.75, 9.5, 10) are
  checked against both backends' samplers exactly: pose ids where
  the sampled pose IS a library pose, exact lerped angle objects
  mid-transition (the t=4.5 dance midpoint is perfectly symmetric by
  construction — a sampler that steps poses fails it), the joyful
  face in effect at exactly t=8.5 (a step) while the pose there is
  the face key's resolved anchor pose (dance-a exactly — resolution
  carries the pose onto the face key, so the dance-a → bow lerp
  runs over [8.5, 9] and its midpoint is pinned at t=8.75). The
  t=8.5 row was corrected at the batch's DERIVE cross-check (run
  48013912210) after both backends agreed against the original
  derivation; the reason is recorded in the fixture row itself.
- `scripts/story_check.mjs` runs the shipped
  `examples/v12/the-talent-show.assert.json` (18 checks ≥ the spec's
  10) against both backends; all must pass.

## 6. SVG frame adoption (blocking for the render surface; the batch's adoption run)

One frame: `the-talent-show-t4.5.svg`, adopted under the PARITY-RENDER
§2 protocol (TS == Rust byte-agreement FIRST, then the coordinator
reads the frame in full against the `render-golden.json` pins before
pinning sha256/byteLength). The pins require: the kid at x 700 in the
symmetric dance midpoint pose (both arms at −95/5, both legs at
2.5/25) wearing its DEFAULT face (the joyful key is at t=8.5, after
this frame); the adult at x 340 in the exact clap pose; NO caption
(the 'Bravo!' window is [9.2, 11)); first-meeting horizon + sun;
identity camera transform.

## 7. Registry-derivation tripwire (blocking, runs on every PR — the PROPS job)

The proof gate for SPEC-POSES2 §2, generated from the registry at test
time so it can never itself lag:

1. A CI script reads the kind id list FROM the canonical registry
   (TS: `PROP_KIND_IDS` exported by `src/props/registry.ts`; the list
   is never re-typed in the test).
2. For EVERY kind id in that list it generates two minimal scripts:
   (a) a custom scene block with `prop <kind> as p1 at 100 1500` and
   (b) a story with `at 1: adult hold <kind>` — and compiles each with
   the TS DSL compiler.
3. Every generated script must compile with ZERO diagnostics, the
   compiled scene's props must carry the kind, and the compiled hold
   key must carry `hold: "<kind>"`.
4. The same generated corpus runs through the Rust compiler with the
   same expectations (its kind list derives from prop.rs `ALL` /
   scene.rs — a registry addition that lands in the TS registry but
   not the Rust table fails here, and vice versa: the Rust-side list
   is ALSO read from its canonical table at test time).

A future registry addition that the compilers have not followed fails
this gate by construction — that is the point. The tripwire joins the
existing PROPS job (no new job for it); the HELD job's hold coverage
and the PROPS registry gate remain as they were.

## 8. Derivation census (blocking for the batch report)

The sweep's census — every hand-kept id list found in `src/` (TS) and
`src/wgpu/` + `rust/bin/` (Rust), with its disposition. The status
column was completed by the coordinator from Agents 3/4's sweep
reports (each entry verified against the landed tree before the
batch push); any survivor copy without a justifying comment at the
site fails the batch review.

| Site | List | Disposition | Status (coordinator, from Agents 3/4) |
|---|---|---|---|
| TS `src/dsl/compiler.ts` | `PROP_KINDS` (prop-line + hold validation) | DERIVE from `src/props/registry.ts` (the twice-lagged copy — the batch's root fix) | DERIVED — `PROP_KINDS` is now `PROP_KIND_IDS` imported from the registry; the export name is kept for the two call sites; no import cycle (registry imports only props/types) |
| TS `src/props/registry.ts` | `PROP_KIND_IDS` | CANONICAL SOURCE — not a copy | Source, unchanged |
| TS `src/parts/head/face/eyes.ts` | `EYE_STYLE_IDS` | (sweep find — not in the original table) | DERIVED — now `Object.keys(EYE_STYLE_FNS)`; the dispatch record is typed `Record<EyeStyleId, EyeStyleFn>`, so its keys are exactly the ids in registration order |
| TS `src/parts/head/face/mouthBrows.ts` | `MOUTH_STYLES` / `BROW_STYLES` | Survivor candidate | SURVIVES with comment — these are the module's canonical runtime lists; mouth/brow dispatch is by `switch`, so no dispatch record exists to derive from. The site comment records that a new style must extend union + switch + list together |
| TS `src/dsl/` (compiler/grammar/diagnostics) + `src/scene/validate.ts` | pose / preset / expression validation lists | Already derived | NO ACTION — all go through `listPoseIds()` / `listPresetIds()` / `listExpressionIds()`, each reading its live registry |
| TS `src/character/assemble.ts` | part sampler dispatch tables | Not id lists | NO ACTION — id→sampler-function dispatch tables typed `Record<…TypeId, …>`; the compiler enforces exhaustiveness against the type unions |
| TS pages/template/viewer | embedded prop tables | DATA copies by necessity (pages cannot import) — machine-checked by the prop census gate, recorded here | Unchanged; the Batch-27 census (18 unique kinds × 4 surfaces) machine-checks them, and the §7 tripwire now covers compiler-side drift |
| Rust `src/wgpu/scene.rs` | `PropKind` enum + `id()` | Canonical table (Rust side) | SOURCE — gained `PropKind::ALL` + `PropKind::from_id` (derived from `ALL` + `id()`) as the table every Rust consumer now derives from |
| Rust `src/wgpu/dsl.rs` | `PROP_KINDS` + `parse_prop_kind` | DERIVE from the canonical kind table | DERIVED — the hand-kept const and the 18-arm match are deleted; `prop_kind_ids()` derives from `PropKind::ALL`/`id()`, `parse_prop_kind` delegates to `PropKind::from_id`; error texts unchanged |
| Rust `src/wgpu/prop.rs` | `ALL: [PropKind; 18]` | CANONICAL SOURCE (Rust side) — not a copy | Source, unchanged (an enum's own variant table; its primitives already delegate to scene.rs per the Batch-15 ruling) |
| Rust `src/wgpu/story.rs` | `validate_holds` kind list | DERIVE (same table) or recorded survivor with comment | DERIVED — the const is deleted; membership + error text read `PropKind::ALL` directly |
| Rust `src/wgpu/svg.rs` | held-prop kind lookup | DERIVE (iterate the canonical table) or recorded survivor with comment | DERIVED — the local `[PropKind; 18]` copy is gone; the lookup body is `PropKind::from_id(id)` |
| Rust `rust/bin/dump_props.rs` | scene-surface kind list | DERIVE or recorded survivor (dumper; must follow prop.rs) | DERIVED — `scene_kinds = scene::PropKind::ALL` (its prop surface already derived from `prop::PropKind::ALL`) |
| Rust `src/wgpu/dsl.rs` | `EYE_/MOUTH_/BROW_STYLE_IDS` | Survivor candidate | SURVIVES with comment — face styles are free `String`s in the Rust head model; no enum/table exists to derive from; the canonical registry is the TS string list |
| Rust `src/wgpu/dsl.rs` | `PRESET_IDS` | Survivor candidate | SURVIVES with comment — `scene::resolve_preset` is a match fn with no id table; the list mirrors its arm set |
| Rust `src/wgpu/expressions.rs` | `EXPRESSION_IDS` | Survivor candidate | SURVIVES with comment — the registry's construction surface is the `expression_face` match; the list mirrors its arms |
| Rust `src/wgpu/story.rs` | `RESERVED_MEMBER_IDS` (`["camera"]`) | Not a registry copy | STAYS, no change — a law definition |
| Rust `rust/bin/` dumpers | enumeration lists (`POSE_IDS`, `PRESET_IDS`, `MEMBER_IDS`) | Harness inputs, not validation lists | STAY — poses/presets have no Rust `ALL` table to derive from (`resolve_pose`/`resolve_preset` are match fns). The four `POSE_IDS` lists (dump_pose, dump_scenes, dump_episode, dump_weather) were extended 11 → 17 by the coordinator for this batch; no hand-kept `PROP_KINDS` reference remains anywhere in `src/wgpu/` + `rust/bin/` (grep-verified by Agent 4) |

## 9. Regression gate (blocking, runs on every PR)

All 26 previous jobs untouched and green (the POSES2 wiring extends
the poses/props surfaces; the job count grows only if the coordinator
adds a dedicated job). Specifically: `poses-plus-golden.json`,
`assembly-golden.json`, `props-golden.json`, `held-golden.json` and
every earlier fixture stay byte-unchanged; the 11 old poses sample and
assemble exactly as before; stories without the new poses compile
byte-identically in all five compilers.

## 10. What a failure means

- Registry gate: a pose value or id drifted from SPEC-POSES2 §1, or an
  old pose moved (append-only violated).
- Joints gate: FK/anchor/ground divergence — read the fixture's laws
  before touching numbers; the laws arbitrate, not the dumpers.
- Compile/sampling gates: compiler or sampler divergence on the new
  surface (first-key completion, face-key shape, pose lerp).
- Tripwire: a compiler's kind list no longer follows the registry —
  by construction this means a hand-kept copy survived or a derive
  broke. Fix the derivation, never the tripwire's expectations (they
  are generated FROM the registry).
- Adoption: TS/Rust frame bytes disagree, or the read-through finds
  the beat wrong (wrong pose moment, a caption that should not be
  there, the wrong face).

## 11. Changing these fixtures

Pose values change only by amending SPEC-POSES2.md first, then the
registries, then this fixture — in that order, with the reason
recorded. Joint values are never re-goldened to match a backend; the
FK laws are the arbiter (§3). The tripwire has no expectations to
edit — it reads the registry.

## 12. Not covered by this gate (later batches / review-only)

- height/bbox for wave-left (adult) and dance-a/dance-b (both
  presets) — outline-derived, `heightPending` in the fixture.
- The new poses on the other five presets (only regular-adult + kid
  are joint-pinned, the Batch-19 pattern); poses in the browser
  players beyond their table values (pixels review-only).
- Dance as a *verb* (alternation sugar) — the example authors the
  alternation as ordinary pose keys; a `dance` sugar is a future
  language decision, not this batch.
- Expression/preset id-list derivation beyond the census recording
  in §8.
