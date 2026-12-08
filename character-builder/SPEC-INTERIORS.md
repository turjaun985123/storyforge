# Character Builder — Batch 27: INTERIORS

Scenes can be rooms now, with three indoor props.

## 1. Room background
`SceneSpec.background` gains a third kind:
`{ kind: 'room', wall: <hex>, floor: <hex>, horizonY: <n> }` — rendered
as two bands exactly like horizon (wall above horizonY, floor below),
but a room NEVER has a sun. In the sampled/rendered scene the room is
just its background value; players draw the two bands and skip any
sun for room scenes.

DSL (scene blocks only): a `wall <hex>` line switches the block's
background to a room: wall = the given colour, floor = the block's
`groundcolor` (default #C89B6D when no groundcolor line), horizonY =
the block's horizon (default = ground line, as today). Without a
`wall` line the background stays horizon (sky from `sky`, default
#BFE7FF) — regression: all existing blocks compile byte-identically.
A `sun` line in a block that also has `wall` = error
(`sun indoors` family — exact wording is the TS compiler's, Rust
mirrors, pages verdict-only). `wall` at most once per block.

## 2. Three indoor props (registry 15 → 18)
Same registry law (local box x∈[−50,50], y∈[0,100] up, bottom-centre):
- **window** — frame rect (x −34..34, y 18..96, colour #8A5A2B), two
  pane rects inset (light blue #BFE7FF), a vertical + horizontal
  muntin bar (frame colour). Panes drawn between frame and bars.
- **door** — slab rect (x −26..26, y 0..92, #A0522D), inset panel
  rect (darker), knob circle (r 3.5 at (17, 46), #FFD43B).
- **rug** — flat ellipse approximated by a 16-point polygon
  (rx 46, ry 9, centred (0, 9) so it lies on the floor: y 0..18),
  two-tone: outer poly + inner poly scaled 0.62 (different colour).
Exact coordinates authored by the TS registry agent within these
shapes; Rust + all four page/template tables align to the landed TS
registry (ONE agent owns all four surfaces this time — no duplicate
blocks).

## 3. Example — the-visit (pinned shape)
One room scene (wall #F3E5CF, ground 1560, window back, rug front at
the centre, flower back), elder + kid cast; kid holds a watering-can
(from t=1), walks to the flower, "waters" it (crouch pose at the
flower), elder says "It is growing nicely."; kid face happy; ~14s.
story_check ≥10 checks (incl. hold + scene checks). ONE adopted
frame: the watering beat (kid crouched, can at the flower, room
bands + window visible).
