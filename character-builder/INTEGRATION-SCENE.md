# SCENE Batch — Integration Report (2026-12-08)

Status: **CI-GREEN** — run 47960706345 SUCCESS on main `670735f`, step-verified,
all 8/8 jobs green (HEAD, TORSO, ARMS, HANDS, LEGS, FEET, ASSEMBLY, SCENE).
Confirmed twice (run watch + SCENE/ASSEMBLY job logs read directly).

## CI verdicts
- Run 47959957757 @ `ac7d39c` — FAILURE (SCENE job only; other 7 green).
  Comparator: first-meeting all gates passed; worker-at-dawn cross-backend
  failed (worst joint handAnchorL 9.000051, bbox minX/maxX ≈ 8.775, minY ≈ 2.0).
- Run 47960291948 @ `4dcbb2e` — FAILURE (SCENE only; ASSEMBLY green).
  Fix round 1 (formula anchors) landed: first-meeting TS worst joint
  0.111468 → 0.000001. Worker diff persisted identically in the shoulders
  (dx 8.775, dy −2) while hips moved 4.814 → 4.515 — isolating the
  remaining cause to the preset torso SPECS, not the anchors.
- Run 47960706345 @ `670735f` — **SUCCESS, 8/8 jobs green.**
  - SCENE §3 (first-meeting): TS worst joint **0.000001**, Rust worst
    **0.000095** (footAnchorL), cross-backend worst **0.000095**;
    background shapes EXACT (3), drawOrder EXACT.
  - SCENE §4 ground contact: EXACT within 1e-6 in both backends, both
    members (reported groundY, ankle contact, ankle-midpoint ground
    point all on 1500).
  - SCENE §5.3 (worker-at-dawn): drawn sole contact EXACT on 1450 in
    both backends; cross-backend worst joint **0.000065** (neck).
  - SCENE §5 round-trip (TS): both example scenes round-trip exact,
    rig stability worst joint **0**, fresh-copy worst joint **0**;
    Rust mutation + stability checks OK in the dumper.
  - Side effect of fix round 1: ASSEMBLY parity improved — TS worst
    joint 0.111468 → **0.000000** (regular-adult), 0.078145 →
    **0.000001** (kid); cross-backend worst 0.000026.

## Rulings applied (all three, as scoped)
1. SceneShape canonical = scene/types.ts: background.ts now returns
   types.ts shapes directly (width/height + role); assembleScene's
   adaptBackground deleted; fixture backgroundShapes field names
   aligned (w/h → width/height, roles added — geometry values
   untouched, not a re-goldening). Rust BackgroundShape mirrored
   (role + fill).
2. PlacedCharacter.character: added to types.ts PlacedCharacter,
   place.ts (required pass-through parameter), assembleScene.ts
   (resolved spec), and Rust PlacedMember; scenePreview.ts now
   consumes the real scene types (legacy view names kept as
   aliases) and paints from member.character.
3. scene-viewer.html STEP synced to poses.ts canonical STEP
   (armL 2/6, armR 26/14, legL 18/25, legR −6/10, bend 0.04, lean 0).

## Fix rounds (root cause on the deviating side; no fixture re-goldened)
1. **Formula-only torso anchors in assembly** (`4dcbb2e`):
   assemble.ts was the only caller passing the sampled outline to
   computeTorsoAnchors (outline-refined anchors). Canonical anchors
   are the formula values (TORSO dumper calls it with NO outline;
   ASSEMBLY fixtures pin formula anchors; Rust is formula-only).
   This closes the ASSEMBLY batch's open item on the same question.
2. **Registry torso dims in Rust preset resolution** (`670735f`):
   scene.rs resolve_preset built preset torsos from
   TorsoSpec::new — the type-file SPECIMEN defaults (130/0.42/0.34
   for all types) the TORSO fixtures are authored on — instead of
   the TS registry creation dims presets are built from (broad
   132/0.52/0.40, slim 135/0.38/0.30, round-belly 0.40/0.36,
   athletic 138/0.50/0.32, kid 85/0.40/0.34). resolve_preset now
   applies `registry_torso_dims` per type (the former kid-only
   width_top override, generalised). TorsoSpec::new is unchanged —
   the TORSO gate depends on its specimen defaults. Arm/leg/head/
   hand ::new defaults were verified to already be the registry
   effective values.
   Also in this round's base: Rust scene placement computes its
   translation in f64 (results stored f32) so the ground snap is
   exact at stage magnitudes — f32 translation would round the
   snap ~1.2e-4 off the line, over the 1e-6 gate.

## Open items (non-blocking)
- Contact-sheet visual gate (PARITY-SCENE §6) not in CI —
  release-blocking only, same as prior batches.
- Rust JSON-text scene round-trip (§5) not run — crate is
  serde-only (no serde_json); Rust covers §5's mutation + stability
  checks in the dumper, TS covers the JSON-text round-trip for both
  scenes. Same open item as ASSEMBLY §4.
- worker-at-dawn as a full NUMERIC fixture (golden joints/bbox) is
  future work per PARITY-SCENE §8; it is currently gated by §5.3
  cross-backend agreement + exact drawn-sole contact.
- Presets elder / round-belly-dad / tall-slim are not yet in any
  numeric scene fixture (first-meeting covers regular-adult + kid;
  worker covers broad-worker cross-backend).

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
