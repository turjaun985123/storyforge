# FEET Batch — Integration Report (2026-12-08)

Status: **LANDED — UNVERIFIED (CI round pending)**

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
