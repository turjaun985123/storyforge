# LEGS Batch — Integration Report (2026-12-08)

Status: **LANDED — UNVERIFIED (CI round pending)**

## Landed (10 agents, ~4,436 lines + 75 KB fixture)
types (110) + registry (252), joints (258), slim (285), regular (286), long (296),
muscular (297), kid (240), elderThin (243), attachLeg (164) + anchors (99),
validate (283), Rust leg.rs (585), Three.js legPreview (352) +
leg-contact-sheet.html (374 — includes the FIRST FULL-BODY assembly cell),
leg-golden.json (12 fixtures = 6 types × poses A/B) + PARITY-LEGS.md (joint gate +
new ground-line gate: standing height derived from pose-A ankle.y).

## Agreement
FK + kneeBend sign law (dirShin = hipAngle − kneeBend), taper 1.0/0.85/0.60,
perpLeft pin, segments+2 = 66 points, effective-values law — identical in TS,
Rust, HTML and fixtures. No formula fix round expected.

## Minor item for the CI round — DONE (CI round, 2026-12-08)
- Default pose aligned: slim/regular defaults were hipAngle 0; on inspection
  kid/elder-thin type files, the leg registry base defaults and the Rust
  `LegSpec::new` were also 0 (long/muscular were already 8). ALL of them —
  slim, regular, kid, elderThin, registry, Rust mirror — now default to
  **hipAngle 8, kneeBend 0** (pose A standing stance). Fixtures carry their
  own inputs so parity is unaffected.

## CI round scope
- Wire leg.rs into the rust crate; LEGS job mirroring ARMS/HANDS: tsc strict,
  TS + Rust leg dumpers (fixture inputs verbatim), comparator vs leg-golden.json
  (66 points, ≤0.5), joint gate + ground-line gate per PARITY-LEGS.md §3.
  Previous 4 jobs untouched.
