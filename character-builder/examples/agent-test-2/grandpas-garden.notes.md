# grandpas-garden — author notes (Agent D, DSL.md only)

Brief check: 45 s, 3 custom scenes (`garden-morning` → `garden-growing` →
`garden-grown`), elder + kid plant a seed together (grandpa `kneel`, kid
`crouch`, both arriving with `pose … in 1.5 smooth`), time passes via a hard
`cut`, the grown scene carries visibly more/larger props, the kid turns
`joyful` (with a celebration `jump`), and the elder speaks the closing line,
timed to end exactly at t = 45. Everything was authored from DSL.md alone.

## What worked well

- Multi-scene blocks + `cut` (§6.4) did exactly what the brief needed:
  "same garden, later" is just a second and third block with bigger prop
  scales and warmer light, and the state-carry law meant I never had to
  re-state the kid's position or face after a cut.
- `pose <id> in <dur> smooth` (Pattern B) made the kneel/crouch planting
  beat and the standing back up trivial to time; I never had to hand-place
  an ease on an earlier key.
- The walk-pacing table (§7.4) gave concrete cycles per preset (kid ≈ 74
  units/cycle, elder ≈ 110), so walk choices were arithmetic, not vibes.

## Friction — specific and honest

1. **The `.assert.json` format is not in the guide.** DSL.md documents the
   `.story` language exhaustively but never shows a `story_check`
   assertion file: no field names, no check kinds, no example. I inferred
   the shapes (`field: "pose" | "say" | "face" | "x" | "scene" | "yoff" |
   "camera"`, `value`, `tol`) from the semantics the guide does describe.
   The `camera` check in particular is a guess at the field layout. An
   authoring guide that asks for assertions should pin their format.
2. **No garden props.** The 9-kind registry has no flower, sprout,
   seedling, watering can, or seed packet. Growth is faked by re-casting
   the same `tree`/`bush` props at larger scales in later scene blocks,
   and the "seed" itself is a `box` at scale 0.5 plus dialogue. A `flower`
   kind (and a small sprout stage for `tree`) would serve a whole genre
   of stories.
3. **Props cannot change inside a scene.** A prop's scale/presence is
   fixed per scene block, so "the plant grows" is only expressible as a
   cut to a re-dressed scene. That worked here (the brief wanted a cut
   anyway), but a story wanting growth *while the camera watches* has no
   way to say it — no prop verb exists at all.
4. **No time-passing device.** A cut is instant and hard (§3.13). For
   "weeks later" I leaned on changed sky/sun colours and bigger props;
   there is no fade, dissolve, or even a sanctioned "hold on an empty
   stage" idiom in the guide.
5. **Planting is pantomime.** Characters cannot hold anything, so the seed
   is never in anyone's hand; `kneel` + `crouch` + "In it goes, little
   one." carries the whole beat. Poses are whole-body only (§7.2), so
   there is no way to keep the kid standing but reaching down.
6. **Elder width is unmeasured.** §7.3 honestly lists `elder` (and three
   other presets) as *not yet measured*, so the grandpa↔kid spacing
   around the planting spot (430 / 580, seed box at 505) is a guess that
   they read as "together" without overlapping. The one number I needed
   for this exact brief is one of the missing ones.
7. **`joyful` vs `happy` is nearly unassertable.** They differ only in
   scalar settings (grin openness, brow raise), not in style ids, so a
   style-based face check cannot tell the kid's Act-3 `joyful` from
   `happy`. My assert at t = 32 pins the shared styles and cannot prove
   the stronger expression is the one on screen.
8. **Repeating cast lines per block is verbose but load-bearing.** The
   same two members are re-cast in all three blocks with identical lines;
   the guide's warning that tracked state seeds from the *opening* block
   (§6.4) is what makes this safe, but a first-time author could easily
   "tidy up" later blocks' positions and be surprised. A worked
   three-scene example in the guide (it has two) would help.
9. **Caption length has no guidance.** §3.9 explains overlap and the
   latest-start caption law precisely, but says nothing about how much
   text fits a caption or reading speed. The closing line is long; I
   gave it 3.5 s and ended it exactly at the story's end on faith.

No compiler bugs suspected: every construct I used is documented in the
guide, and the two traps I nearly fell into — a `say` line ending after
its act (kept inside by construction) and face-key/x-key completion
across the cut (kid's t = 3-style early keys carry x forward, §6.4) —
are both covered by the guide's own warnings.
