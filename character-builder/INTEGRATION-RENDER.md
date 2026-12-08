# Integration Report — Batch 16: RENDER / EXPORT

Status: **CI-GREEN.** Runs `47978197025` (adoption run) and `47978503098`
(pinned verification run) both completed **16/16 jobs success**, every
RENDER job step individually verified. All 15 prior jobs untouched in
scope and green on every round. The one red run (`47977612904`) is
disclosed in §3 — it adopted nothing.

## 1. What the gate now proves (PARITY-RENDER)

- **SVG byte parity:** TS `renderFrameSvg` and Rust `render_frame_svg`
  produce byte-identical frames for `homecoming` at t = 0, 3, 7, and
  both equal the pinned golden files (sha256/byteLength in
  `render-golden.json`), rendered twice per backend per run
  (determinism gate included in the job).
- **Compile re-pin:** the homecoming compile is re-checked against
  `props-golden.json` `expectedStory` inside the render job before any
  frame is compared (§3.1 of the gate doc).
- **export_html:** the emitted file's embedded story JSON is
  byte-identical to the canonical compile; a bad script is rejected
  with a non-zero exit and no HTML file written.
- **export_frames:** 57 files for homecoming at the default fps 8
  (56 grid frames t < 7 plus the final frame at exactly t = 7), the
  manifest matches the §5 law, fps 0 and 31 are rejected, the t = 0
  and t = 7 frames equal the pinned goldens, and two full runs are
  byte-identical directory-for-directory.

## 2. Adoption record (PARITY-RENDER §2 protocol, followed exactly)

1. **First attempt (run `47977612904`, commit `aeb604b`) — ADOPTED
   NOTHING.** Two independent defects, both found from the run's own
   outputs (see §3, Rulings 1–3). Per the protocol, a divergent or
   defective run adopts nothing; the renderer/comparator side was
   fixed and the flow repeated.
2. **Adoption run (`47978197025`, commit `058f1f4`) — 16/16 green,**
   with the render job in adoption mode: TS and Rust frames agreed
   byte-for-byte at t = 0, 3, 7 (agreement re-verified locally with
   `cmp` on the downloaded `render-parity` artifact — the adoption
   precondition).
3. **Coordinator read-through (step 3 of the protocol).** All three
   SVGs were read in full and verified element by element:
   - Line 1 is exactly the SPEC-RENDER canvas tag
     (`viewBox="0 0 1080 1920" width="1080" height="1920"`).
   - Line 2 is the static-camera identity transform emitted verbatim:
     `translate(540 960) scale(1) translate(-540 -960)` — one code
     path, no special case.
   - Background: horizon form at the scene-block defaults — sky rect
     (0, 0, 1080×1500) `#BFE7FF`, ground rect (0, 1500, 1080×420)
     `#8ED081`.
   - Back props in authored order, every value equal to
     `props-golden.json` `placedProps`: `home` — body rect
     (216.4, 1385.6, 167.2×114.4) `#F2E3C6`, roof polygon
     `198.8,1385.6 401.2,1385.6 300,1315.2` `#C0392B`, door rect
     (280.2, 1434, 39.6×66) `#7B4B2A`; `tree1` — trunk rect
     (814, 1455, 12×45) `#8B5A2B`, foliage circles (804, 1438, r 24)
     `#2F9E44` and (834, 1426, r 28) `#37B24D`.
   - Cast: exactly 16 paths (8 parts × 2 members) in the canonical
     render-list order (legs, torso, arms, hands, head per member),
     fills `#FFFFFF` from `buildRenderList`; adult paths are
     byte-identical between t = 0 and t = 3 (no track — scene state
     held); the kid moves from x 700 (t = 0, facing left) to the
     walk's final key at x 620 (t = 3), and t = 7 is byte-identical
     to t = 3 (the end key held past the walk, per the fixture pin).
   - Front prop `lamp1` after the cast: pole rect (617, 1422, 6×78)
     `#5D6D7E`, head circle (620, 1414, r 11) `#F9E04B` — exact vs
     `placedProps`.
   - **Caption absent in all three frames** (no `<text>` element):
     the only dialogue line spans [3.5, 5.5), so t = 0 (before),
     t = 3 (start-inclusive side) and t = 7 (end-exclusive side)
     all correctly show nothing.
   - Number formatting: no value carries more than 6 decimals;
     integers are bare; no trailing spaces; every file ends with a
     single `\n` (last byte `0x0a` verified).
4. **Pinning (step 4).** Only after that read-through were the
   verified bytes copied to `tests/fixtures/render/` and the
   manifest filled: t0 — 25309 bytes, sha256 `792d12b3…`;
   t3 — 25179 bytes, sha256 `1ca5d7c3…`; t7 — identical to t3.
   Commit `baa4a92`.
5. **Pinned verification (run `47978503098`) — 16/16 green** with the
   comparator in pinned mode (TS == golden, Rust == golden, hashes
   and lengths checked, export_frames' first/final frames `cmp`-
   equal to the goldens).

## 3. Rulings and fix rounds (all disclosed)

- **Ruling 1 — the frame-count law is 57, and the comparator was the
  outlier.** Run `47977612904` failed the frames-manifest check:
  the manifest (correctly) held 57 frames while
  `compare_render.py` expected 56. SPEC-RENDER and PARITY-RENDER §5
  both pin the law — grid frames for t < duration **plus** a final
  frame at exactly t = duration, always (duration is never a grid
  time) — and the producer implements it. The comparator's formula
  (floor(duration·fps), +1 only when off-grid) contradicted both
  documents; it was corrected to the documented law, header text
  included. No producer or fixture byte moved.
- **Ruling 2 — TS story sampling dropped props (renderer-side bug).**
  In the same first run, TS frames contained **no prop elements at
  all**: `sampleStory` rebuilt the sampled scene field-by-field and
  never carried `scene.props` over, so `assembleScene` produced a
  prop-less rig (Rust carried props correctly). Fixed in
  `src/story/sample.ts`: props are copied into the sampled scene,
  absent stays absent. This also means story frames in the TS
  players now include props — the model was wrong, not just the
  exporter.
- **Ruling 3 — Rust geometry is now f64 throughout (the byte-parity
  precision doctrine).** Also in the first run, TS and Rust cast
  coordinates drifted by ~1e-5…7e-5 (e.g. `1333.233502` vs
  `1333.233521`): the Rust part/assembly pipeline computed and
  stored geometry in `f32` while the TS model computes in `f64`,
  and no 6dp formatting law can reconcile values that differ before
  rounding. Every prior byte-exact surface in this programme (DSL
  canonical compile, camera, props placement) already runs on f64
  on both sides; the outline geometry was the last f32 holdout,
  previously gated only at 0.5 tolerance. The whole Rust mirror
  (`src/wgpu/*.rs`: parts, character, scene, story, dsl, svg) and
  the dump bins were converted `f32` → `f64`. All 15 prior gates
  stayed green on the conversion run — tolerance gates held with
  room, canonical gates were unaffected (authored data), and the
  ground-contact exactness gates held.
- **Seams wired by the coordinator:** `tsconfig.build.json` gained
  `src/render/**/*.ts`; `rust/lib.rs` gained `pub mod svg;`;
  `rust/Cargo.toml` gained the `dump_svg` bin; the CI job stages
  the TS pinned-time frames from the fps-8 grid (frame-0000/0024/
  0056 = t 0/3/7) and drives the Rust dumper with the same times
  file. The export template's `<script type="application/json"
  id="story-data">` matched the comparator's extraction contract
  (an id containing "story") with no change needed.

## 4. Open items (non-blocking)

- **No face features in SVG frames.** The render list carries part
  outlines only, so heads render as bare outlines — no eyes, mouth
  or brows — in both backends identically. SPEC-RENDER's "whatever
  the render list carries" clause covers this batch, but a face-
  bearing render list is the natural next batch's subject.
- **No caption-bearing golden frame** (PARITY-RENDER §10): all
  pinned times fall outside the dialogue window [3.5, 5.5). First
  extension candidate: adopt t = 4.5 under the same protocol.
- **No non-static camera golden frame:** homecoming has no camera
  field, so only the identity instance of the transform law is
  pinned in SVG (the general form is gated at model level by
  PARITY-CAMERA).
- **export_html player behaviour is review-only** (the gate covers
  its embedded story bytes and error path). Known template limit,
  disclosed by its author: a dialogue line containing the literal
  string `</script>` would break the exported page's JSON tag.
- Standing earlier-batch notes unchanged (widths for four presets
  unmeasured; Rust `validate_*` helpers not wired into the Rust
  compiler; visual/pixel gates review-only).
