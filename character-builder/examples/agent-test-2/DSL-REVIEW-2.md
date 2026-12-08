# DSL Guide — Cold Review #2 (Batch 22, agent-test round 2)

**Method.** One cold read of `DSL.md` (all 12 sections), nothing else —
no specs, no source, no fixtures — then the four episode briefs from
`SPEC-EPISODE.md` attempted against the guide alone. Every finding below
is something a fresh author agent would hit while trying to write a
40–45 s multi-scene episode from this guide and only this guide.
Severity: **BLOCKER** = the deliverable/brief cannot be completed as
specified; **MAJOR** = the brief pins something the guide leaves to
guessing; **MINOR** = friction, traps, paper cuts.

**Headline.** The language reference itself is in good shape — every
verb the briefs need exists and is documented with its failure cases.
The gaps are no longer in the grammar. They are in (1) the deliverable
around the script (the assert file is undocumented), (2) reference data
(heights, most widths), and (3) a few multi-scene corners the prose
hasn't caught up with — above all, what seeds the track of a member who
is cast only in a later scene.

---

## Top findings (cross-cutting)

### T1. BLOCKER — The guide never mentions `story_check` or the assert file

The episode briefs require a `.assert.json` in "story_check format"
with ≥10 checks per story. `DSL.md` contains **no occurrence** of
"assert", "story_check", or any check format — not in §10 (Authoring
workflow), not anywhere. §10's loop is write → compile → fix → preview
→ export; there is no step where an author writes assertions, and no
section a fresh agent could consult to learn the check kinds (what
fields a check has, what can be asserted — x? pose? face? scene?).
From this guide alone, the assert deliverable is **impossible to
produce in the required format**; the author can only invent a JSON
shape and hope. Either the guide needs a section on writing checks, or
the brief's assert requirement needs a companion document — as written,
the two documents disagree about what an author needs to know.

### T2. BLOCKER/MAJOR — A member cast only in a later scene has no defined track seed

§5.1: a missing field on a first key "falls back to the member's scene
state (its scene pose, x, scale 1, scene facing)". §6.4 patches this
for multi-scene stories: "Tracked state seeds from the *opening*
scene's cast line, and a member's first key is completed with the
tracked values at its creation."

But a member who is **not in the opening scene at all** — cast only in
scene 2 — has no opening-scene cast line. The guide never says what
their first key is completed with: their own (later) scene's cast
line? Nothing (an error)? The same hole appears twice more:

- §5.1's inserted `{t: 0}` hold key for "a member with statements but
  none at t = 0" — completed from *which* scene's state for a
  scene-2-only member?
- §3.7: a `place` key "also carries the member's scene pose id" —
  *which* scene's pose when the member is cast with different poses
  in different blocks, or placed before its scene is active?

This is not an exotic corner: **Brief B's new friend exists only in
the school scene**, so the brief's central character walks straight
into the one seeding case the guide doesn't define. (See B2.)

### T3. MAJOR — No character heights anywhere; widths for only 2 of 6 presets

§7.3 gives widths for `regular-adult` and `kid` only; the other four
are "honestly **not yet measured** — do not invent a number for them."
Heights are not given for **any** preset, in any section. Consequences
for the briefs:

- **Camera work (Brief A's final zoom):** §3.10's clamp math is exact,
  but aiming a close-up needs to know where a character's head *is*.
  The guide's single worked framing is the `first-meeting` adult at
  centre (340, 1100), zoom 1.6. For the kid — shorter, by an amount
  stated nowhere — the author copies the adult's numbers and guesses.
- **Spacing (Briefs B and D):** §7.3's non-overlap rule needs
  half-widths. Brief D stands the `elder` next to the `kid` to plant
  a seed; the elder's width is one of the unmeasured four, and the
  guide forbids inventing it. The author's only recourse is §10's
  visual preview loop — for a number the guide's own §7.3 says is the
  way to pick x positions.

### T4. MAJOR — Props are frozen at block time, and the guide never says so

Props exist only as scene-block lines. No verb moves, adds, removes,
or resizes a prop mid-scene, and §12's verb list confirms none exists —
but the guide never states the consequence plainly: **within a scene,
the set dressing is a photograph.** The only way to change it is a
`cut` to a different block. An author who needs an object to appear,
vanish, or be carried will search §3 in vain and find the fact only by
exhaustion. Related: there are **no held/carried objects at all** —
hands cannot hold anything, and no section acknowledges the category.
Both points land hardest on Brief A (see A1).

### T5. MAJOR — Can a story mix a built-in block with a built block? The guide implies yes, shows never, and it matters

§6.4: a story writes "several scene blocks — each a built-in
`scene <id>` line or a built scene (§6.3)". §1: "a single scene
*block* is always one form or the other, never a mix." Read together,
mixing forms *across* blocks in one story appears legal — but no
worked example anywhere in the guide does it (§6.4's example is two
built blocks; §8 is one built-in), and §6.3 still frames the block as
a replacement: "Replace the `scene <scene-id>` line with a block."
Brief B is the natural mixing case — `first-meeting` as home, a built
school scene — and a cautious author cannot tell from the guide
whether that script is legal or an error. One sentence in §6.4 would
settle it; right now the two sections pull in opposite directions.

---

## Brief by brief

### Brief A — "the-lost-kite" (45 s, 3 scenes)

**Verdict: writable, except the kite.** Every beat except the title
object maps to a documented verb: park/home as built blocks (§6.3),
`cut` (§3.13), `face surprised` (§3.11), `jump` (§3.12), dialogue
(§3.9), a final camera move (§3.10). The stuck points:

- **A1. MAJOR — The kite has no representation, at any beat.** It is
  not one of the 9 prop kinds (§6.3 table), props can't move or be
  held anyway (T4), and §1's hard limits are the author's only
  guidance: "If a story needs something beyond that, it cannot be
  expressed — say so instead of improvising syntax." So "kid flies a
  kite", "wind takes it", and "adult returns with a repaired/new
  kite" are all dialogue-and-gesture only. The guide offers no
  sanctioned pattern for "object the scene is about" — no held item,
  no stand-in guidance (e.g. "a `box` reads as a parcel, never as the
  thing itself"). An honest author flags it in their notes; the guide
  could have warned them in §1 or §6.3 that *objects in hands* are
  outside the language entirely.
- **A2. MINOR — The final zoom is a documented trap, easy to fall
  into anyway.** §3.10: "a lone `set` at t = 2 frames the *whole*
  story that way, not just the part after t = 2" — camera state
  before the first key is that key's state. An author who writes
  only `at 40: camera move …` is safe (move tracks from the static
  default), but one who writes a lone late `set` zooms the entire
  episode. The guide does state this — credit — but the brief's
  exact requirement ("camera zoom on the final beat") is the
  sharpest form of the trap, and §3.10 never walks a
  zoom-only-at-the-end example.
- **A3. MINOR — Framing the kid's close-up needs the kid's height**
  (T3). The final beat presumably frames the kid (happy ending);
  §3.10's one worked centre is for the adult.
- **A4. MINOR — "Adult returns" is fine, but only via facts scattered
  across three sections:** exits are §5.1's one sentence ("An `x` may
  be any number… Entrances and exits use this"), re-entry across a
  cut is §6.4's re-seating law. No section connects them into an
  exit-and-return pattern.

### Brief B — "first-day" (40 s, 2 scenes)

**Verdict: the hardest brief to write from this guide — its central
device (the friend) hits three gaps at once.**

- **B1. MAJOR — "A second kid-scale character via another preset"
  cannot be satisfied as specified.** §7.1 lists exactly one child
  preset (`kid`). The alternatives the guide leaves:
  - Cast `kid` twice under two ids — legal per §6.4's same-id/
    different-id law, but §7.1 warns "A preset is an identity: the
    same preset always builds the same character," and §11 adds that
    presets don't differ in face styles either. The friend would be
    the kid's identical twin, indistinguishable in every frame.
  - Cast another preset — but no other preset is child-proportioned,
    no heights are given to judge "kid-scale" (T3), and `cast` lines
    have **no scale option** (§6.3 cast grammar: preset, id, x,
    pose, facing — that's all). Shrinking an adult preset requires
    an `at 0: friend scale …` statement, a technique the guide never
    mentions for this purpose, with no guidance on what value reads
    as a child.
  The brief says "via another preset"; the guide gives the author no
  way to pick one confidently.
- **B2. BLOCKER-adjacent — The friend's track seed is undefined**
  (T2). The friend is cast only in the school block. Their first
  key's completion values, their inserted `{t: 0}` key, and what a
  `place` would carry for them are all outside what §5.1/§6.4 define.
  The author must guess the model — and a wrong guess changes where
  the friend stands when the school scene opens.
- **B3. MAJOR — Mixing `first-meeting` (home) with a built school
  block is exactly the T5 ambiguity.** Choosing two built blocks
  instead dodges it, but then "home" must be built by hand too —
  the guide never tells the author which choice is safe.
- **B4. MINOR — There is no school.** The prop registry (§6.3) has
  `house` ("Home exteriors") and no building that reads as a school,
  no sign, no text-bearing prop (text exists only as captions,
  §3.9). The school is a `house` prop plus a dialogue line saying
  so. The guide doesn't acknowledge stand-in dressing anywhere.
- **B5. MINOR — The `first-meeting` home option carries the frozen-
  wave trap.** §6 does warn: an `adult` with no statements "holds
  the frozen `wave-right` pose… for the whole story". The warning
  exists — but it sits in a note *after* the §6 tables, and Brief B
  is precisely the case (adult present at home, story about the kid)
  where an author skimming cast tables walks into it.

### Brief C — "the-rainy-day" (40 s, 2 scenes)

**Verdict: writable; the setting fights the backdrop model.**

- **C1. MAJOR — There are no interiors.** §6.3: "A custom scene's
  background is always the horizon kind (sky band + ground band +
  optional sun) — there is no flat-background line." The brief is
  *indoors*: two characters stuck inside while it rains. The guide
  clearly contemplates rooms at the prop level (`table`: "Rooms,
  markets, tea stalls"; `chair`: "Rooms, verandas") but never tells
  the author how to make a horizon backdrop read as a room — which
  `sky` colour is a wall, where the `horizon` line should go, or
  whether a `sun` should be omitted. Weather is likewise absent and
  unmentioned: no rain, no window prop; "rainy day" is establishable
  only by dialogue. An author can fake it (dark sky colour, lamp
  prop), but every choice is invention the guide neither blesses
  nor warns about.
- **C2. MINOR — `think` vs `thinking` is a naming trap the guide
  never flags.** The brief's beat is "one has an idea (thinking →
  happy)". The guide has a **pose** `think` (§7.2) and an
  **expression** `thinking` (§3.11) — different verbs, near-identical
  names, no cross-warning in either section (§3.11 carefully
  disambiguates `face` the expression from `face left|right`, then
  leaves this one). `at 5: kid pose thinking` and
  `at 5: kid face think` are both errors; the diagnostics (§9) would
  recover the author, but a one-line note in §3.11 would prevent it.
- Everything else in C is well served: `sleepy`/`worried`/`joyful`
  are all in §3.11's table with the right "Reads as" glosses, and
  the indoor game is a §3.12 `jump` plus pose keys.

### Brief D — "grandpas-garden" (45 s, 3 scenes)

**Verdict: writable; two data gaps and one untaught pattern.**

- **D1. MAJOR — Spacing the elder is guesswork** (T3). Planting a
  seed puts `elder` and `kid` side by side, close. §7.3's rule needs
  half-widths; the elder's is "not yet measured" and the guide
  forbids inventing one. The author either overlaps the characters
  or spreads them by eye via the preview loop.
- **D2. MINOR — "Time passes" is a pattern the guide never teaches.**
  Nothing in §6.4 says two blocks may be *the same place at a later
  time* (different names, bigger `tree` scale, more `bush` props) —
  its examples are different places, and its one temporal remark is
  the re-cut as a "'meanwhile, back at…' beat". The pattern is fully
  derivable from the laws, and the growth itself (a bigger tree in
  block 3) works, but the brief's central device deserves one
  sentence: cuts are also how time passes. (The seed itself, of
  course, has no prop — T4 again; planting is `crouch`/`kneel` plus
  dialogue.)
- **D3. MINOR — Prop heights per kind are not given, and §6.3's one
  sentence about them overpromises.** "Scale is the prop's on-stage
  height in hundreds of units (a house at scale 2.2 stands 220 units
  tall)" — yet the same table calls `rock` "One low boulder" and
  `bush` "Low three-circle shrub": if scale 1 were literally 100
  units of drawn height, neither would read as low. The kinds are
  drawn inside a shared 100-unit box at kind-specific heights the
  guide never tabulates. For "garden grown" the author needs to know
  a `tree` at scale 1 vs scale 2 relative to a *character* — and
  with character heights also missing (T3), "the tree towers over
  the kid now" is pure eyeballing.

---

## General findings

- **G1. MINOR — §7.4 contradicts itself twice on walk pacing.**
  "for regular adult legs that works out to about 120 stage units
  per cycle" and "cycles ≈ distance / 120… Round to a whole number"
  — then the per-preset table gives the same preset's stride as
  **114.235**, and the closing text says "rounded UP to a whole
  cycle (minimum 1)". Round or round up? 120 or 114.235? The numbers
  are close enough that no walk looks wrong, but a guide that
  elsewhere pins values to three decimals shouldn't give two rules
  for the same computation.
- **G2. MINOR — §5.2's "mid-walk `face`" is now ambiguous, and reads
  as contradicting §3.11.** §5.2: "a mid-walk `face` or `pose` shows
  only until the next walk key." Since Batch 18, `face` is two
  verbs. §3.11 promises "a member can change expression mid-walk or
  mid-wave" and expressions hold until the next face key — but a
  reader who meets §5.2's sentence first will conclude a mid-walk
  expression is overwritten by the next walk key. §5.2 means the
  *facing* verb (walk keys carry facing); it should say so.
- **G3. MINOR — §9's error table barely covers scene blocks, though
  every brief needs them.** The table is excellent for `at`
  statements (40+ rows) but for blocks it has only: unknown scene
  id, duplicate scene name, member in no scene. Missing rows for the
  mistakes a block author will actually make: missing `ground`
  (§6.3 says "a block without it is an error" — what diagnostic?),
  unknown prop kind, duplicate prop id, unknown preset in a `cast`
  line, a cast member named `camera` (§6.3 forbids it), prop scale
  outside 0.25–4. The author learns these by triggering them.
- **G4. MINOR — §10's preview step names no tool.** "Preview the
  compiled story in the story player/viewer" — which file? The
  guide mentions the playground only in passing (§11: the export
  player is "not the full playground engine") and never gives a
  path or name for the preview surface an author should open.
  (§10 step 2, by contrast, gives the exact compile command.)
- **G5. MINOR — No episode-scale example or pacing guidance.** The
  longest worked script in the guide is 12 s (§6.4); the briefs are
  40–45 s with 3 scenes. §10 advises "Start from a working script
  (e.g. §8) and modify it — do not write a large script from a
  blank page", but §8 is a 6-second single-scene story; there is no
  template anywhere near episode shape, and no guidance on beat
  pacing or on how long a `say` line needs to be readable (how many
  seconds per line of text?). Authors will invent durations for
  dialogue by feel.
- **G6. MINOR — §2's range sentence is narrower than the language.**
  "Every `at` time and every move/walk end time must lie within
  `[0, duration]`" — jump landings, `hold` ends, `say` ends and
  camera-move ends are equally bounded, but §2 names only move/walk
  (the others are covered in their own sections and §9). A reader
  who trusts §2 as the summary will be surprised by a `say` past
  the end being an error rather than clamped — §3.9 does say "There
  is no clamping", so this is a summary-completeness nit, not a
  contradiction.
- **G7. MINOR — Can `#` appear inside a `say` string?** §2: "`#`
  starts a comment; the rest of the line is ignored." §3.9 defines
  the text as a double-quoted string with only `\"` and `\\`
  escapes and never addresses `#`. Is `say "We won #1!"` a line
  about winning, or a line truncated at the `#`? The guide doesn't
  say; a cautious author avoids `#` in dialogue entirely.
- **G8. MINOR — §6.3's "Member ids must be unique among members"
  momentarily contradicts §6.4.** Read alone, §6.3 forbids reusing
  an id; §6.4 then *requires* reusing it across blocks for the same
  character ("Cast the 'same' character in two scenes by using the
  **same member id** in both blocks"). §6.4's clarification wins,
  but §6.3's sentence should say "unique within a block".
- **G9. MINOR — Token rules are stated for the story name only.**
  §2 gives the character set for `<name>` (letters, digits, `-`,
  `_`). Scene names and member ids presumably follow, but the guide
  never says so; nor does it say whether a member id may collide
  with a verb or pose id (only `camera` — and, per §6.4 usage,
  `cut` — are called out as forbidden, in §6.3's cast paragraph).
- **G10. MINOR — §4's ease table omits the camera.** §3.10 defines
  camera ease behaviour (a `move`'s start key carries the ease; a
  `set` carries none), but §4 — the section an author reads to
  learn easing — covers member verbs only and never mentions that
  camera segments ease by the same starting-key rule.
- **G11. MINOR — A walk spanning a cut: blessed or not?** §6.4's
  state law implies a walk's keys keep resolving across a cut (the
  member is drawn mid-walk in the new scene if cast there), but no
  example cuts mid-walk and no sentence addresses it. Brief B's
  "walks to school" invites exactly this design (start walking at
  home, cut, arrive at school). The author cannot tell whether
  they've written a sanctioned pattern or an accident.
- **G12. MINOR — §1's framing is a version behind.** "You name a
  built-in scene, then give timed instructions for its cast" — the
  guide's own v0.3/Batch-20 notes supersede this (built scenes,
  several scenes), and the hard-limits bullet "No verbs beyond §3,
  §6.3 and §12" cites §12 — the quick reference — as if it were a
  grammar source. Harmless, but the first page a fresh agent reads
  is the stalest.

## What the guide gets right (for the record)

The verb reference (§3) is complete and honest about failure cases;
the ease rule (§4) teaches the destination-key trap instead of just
stating the law; §5.1's hold-takes-two-keys and §5.2's
place-before-walk are exactly the traps a round-1 review would have
caught, already fixed; §6.4's state-carry law is explained through
the outing example's numbers (620, not 480) rather than asserted;
§9's table, for `at` statements, is the best section in the guide.
The remaining work is data (T3), deliverable documentation (T1),
and the multi-scene corners (T2, T5) — not the core language.

---

*Reviewer: Batch 22 cold-review agent (Agent 6/10). Sources: DSL.md
only, plus the SPEC-EPISODE briefs. No compiler was run and no other
file was consulted; every quote above is from DSL.md as read.*
