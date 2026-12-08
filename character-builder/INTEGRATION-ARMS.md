# ARMS Batch — Integration Report (2026-12-08)

Status: **CI-GREEN 2026-12-08 — fix round applied, run 47952995890 SUCCESS (all 3 jobs, step-verified)**

## Fix round verdict (2026-12-08, coordinator)
- Ruling 1 applied: in-sampler multiplier application stripped from slim.ts (thickness
  now consumed directly; SLIM_DEFAULTS thickness 9 → 6.75), long.ts and muscular.ts
  (`*EffectiveDims` now return the spec fields verbatim; defaults baked to long
  92.04/80.5/8.1, muscular 76.44/66.5/13.05); elderThin.ts and kid.ts verified already
  effective (defaults 75.66/66.5/5.85 and 54/46/7.65, samplers consume directly — header
  notes added); regular.ts verified no-op (multipliers 1.0). Exported names/shapes kept.
  Contact-sheet HTML aligned: type table now carries literal effective thicknesses.
- Ruling 2 applied: SPEC-ARMS.md amended — `sampleArmOutline` returns segments + 2
  points (66 at default); effective-values law stated in the same amendment.
- CI: new ARMS job (mirrors TORSO) — tsc strict, TS arm dumper
  (scripts/dump_arm_outlines.mjs), cargo check, Rust arm dumper
  (rust/bin/dump_arm_outlines.rs; arm.rs wired into the crate), comparator
  scripts/compare_arms.py vs arm-golden.json: 66 points ≤0.5, NaN checks, joint gate
  (shoulder/elbow/wrist/handAnchor) + PARITY-ARMS §3 cross-checks (wrist/shoulder caps,
  outline midpoints vs joints). HEAD + TORSO jobs untouched.
- **CI run 47952995890 (commit 7f349c2) SUCCESS** — step-level verified: HEAD ✓,
  TORSO ✓, ARMS ✓ (all 11 ARMS steps success incl. comparator). Comparator report:
  worst distance across all 12 fixtures ≈ 0.00002 rig units (TS-vs-golden ≤0.000001,
  Rust f32-vs-golden ≤0.000021, joints ≤0.000019) — "PARITY OK".
- Open items (non-blocking): contact-sheet visual gate not in CI (same as HEAD/TORSO);
  poses beyond A/B not fixture-proven; `side='left'` attach mirror untested (attach
  concern, per PARITY-ARMS §8). Hands batch NOT started (per instruction).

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
