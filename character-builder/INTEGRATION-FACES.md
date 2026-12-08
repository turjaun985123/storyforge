# INTEGRATION — Batch 17: FACES

Status: **CI-GREEN.** Face features (brows, eyes, mouth — the HEAD
batch's face model) now ride the render list, both SVG painters,
the players and the export template. The face dump gate is exact
(414 points, worst distance **0.000000**), and the five golden
frames were re-adopted under the PARITY-RENDER §9 / PARITY-FACES
§3 protocol — including one **rejected** adoption: the first
agreeing frames put the left-facing kid's face outside its head
in both backends identically, the coordinator's read-through
caught it, and the frames were regenerated after a
placement-recovery fix before anything was pinned.

## What shipped (10 agents)

- **TS render list** (`src/character/renderList.ts`): five face
  entries per member (`face.browLeft`, `face.browRight`,
  `face.eyeLeft`, `face.eyeRight`, `face.mouth` — three when the
  brow style is `none`), immediately after the head entry,
  composed from the HEAD face samplers' primitives through the
  canonical conversion law (circle → 24 points; arc → 17 points
  over 16 segments, full-turn → 24-point loop; line → 2 points;
  path verbatim). A behaviour-preserving refactor exported
  `browPrimitivesForSide` from `mouthBrows.ts`. Fill: the head
  spec's face colour, default `#1A1A1A` (`HeadSpec` authors no
  face-colour field — verified in both backends).
- **Rust** (`src/wgpu/face.rs`, ~700 lines): the face samplers
  ported as primitives plus the same conversion law and the
  `face_entries` / `face_entries_local` API; `src/wgpu/svg.rs`
  paints the entries; `rust/bin/dump_face.rs` dumps them.
- **Face dump gate** (PARITY-FACES §2): 6 presets at REST, TS
  `scripts/dump_face.mjs` vs Rust `dump_face`; comparator
  `scripts/compare_face.py` (coordinator-written).
- **Players/template** (review-only surfaces): export template,
  story-viewer, playground and agent-stories draw real faces via
  the same samplers.
- **Fixture**: `render-golden.json` extended to 5 frames;
  README + DSL.md notes.

Agent findings worth keeping: **all presets use the registry
default face** (eyes `dot`, mouth `smile`, brows `neutral`) —
`presets.ts` pins only the head TYPE per preset; face styles
come from `createDefaultHeadSpec` in
`src/parts/head/registry.ts` with per-type placement hints.

## Coordinator seam work (batch commit `040911b`)

1. **Conversion law aligned to TS canonical** in `face.rs`
   (the Rust agent had used 16-point circles + sweep-based arc
   segments): circle → 24 points; partial arc → fixed 16
   segments / 17 points inclusive; full-turn arc → 24-point
   loop starting at `start_angle`.
2. **Callers adapted** to the real `face_entries(&HeadSpec,
   origin)` API (svg.rs / dump_face.rs had been written against
   guessed signatures), plus wiring: `pub mod face;` in
   `rust/lib.rs`, `[[bin]] dump_face` in `rust/Cargo.toml`.
3. **CI (17 jobs)**: new `faces-parity` job; RENDER job
   extended to 5 frames with the re-adoption branch (agreement
   mode while any frame hash is null or annotated, pinned mode
   otherwise); the wave-talk story compile wired into the
   render job.

## CI verdicts

| Run | Commit | Verdict |
| --- | --- | --- |
| `47980141459` | `040911b` | **FAILURE** — FACES + RENDER comparator steps red; other 15 jobs green. Root cause below (registry vs specimen head defaults). |
| `47980790154` | `b3bd505` | **SUCCESS, 17/17** — but its frames were **NOT adopted**: the §3 read-through found the mirrored-face defect (below). |
| `47981342622` | `0031bf2` | **SUCCESS, 17/17** — regenerated frames verified in full and adopted. |
| `47981740876` | `997429e` | **SUCCESS, 17/17** — pinned verification (comparator in pinned mode). |

## Root cause 1 — registry vs specimen head defaults (run 1)

Point counts, names, fills and entry counts matched everywhere;
the geometry was offset. Rust preset heads were built on
**specimen defaults** (`HeadSpec::new`: squash 1/1 for all
types, uniform `FaceSpec::default()` — eyes.y −0.08, brows.y
−0.34, mouth openness 0.35), while TS presets use
`createDefaultHeadSpec` (per-type squash + face hints, mouth
openness 0). Measured at radius 60: round heads' eyes −1.2 /
brows −2.4 in y; elder origin shift −7.2 and tall-slim −8.1
(the neck anchor derives from the sampled outline's maxY, which
the squash scales); tall-slim eye spacing 0.34 (TS) vs 0.38
(Rust). The Batch-8 torso disease, one part over — and
invisible to every earlier gate because none consumed
`head.face` or preset `head.squash` (HEAD specimens author
squash 1/1; the ASSEMBLY gate's fixtured presets are both round
heads, whose registry squash IS 1/1).

**Fix (commit `b3bd505`)**: `registry_head_spec()` in
`src/wgpu/scene.rs`, beside `registry_torso_dims`: starts from
`HeadSpec::new`, applies the registry's per-type squash and
face hints (base eyes {spacing 0.38, y −0.10}, mouth {width
0.42, y 0.38, openness 0}, brows {y −0.38}; per-type overrides
for oval-tall / wide-flat / round-square / pear / long), and
recomputes the anchors. `HeadSpec::new` deliberately unchanged
(specimen law). After the fix the face dump gate is **exact**:
414 points across 6 presets, worst distance **0.000000** after
6dp pinning; all presets 5 entries, names + fills exact.

## Root cause 2 — the rejected adoption (read-through, run 2)

Run `47980790154`'s five frames agreed byte-for-byte across
backends. The coordinator's PARITY-FACES §3 read-through
verified homecoming-t0 and t4.5 element-by-element (canvas tag,
identity transform, backgrounds, props vs props-golden, draw
order, adult face at the registry offsets, caption `adult:
Welcome home!` at t4.5) — and found the **kid's face floating
outside its head**: at t0 the face centred x≈580 while the head
spanned 640–760; at t4.5 centred x≈500 against a head at
560–680. The kid faces **left** in both stories.

Root cause: the origin-recovery law both backends shared —
`origin = placed outline[0] − local outline[0]` — assumes
placement is a pure translation. Scene placement mirrors a
left-facing member's outline point-for-point, so `placed[0]`
is the mirror image of `local[0]`, not its translate; the
recovered origin is off by −2·s·local[0].x and the face is
neither mirrored nor scaled. Both backends implemented the
same defective formula, so they agreed on a **SPEC-FACES
placement-law violation** ("face features placed by the head's
face anchors, composed with the head's placement"). Agreement
is necessary for adoption, never sufficient — the read-through
exists for exactly this. Nothing from run `47980790154` was
pinned.

**Fix (commit `0031bf2`)**: placement recovery, implemented
formula-for-formula in TS (`headPlacementOf` in renderList.ts),
Rust svg.rs (`head_placement`) and dump_face.rs: from the
placed vs head-local outlines — `scale = placed width / local
width`; `mirror = −1` when `placed[0]` sits left of the placed
bbox centre (every head sampler starts at angle 0, right of
its local centre); `origin = placed[0] − (mirror·scale·
local[0].x, scale·local[0].y)`; face point → `origin +
(mirror·scale·px, scale·py)`. Body-space rigs reduce to
mirror +1 / scale 1, so the face dump gate stayed exact. The
browser players place faces via the head centre in member
space and were correct under mirror by construction
(review-only).

## Re-adoption verification (run `47981342622` artifacts)

All five frames: TS == Rust byte-for-byte (re-checked with
`cmp` on the downloaded artifact). The old→new diff per frame
was exactly the kid's 5 face paths. Read in full:

- **homecoming-t0 / t3 / t7** (t3 ≡ t7 bytes): horizon
  background defaults; back props home/tree1 and front lamp1
  value-equal to props-golden; adult at rest x500 with its face
  inside the head at the registry offsets; kid's face now
  inside the head (t0: face x 674–726 within head 640–760;
  t3/t7: 594–646 within 560–680) with browLeft/eyeLeft on the
  screen-right — the character's left under the mirror; kid at
  rest x700 (t0) and at walk-end x620 (t3/t7); **no caption**
  (dialogue window [3.5, 5.5) inactive).
- **homecoming-t4.5**: identical scene; caption present
  outside the world group — pinned rect + text `adult: Welcome
  home!`; kid at walk-end x620, face on head.
- **wave-talk-t2**: first-meeting background (horizon 1500,
  sun 880/260 r90), no props; adult in wave-right at x340
  (raised-arm path), kid mid-walk (head centre x820 on the
  940→700 walk), both faces inside their heads and correctly
  mirrored for the left-facing kid; caption `adult: Hello!`
  (window [1.5, 4) active; kid "Hi!" [4.2, 5.7) not yet).

Pinned (commit `997429e`): homecoming-t0 28803 B, t3 28558 B,
t4.5 28772 B, t7 28558 B, wave-talk-t2 28353 B; all five
hashes refilled, the three `reAdoption` annotations
discharged, pre-faces hashes preserved in the fixture, status
records the re-adoption and the rejected first attempt. Pinned
verification run `47981740876`: **17/17 SUCCESS**.

## Rulings recorded

- **The spacing quirk stays** (parity surface): `eyes.ts`
  places eyes at ±spacing·radius while `mouthBrows.ts` places
  brows at ±spacing/2·radius (types.ts calls spacing
  centre-to-centre). Both gated backends mirror the samplers
  **verbatim** — do not fix the model inside a parity batch.
  The browser players (agent-stories, export template) chose
  the centre-to-centre reading for brows: a **recorded
  divergence on review-only surfaces**, not a gate failure.
  A future model batch may settle the reading in the samplers
  themselves; both gated backends would move together.
- Registry creation values are **not** specimen defaults:
  any future Rust consumer of preset specs must go through
  `resolve_preset`'s registry tables (torso dims, now head
  spec). `HeadSpec::new` remains the specimen constructor.

## Open items

- Non-default face styles (brow `none` → 3 entries, non-`dot`
  eyes, open mouths) are implemented in both samplers and the
  conversion law but **not fixture-pinned**: every preset uses
  the registry default face, so the gates exercise only that
  one combination. A preset or fixture with authored face
  styles would close this.
- Scale ≠ 1 members exercise the placement recovery's scale
  term only arithmetically (both golden stories are scale 1);
  a scaled-member golden frame would pin it.
- Carried from Batch 16 unchanged: non-static-camera SVG
  golden frame unpinned; caption XML escaping golden-unpinned;
  the `</script>` template limit.
- Players/template remain review-only (not CI-gated),
  including their centre-to-centre brow reading above.
