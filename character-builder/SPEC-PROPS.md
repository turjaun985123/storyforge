# Character Builder — Batch 15: PROPS + CUSTOM SCENES (DSL v0.3 scenes)

Agents can finally build their own scenes: props (furniture, nature) placed on
a stage they define, with a cast they choose. Example scenes keep working.

## Prop model
- A prop kind is a list of primitives in a local box: origin at bottom-centre,
  x in [-50, 50], y in [0, 100] pointing UP. Primitives:
  `{type:'rect', x, y, w, h, color}` | `{type:'circle', cx, cy, r, color}` |
  `{type:'poly', points: [x,y][], color}` — (x,y) = bottom-left for rect,
  centre for circle; y up in all cases.
- Kinds (v1, flat colours, simple readable shapes):
  `tree` (trunk rect + 2 foliage circles), `house` (body rect + roof poly +
  door rect), `rock` (one poly), `bush` (3 circles), `table` (top rect +
  2 leg rects), `chair` (seat + back + legs), `lamp` (pole rect + head
  circle), `box` (rect + lid line rect), `fence` (3 post rects + 2 rail rects).
- The registry (kind → primitives) is IDENTICAL in TS and Rust; the fixture
  is the registry dump itself, compared canonically.
- Placement: PropPlacement `{ id, kind, x, y, scale?, layer }` — (x, y) is the
  prop's ground contact point in stage coords; scale default 1 (range
  0.25..4); layer 'back' (default, drawn after background, before cast) or
  'front' (drawn after cast). Stage transform of a local point:
  `(x + lx * scale, y - ly * scale)`.

## Scene model
- `SceneSpec.props?: PropPlacement[]` (absent = none; example scenes gain
  none). Draw order: background → back props (in authored order) → cast →
  front props.
- Validation: kind known; ids unique; scale range; layer valid.
- Round-trip exact; Rust mirror identical.

## DSL scene block (replaces the `scene <example-id>` line when used)
```
story <name> duration <seconds>
scene new <scene-name>
ground <groundLineY>
sky <#hex>
groundcolor <#hex>
horizon <y>
sun <x> <y> <r> <#hex>
prop <kind> as <id> at <x> <y> [scale <s>] [front]
cast <preset-id> as <member> at <x> [pose <pose-id>] [facing left|right]
... then at-statements as usual ...
```
- `ground` is REQUIRED in a custom scene; sky/groundcolor default
  #BFE7FF / #8ED081; horizon defaults to the ground line; sun optional
  (at most one). Stage is always 1080×1920 in v0.3.
- `prop` y is the ground contact; authors normally use the ground line.
- `cast` builds the member: preset id (or a full inline character is NOT in
  v0.3), member id (not 'camera'), x, optional pose (default rest), facing
  (default right).
- A story uses EITHER `scene <example-id>` OR the scene block, never both.
  All member/camera/dialogue statements then refer to the custom cast.
- Errors: unknown kind/preset/pose, duplicate ids (props and members share
  no namespace — separate), missing ground, statements out of order
  (scene-block lines after the first `at` = error).

## Fixture
props-golden.json: the registry dump (all 9 kinds) + one custom-scene story
script ('homecoming': house + tree back props, lamp front, cast adult + kid,
a short walk + say line) with the full expected StorySpec, and the placed
primitive dump for its props at their placements (transform proof).
Error cases: unknown prop kind, duplicate prop id, scene block missing
ground, both scene forms used.
