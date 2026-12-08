# first-day — author friction notes

Written from DSL.md only. The story compiled cleanly in my head
against the guide; the friction below is real, in the order I hit it.

## What I wanted to express but couldn't (or only awkwardly)

1. **No second child character.** The brief asked for a friend "from
   another preset", smaller-scale. §7.1 has exactly one child preset
   (`kid`), and the guide stresses "a preset is an identity — never
   expect two different characters from one preset id", so casting a
   second `kid` would clone Sam. My workaround: `pal` is a
   `tall-slim` scaled to 0.65 (`at 0: pal scale 0.65`). It satisfies
   the brief literally, but a scaled-down lanky adult is an odd
   classmate, and a classroom of distinct children is effectively
   impossible today. A second child-shaped preset (or per-cast
   proportion tweaks) is the single biggest casting gap I found.

2. **Cast lines can't set scale or a starting expression.** To make
   Pip smaller I needed an `at 0:` statement for a character who
   doesn't appear until t = 19 — legal (member ids are story-wide),
   but it reads strangely and scatters character setup away from the
   cast line. Same for Sam's opening mood: `cast` takes pose and
   facing but no face, so the worried open is a separate
   `at 0: kid face worried` statement rather than part of his
   introduction.

3. **Tracked x carries across a cut — re-entry needs a `place`.**
   §6.4 documents this honestly, but it still surprised me in
   practice: Sam walks out of home at x = 1010, and without
   `at 19: kid place 90 facing right` he would have entered the
   schoolyard at 1010 (past the tree) instead of at his school cast
   position of 120 — actually not even at 120, at his *tracked* x.
   Every scene change for a moved character needs this manual
   re-seating. A `cut` variant (or a cast-line flag) meaning
   "re-enter at cast position" would remove a whole class of
   author errors.

4. **Half the cast's widths are "not yet measured".** §7.3 pins
   widths only for `regular-adult` and `kid`; `tall-slim` is
   explicitly unmeasured, so Pip's spacing against Sam (I used 220
   units between ground points) is a guess — and Pip is scaled 0.65,
   which presumably shrinks his width too, but the guide never says
   how scale interacts with the width table.

5. **The school is a big house.** The 9-prop registry (§6.3) has no
   school, flag, sign or gate — the schoolhouse is `prop house ...
   scale 3`. It reads fine as "a building", but any story set at a
   recognisable institution, shop, station etc. hits this wall.

6. **Expressions are cuts, not transitions.** Sam goes worried →
   happy in one frame at t = 29.5. Narratively I wanted him to warm
   up over a second or two of Pip talking. §3.11 is clear that v1
   has no face transitions, so I timed the cut to his reply line —
   acceptable, but a slow blend (or an intermediate granular step —
   I considered `face mouth smile` at 28 as a "brave face" beat)
   would serve emotional beats better.

## Smaller frictions

7. **The assert-file format is not in the guide.** I was asked for a
   story_check `.assert.json`, but DSL.md never documents its
   schema — check kinds, field names, or tolerance fields. I wrote
   `first-day.assert.json` in the shape the guide's vocabulary
   implies (`scene`/`face`/`say`/`x`/`pose`/`ground`/`yoff`/
   `camera` checks), but I was guessing; if my field names are
   wrong, that's a guide gap, not an author error. The authoring
   workflow (§10) covers compile → preview → export and never
   mentions assertion files at all.

8. **Walk pacing is per-preset homework.** §7.4's table made it
   doable (Sam: 450 units ≈ 6 kid-cycles; 390 units ≈ 5), but I had
   to do stride arithmetic twice for two walks, and Pip never walks
   partly because a scaled tall-slim's stride at scale 0.65 is
   anyone's guess — does scaling change distance-per-cycle? The
   guide doesn't say.

9. **Caption law forced dialogue staggering.** Because the caption
   shows only the latest-started active line (§3.9), Mum's
   encouragement and Sam's reply could not overlap at all without
   one hiding the other. Fine once known, but it's a real
   choreography constraint the brief's "friendly" back-and-forth
   kept bumping into.

10. **Mum's wave is a held pose, not a wave.** `wave-right` is a
    static raised arm (§6's warning about frozen scene poses
    generalises): from t = 13 she holds it, motionless, until the
    cut removes her at 19. A repeated small pose alternation could
    fake waving, but nothing in the guide suggests that idiom.

## What worked well

- Multi-scene blocks + `cut` (§6.4) were exactly as documented,
  including the worked example's state-carry checkpoints — Sam's
  happy face surviving the cut needed no extra work.
- The expression table (§3.11) maps one-to-one onto the brief's
  worried → happy arc, and the granular form is a genuinely useful
  escape hatch.
- The camera clamp ranges (§3.10) are spelled out numerically, so I
  could verify my closing zoom (590, 1180 @ 1.4) was inside the
  legal range before writing it — more guides should do this.
