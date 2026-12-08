# ASSEMBLY Batch — Integration Report (2026-12-08)

Status: **CI-GREEN** (2026-12-08, run 47958166331 @ c144f8e — see verdicts below)

## Landed (10 agents, ~3,100 lines + fixtures)
character/types (270), presets (221 — 6 presets, registry-built, fresh spec per call),
assemble (518 — composition chain verified == fixture chain), poses (234 — REST,
WAVE_RIGHT, STEP, SIT_PREP, THINK), validate (236) + serialize (94, round-trip by
construction + load validation), renderList (198), Rust character.rs (689),
characterPreview (487), character-contact-sheet.html (527, 8 cells),
assembly-golden.json (regular-adult + kid at REST: 17 joints, groundY, height,
bbox, counts, first points) + PARITY-ASSEMBLY.md (numeric + round-trip gates).

## Reconciliation items for the CI round
1. **Duplicate type definitions:** types.ts is canonical (CharacterSpec, CharacterPose,
   REST_POSE, AssembledCharacter, CharacterBBox flat {minX,minY,maxX,maxY},
   CharacterPartId, DrawOrder). assemble.ts defines its own REST_POSE + output
   interfaces locally — dedupe: assemble.ts imports from ./types (keep re-exports
   if other files import them from assemble).
2. **characterPreview.ts shape drift:** it assumed bbox {min,max} nested and an
   `assembled.spec` field. Canonical: flat bbox, NO spec on AssembledCharacter —
   paint comes from buildRenderList(assembled, spec) or a spec parameter. Align
   the preview to types.ts/renderList.ts with the smallest change.
3. **HTML pose constants:** character-contact-sheet.html wave cell uses 145/20;
   poses.ts WAVE_RIGHT is −150/−15 (canonical). Sync the HTML cell to poses.ts.
4. Kid torso widthTop: registry 0.40 is canonical for presets (torso-golden's 0.42
   was an authored fixture input, not the registry) — fixtures already handle this.

## CI round scope
- Wire character.rs; ASSEMBLY job mirroring LEGS: tsc strict over src/character/**,
  TS assembly dumper (assemble both fixture presets at REST from fixture specs,
  dump joints/groundY/height/bbox/counts/first-points/drawOrder), Rust dumper
  (character.rs assemble from the same fixture specs), comparator per
  PARITY-ASSEMBLY §3, PLUS round-trip gate §4 (all 6 presets JSON round-trip +
  re-assembly stability in TS; Rust serde round-trip if the dumper supports it —
  otherwise note as open). Previous 6 jobs untouched.

## CI verdicts (coordinator round, 2026-12-08)

Reconciliation items 1–3 applied as scoped: assemble.ts deduped onto types.ts
(imports + re-exports; local REST_POSE/interfaces removed); characterPreview.ts
aligned (flat bbox minX/minY/maxX/maxY, no `assembled.spec` — paint now comes
from buildRenderList(assembled, spec), spec passed as a parameter to
buildCharacterGroup/createCharacterScene); contact-sheet WAVE_RIGHT cell
synced to poses.ts −150/−15. tsconfig.build.json extended with
src/character/** (previews stay covered by the strict tsconfig.json typecheck
in every job — the build config's pattern is geometry-only, unchanged).
Harness added: scripts/dump_assembly.mjs (fixture inputs verbatim, `_`-note
keys stripped), rust/bin/dump_assembly.rs (specs from part `::new` defaults;
kid torso width_top overridden 0.42 → 0.40 per the presetLaw — the fixture
input is canonical, the Rust torso ::new default matches the TORSO-batch
fixture instead), scripts/compare_assembly.py (§3), and
scripts/check_assembly_roundtrip.mjs (§4 TS side).

- Run **47957908271** @ 9842a10 — FAILURE, ASSEMBLY job only: the §3 numeric
  comparator PASSED, but the round-trip step died on a SyntaxError in
  check_assembly_roundtrip.mjs itself (a missing closing brace in the
  harness's module-export check — harness bug, not a model failure).
  Previous 6 jobs green. One consolidated fix push (c144f8e).
- Run **47958166331** @ c144f8e — **SUCCESS, step-verified, confirmed twice:
  all 7 jobs green** (HEAD, TORSO, ARMS, HANDS, LEGS, FEET, ASSEMBLY).
  - §3 numeric parity (PARITY OK): regular-adult — TS worst joint
    footAnchorL **0.111468**, Rust worst joint 0.000026, cross-backend worst
    joint 0.111467; groundY/height/bbox diffs 0 (TS) / ≤0.000027 (Rust);
    counts exact, first-points worst 0.111467, drawOrder exact.
    Kid — TS worst joint hipL **0.078145**, Rust worst joint 0.000011,
    cross-backend 0.078146; derived diffs ≤0.000011; counts/drawOrder exact.
  - §4 round-trip: all 6 presets JSON round-trip EXACT, rig stability worst
    joint 0, REST_POSE round-trip exact, registry-vs-golden consistent;
    Rust dumper's mutation + re-assembly stability checks OK.
  - Secret scan clean before both pushes; no force push. gh switched to
    turjaun985123 for push/watch, switched back to cocthree494-sudo after.

## Open items (non-blocking)
- **Rust JSON-text round-trip (§4) not run:** the crate is serde-only (no
  serde_json), so dump_assembly.rs covers §4's mutation + re-assembly
  stability checks in Rust, while the JSON-text round-trip for all 6
  presets + REST_POSE runs in TS only. Adding serde_json is a crate-level
  decision for a later batch.
- **TS left-leg systematic deviation (~0.111 adult / ~0.078 kid, inside the
  0.5 gate):** TS assembly's joints sit slightly off the formula anchors on
  the left leg (worst: footAnchorL / hipL) while Rust sits at ~1e-5.
  Consistent with TS assemble passing the sampled outline into
  computeTorsoAnchors (which refines half-widths from the outline) where
  Rust compute_anchors is formula-only (character.rs API gap 3). The
  fixture's expected values are the formula anchors. A future batch should
  rule on whether TS assembly uses formula-only anchors; the gate passes
  either way at current tolerance.
  **CLOSED by the SCENE batch (2026-12-08):** ruled FORMULA-ONLY —
  assemble.ts no longer passes the outline (commit `4dcbb2e`, see
  INTEGRATION-SCENE.md fix round 1). Verified in run 47960706345:
  ASSEMBLY TS worst joint 0.111468 → 0.000000 (regular-adult),
  0.078145 → 0.000001 (kid).
- Contact-sheet visual gate (PARITY-ASSEMBLY §6) not in CI — release-
  blocking only, same as prior batches.
- poses.ts keeps its own frozen REST_POSE copy (value-identical to the
  canonical types.ts REST_POSE, which assemble.ts now uses); harmless
  duplication inside the pose library, noted for a future cleanup.
