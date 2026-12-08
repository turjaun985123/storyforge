# Integration Report — Batch 27: INTERIORS

**Verdict: CI-GREEN.** Run `48011655527` — **26/26 jobs SUCCESS**
on main `db8b7c5`, including the new `interiors-parity` job (the
26th). Confirming close-out run `48012213281` — **26/26 jobs
SUCCESS** on main `f683407`, with the adopted frame byte-gated
in full mode.

## What shipped

- **Room backgrounds** (SPEC-INTERIORS, compiler rule R20): a
  `wall <#hex>` line in a custom scene block makes the block a
  room — `background {kind:'room', wall, floor, horizonY}`,
  floor = the block's `groundcolor` or the indoor default
  `#C89B6D`, horizonY = `horizon` line else the ground line.
  Renders as two bands, never a sun; `wall` + `sun` in one
  block is `dsl.sunIndoors`; `wall` is a block scalar (at most
  one). Model validator gained the matching checks.
- **Three new prop kinds** (registry 15 → 18 kinds, 48 → 58
  primitives, TS registry canonical): `window` (5), `door`
  (3), `rug` (2, two 16-point polygons).
- **Example** `examples/v11/the-visit.story` (14 s room scene;
  elder + kid; the kid takes the watering-can at t=1, walks to
  the flower, crouches, the elder speaks at t=8) with a
  14-check story_check assert.
- **Gates:** the INTERIORS job — five-compiler compile
  agreement (TS + Rust + CLI in-job, both inline pages via the
  INLINE corpus, which gained `the-visit` as its 9th canonical
  script), 8 sampling rows, placed props + draw order derived
  from props-golden, the 18-kind × 4-surface page census with
  new-kind primitive equality, 2 error cases, validate +
  serialize round-trip (room stays a room; wall-less
  homecoming stays horizon), story_check 14/14. PROPS job's
  registry gate now covers 18 kinds / 58 primitives.

## DERIVE discharges (all three, in the fixture's favour)

From run `48010428977`'s comparator pass over the compile and
sampling sections (the run that first exercised them):

1. **Raised window placement** — placement y=1200 honoured
   verbatim by both backends (adopted frame: window frame at
   stage y 1046.4). No ground snap, no rejection.
2. **Walk keys carry no facing** — the R4 + R10
   opposition-only reading held in all five compilers; the
   compiled story is byte-identical to the fixture.
3. **Room field set** — exactly `{floor, horizonY, kind,
   wall}` in the compiled background, byte-exact.

## Fix rounds (five, each one consolidated push)

1. **PROP_KINDS lag (real compiler bug).** Run `48009561380`
   failed RENDER + INTERIORS: the TS DSL compiler's hand-kept
   `PROP_KINDS` list still held 15 kinds and rejected
   `window`/`rug` with `dsl.unknownPropKind` — the Batch 23
   first-run defect class, repeated. Rust, the registry, and
   all page tables already knew the kinds. List extended to
   18 in `src/dsl/compiler.ts`.
2. **Assert nosay time (author error).** `nosay` asserts
   global silence; the check sat at t=10 inside the elder's
   line [8, 11). Moved to t=12 (13/14 → 14/14; census
   unchanged). Recorded in the fixture's
   `coordinatorCorrections`.
3. **Rust dumper JSON quoting (coordinator harness bug).**
   `dump_interiors.rs` emitted placed-prop id/kind/layer and
   draw-order strings unquoted — invalid JSON. Quoted.
4. **Page-table extraction (coordinator harness bug).** The
   comparator's JS→JSON transform choked on JS trailing
   commas in the page tables; the transform now strips a
   comma before `]`/`}`.
5. **Rust duplicate-scalar wording (completion pin).** TS has
   one generic message — `duplicate '<kw>' line in the scene
   block (at most one is allowed)`; Rust used per-keyword
   `statement (already set on line N)` wording. All seven
   Rust messages (ground/sky/groundcolor/horizon/sun/
   weather/wall) aligned to TS — the Batch 25 precedent. The
   interiors fixture's duplicate-wall pin was the only
   failing item in its run.

Plus, before the first push, a **fixture derivation
correction** (recorded in `coordinatorCorrections`, Batch 20
precedent — no code moved): the sampling rows at t=7/t=8.5
treated pose as a step (`crouch`); pose LERPS across the
segment [5.5, 9] under SPEC-STORY, so the rows now pin the
exact objects `lerp(crouch, rest, 3/7)` and
`lerp(crouch, rest, 6/7)`, the t=5 row pins the walkPose(0)
object, and the assert's crouch pose check moved to the
exact key time t=5.5.

## Frame adoption — `the-visit-t8.5.svg`

Adopted per PARITY-RENDER §2 from run `48011655527`'s
render-parity artifacts: TS and Rust frames byte-identical
first (verified by `cmp` and by the job's adoption-mode
comparator), then read in full against PARITY-INTERIORS §7:

- wall rect `#F3E5CF` y 0→1560, floor rect `#C89B6D`
  1560→1920; **no sun element anywhere**;
- draw order background → window, flower → elder, kid →
  rug; window's 5 rects at the raised placement (frame
  225.6/1046.4, 108.8×124.8); flower at 760 on the ground
  line; rug polygons after the cast;
- elder at rest x 330, NO held entry, default face; kid at
  x 690 in the §4 lerped pose with `held:watering-can`
  immediately after its hand entries; kid's face is the
  DEFAULT face (happy key at t=9.5 is after the frame);
- caption `elder: It is growing nicely.`; identity camera
  transform; canonical formatting; final newline.
- Pinned: **30,425 bytes, sha256
  `8049a14e77a2812628e644fa40a6c498082489a3e106e7a1a9ed6959c4066cf6`**
  — the programme's 16th pinned frame, its first room frame
  and its first held watering-can.

**Adoption note (recorded, not hidden):** §7's prose
expected the can's spout to reach toward the flower at +x.
In the canonical Batch-23 registry the spout and rose sit
at local −x, so under the Batch-26 held transform the
right-facing kid carries the can at the forward hand with
the spout trailing toward −x. The registry data is
canonical (pinned since Batch 23, re-pinned this batch) and
was not altered to fit the prose; the gate text in
PARITY-INTERIORS §7 and the render-golden pin now state the
verified geometry. Whether a held can should mirror its
spout to the holder's front is a design question for a
future batch (see open items).

## Open items

- Held watering-can spout orientation: the registry can
  faces −x; a holder's spout always trails. A future batch
  could add a hold-flip or a mirrored can variant — a design
  ruling, not a defect in any gated law.
- Weather in a room, wall decoration, lighting, opening
  doors, and multi-room stories remain unmodelled
  (PARITY-INTERIORS §13), as before.
- `src/dsl/compiler.ts`'s `PROP_KINDS` remains a hand-kept
  duplicate of the registry ids — it has now lagged twice
  (Batches 23 and 27 first runs). Deriving it from the
  registry is the recorded cleanup.
- The TS compile of the-visit carries one warning (elder at
  x 330 may overflow a stage edge at scale 1 — the elder
  preset's estimated half-width); passed through per
  compiler law R7, story unaffected. Noted here so the
  warning is a known quantity, not a surprise.
