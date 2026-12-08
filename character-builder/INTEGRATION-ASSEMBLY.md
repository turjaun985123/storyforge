# ASSEMBLY Batch — Integration Report (2026-12-08)

Status: **LANDED — UNVERIFIED (CI round pending)**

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
