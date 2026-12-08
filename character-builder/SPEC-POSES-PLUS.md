# Character Builder — Batch 19: POSES+ & VERTICAL MOTION

The pose library has 5 poses; stories need more body language, and
characters cannot leave the ground. This batch adds six poses, a vertical
offset track, and a jump verb.

## New poses (character pose library, both backends identical values)
Pose = {armL, armR, legL, legR (shoulder/elbow, hip/knee), torsoBend}:
- sit: legs (85, 90) both; arms (20, 15) both; bend 0.02
- kneel: legs (10, 100) both; arms (10, 8) both; bend 0.05
  (thigh near-vertical, shin folded back along the ground: ankle y ==
  knee y, so the existing ground law holds)
- crouch: legs (55, 75) both; arms (30, 20) both; bend 0.18
- point-right: armR (−90, 0) (arm horizontal, pointing forward); armL
  (10, 8); legs rest (8, 0); bend 0
- run: legL (35, 10), legR (−30, 60); armL (−25, 40), armR (30, 35);
  bend 0.12
- jump: legs (−15, 35) / (−5, 50); arms (−140, −10) both (up); bend −0.02
Pose ids join every pose list (validation, DSL pose verb, players).
Existing 5 poses' values do not move.

## Vertical offset (model)
- `Keyframe.yOff?: number` — stage pixels, negative = up. Absent = 0.
- Sampling: yOff interpolates exactly like x (plain lerp between the
  surrounding keys using the STARTING key's ease; a key without yOff
  contributes 0). Placement: the member's ground point lands at
  (x, groundLineY + yOff) — i.e. ty increases by yOff (down-positive
  stage space). Facing/scale/pose unaffected. Ground CONTACT is the
  author's business when yOff ≠ 0 (airborne frames are the point).
- Canonical JSON: `yOff` emitted only when a key carries it (including 0
  when authored by the jump sugar's landing keys — the sugar writes
  explicit 0s).

## DSL
- `at <t>: <member> jump for <dur> [height <n>]` — sugar writing three
  keys: t {yOff 0, ease: the statement's ease — default smooth for jump},
  t+dur/2 {yOff −height}, t+dur {yOff 0}. Default height 90, dur must be
  > 0, height > 0. The keys are ordinary keys (merge/conflict law applies
  on the yOff field; the mid key carries no ease, the landing key none —
  the arc's easing lives on the launch key; sampling between mid and
  landing uses the MID key's ease = none/plain lerp... NOTE: to keep the
  arc symmetric-smooth, the mid key ALSO carries ease smooth. Both
  choices are pinned here: launch ease smooth, mid ease smooth, landing
  no ease.)
- `pose jump` works as a normal pose statement (tucked legs, arms up)
  with no yOff — author pairs them explicitly when wanted.
- Errors: non-positive dur/height with the values in the message.

## Example + gates
- `examples/v05/the-jump.story` on first-meeting, duration 6: at 1 adult
  pose point-right; at 2 kid pose jump; at 2 kid jump for 1 (height 90);
  at 3.5 kid pose rest; at 4 adult pose rest.
- Samples pinned at t = 0, 1, 2, 2.5, 3, 3.5: kid yOff 0, 0, 0, −90, 0, 0
  (2.5 = mid key exactly); poses per keys; adult pointing at 1..4.
- story_check gains a `yoff` check kind {t, member, field:'yoff', value}.
- One new SVG golden frame: the-jump t=2.5 — kid airborne: ground point
  90px above the ground line, jump pose; adult pointing. Adoption
  protocol.
- Regression: no existing fixture byte moves (yOff absent everywhere in
  prior stories; pose list growth must not renumber/reorder anything —
  pose ids are strings, lists are append-only).
