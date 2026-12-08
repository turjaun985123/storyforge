# Character Builder — Batch 14: CAMERA

Stories gain a keyframed camera. The stage stays 1080×1920; the camera picks
the visible window. Captions/dialogue are screen-space (never transformed).

## Data model (story layer)
```ts
interface CameraKey { t: number; x: number; y: number; zoom: number; ease?: 'linear'|'smooth' }
interface StorySpec { ...; camera?: CameraKey[] }   // absent/empty = static full stage
```
- Camera state at t: `{ x, y, zoom }` — the frame CENTRE in stage coords and
  the zoom factor. Frame size = (1080 / zoom) × (1920 / zoom).
- Sampling: keys sorted by t; before the first key → first key's state; after
  the last → last key's state; between keys, x/y/zoom lerp with the STARTING
  key's ease (same law as member tracks). No keys → { x: 540, y: 960, zoom: 1 }.
- Transform (stage → screen, screen is 1080×1920):
  `screen = (stage - centre) * zoom + (540, 960)` per axis.
- Centre clamp (applied at SAMPLE time, not stored): if frame width <= 1080,
  centre.x clamps into [fw/2, 1080 - fw/2]; same for y with frame height.
  If the frame is larger than the stage on an axis (zoom < 1), centre on that
  axis is the stage centre (540 / 960).
- Validation: zoom in [0.5, 4]; keys strictly increasing t (after sort, equal
  t = error); t within [0, duration]; x/y finite (any stage coords allowed —
  clamp handles edges).
- Round-trip includes camera exactly; absent stays absent.

## DSL
```
at <t>: camera set <x> <y> zoom <z>
at <t>: camera move to <x> <y> zoom <z> over <dur> [smooth]
at <t>: camera reset
```
- `set` = one key at t. `reset` = set 540 960 zoom 1.
- `move` = a key at t carrying the camera's CURRENT state (tracked in file
  order like member tracked x; initial = static {540,960,1}) with ease
  (smooth if given), plus the target key at t + dur. Same merge/conflict law
  as member keys for equal t (same field, different value = conflict).
- Camera statements touch no member state and no dialogue.

## Player law
- The stage world (background + cast) renders through the camera transform;
  the caption bar and UI stay fixed. Ground/caption/geometry sampling in the
  model layer is UNCHANGED (camera is a view, sampled states are stage-space;
  only the screen transform uses it).

## Fixture
camera-golden.json: one story (first-meeting, duration 8): camera set at 0
(340, 1100, 1.6) on the adult; move to the kid (700, 1100, 1.6) over 3 smooth
at t=2; move to wide (540, 960, 1) over 2 at t=6. Expected camera keys +
sampled camera states at t = 0, 1, 2, 3.5, 5, 6, 7, 8 + one member joint's
screen position at t=0 and t=8 (transform proof, from scene-golden joints).
Error cases: zoom out of range, move ending past duration, duplicate-t
conflict on x.
