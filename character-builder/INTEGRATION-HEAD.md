# HEAD Batch — Integration Report (2026-12-08)

Status: **CI GREEN — run 47950156419 on turjaun985123/storyforge main (commit 36feba6)**
Typecheck (strict tsc), cargo check, and the numeric outline parity gate
(real TS dumper + real Rust dumper vs golden fixtures, ≤0.5 rig units) all pass in CI.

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

## Fix round (DONE 2026-12-08, coordinator)

2. **Geometry aligned to canonical fixtures** (fixtures win) in TS, Rust and HTML:
   - oval-tall **0.85 / 1.20** (ovalTall.ts factors, head.rs radius_factors, HTML)
   - wide-flat **ellipse 1.20 / 0.80** (wideFlat.ts rewritten from superellipse
     n=2.8 to the canonical ellipse — exported names unchanged; head.rs + HTML aligned)
   - round-square **superellipse n=3.5** (roundSquare.ts exponent, head.rs
     signed_pow exponent 2/3.5, HTML n 3.4→3.5)
   - pear **x=0.95R·cosθ·(1+0.22·sinθ), y=1.10R·sinθ** (pear.ts rewritten from
     cubic-bezier/top-start sampling to the canonical formula sampled from
     angle 0 — exported names unchanged; head.rs modulated-ellipse replaced
     by the same formula; HTML aligned)
   - long **ellipse 0.70 / 1.35** (long.ts rewritten from bezier to ellipse,
     exported names/constants kept; head.rs 1.30→1.35; HTML 1.28→1.35)
   - round: unchanged (circle, already canonical)
3. **headPreview.ts**: local model types replaced by imports from
   `../parts/head/types` (re-exported for existing call sites); face style
   ids canonical (eyes `round-open|happy-arc|tired-half|surprised-o` etc.,
   mouth `open-o|grin|sad`, brows `neutral|raised|worried|angry` — preview
   builders implemented for each); eye spacing now **centre-to-centre**
   (eye/brow centres at ±spacing/2). types.ts spacing doc updated to match.
4. **head.rs faceCentre**: now the bounding-box centre of the sampled
   outline (matches anchors.ts); neck x also bbox-centre based.

## Scaffolding added (fix round)

- `package.json` + `tsconfig.json` (strict, noEmit) + `tsconfig.build.json`
  (CommonJS emit of geometry only, for the dumper)
- `scripts/dump_outlines.mjs` — TS dumper: runs compiled geometry for each
  fixture input, emits {type, points×64}
- `rust/` crate (Cargo.toml, lib.rs including src/wgpu/head.rs unchanged,
  bin/dump_outlines.rs) — cargo check + Rust dumper
- `scripts/compare_outlines.py` — comparator per PARITY-HEAD.md §3:
  fixture-vs-formula integrity, TS-vs-golden, Rust-vs-golden, TS-vs-Rust,
  64-point count, NaN/Inf check, per-fixture max-distance report
- `.github/workflows/ci.yml` — push(main)/PR: npm install → tsc typecheck →
  geometry build → TS dump → cargo check → Rust dump → comparator →
  artifacts. Triggers read back and confirmed before first push.

## CI verdicts

- Run **47950020313** (commit 56ce4e1): **FAILURE** — typecheck + geometry
  build passed; TS dumper step failed: package.json `type: module` made
  Node treat the CommonJS .build output as ESM (`exports is not defined`).
- Fix (commit 36feba6, one consolidated fix push): dropped `type: module`
  (dumper script is .mjs and stays ESM; nothing else needs it).
- Run **47950156419** (commit 36feba6): **SUCCESS** — every step green,
  including cargo check, both dumpers and the parity comparator.
  So TS↔Rust↔fixture outline parity IS CI-proven for the 6 default specs.
  (Only annotation: Node 20 deprecation notice for the official actions —
  cosmetic, they are forced onto Node 24.)

## Open items (honest remainder)

- **Contact-sheet visual gate** (PARITY-HEAD.md §4) is NOT in CI yet —
  only the numeric outline gate is. Painter parity (stroke, face pixels)
  remains unverified.
- **Face spacing cross-file inconsistency (outside the outline gate):**
  canonical = centre-to-centre (types.ts, mouthBrows.ts, headPreview.ts),
  but face/eyes.ts and validate.ts still place/check eyes at ±spacing
  (centre→eye). Face placement has no numeric fixture yet (PARITY-HEAD
  §7 defers it); align eyes.ts/validate.ts in the face batch.
- Rust sampling is f32, TS is f64 — agreement is well inside the 0.5
  tolerance per the CI report, but not ~1e-9; noted in PARITY-HEAD §3.
- Registry per-type default squash stacks on top of intrinsic factors
  (authored variation); non-default squash/radius fixtures are deferred
  per PARITY-HEAD §7.

## Next
- HEAD is CI-green. Next part batch (neck/torso), same 10-agent pattern —
  launched by the parent, not this coordinator.
