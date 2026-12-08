# TORSO Batch — Integration Report (2026-12-08)

Status: **CI-GREEN** — fix round applied, torso parity + anchor gates in CI, both jobs green.
Final verdict run: **47951682543 SUCCESS** on main `9dd9725` (step-verified twice:
HEAD job success / 0 failed steps, TORSO job success / 0 failed steps — tsc strict,
cargo check, TS + Rust torso dumpers, compare_torso.py vs golden ≤0.5, anchor gate).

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
   NOTE: this overrides SPEC-TORSO's "round-belly waist multiplier 1.35" reading — recorded as a spec amendment in SPEC-TORSO.md during the fix round.

## Fix round — APPLIED (coordinator, 2026-12-08)
- Rulings 1–4 applied in: broad.ts, athletic.ts, roundBelly.ts, kid.ts (spine, sampling;
  broad/athletic also canonical width; roundBelly/kid base width simplified to plain lerp,
  mathematically identical to their old waist-knot form), spine.ts (belly σ 0.12→0.13),
  anchors.ts (belly σ 0.16→0.13), torso.rs (spine lean/2 term, endpoint-inclusive sampling,
  additive belly σ=0.13 on linear base), torso-contact-sheet.html (spine, base lerp, belly
  σ=0.13/A=0.369, inclusive sampling).
- Extra alignment found during the fix round: anchors.ts shoulder anchors moved from
  t=0.08 to **t=0** — the fixture keyPoints, the Rust compute_anchors and the PARITY-TORSO
  §3 cross-check (shoulderL/R = outline points 0/63) all pin shoulders at the outline
  corners; t=0.08 could never pass the anchor gate.
- SPEC-TORSO.md amended: round-belly line replaced by the fixture formula + rulings 1–3 pinned.
- torso.rs wired into the Rust crate (lib.rs `pub mod torso`, like head.rs).
- CI extended (HEAD job untouched): new TORSO job — tsc strict, tsconfig.build now includes
  torso geometry, TS dumper (scripts/dump_torso_outlines.mjs: outlines + computeTorsoAnchors),
  Rust dumper (rust/bin/dump_torso_outlines.rs), comparator scripts/compare_torso.py
  (fixture integrity recomputed from formula params, TS vs golden, Rust vs golden,
  TS vs Rust — ≤0.5, 64 points, NaN checks — plus the §3 anchor gate: 9 key points per
  backend + anchors-vs-outline-points 0/31/32/63 cross-check).

## CI history
- Run 47951525834 (main 109265d, TORSO batch + fix round) — **FAILURE** at tsc typecheck
  in both jobs: `TorsoSpec.anchors` was required but authored default specs
  (slim/regular/roundBelly/kid) carry no anchors (TS2741/TS2322 ×4, one root cause).
- Fix (one consolidated push, 9dd9725): `anchors` made optional in torso/types.ts —
  anchors are computed, not authored (the SPEC-TORSO data model has no anchors field;
  registry seeds them, computeTorsoAnchors recomputes exactly). No check weakened.
- Run 47951682543 (main 9dd9725) — **SUCCESS**, both jobs, all steps green (see header).

## Open items (non-blocking, logged)
- Contact-sheet visual gate not in CI (same as HEAD batch) — numeric + anchor gates only.
- Bend/lean fixtures still owed: ruling 1 is pinned in code everywhere, but the current
  golden fixtures all use bend=lean=0, so the spine convention is not yet fixture-proven.
  First bend fixture must be added additively per PARITY-TORSO.md §7.
- anchors.ts keeps its outline-band width refinement when an outline is passed; the CI
  anchor gate exercises the pure-math path (no outline), which is the parity source of truth.
- Next batch (arms) starts only on the parent programme's order.
