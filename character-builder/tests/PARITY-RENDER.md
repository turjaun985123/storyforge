# Render / Export Parity — How SVG Frames and the Export CLIs Are Checked in CI

Scope: the render/export layer of **SPEC-RENDER.md** (Batch 16) — the
deterministic SVG frame renderer (`renderFrameSvg`, TS + Rust), the
`export_html` CLI (one self-contained player file), and the
`export_frames` CLI (SVG frames + manifest), layered on everything
before it: parts, assembly, scenes, stories, DSL v0.2, dialogue,
camera, props (Batches 1–15). Until this batch, parity stopped at the
model: both backends agreed on the story and the sampled geometry.
This batch pins the step after that — the actual bytes a viewer
shows. If the renderers drift by one number, preview (TS) and final
render (Rust) show different frames from the same story, and the
drift would be invisible until someone compared pixels.

Status of this document: **UNVERIFIED — CI pending** (written with the
batch; no local builds/tests were run). The fixture's story is reused
verbatim from `props-golden.json`; the golden SVG files themselves
are adopted under the protocol in §2 — the one sanctioned exception
to this programme's hand-derived-fixture rule.

## 1. The law being enforced

1. **One renderer, two copies.** `renderFrameSvg(story, t)` exists in
   TS (`src/render/svg.ts`) and Rust (the wgpu-side mirror) and must
   produce the SAME bytes for the same story and t. There is one
   code path: the static camera emits its transform group exactly
   like any other camera state — no special-casing.
2. **The frame surface (SPEC-RENDER).** Canvas
   `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">`;
   one world group
   `<g transform="translate(540 960) scale(z) translate(-cx -cy)">`
   carrying the sampled (clamped) camera state; inside it, the
   assembled scene in draw order — background shapes, back props,
   cast in render-list order, front props. Props render as
   rect/circle/polygon elements with their fills; character parts
   render as `<path d="M x y L ... Z" fill="..."/>` from the render
   list (face features included, in list order, with their fills).
3. **Caption is screen space.** The caption group sits OUTSIDE the
   world group and is emitted only when a dialogue line is active at
   t (`start <= t < start + duration`): rounded rect
   (x 90, y 1560, w 900, h 110, rx 24, fill #000000, opacity 0.72)
   and centred text (x 540, y 1630, font-size 44, fill #FFFFFF,
   text-anchor middle, font-family sans-serif) whose content is
   `memberId: text`. No active line → no caption elements at all.
4. **Number and text formatting.** Numbers follow the canonical law:
   pinned to 6 decimals, trailing zeros stripped, integers bare —
   `216.4`, never `216.39999999999998`. Attribute order is fixed as
   written in SPEC-RENDER. Elements are joined with `'\n'`, no
   trailing spaces, and the output ends with `'\n'`. Text content is
   XML-escaped.
5. **Determinism.** Same story + same t → same bytes, in both
   backends, on every run. There is no time, randomness, map-order,
   or locale input to a frame.
6. **Exports are views of the same compile.** `export_html` embeds
   the canonical compile of the script — the same bytes the DSL
   gates pin — and `export_frames` writes frames produced by the TS
   renderer. Neither CLI re-interprets the story.

## 2. Fixture format (`render-golden.json`) and the adoption protocol

The fixture manifest holds: the homecoming script (verbatim from
`props-golden.json`, whose `expectedStory` is the compiled story
under render), the render law, the frame list — t = 0, 3, 7 with
file names `homecoming-t0.svg`, `homecoming-t3.svg`,
`homecoming-t7.svg` under `tests/fixtures/render/` — and, per frame,
a `sha256` and `byteLength` plus the list of facts that frame pins.
The SVG bytes live in the separate `.svg` files because they are
large; the manifest's hashes make any silent edit to them a gate
failure.

**The adoption protocol (the one allowed adoption).** Every earlier
fixture in this programme is hand-derived from the law, never
captured from a run. A full SVG frame is thousands of numbers;
hand-derivation is impractical, so the golden SVGs are adopted —
under exactly this protocol, and no other:

1. In the FIRST CI run of the render gate (the adoption run), the
   TS and Rust renderers generate the three frames with no pinned
   files present.
2. TS and Rust outputs must ALREADY agree with each other
   byte-for-byte in that run. Cross-backend agreement is a
   precondition of adoption: adoption never papers over a TS/Rust
   divergence, and a divergent adoption run adopts nothing.
3. The coordinator READS the generated SVG in full and verifies it
   against SPEC-RENDER element by element: the canvas tag, the
   world-group transform string, background shapes and colours vs
   the assembled scene, draw order (background → back props → cast
   → front props), prop elements vs `props-golden.json`
   `placedProps`, character paths vs the render list, caption
   absence at these three times, number formatting, and the final
   newline.
4. Only after that verification does the coordinator copy the
   verified bytes into `tests/fixtures/render/` and fill each
   frame's `sha256` and `byteLength` in `render-golden.json`.
5. From then on the files are pinned like every other fixture
   (§9). A later byte change in either backend fails the gate; the
   pinned files are never re-captured to silence a failure.

Until adoption completes, `sha256`/`byteLength` are `null` and the
render surface is NOT green: the fixture status stays UNVERIFIED and
any batch report must say so. A `null` hash in any later
(non-adoption) CI run is a gate failure, not a skip.

What the three frames pin, individually:

- **t = 0** — the static-camera identity transform emitted verbatim
  (`translate(540 960) scale(1) translate(-540 -960)`); the horizon
  background at the scene-block defaults (sky `#BFE7FF`, ground
  `#8ED081`, horizon 1500); back props `home` (house ×2.2) and
  `tree1`; adult at rest x 500, kid at rest x 700 facing left; front
  prop `lamp1` after the cast; no caption (first line starts 3.5).
- **t = 3** — the kid at the walk's final key (x 620); everything
  else unchanged; no caption — a line that starts at 3.5 is not yet
  shown (start-inclusive window).
- **t = 7** — the final instant (t = duration): post-walk hold, no
  caption (the [3.5, 5.5) window has closed — end-exclusive side);
  also the exact frame `export_frames` must emit as its final
  off-grid frame.

## 3. SVG byte gate (blocking, runs on every PR)

For each pinned time t ∈ {0, 3, 7}:

1. Compile the manifest's script with each backend's compiler; the
   results must equal `props-golden.json` `expectedStory` under the
   canonical JSON law (this re-pins the compile — a render failure
   is never debugged against a story that itself drifted).
2. Render t with the TS renderer and with the Rust renderer.
3. All outputs must equal the pinned file
   `tests/fixtures/render/homecoming-t<t>.svg` BYTE-FOR-BYTE, and
   the file's SHA-256 and byte length must equal the manifest's
   `sha256` / `byteLength`.

There is no tolerance. SVG bytes are the surface: a one-digit
difference is a different frame.

## 4. export_html gate (blocking, runs on every PR)

1. Run `node scripts/export_html.mjs examples/v03/homecoming.story <out>.html`;
   exit code 0.
2. Extract the story JSON embedded in the emitted HTML (the
   embedding is part of the export template's contract with the
   comparator) and compare it BYTE-FOR-BYTE with the canonical
   compile of the same script (the bytes `compile_story.mjs`
   produces and the DSL/props gates pin). Any re-serialisation,
   field drop, or number reformatting inside the export fails here.
3. Error path: exporting a script with a compile error exits
   non-zero, writes the diagnostics to stderr, and emits no HTML
   file (or an empty one) — the gate checks the non-zero exit on a
   known-bad script.

The player's behaviour (playback, scrubbing, canvas drawing) is NOT
machine-gated; it is review-only (§10). What is gated is that the
file carries the true story.

## 5. export_frames gate (blocking, runs on every PR)

Run `node scripts/export_frames.mjs examples/v03/homecoming.story <outDir>`
(default fps 8) and check:

1. **Frame-count law.** Grid frames are written for
   `t = i / fps` while `t < duration` (i = 0, 1, 2, …), then ONE
   final frame at exactly `t = duration` (the grid never lands on
   duration, since grid times are strictly less than it, so the
   final frame is always added). Total frames =
   (number of grid times) + 1. For homecoming (duration 7) at
   fps 8: grid i = 0..55 (t = 0 … 6.875) = 56 frames, plus the
   final frame = **57 files**, `frame-0000.svg` … `frame-0056.svg`.
2. **Manifest.** `manifest.json` parses and equals
   `{story: 'homecoming', duration: 7, fps: 8, frames: [...]}` with
   one `{file, t}` entry per written file, in order, file names
   zero-padded to 4 digits, t values exactly the grid times and the
   final 7.
3. **Frame contents.** The frame at t = 0 equals the pinned
   `homecoming-t0.svg` byte-for-byte, and the final frame (t = 7)
   equals `homecoming-t7.svg` byte-for-byte. (Interior grid frames
   are covered by the renderer's own gate in §3 plus determinism
   in §6; pinning all 57 would duplicate the fixture without new
   signal.)
4. **fps validation.** An fps outside 1..30 is rejected with a
   non-zero exit (the CLI's documented range); the gate checks
   fps 0 and fps 31 fail.

## 6. Determinism gate (blocking, runs on every PR)

Render each pinned time TWICE in each backend (fresh process each
time) and run `export_frames` twice into two directories: every
repeated output must be byte-identical to the first (and, for the
pinned times, to the pinned files; for the two export directories,
file-for-file identical including `manifest.json`). Any variation
is a renderer/CLI bug — never a fixture update.

## 7. Regression gate (blocking, runs on every PR)

All earlier gates re-run unchanged: PARITY-HEAD through
PARITY-PROPS, including the DSL, dialogue, camera, agent-test, and
props gates. The render layer is additive: no earlier fixture,
story, or canonical byte may move. In particular the homecoming
compile must still equal `props-golden.json` `expectedStory`
byte-for-byte — if it moves, the failure belongs to the earlier
batch's gate, and this gate's frames are not re-adopted to match.

## 8. What a failure means (read the section that failed first)

| Failure | Likely cause | Fix |
| --- | --- | --- |
| TS frame ≠ pinned, Rust = pinned | TS renderer drift (element order, formatting, transform) | Fix `src/render/svg.ts` to the spec; never edit the pinned file |
| Rust frame ≠ pinned, TS = pinned | Rust renderer drift | Same, on the Rust side |
| TS ≠ Rust but one equals pinned | The non-matching backend drifted | Fix that backend; the pinned file is the oracle |
| TS = Rust ≠ pinned, adoption already done | The shared law changed (scene/story/render-list change upstream) or both renderers were changed together | Identify the upstream change; if it is a genuine law change, follow §9 — do not re-capture silently |
| sha256 / byteLength mismatch, bytes "look right" | The pinned file was edited, or line endings/newline changed | Restore the pinned file; investigate who changed it |
| Caption present at t = 0, 3, or 7 | Active-window law implemented wrong (or dialogue sampling drift) | Fix the renderer's active-line check against SPEC-DIALOGUE/SPEC-RENDER |
| Caption absent in a frame where a line is active | Same law, other side — but note: NO pinned frame has an active line (§10) | Reproduce with a t inside [3.5, 5.5); fix the renderer |
| World group missing / transform differs | Camera sampling or the one-code-path law broken | Fix the renderer; the static transform string is pinned verbatim at t = 0 |
| export_html embedded JSON ≠ canonical compile | Export re-serialises or drops fields | Embed the canonical bytes verbatim |
| export_frames count/manifest wrong | Grid/final-frame law implemented wrong | Fix the CLI against §5's count law |
| Determinism failure | Hidden state, iteration order, float formatting | Find and remove the nondeterminism; never "pin" one run's accident |

## 9. Changing the fixtures

The story, times, and laws in `render-golden.json` change only with
a SPEC-RENDER (or upstream spec) change, and the change note must
say which law moved. The pinned `.svg` files change only by
re-running the adoption protocol of §2 in full — cross-backend
agreement first, coordinator read-through second, hashes/lengths
refilled — and the commit must state that re-adoption happened and
why. Re-capturing to turn a red gate green without the read-through
is forbidden. Hash/length fields may never be filled from an
unverified render.

## 10. Not covered by this gate (later batches)

- **A caption-bearing frame.** All three pinned times fall outside
  the only dialogue window [3.5, 5.5), so the caption elements
  (rect + text, speaker prefix, XML escaping) are pinned by the
  SPEC text but by no golden frame. First fixture-extension
  candidate: add t = 4.5 (adult "Welcome home!" active) under the
  same adoption protocol.
- **A non-static camera frame.** Homecoming has no camera field, so
  only the identity instance of the transform law is pinned in SVG;
  the law's general form is gated at the model level by
  PARITY-CAMERA. A zoomed/panned golden frame is the second
  extension candidate.
- **Escaped text.** No pinned caption exists, so `&`/`<`/`>` in say
  text has no golden coverage yet (it arrives with the first
  caption-bearing frame, if that frame's text needs it, or a
  dedicated case).
- **export_html player behaviour.** Playback, scrubbing, canvas
  rendering, and layout of the exported file are review-only; the
  gate covers its embedded story bytes and its error path only.
- **Other fps values.** The frame-count law is stated generally,
  but the gate exercises only the default fps 8 on homecoming.
- **Pixel rendering.** SVG byte equality is the gate; how a browser
  or viewer rasterises those bytes is out of scope.
