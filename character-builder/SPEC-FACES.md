# Character Builder — Batch 17: FACES IN RENDER

Heads are bare outlines in every rendered output. The HEAD batch built a full
face model (6 eye styles, 6 mouths, 5 brows, anchors) — this batch puts it
into the render path everywhere: render list, SVG frames, players, export
template.

## Render list law (TS canonical, Rust mirrors in its svg painter)
- `buildRenderList` gains face entries immediately AFTER the head outline
  entry, in this order: browLeft, browRight, eyeLeft, eyeRight, mouth.
  Entry shape: same as part entries (name, outline points in BODY space,
  fill). Names: 'face.browLeft' etc. (so existing part entries are
  untouched and prior consumers that filter by part name are unaffected).
- Face geometry: from the HEAD face model — the face samplers produce
  outlines in head-local space; assembly already places the head in body
  space; face features are placed by the head's face anchors (the same
  anchor law the head validator/contact sheet use: face centre, eye
  positions from centre-to-centre spacing, brow above eyes, mouth below).
  If the head module exposes a body-space face sampler, use it; otherwise
  compose: feature outline (head-local) → translate by the head's placement
  in the assembled character (the head outline's own transform).
- Fills: face features use the head spec's face colour — find what the head
  model calls it (face/feature colour field); default #1A1A1A when absent.
  Eyes/mouth/brows all use it in v1 (style outlines are filled shapes:
  e.g. happy-arc is a filled arc outline, dot is a small filled circle
  outline — the samplers already return closed outlines).
- Characters whose head spec has brow style 'none' emit no brow entries.
- Everything else in the render list is byte-identical to before.

## Surfaces
1. TS renderList + SVG renderer (face entries flow through automatically —
  verify and pin).
2. Rust: face sampling mirror (from head.rs face data — extend head.rs or a
  new face.rs module) + svg.rs paints face entries after the head with the
  same order/fills.
3. Players (story-viewer, playground, agent-stories) + export template:
  replace the simplified default face with the REAL face model drawing
  (styles honoured), drawn from the same anchor law.
4. Face dump gate: for each of the 6 presets at REST, the face entries
  (names + outline points) dump identically TS vs Rust (≤0.5, target exact
  after 6dp pinning).

## New golden frames (adoption protocol, PARITY-RENDER §2 applies)
- homecoming t=4.5 — first caption-bearing frame ("Welcome home!" active
  [3.5, 5.5)) AND faces visible.
- the-wave-talk t=2 — adult mid-wave with face + caption "Hello!".
Existing 3 pinned frames WILL change (faces appear) — they must be
RE-ADOPTED under the same protocol (TS/Rust agree first, coordinator reads
and verifies, then re-pin + new hashes), with the reason recorded. This is
the §9 fixture-change path, not a silent re-golden.
