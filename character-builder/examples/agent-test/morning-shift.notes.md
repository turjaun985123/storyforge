# morning-shift — author friction notes

**Reading compliance: I read ONLY `DSL.md` from the repository. No other
repo file was opened. Everything below comes from authoring against that
guide alone.**

Story: `morning-shift`, duration **12s**, scene `worker-at-dawn`.
Beats: place at left (x 120, rest) → walk to mid-stage (540) → settle →
think (held) → walk on to the right (950).

## Friction

1. **The worker's scene pose is a frozen stride.** `worker-at-dawn` starts
   the worker in the `step` pose, and §3.7 says a `place` key carries the
   member's scene pose. So a placed worker who is supposed to *stand*
   before walking would stand frozen mid-stride. I had to add
   `at 0: worker pose rest` (merged with the `place` key) to get a
   natural stand. §6 warns about the analogous trap in `first-meeting`
   (the adult waves forever), but does not flag this one — a per-scene
   "starting pose is a motion pose" warning would help.

2. **You cannot smooth the segment that leaves a walk.** Per §4, `smooth`
   shapes the segment starting at the key it lands on, and walk keys are
   always `linear` and compiler-generated — so there is no way to put a
   smooth ease on the walk's final key. To smooth my rest → think
   transition I had to insert an intermediate key
   (`at 5: worker pose rest smooth`) whose only job is to carry the ease.
   §4's table covers pose/move/walk in isolation but never discusses
   transitions *out of* a walk into a pose.

3. **"Hold a pose for N seconds" is not what a single pose key does.**
   §5.1 says the pose lerps between keys, so a lone `think` key at 6.5
   with the next key at 8.5 spends the whole 2 s transitioning *away*
   from think — the member only truly holds a pose after the *last*
   key. My first draft had him "thinking" for 2 s while actually
   blending out of it the entire time. The fix is a duplicate key
   (`at 8.25: worker pose think`) so the pose is constant across the
   hold, but the guide never states this pattern; §8's wave hold works
   only because the same trick is used there (wave-right at 1.5 *and*
   4.5) without the reason being called out as a general rule.

4. **Authored statements vs generated walk keys at the same `t`:
   unspecified.** §5.1's merge/conflict rule is stated for two authored
   statements. Whether a `pose` statement at exactly a walk's end time
   merges with, overrides, or conflicts with the generated final walk
   key is not said. I avoided authoring anything at t = 4.5 or t = 8.5
   (the walk boundaries) rather than guess.

5. **No sense of character width when picking x positions.** The guide
   gives the stage width (1080) and scene x values, but nothing about
   how wide a character is or what x range keeps one fully on stage.
   "Walks in from the left side" had to be guessed: I used x 120 (start)
   and x 950 (end) as safe-looking margins, with no way to know if the
   worker is near the edge, half off it, or oddly far from it.

6. **No `wait` verb (minor).** Pauses exist only as gaps between
   statements whose endpoints happen to hold still. That works, but a
   first-time author looks for a hold/wait construct; §5.3's verb table
   could state explicitly that gaps *are* the pause mechanism.

## What worked well

- §5.2's tracked-x / tracked-facing explanation for `walk` was clear —
  the `place` before the first walk and relying on carry-forward for
  the second walk's start (540) both behaved as documented.
- The §4 ease rule ("smooth describes the motion that begins at the key
  it ends up on") is counterintuitive but stated plainly enough, with
  the destination-key trap called out, that I could apply it correctly.
- §6's cast table (ids, scene x, scene pose, facing) had everything
  needed to write against the scene without seeing it.
