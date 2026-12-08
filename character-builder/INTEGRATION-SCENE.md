# SCENE Batch — Integration Report (2026-12-08)

Status: **LANDED — UNVERIFIED (CI round pending)**

## Landed (10 agents, ~3,300 lines + fixtures)
scene/types (263), background (114), place (199 — placement law verbatim, ground
snap exact by construction), assembleScene (209), validate (347) + serialize (97),
exampleScenes (129 — both scenes by id reference), scenePreview (514),
scene-viewer.html (636), Rust scene.rs (617 — preset/pose resolution mirrors TS),
scene-golden.json (first-meeting fully resolved; adult wave FK hand-computed;
kid = pure mirror; both ankles exactly 1500.0) + PARITY-SCENE.md (numeric gate,
ground-contact EXACT 1e-6, background shapes EXACT, round-trip for both scenes).

## Rulings for the CI round
1. **SceneShape canonical = scene/types.ts** ({kind:'rect', role, x, y, width,
   height, fill} / {kind:'circle', role:'sun', cx, cy, r, fill}). background.ts
   emits its own w/h shape — align background.ts to return types.ts shapes and
   DELETE assembleScene's adaptBackground seam. If scene-golden.json encodes the
   w/h spelling, align its field names (geometry values untouched — that is a
   spelling alignment, not re-goldening).
2. **PlacedCharacter gains the resolved spec:** add `character: CharacterSpec`
   (the resolved spec used for assembly) to PlacedCharacter in types.ts, set it
   in place.ts/assembleScene.ts (place.ts may take it as an optional pass-through)
   and in Rust scene.rs; scenePreview.ts then consumes the real scene types
   instead of its local view types (its buildCharacterGroup needs the spec as
   paint source — ASSEMBLY ruling).
3. **HTML pose sync (visual only):** scene-viewer.html STEP constants are the old
   contact-sheet values; poses.ts STEP is canonical — sync the page's STEP.

## CI round scope
- Wire scene.rs; SCENE job mirroring ASSEMBLY: tsc strict, TS scene dumper
  (assembleScene on the fixture's authored scene, dump per-member joints/
  headCentre/bbox/counts, background shapes, drawOrder), Rust scene dumper,
  comparator per PARITY-SCENE §3 + ground-contact EXACT §4 + background EXACT +
  round-trip gate §5 (both example scenes, TS; Rust rig stability for both).
  Previous 7 jobs untouched.
