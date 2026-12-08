# HEAD Batch — Integration Report (2026-12-08)

Status: **LANDED, NOT YET UNIFIED — UNVERIFIED (no CI yet, no local builds run)**

## What landed (10 agents, 18 files, ~3,600 lines of code + 2,362-line fixture)

- Core: `types.ts` (128), `registry.ts` (250) — 6 head types registered
- Geometry TS: round (93), ovalTall (108), wideFlat (168), roundSquare (167), pear (152), long (158)
- Face: eyes.ts (286, 6 styles), mouthBrows.ts (398, 6 mouth + 5 brow styles)
- anchors.ts (120) + validate.ts (330)
- Three.js: headPreview.ts (425) + examples/head-contact-sheet.html (177, all 6 types)
- wgpu/Rust: src/wgpu/head.rs (460, all 6 types + triangle-fan fill)
- Tests: head-golden.json (64-point fixtures × 6 types), PARITY-HEAD.md

## Fixed during integration (done)

1. **Style-id mismatch (would have failed TS compile):** types.ts had invented
   eye/mouth/brow ids that the face files don't implement. Canonical set now =
   the implemented one, written back into types.ts:
   eyes `dot|round-open|happy-arc|tired-half|surprised-o|closed`,
   mouth `smile|flat|open-o|grin|sad|smirk`, brows `none|neutral|raised|worried|angry`.
   registry.ts default brow `straight` → `neutral`.

## Blocking fix round BEFORE CI (one consolidated round, not yet done)

2. **Per-type geometry factors differ across TS / Rust / fixtures.** Canonical ruling:
   **the golden fixtures win** (they are computed from stated formulas, never renderer-captured).
   Deviations to align to `tests/fixtures/head-golden.json`:
   - oval-tall: TS 0.88/1.18, Rust 0.84/1.16 → canonical **0.85 / 1.20**
   - wide-flat: TS superellipse n=2.8, Rust ellipse 1.16/0.84 → canonical **ellipse 1.20 / 0.80**
   - round-square: TS n=4.0, Rust n=4, HTML n=3.4 → canonical **superellipse n=3.5**
   - pear: TS cubic-bezier, Rust modulated ellipse → canonical **x=0.95R·cosθ·(1+0.22·sinθ), y=1.10R·sinθ**
   - long: TS bezier 0.74/1.30, Rust ellipse 0.70/1.30 → canonical **ellipse 0.70 / 1.35**
   - round: all three agree (circle) ✅
3. **headPreview.ts** defines local model types + old style ids (`happy`, `open`, `frown`)
   and reads eye `spacing` as centre→eye distance. Fix: import from `parts/head/types`,
   map to canonical style ids, spacing = **centre-to-centre** (canonical, as in mouthBrows.ts).
   Contact-sheet HTML inline factors must match canonical list above too.
4. **faceCentre definition:** anchors.ts = bounding-box centre (canonical);
   head.rs used (0,0) — same for symmetric types, differs for pear. Align Rust to bbox centre.

## Next
- One fix round (items 2–4) → then create GitHub repo + CI (TS typecheck + Rust check + fixture parity comparator from PARITY-HEAD.md) → verdict reported when CI is green.
- Only after HEAD is CI-green: next part batch (neck/torso), same 10-agent pattern.
