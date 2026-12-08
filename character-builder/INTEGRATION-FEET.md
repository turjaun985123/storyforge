# FEET Batch — Integration Report (2026-12-08)

Status: **CI-GREEN** (run 47956193110, main eff2b24 — see CI verdict below)

## Landed (10 agents, ~2,900 lines + fixtures)
types (92) + registry (176), geometry core (150), roundToe (171), shoe (170),
sneaker (175), boot (181), kidShoe (155), sandal (157), attachFoot (337) +
anchors (178), validate (284), Rust foot.rs (393), footPreview (437) +
foot-contact-sheet.html (380: 6 types on legs + with-shoes vs footless full-body
cells), foot-golden.json (6 fixtures, 48 pts) + PARITY-FEET.md (sole-flatness gate
EXACT + ground-contact cross-check vs leg pose A).

## Agreement
Canonical outline math (superellipse blob + sole clamp, soleY = height − 4,
centre (0.16L, soleY − H/2 + 4), rx 0.60L) identical in TS, Rust, HTML, fixtures.

## Rulings for the CI round
1. **Defaults alignment (registry + fixtures canonical):** boot.ts length 29 → **27**
   (height 26 stays); kidShoe.ts height 9 → **12** (length 19 stays); sandal.ts
   height 8 → **12** (sandal thinness comes from ryFactor 0.34, not height).
   Rust FootSpec::new already matches registry — verify.
2. **Ground line = the DRAWN sole:** body-space sole line = footAnchor.y + soleY
   (the foot origin IS the footAnchor; that is where the sole is drawn and what
   PARITY-FEET §5 gates). attachFoot's ankle-based `groundYBody` remains as a
   documented alternative quantity; the assembly batch will decide final stance
   semantics. Do not gate CI on groundYBody.

## CI round scope
- Wire foot.rs; FEET job mirroring LEGS: tsc strict, TS + Rust foot dumpers
  (fixture inputs verbatim), comparator ≤0.5 + sole-flatness gate EXACT
  (clamped index set + y == soleY) + ground-contact cross-check per PARITY-FEET §5
  using the drawn-sole ruling. Previous 5 jobs untouched.

## CI verdict (2026-12-08)
- Ruling 1 applied in the batch commit: boot.ts length 29 → 27, kidShoe.ts
  height 9 → 12, sandal.ts height 8 → 12 (values + comments + descriptors).
  registry.ts and Rust `FootSpec::new` verified already canonical
  (boot 27/26, kid-shoe 19/12, sandal 27/12, others 27/12) — unchanged.
- Harness added: `scripts/dump_foot_outlines.mjs` (TS, fixture inputs
  verbatim), `rust/bin/dump_foot_outlines.rs` (specs from `FootSpec::new`),
  `scripts/compare_feet.py` (numeric ≤0.5 + sole-flatness EXACT +
  ground-contact per §5 drawn-sole ruling, leg pose-A joints consumed from
  leg-golden.json). `pub mod foot` wired in rust/lib.rs + Cargo.toml bin;
  tsconfig.build.json extended with `src/parts/foot/**`; FEET job added to
  ci.yml, previous 5 jobs untouched.
- **Run 47956193110 — SUCCESS** on main `eff2b24`, step-verified: all 6 jobs
  green (HEAD, TORSO, ARMS, HANDS, LEGS, FEET), first push, no fix round,
  no fixture re-goldened. FEET comparator printed "PARITY OK".
  - Parity worst distances (6 fixtures): TS-vs-golden **0.000001**,
    Rust-vs-golden **0.000760** (sandal, point 12 sole-mid — f32 x drift;
    y is the clamped constant, exact), TS-vs-Rust **0.000760**.
  - Sole-flatness gate: **OK exact** for all 6 types × both backends —
    clamped index sets equal golden (21 per type; sandal 19), every clamped
    y == soleY bit-exact, max y == soleY.
  - Ground-contact: drawn sole lines exact — diff **0.000000** vs expected
    for every type/backend (179.316376 for height-12 types, 193.316376 for
    boot; both below the footless ankle.y 165.374767); left/right split 0
    (mirror is x-only, by construction — full mirror gate remains an
    assembly-batch item per PARITY-FEET §9).

## Open items (non-blocking)
- Contact-sheet visual gate (PARITY-FEET §6) not in CI — release-blocking
  only, same as prior batches.
- Final stance semantics (drawn sole vs attachFoot's ankle-based
  `groundYBody`) still owed to the assembly batch, per ruling 2.
- Left-foot attach mirror gets its own full gate in the assembly batch
  (PARITY-FEET §9); §5 coplanarity here is by-construction.
