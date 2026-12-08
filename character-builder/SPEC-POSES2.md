# Character Builder — Batch 28: POSES+2 + REGISTRY DERIVATION

## 1. Six new poses (library 11 → 17, append-only)
Same Pose shape as Batch 19 (legL/legR {hip, knee}, armL/armR
{shoulder, elbow}, torsoBend). Existing 11 poses byte-untouched.

- **bow** — legs (8, 0)/(8, 0), arms (15, 10)/(15, 10), bend 0.35
- **clap** — legs (8, 0)/(8, 0), arms (−65, 55)/(−65, 55), bend 0.03
- **shrug** — legs (8, 0)/(8, 0), arms (38, 118)/(38, 118), bend 0
- **wave-left** — legs (8, 0)/(8, 0), armL (−150, −15), armR (10, 8),
  bend 0 (mirror of wave-right)
- **dance-a** — legL (20, 10), legR (−15, 40), armL (−160, −20),
  armR (−30, 30), bend 0.06
- **dance-b** — legL (−15, 40), legR (20, 10), armL (−30, 30),
  armR (−160, −20), bend 0.06

Fixture: joints for all 6 poses on regular-adult + kid at REST
placement (the Batch-19 gate pattern), exact both backends.

## 2. Registry derivation cleanup
The hand-kept `PROP_KINDS` list in the TS DSL compiler has lagged the
registry twice (Batches 23, 27). Fix at the root:
- TS: `src/dsl/compiler.ts` derives its kind list from the props
  registry (`src/props/registry.ts`) — no hand-kept copy. Sweep `src/`
  for any other hand-kept kind/preset/expression id lists and derive
  or record each survivor with a comment saying why it must be a copy.
- Rust: `src/wgpu/dsl.rs`'s `PROP_KINDS` derives from the canonical
  kind table (prop.rs `ALL` / scene.rs ids) instead of a hand-kept
  array; same sweep on the Rust side (story.rs validate_holds list,
  svg.rs lookup — derive where the language allows).
- Pages keep data tables (they cannot import) — the census gate
  already machine-checks them; no change needed there.
Proof gate: a tripwire in CI — the PROPS job asserts the TS compiler
accepts every registry kind in a `prop` line and a `hold` statement
(generated from the registry at test time), so a future registry
addition fails CI until the compiler follows.

## 3. Example — the-talent-show (pinned shape)
Park scene (first-meeting), 12s: kid dances (dance-a/dance-b
alternating every 1s from t=2 to t=8), adult claps along (clap at 2,
4, 6 — pose steps), youngster… (first-meeting has adult+kid only;
cast stays adult+kid) — kid bows at 9, adult waves-left… adult faces
right by default; wave-left at 9.5, kid face joyful at 8.5, adult
says "Bravo!" at 9.2 for 1.8. story_check ≥10 checks. ONE adopted
frame at a dance beat (t=4.5, kid mid dance-b, adult clapping).
