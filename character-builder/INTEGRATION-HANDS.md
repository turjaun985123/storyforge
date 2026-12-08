# HANDS Batch — Integration Report (2026-12-08)

Status: **LANDED — UNVERIFIED (CI round pending)**

## Landed (10 agents, ~3,700 lines + fixture)
types (102) + registry (178), placement (150), round (143), oval (148), mitten (247),
softSquare (172), kidRound (129), long (133), attachHand (230) + anchors (160),
validate (232), Rust hand.rs (489), Three.js handPreview (409) +
hand-contact-sheet.html (385, incl. full upper-body cell with both hands),
hand-golden.json (6 fixtures × 48 points) + PARITY-HANDS.md (centre/tip anchor gate).

## Agreement (best batch yet)
- Centre law (0, size·0.72), effective-values law, perpLeft pin — identical everywhere.
- Mitten merge: TS, Rust, HTML and fixtures ALL use max-radius-per-angle with the far
  ray–circle intersection (spec's fallback clause, documented in fixture + PARITY §6).
  Thumb geometry cross-checks: fixture pt0 (15.443, 9.36), bbox maxX 15.549.

## Open items for the CI coordinator / later
1. anchors.ts `tip` uses centre + dirFore·size·squashY (no intrinsic type factor) —
   approximate for oval (1.12) / long (1.30) / mitten (1.05). The CI anchor gate must use
   the fixture's outline-derived tip (point 12), NOT anchors.ts, for those types.
   Type-factored tip is a small follow-up fix, logged here, not blocking the outline gate.
2. Fixture fill `#4472C4` differs from registry default `#FFFFFF` — fixtures carry their
   own full HandSpec input, dumpers must read fixture inputs verbatim (same as before).
3. attachHand.ts implements the placement formula inline (placement.ts landed later);
   dedupe to a re-export in a later cleanup round — formulas are identical, no parity risk.

## CI round scope
- Wire hand.rs into the rust crate; HANDS job mirroring ARMS: tsc strict, TS + Rust hand
  dumpers, comparator vs hand-golden.json (48 points, ≤0.5), centre/tip anchor gate per
  PARITY-HANDS.md (tip = outline point 12). Previous jobs untouched.
