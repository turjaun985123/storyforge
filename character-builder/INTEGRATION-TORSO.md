# TORSO Batch — Integration Report (2026-12-08)

Status: **LANDED, NOT YET UNIFIED — UNVERIFIED (CI round pending)**

## Landed (10 agents, 17 files, ~3,557 lines + fixture)
types (78) + registry (238), spine.ts shared core (192), slim (204), regular (205),
broad (179), athletic (182), roundBelly (189), kid (156), anchors (269),
attachHead (136 — head neck → torso neck with 0.12·radius overlap), validate (277),
Three.js torsoPreview (317) + torso-contact-sheet.html (269, head attached on all 6),
Rust torso.rs (476), torso-golden.json + PARITY-TORSO.md (with anchor gate).

## Canonical rulings (fixtures + spine.ts win — same law as HEAD batch)
1. **Spine:** P0=(0,0), P2=(lean·L, L), **P1=(bend·L + lean·L/2, L/2)** (spine.ts / anchors.ts / slim / regular).
   Deviations to fix: broad, athletic, roundBelly, kid used `bend·L/2` and no lean/2 term; Rust used `bend·L` without lean/2.
   (Invisible at fixture defaults bend=lean=0, but bend fixtures come next round — pin it now.)
2. **Width:** `W(t) = L · lerp(widthTop, widthBottom, t) · m(t)`, m piecewise-linear top→waist(t=0.55)→bottom.
   Deviation: broad/athletic anchored waist base at avg(widthTop,widthBottom) (=lerp 0.5) instead of lerp 0.55.
3. **Sampling:** 64 points = 32 left edge t=k/31 (endpoints inclusive) + 32 right edge t=1−j/31 (fixture / slim / regular).
   Deviations: broad/athletic/roundBelly/kid used t=i/count (end-exclusive); Rust same end-exclusive split.
4. **Round-belly:** canonical = fixture formula: m_base linear 0.95→1.00 (no waist knot),
   `m(t) = m_base(t) + 0.369 · exp(−((t−0.62)²)/(2·0.13²))`, m(0.62)=1.35 exactly.
   Deviations: roundBelly.ts σ=0.16; spine.ts belly σ default 0.12; anchors.ts σ=0.16;
   Rust multiplicative bulge σ=0.09 — all → σ=0.13 additive per fixture.
   NOTE: this overrides SPEC-TORSO's "round-belly waist multiplier 1.35" reading — record as spec amendment in SPEC-TORSO.md during the fix round.

## Fix round scope (coordinator, before/with CI)
- Apply rulings 1–4 in: broad.ts, athletic.ts, roundBelly.ts, kid.ts, spine.ts (belly σ),
  anchors.ts (belly σ), torso.rs (spine lean term, sampling, belly), torso-contact-sheet.html inline math.
- Extend CI: torso outline dumpers (TS + Rust) + comparator vs torso-golden.json (≤0.5) +
  anchor gate per PARITY-TORSO.md §3. Keep HEAD gates untouched and green.
- Amend SPEC-TORSO.md round-belly line to the fixture formula.
