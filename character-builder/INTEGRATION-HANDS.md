# HANDS Batch — Integration Report (2026-12-08)

Status: **CI-GREEN 2026-12-08** — run 47954210107 SUCCESS, step-verified (all 4 jobs:
HEAD/TORSO/ARMS/HANDS; HANDS job: tsc strict, TS + Rust hand dumpers, comparator +
centre/tip anchor gate). Parity worst: TS-vs-golden ≤0.000001, Rust-vs-golden ≤0.000504
(soft-square, f32 signed-pow), TS-vs-Rust ≤0.000504, centre/tip ≤0.000327 — all ≪ 0.5.
Round 1 (run 47954100652) failed tsc strict in all jobs: softSquare.ts radius helpers
passed narrow Picks to assertUsableSpec — fixed by widening both helpers to
Pick<HandSpec,'size'|'squashX'|'squashY'>, one consolidated fix push (8c8017c), round 2 green.
CI wiring landed with this batch: hand.rs in the rust crate (lib.rs + dump_hand_outlines bin),
scripts/dump_hand_outlines.mjs (fixture inputs verbatim; centre from anchors.ts
handCentreLocal, tip = outline point 12 per open item 1), scripts/compare_hands.py
(48 points, ≤0.5, NaN checks, TS-vs-Rust, centre/tip gate + wrist-inside/overlap
cross-checks), HANDS job in ci.yml, tsconfig.build.json extended to src/parts/hand/**.
Open items 1–3 below remain as logged (non-blocking).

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
