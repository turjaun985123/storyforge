# storm-dance — author notes (Agent B, guide-only)

Brief B: weather + fade cut + dance-a/dance-b alternation + camera
move + dialogue in both scenes, ~40s. Written from DSL.md alone.

## What I did

- Two built scenes, because weather exists only in scene blocks and
  form-mixing (built-in beside built) is an error — so even the
  sunny second scene had to be built by hand.
- Scene 1 `storm-park`: `weather rain`, grey sky, adult + kid caught
  in it (worried faces), a dash toward the tree (two walks), a camera
  push-in, then a camera move back to full stage before the cut.
- `at 14: cut to clearing fade 1.6` — the storm ends offstage during
  the black.
- Scene 2 `clearing`: sun, happy faces, the kid dances
  (dance-a/dance-b alternating every 1s, t=21–28) while the adult
  claps on the odd beats, a camera move into a closer framing for
  the dance, a bow to finish.

## Friction

1. **Weather is all-or-nothing.** I wanted the rain to ease off
   before the cut so the fade felt motivated. There are no
   intensity/wind/rate settings (§6.3 says so plainly, to its
   credit), and the only way to stop rain is to cut to a dry scene —
   so the rain is full-strength at t=13.9 and gone at t=14, hidden
   only by the fade's black. A `weather` that could thin out over a
   scene's last seconds would have made this beat much easier.
2. **The fade does not soften the weather change.** Fade is
   through-black only, peaking for one instant at the cut. That
   works, but I first reached for something like a crossfade and
   had to re-read §3.13 to accept the triangle law.
3. **Cast positions in scene 2 are a trap I nearly fell into.** My
   first draft asserted the kid at the clearing's cast x (520).
   §6.4's state-carry law says tracked members keep their track x
   across the cut — the kid arrives at 760 (where scene 1's walk
   left her) and the adult at 520. The guide states this clearly
   with a worked example, but it means the `cast` x in a later block
   is close to decorative for any member who has moved, and I had
   to compute carried positions by hand for the asserts. A worked
   multi-scene example with a *walk before the cut* (the-outing's
   walk is after its cut) would have saved me a re-read.
4. **Dancing is eight hand-written pose keys.** Alternating
   dance-a/dance-b every second is easy to write but verbose, and
   because poses lerp, the named pose is only exactly true at the
   key instants — every dance assert has to sit exactly on a key
   time (§10 warns about this). A repeat/alternate sugar would
   help, but even within the current language a §7.2 worked dance
   snippet (it exists as a table remark only) would help authors
   copy the pattern confidently.
5. **`camera set` is not a cut.** I initially wrote two `set`s to
   jump from the storm close-up back to full stage; §3.10 explains
   two sets are endpoints of a pan. The `move ... smooth` form did
   what I wanted, but I only discovered the trap by reading the
   section closely — the four camera forms look interchangeable at
   a glance in the grammar block.
6. **`happy` vs `joyful` cannot be distinguished by story_check.**
   Both assert as eyes happy-arc / mouth grin / brows raised; the
   difference is a mouth-openness scalar the face check cannot
   name. My t=30 "joyful" check would pass even if the script said
   `happy`. Not a compile problem, but the assert format (§10)
   silently under-covers the expression library's own distinction.
7. **No reaction to weather on the members themselves.** The guide
   is upfront that weather never touches a member, so "soaked" had
   to be carried entirely by faces + dialogue + the dash. Fine, but
   a wet/shivering beat has no pose to lean on (`shrug` at the
   storm's start was tempting and wrong).
8. **Guide length.** Everything I needed was in DSL.md, but the
   camera section (§3.10) is very long and I had to read it twice
   — once for `move` semantics, once for the clamp — before I
   trusted my zoom numbers. A short "framing recipes" box (member
   at ground 1500, zoom 1.5/1.6) would speed up first use.

## No compiler complaints

Every construct I used behaved as documented: the walk turn law
(kid cast facing left, walking right — turned automatically), the
fade range (1.6 ≤ 4), dialogue windows never overlapping per
member, and the camera clamp never bit at the centres I chose
(checked against the §3.10 ranges for zooms 1.5 and 1.6).
