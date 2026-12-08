# Character Builder — Batch 16: RENDER / EXPORT

A story becomes files: SVG frames (vector, deterministic) and a single
self-contained HTML player. Both backends render the SAME svg bytes.

## SVG frame renderer (model layer, TS + Rust)
`renderFrameSvg(story, t) -> string`:
- Canvas: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">`.
- World group with the camera transform applied:
  `<g transform="translate(540 960) scale(z) translate(-cx -cy)">` using the
  sampled (clamped) camera state; when camera is static this is
  `translate(540 960) scale(1) translate(-540 -960)` (still emitted — one code
  path).
- Background: flat → one rect 1080×1920 fill sky colour... (background shapes
  come from the assembled scene: rect/polys with fills, in draw order).
- Then back props, cast, front props in draw order:
  - props: placed primitives → rect/circle/polygon elements with fill.
  - characters: each part outline → `<path d="M x y L ... Z" fill="..."/>`
    using the part's fill colour from the render list (buildRenderList);
    face features are outlines too (eyes/mouth/brows as their outline paths
    with their fills) — whatever the render list carries, in order.
- Caption (screen space, OUTSIDE the world group): if a dialogue line is
  active: a rounded rect (x 90, y 1560, w 900, h 110, rx 24, fill #000000
  opacity 0.72) + text element centred (x 540, y 1630, font-size 44,
  fill #FFFFFF, text-anchor middle, font-family sans-serif): the caption
  text is `memberId: text` (speaker prefix included in the string).
- Number formatting: canonical 6dp pinning, trailing zeros stripped,
  integers bare — the same law as canonical JSON numbers. Attribute order
  fixed as written here. Elements joined with '\n', no trailing spaces,
  file ends with '\n'. Text content XML-escaped (& < > " in text: &amp; etc.).
- Deterministic: same story + t → same bytes, both backends.

## export_html CLI
`node scripts/export_html.mjs <story.story> <out.html>` — compiles the script
(errors → stderr + non-zero), emits ONE html file: embedded canonical story
JSON + a compact canvas player (draws outlines/props/captions/camera from
the model data it carries — a purpose-built compact renderer in the export
template, not the full playground engine) with play/pause + scrubber.
The embedded JSON must equal the canonical compile byte-for-byte (gate
extracts and compares).

## export_frames CLI
`node scripts/export_frames.mjs <story.story> <outDir> [fps]` (fps default 8,
allowed 1..30): writes frame-0000.svg ... for t = i/fps while t < duration,
plus a final frame at exactly t = duration if not already on the grid, and
manifest.json {story, duration, fps, frames: [{file, t}]}. Frames produced
by the TS SVG renderer (Rust parity is gated separately at pinned times).

## Fixture
render-golden.json: homecoming story; SVG strings at t = 0, 3, 7 pinned in
full (they are large — stored as separate files tests/fixtures/render/
homecoming-t0.svg etc., with the fixture JSON holding hashes + byte lengths
+ the t list); TS and Rust outputs must equal those files byte-for-byte.
