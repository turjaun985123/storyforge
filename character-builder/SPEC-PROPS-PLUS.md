# Character Builder — Batch 23: PROPS+ / CASTING+ (language-gap round 1)

Closes the top of the Batch-22 language-gap backlog: the missing kite,
a second child preset, and the missing `bored` expression. Everything
else (weather, interiors, camera follow, held props) stays backlog.

## 1. Six new prop kinds (registry now 15)
Same registry law as Batch 15: primitives (rect/circle/poly) in the
local box x∈[−50,50], y∈[0,100] up, bottom-centre origin, `color`
spelling, canonical table in ONE place per backend (TS registry +
fixture; Rust scene.rs with prop.rs delegating; both inline pages +
export template + story-viewer tables follow).

- **kite** — a diamond: polygon [(0,100),(38,62),(0,14),(−38,62)] in a
  bright colour + a tail: 3 small triangles down the centre line below
  y=14… the local box bottom is y=0 and props sit ON the ground line —
  a kite prop is a kite resting/displayed at its anchor (e.g. lying at
  the park spot or held-height illusion is NOT modelled). Keep it
  simple and honest: diamond + tail triangles [(0,14),(−8,2),(8,2)]-
  style segments inside the box. Colour: red diamond, darker tail.
- **ball** — circle centre (0, 22) r 22, two-tone (circle + a poly
  stripe) — keep to circle + one arc-free stripe polygon.
- **book** — two rects (cover + pages) standing: cover rect
  x[−26,26] y[0,64], pages rect inset.
- **flower** — stem rect + centre circle + 5 petal circles r 9 around
  centre at top (y≈78).
- **umbrella** — canopy half-disc approximated by a polygon arc
  (≥9 points) + shaft rect + hook poly at bottom.
- **watering-can** — body rect + spout polygon + handle arc polygon.

Exact primitive coordinates are authored by the TS registry agent and
become canonical through the fixture (Batch 15 derivation law: registry
author pins, Rust + pages align, coordinator verifies shapes read as
the named object from the SVG adoption frame).

## 2. New preset `youngster` (7th preset)
A second child: kid-family proportions but distinct — head oval-tall,
torso kid, arms kid, legs kid, NO feet (footless default), and a
DIFFERENT default face carried in its head spec (eyes happy-arc,
mouth smile, brows raised) so the two children are distinguishable at
rest (Batch-22 finding B1). Height/width measured in CI and added to
the guide tables like the other six. Assembly/scene/story fixtures
gain youngster entries where the existing gates iterate all presets
(round-trip, face dump) — those gates must cover 7 presets.

## 3. New expression `bored` (10th)
eyes tired-half, mouth flat, brows neutral with browRaise −0.2.
Registry + fixture + both pages' tables + Rust mirror.

## 4. Example + frame
New example `examples/v07/kite-day.story`: park scene WITH a kite prop
placed in it, kid + youngster cast, one `bored` beat before the fun,
kid walks, youngster jumps, a say line. story_check ≥10 checks. ONE
adopted SVG frame showing the kite prop + both children (the
programme's first frame with a kite actually ON STAGE).
