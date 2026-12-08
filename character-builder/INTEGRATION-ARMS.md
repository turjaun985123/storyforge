# ARMS Batch — Integration Report (2026-12-08)

Status: **LANDED, NOT YET UNIFIED — UNVERIFIED (CI round pending)**

## Landed (10 agents, 16 files, ~4,205 lines + 95 KB fixture)
types (101) + registry (246), joints.ts FK core (254), slim (282), regular (281),
long (292), muscular (297), kid (238), elderThin (239), attachArm (166) + anchors (95),
validate (257), Three.js armPreview (351) + arm-contact-sheet.html (308, incl. full upper-body cell),
Rust arm.rs (565), arm-golden.json (12 fixtures = 6 types × poses A 0°/0° and B 25°/35°) + PARITY-ARMS.md.

## What already agrees (better than previous batches)
- FK formula identical everywhere: dirUpper/dirFore, handAnchor = wrist + dirFore·6.
- perpLeft = (dy, −dx) pinned identically in TS, Rust, HTML, fixtures.
- Taper 1.0 → 0.88 (elbow) → 0.62 (wrist), piecewise in arc length, everywhere.
- Elbow path point uses dirUpper's perpendicular, everywhere.
- Point count: all sides return **66 points** at segments=64 (32 + wrist cap + 32 + shoulder cap).

## Canonical rulings for the fix round
1. **Spec fields are EFFECTIVE values — samplers must NOT apply type multipliers internally.**
   Multipliers live only at creation time (registry `createDefaultArmSpec`, Rust `ArmSpec::new`),
   exactly as the fixture law states ("input thickness is already type-adjusted, consumed directly")
   and as joints.ts / arm.rs already behave.
   Deviations to fix: slim.ts (thickness ×0.75 inside sampler), long.ts (upper/fore/thickness inside),
   muscular.ts (inside), elderThin.ts (thickness inside), kid.ts (check + strip any inside application).
   Their exported defaults already carry effective values, so stripping keeps defaults' output identical
   ONLY if defaults were base values — check each file: where a file's defaults are base (78/70/9),
   change defaults to the effective values (slim thickness 6.75; long 92.04/80.5/8.1;
   muscular 76.44/66.5/13.05; elder-thin 75.66/66.5/5.85; kid 54/46/7.65) and remove in-sampler scaling.
2. **SPEC-ARMS amendment:** `sampleArmOutline(spec, segments=64)` returns **segments + 2** points
   (caps included). Update SPEC-ARMS.md sampling paragraph + the fixture count law already says 66.
3. Registry kid defaults (54/46) vs multiplier products (53.04/45.5): pinned absolutes win (already consistent).

## Fix round scope (coordinator)
- Apply ruling 1 to the five type files; amend SPEC-ARMS.md per ruling 2.
- Extend CI: arm dumpers (TS + Rust) + comparator vs arm-golden.json (66 points, ≤0.5) + joint gate
  (4 joints per fixture, per PARITY-ARMS.md §3). HEAD + TORSO jobs untouched and green.
- Contact-sheet HTML: verify its inline sampler consumes effective values (it applies multipliers
  to defaults — align to ruling 1 by baking effective defaults).
