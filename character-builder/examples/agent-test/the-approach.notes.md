# the-approach — author friction notes

**Sources read:** I read ONLY `DSL.md` (the StoryForge `.story` DSL agent
authoring guide, v0.1). I did not read any other repo file — no spec files,
no source code, no fixtures. Everything below is friction encountered while
authoring `the-approach.story` from that guide alone.

## What worked

- The §6 scene table plus the §8 worked example were enough to write a
  complete, plausible story without any other reference. The warning in §6
  that the `first-meeting` adult starts in `wave-right` (and waves forever
  unless pinned at t = 0) saved me from a real bug — I pinned the adult to
  `rest` at t = 0 because of it.
- The `move` vs `walk` vs `place` table (§5.3) made verb choice easy.
- §5.2's explanation that a walk starts from the member's tracked x (scene
  x if nothing precedes it) let me rely on the kid's walk starting at 700
  without a `place`.

## Friction

1. **`smooth` placement is the hardest rule in the language.** To make the
   adult's wave *rise* smoothly I could not write
   `at 7.5: adult pose wave-right smooth` — that would smooth the segment
   *after* 7.5 and leave the rise linear. I had to invent an extra hold key
   (`at 6: adult pose rest smooth`) whose only job is to carry the ease for
   the following segment. §4 and §8 do explain this clearly, and I got it
   right, but it is a genuine authoring burden: every smooth transition
   costs an extra, otherwise-meaningless key, and the natural way to write
   it is silently wrong (the guide itself lists this as a trap in §9).

2. **No "hold this pose for N seconds" statement.** A wave is three keys
   (rise key, hold key, settle key), and the hold key doubles as the ease
   carrier for the settle. Nothing in the guide gives a shorthand; I had
   to hand-place the 7.5 / 10 / 11 keys and keep the segment bookkeeping
   straight myself.

3. **Choosing `cycles` for a walk is guesswork.** The guide says a walk
   expands to `4·cycles + 1` keys and describes the pose amplitudes, but
   gives no stride length, step frequency, or resulting speed. For "walk
   180 units in 3 seconds" I picked `cycles 2` arbitrarily; I have no way
   to know from the guide whether that reads as a stroll or a scurry, or
   whether the feet will visibly slide.

4. **No character widths, so "close" is uncalibrated.** The brief says the
   adult "walks toward the kid and stops" and the kid "steps closer". I
   chose adult → 520 and kid → 610 (a 90-unit gap) purely by intuition.
   The guide gives stage width (1080) and cast x positions but never says
   how wide a character is, so I cannot tell whether 90 units is a
   comfortable conversation distance or an overlap.

5. **Pose mirroring under facing is not stated.** The kid faces left and
   waves with `wave-right`. §3.5 says turning "mirrors the whole
   character", so I *assume* the pose mirrors with facing and the kid's
   wave reads correctly — but the guide never says explicitly that pose
   ids are applied in the member's facing frame. If they are not, a
   left-facing kid waving `wave-right` might look wrong, and there is no
   `wave-left` pose to choose instead.

6. **All timing is absolute; retiming is manual.** Every beat time is a
   bare number. If I later want the kid's step to start half a second
   after the adult stops instead of at t = 4, I must recompute several
   numbers by hand, including derived ones (walk end = start + `over`).
   There is no relative/"after" syntax.

7. **The auto-inserted t = 0 hold key (§5.1) needs care with walks.**
   The kid's first statement is a `walk` at t = 4, so the compiler inserts
   a plain `{t: 0}` hold key. That worked out (kid starts from scene
   state), but I had to re-read §5.1 and §5.2 together to convince myself
   the walk would start from the scene x of 700 rather than from some
   default. A one-line example of "member whose first statement is a
   later walk" would remove the doubt.

8. **Duration bookkeeping is entirely on the author.** The story is 11 s
   only because I summed the beats myself; a walk or move ending past
   `duration` is an error I can only catch at compile time. A small
   "compute your timeline" checklist in §10 would help.

## Story summary

`the-approach`, 11 s, scene `first-meeting`: adult pinned to rest at 0,
walks 340 → 520 (0.5–3.5), kid walks 700 → 610 (4–5.5), adult rises
smoothly into `wave-right` (6 → 7.5) and holds it, kid rises smoothly
into `wave-right` (8 → 9.5) in reply, adult settles back to rest
(10 → 11) while the kid is still waving.
