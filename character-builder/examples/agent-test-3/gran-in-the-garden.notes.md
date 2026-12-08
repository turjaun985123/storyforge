# gran-in-the-garden — Author D friction notes (Agent Test Round 3)

Written from DSL.md alone. The story: kitchen (room) → garden
(outdoors) → parlour (evening room); gran/kid/youngster; the kid
holds the watering-can outdoors and kneels at the flowers; gran
sits in both rooms; gran's t=13 line spans the t=14 cut.

## What worked cleanly

- The multi-scene skeleton (§6.4's worked example) mapped almost
  one-to-one onto a three-block story. Adding a third block and a
  second cut needed no new knowledge.
- The interiors paragraph (§6.3) is complete for a first room:
  `wall`, the indoor floor default, the sun error, and the raised
  `window` placement (with a worked `at 280 1200 scale 1.6`
  example) were all I needed.
- The youngster's resting face is stated in §7.1's prose
  (happy-arc / smile / raised), so I could assert it at t=0 —
  good, because §10's face-check example only shows the registry
  default face.
- Kid walk pacing: the per-preset stride table (§7.4) made
  `cycles 2` for a 120-unit kid walk an easy, confident choice.

## Friction

1. **Dialogue spanning a cut is only stated in §6.4, not in
   §3.9.** The `say` section never mentions cuts; I planned the
   spanning line from §6.4's "Dialogue and camera are global
   too" paragraph. A one-line cross-reference in §3.9 ("a line
   may span a cut — §6.4") would save a hunt, especially since
   the brief's requirement reads like an edge case.

2. **Later-scene cast `x` is silently overridden for tracked
   members, and there is no clean way to re-seat at a cut.**
   Gran has pose keys from t=1, so her tracked x (420, kitchen)
   follows her into the garden and the parlour; the garden
   block's `cast elder as gran at 300` and the parlour's
   `at 380` do nothing for her. §6.4 states this law plainly
   and the-outing demonstrates it for the kid, so I authored
   *to* the law (and asserted x=420 in the parlour on purpose).
   But the cast lines still *read* as positioning, and the only
   remedy the guide offers is a `place` at the cut time. A
   sentence in §6.4 like "to re-seat a tracked member at a cut,
   `place` them at the cut time" would close the loop — I had
   to infer that remedy from §3.7 myself.

3. **The `pose … in` collision rule bit during planning.**
   I wanted the kid to arrive at `kneel` at t=20 over a full
   second after the walk ends at t=19 — but §3.2 makes a start
   key landing exactly on a generated walk key an error, and
   t−1 = 19 *is* the walk's final key. The guide states the
   rule and §4 repeats the caution, but neither says what to
   do instead. I shortened the arrival to `in 0.5` (start key
   at 19.5, safely after the walk). A worked "first gesture
   after a walk" example using a non-pose verb (kneel, not the
   wave in §4) would help.

4. **`sit` + `chair` still reads wrong on paper.** The guide
   is honest that `sit` seats a member on the ground line in
   front of the chair, not on it — but in a kitchen scene this
   is the first thing a reader will try, and both of my rooms
   lean on it. Not a guide gap exactly (the law is stated
   twice), just the sharpest remaining modelling edge for
   interiors: no stool-height seat exists.

5. **"Evening room" has no vocabulary.** The brief's third
   scene is an evening variant of a room. The guide gives me
   wall colours and a `lamp` prop and nothing else — no dusk
   wall guidance, no statement that an evening room is just a
   re-coloured room. I picked a dusky wall (`#CDB4DB`) and a
   lamp and hoped; a single sentence in the Interiors
   paragraph ("an evening room is the same room with darker
   colours and a lamp") would confirm the idiom.

6. **Held prop + kneel is untested territory in the guide.**
   The watering beat is `hold watering-can` + walk + `kneel`.
   §3.14 says the prop is rigid at the right-hand anchor, so
   the can should tip with the kneeling arm — but no example
   anywhere combines `hold` with a non-standing pose, so I am
   trusting the composition of two sections rather than a
   shown result. A line in §3.14 ("the held prop follows the
   hand through any pose, including kneel and jump") would
   settle it.

7. **Minor: presence variation is easy to do by accident.**
   Young is not cast in the garden block, so he vanishes for
   16 seconds and returns in the parlour. §6.4 covers this
   ("not drawn"), and I did it deliberately — but nothing in
   the guide warns that *forgetting* a cast line in one block
   silently removes the character for that whole scene. A
   warning sentence would be cheap insurance for authors.

## No invented syntax

Everything in the story is a verbatim form from §3/§6.3/§12.
Nothing in the brief was inexpressible: the spanning line, the
held can outdoors, kneel, sit, and three-scene cast variety all
had documented forms.
