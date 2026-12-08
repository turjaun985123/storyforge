# hide-and-seek — author friction notes

**Reading declaration:** I read ONLY `DSL.md` (the agent authoring guide).
No SPEC files, no source code, no other repo files were opened. Everything
below comes from the guide plus the task brief.

## What worked

- The §8 worked example transferred almost directly: same scene, same cast,
  and the place-before-walk pattern in reverse (here the kid walks *away*
  from the adult instead of toward them).
- The §5.3 verb table (place/move/walk) and the §6 cast table made the basic
  structure easy: headers, a walk for the kid, a think pause, a walk for the
  adult, rest keys to finish.

## Friction / gaps

1. **There is no actual hiding.** The brief is "hide-and-seek", but v0.1 has
   no props, no occlusion, no crouch/hide pose, and no y verb (§1, §5.4), so
   the "hide" half is only approximated: the kid walks to the right edge and
   waits there in plain sight. Per the guide's own instruction I did not
   improvise syntax — flagging it here instead. A `hide` beat would need
   either a prop to stand behind or a pose the adult can't "see" past.

2. **The kid's scene facing is a trap.** The kid starts facing `left`
   (§6 table), so a naive `kid walk to 950` would have the kid moonwalking
   right while facing left. The guide does warn about this (§5.2, "walk
   direction and facing are independent"), and I added `at 0: kid face right`
   — but it's the kind of thing an author only catches if they read the cast
   table carefully. A walk that defaults to facing the direction of travel
   (with explicit `face`/`facing` as an override) would remove the trap.

3. **No `wait` verb — pauses are implicit and leaky.** The adult's "think"
   pause is just a gap between keys. Worse, the pose *interpolates* across
   the whole gap toward the next key, so after the `think` key the adult's
   hand slowly drifts down toward the first walk pose for ~3 seconds instead
   of holding the think and then setting off. I inserted an extra
   `at 4: adult pose rest` key to bound the drift, but that also lerps.
   A hold semantics (pose holds until the next key's segment "should"
   start) or an explicit `wait` would make pauses read as pauses.

4. **"Together" is not expressible — only absolute x.** The brief ends with
   both characters "together on the right side". There is no relative
   placement ("next to kid"), so I hand-picked 950 for the kid and 880 for
   the adult and trusted they read as side by side. If the presets' widths
   made 70 units overlap or leave a gap, I can't tell from the guide — it
   never gives character widths.

5. **All timing arithmetic is manual.** Duration (12) had to be chosen up
   front and every walk end time (0.5+3 = 3.5, 4.5+3.5 = 8) computed by
   hand to place the follow-up keys. The guide is clear that out-of-range
   times are errors, but nothing helps you budget a timeline; a relative
   form (e.g. sequencing statements) would help for multi-beat stories.

6. **Minor: the adult's first key is defensive boilerplate.** Because the
   scene authors the adult in `wave-right`, any story that wants a calm
   adult must start with `at 0: adult pose rest`. The guide does call this
   out (§6 note), so it cost one line, not a debugging session — but it
   means the scene's authored pose works more like a gotcha than a default.
