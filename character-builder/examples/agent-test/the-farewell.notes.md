# the-farewell — author friction notes

**Sources read:** I read ONLY `DSL.md`, as instructed. No other repo file
was opened. Everything below is friction encountered while authoring from
that guide alone.

## What worked well

- The scene cast table (§6) gave me member ids, scene x positions, scene
  poses, and facings in one place — I never had to guess a starting state.
- The warning in §6 that `first-meeting`'s adult starts in `wave-right`
  (and waves forever without a `t = 0` pose key) directly shaped my first
  line. Without that note the story would have been wrong.
- The ease rule (§4) and the destination-key trap (§9) are stated clearly
  and the worked example (§8) demonstrates both halves. I could plan the
  wave timings with confidence.
- The `pose ... facing <dir>` suffix (§3.2) let me turn the adult back
  and start the smooth wave segment in a single key.

## Friction

1. **No smooth arrival right after a walk.** Ease lives on the key that
   *starts* a segment, and the key immediately before a post-walk pose
   key is a generated walk key (always `linear`). So the adult's first
   move after arriving — rising into the wave — could not be smoothed
   directly. Workaround: insert an intermediate `pose rest smooth`
   key at 4.5 and put the wave at 5.5. The guide explains the ease rule
   thoroughly but never calls out this walk-then-gesture case; a short
   note ("to gesture smoothly after a walk, add a rest key first")
   would have saved real thought.

2. **Holding a pose is implied, never stated as a technique.** There is
   no wait/hold verb, and §3.2 does not say that repeating the same pose
   creates a hold. I inferred it from the worked example (§8, line 6:
   "the 1.5 → 4.5 segment is a hold: same pose at both ends"). One
   sentence in §5.1 would make this explicit instead of example-only.

3. **`wave-right` on a left-facing member is under-described.** The kid
   faces left the whole story. §5.1/§3.5 say facing mirrors the whole
   character, so I used `wave-right` and trusted the mirror — but the
   guide never says outright that `wave-right` is still the correct
   (and only) wave for a left-facing member, or which arm the viewer
   sees raised. A one-line note in §7.2 would remove the doubt.

4. **Turning must be sequenced around the walk, and the guide's
   file-order tracking rule is the only warning.** The adult had to
   `face left` *before* the `walk` statement in file order so the walk
   keys would carry `facing: 'left'` (§5.2). That rule is documented,
   but it is subtle: statement order in the file silently changes the
   compiled walk even when the times are identical. An example of a
   turn-then-walk sequence (not just place-then-walk) would help.

5. **No way to pause mid-walk or turn while walking.** The farewell
   beat "walks away, stops, turns back" forces three separate
   statements with hand-computed times (walk end = 1 + 3 = 4, turn at
   4.5). That is workable, but the arithmetic is entirely on the author;
   the guide gives no shortcut or relative timing. Acceptable for v0.1,
   worth recording.

## Summary

The brief was fully expressible in v0.1 — no invented syntax needed.
Total friction was low; items 1 and 2 cost the most thinking, and both
are documentation gaps rather than language gaps.
