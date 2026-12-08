# the-lost-kite — author friction notes (Agent A, Batch 22)

Written after authoring `the-lost-kite.story` from DSL.md alone.
Honest list, roughly in the order I hit things.

## The big one: there is no kite

- The brief is *about* a kite, and the prop registry (§6.3) has nine
  kinds — tree, house, rock, bush, table, chair, lamp, box, fence —
  and no kite, no string, no held object of any kind. Characters
  cannot hold anything, ever: no prop can attach to a member, move
  with a member, or leave the ground.
- So the story's central object is never on stage. My workaround:
  the kid's `point-right` arm reads as "holding the string up",
  the kite's existence lives entirely in dialogue, and the gust
  beat is a `jump` + `surprised` face. It works as pantomime, but
  "the wind takes it" has no visual event — nothing flies away.
  A kite that could rise, drift and drop would need either a prop
  with a track or a member-like object; the language has neither.
- Related: no weather at all. No clouds, no wind lines, no rain.
  The park sky is a bare colour band plus an optional sun disc.
  The gust is pure dialogue ("Oh no! The wind!").

## Brief deviation I chose, and why

- The brief says "adult returns with a repaired kite". I kept the
  adult on stage repairing at a table instead of exiting and
  returning. Reasons: there is no exit/enter helper — leaving means
  walking to an off-stage x by hand and timing the return walk
  myself — and the repair beat (think → crouch at the table →
  "All fixed!") reads better in view. The story still has the
  repair and the happy re-flight; the adult just never leaves.
  Flagging it as a deliberate deviation, not a silent one.

## Things I wanted to express and couldn't

- **Time passing.** Home repair happens in real time (~15 s of
  crouching). There is no fade, dissolve, or "later…" device —
  cuts are hard only. A line of dialogue does the work instead.
- **A gradual mood change.** Expressions are steps (§3.11): the
  kid is surprised at t=10 and fully `sad` at t=12, as a cut.
  A slow droop from shock to sadness is not expressible.
- **Camera follow.** The final zoom (§3.10) had to be aimed by
  hand at the kid's fixed ground point (600, 1150). If the kid
  had still been moving, I would have had to compute where he
  stops and aim there. I also had to check the §3.10 clamp ranges
  by hand for zoom 1.8 to be sure (600, 1150) is a legal centre —
  the guide gives the formula, but a worked "frame member X"
  shortcut would remove a whole class of arithmetic slips.
- **Looking up.** The kid flies a kite while staring straight
  ahead. There is no look-up pose and no head-tilt control;
  `point-right` is the closest "arm raised" pose, and the
  `thinking` expression's shifted gaze is the only gaze control,
  and it looks sideways, not up.
- **Two-handed anything.** Poses are whole-body library entries
  (§7.2); holding a string with both hands, carrying a kite back
  inside, hugging in the happy ending — none of these exist.
  The ending hug I wanted at t≈43 became a wave and a "Thank you!".

## Guide gaps (things DSL.md does not tell an author)

- **The `.assert.json` format is nowhere in the guide.** §10's
  workflow covers write → compile → preview → export, and never
  mentions `story_check` or assertion files at all. My assert
  file's check shapes (field names like `yoff`, `scene`, `say`
  with a `text` field, camera checks) are my best inference from
  the verb semantics, not something the guide documents. If the
  shapes are wrong, that is a guide bug, not an author bug.
- **Multi-scene member seating (§6.4) took three readings.** The
  state-carry law is well explained with the outing example, but
  the practical consequence — "after a cut, a member lands at its
  *tracked* x, not its new cast x, if any earlier key completed
  that field" — is easy to get wrong. I stopped reasoning about
  it and wrote explicit `place` statements at both cuts
  (`at 16: kid place 640`, `at 31: kid place 600`) so the kid's
  position is deterministic regardless of how key completion
  interacts with my earlier pose/face keys. A one-line rule of
  thumb in §6.4 ("place members explicitly at a cut if you care
  where they stand") would save every author this worry.
- **Which fields a first key "completes"** is mentioned (§5.1,
  §6.4) but never enumerated in one place. I could not tell from
  the guide alone whether my `at 0: kid pose point-right` key
  also pinned the kid's x for the rest of the story. (It mattered
  for the home-scene seating; see the `place` workaround above.)

## Smaller frictions

- **Walk cycles must be an integer.** Kid walks 160 units at
  home; the §7.4 stride table says ≈73.9/cycle, so the true
  figure is 2.17 cycles. I rounded to 2 and accepted slightly
  long strides. The pacing table itself is genuinely helpful —
  one of the guide's best sections.
- **`say` lines for one member may not overlap, including the
  adult's back-to-back lines at t=10.5 and t=13.** They only
  *touch* (2.5 s from 10.5 ends exactly at 13.0), which §3.9
  allows, but I had to do the interval arithmetic by hand for
  every line. No complaint about the rule — it caught a real
  overlap in my first draft — just noting the bookkeeping load
  in a 45 s story with 10 lines.
- **Scene blocks all sit at the top of the file.** With three
  scenes, the park/home/yard blocks are ~25 lines before the
  first beat. Fine, but the yard block is written long before
  its first use at t=31; I kept scrolling. The guide is clear
  that this is required, so this is a language observation,
  not a guide complaint.
- **Prop scale semantics** ("scale is the prop's on-stage height
  in hundreds of units", §6.3) is stated well, but for non-house
  props I had no sense of sensible scales — is a tree at scale 1
  (100 units tall) absurdly small next to a ~408-unit adult?
  By the stated law, yes it would be; I left trees at default
  scale anyway because the guide gives no per-kind guidance and
  the homecoming example only scales the house. Some typical
  scale per kind in the §6.3 table would help.
- **The adult's scene pose trap** (§6) did not bite here because
  custom casts default to `rest` — worth saying the custom-scene
  path is noticeably friendlier than `first-meeting`'s frozen
  wave. I used custom scenes for all three blocks partly for
  that reason, and partly because I needed three distinct places.

## What worked well

- The expression table (§3.11) and the named expressions made
  the emotional beats — joyful → surprised → sad → happy →
  joyful — a five-line authoring job. The granular form was not
  needed once.
- `jump` as sugar (§3.12) is exactly the right abstraction for
  both the gust startle and the celebration hop.
- The §6.4 worked example (the-outing) is a near-perfect template
  for a multi-scene story; my file's skeleton follows it openly.
- The §9 error table let me pre-check my own script for the
  traps (overlap, cut at 0, same-aspect face conflicts) before
  ever compiling.
