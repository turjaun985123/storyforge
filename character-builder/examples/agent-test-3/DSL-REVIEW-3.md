# DSL Review 3 — a fresh reader on the Batch 23–28 surface

Reviewer: a fresh author agent. Source read: **DSL.md only** — no
specs, no source code, no fixtures, no earlier reviews. Scope: the
surface added in Batches 23–28 as the guide documents it — the six
Batch 23 prop kinds, the `youngster` preset, the `bored`
expression, `camera follow`, weather + fade cuts, held props,
interiors (`wall`, `window`/`door`/`rug`), and the six Batch 28
poses. Severity scale: **High** = the guide contradicts itself or
states something that will make a correct-looking script do the
wrong thing; **Medium** = a law a new author needs is missing,
ambiguous, or not findable where they will look for it; **Low** =
a trip point, inconsistency, or missing worked example that costs
time but not correctness.

## Findings

### 1. High — §1 still says the registry has 15 kinds; the guide elsewhere says 18

§1 (Hard limits) says: "Props come only from the **15-kind**
registry (§6.3)". But Batch 27 grew the registry to 18, and the
guide itself says so everywhere else: §3.14 ("one of the
**eighteen** registry props"), §6.3 ("none of the eighteen
kinds"), the Batch 27 version note ("grows from 15 to 18 kinds").
A new author who reads §1 first — it is the "what this language
is" chapter — cannot tell whether `window`, `door` and `rug` are
legal kinds or not. Fix: update §1 to 18 (and consider not pinning
a count in §1 at all, since it has now gone stale twice: 9 → 15 →
18).

### 2. Medium — §9's example diagnostic lists only the eleven pre-Batch-28 poses

The worked diagnostic in §9 reads: "unknown pose 'wav' for member
'adult' (known: rest, wave-right, step, sit-prep, think, sit,
kneel, crouch, point-right, run, jump)" — the six Batch 28 poses
(`bow`, `clap`, `shrug`, `wave-left`, `dance-a`, `dance-b`) are
missing. §9 does say "the exact wording comes from the compiler",
but a fresh author comparing their real error output against this
example will see a longer list and wonder which is authoritative.
Fix: regenerate the example with all seventeen poses.

### 3. Medium — `clap`: "repeat the key to keep applauding" contradicts the identical-keys hold law

§7.2's `clap` row says: "A single frozen clap — **repeat the key
to keep applauding**." But §5.1 states the opposite of what that
implies: "the segment between identical keys is a true hold."
Repeating `pose clap` at t = 2, 3, 4 does not produce applause
motion; it freezes the member in the clap pose for the whole span
(the hands never part). Real applause needs alternating `clap`
with another pose — the pattern §7.2 itself documents correctly
for `dance-a`/`dance-b` ("the lerp between keys does the
bounce"). As written, the `clap` row teaches a beat that cannot
read as clapping. Fix: reword to "alternate `clap` with `rest`
(or another pose) each beat to applaud; repeating the key simply
holds the pose."

### 4. Medium — `camera follow … smooth`: whose ease shapes the glide *onto* the member is easy to get backwards

§3.10 says of `follow`: "`smooth` works as on any starting key:
it shapes the segment that *starts* at this key." By the §4 ease
law, that means `at 5: camera follow kid smooth` smooths the
segment *after* t = 5 — the glide off the member, or whatever
follows — and does nothing for the approach onto the kid, which
is shaped by the *previous* camera key's ease. That is exactly
the destination-key trap §4 warns about for poses, transplanted
to the camera, but §3.10 never flags it. An author who writes
`follow … smooth` expecting a gentle glide-on (the natural
reading) gets a linear approach and a mysteriously smoothed
departure. The worked framing note recommends ending a follow
with `move … smooth`, but never states the symmetric rule for
starting one. Fix: one sentence in §3.10 — "to ease the glide
*onto* the member, put `smooth` on the camera key before the
`follow`, or start the follow with a `move`."

### 5. Medium — `follow` across a cut to a scene where the followed member is not cast: undefined

The target law (§3.10) is `target(t) = (memberX(t), groundY − 400)`
with `groundY` "the ground line of the scene active at `t` — so a
follow that runs across a cut re-aims at the new scene's ground
line by itself." But §6.4 also says a member not in the active
scene's cast "is **not drawn**". The guide never says what a
follow does when its member is not cast in the scene the story
cuts to: does the camera keep tracking an invisible member's
global-track x (panning across a scene the member isn't in)? Does
the follow end? A multi-scene author combining Batch 20 cuts with
Batch 24 follow — a combination the Batch 24 note explicitly
anticipates — has no law to write against. Fix: state the
behaviour, or state that following a member across a cut into a
scene that doesn't cast them is an error / not supported.

### 6. Medium — Weather in a room: the guide declines to say whether it works

§6.3 (Interiors): "weather (above) is not forbidden by the
letter of the law in a room but no fixture pins rain indoors; do
not rely on it." A fresh author cannot act on this. Does
`weather rain` in a `wall` block compile? If it compiles, does it
render? "No fixture pins it" is gate language, not author
language — the author needs a yes, a no, or an error to plan
around (e.g. snow visible through a window is a natural interior
beat an author *will* attempt). Fix: either forbid weather in
wall blocks with a named error (like `sun`), or state plainly
that it compiles and falls indoors exactly as outdoors.

### 7. Medium — §9's diagnostics table has no rows for the Batch 15/23/26/27 author errors

§9 is where a new author looks up the error they just got, and it
covers the newer batches unevenly. Present: fade range, unknown
weather, sun indoors, duplicate `wall`, follow target not in the
cast. Missing entirely:

- unknown prop kind — in a `prop` line and in a `hold <kind>`
  statement (§3.14 says it is "an unknown-prop-kind error" but §9
  never shows it);
- two different `hold` values for one member at the same `t`
  (§3.14's conflict law has no §9 row);
- duplicate block scalars other than `wall` — `sun`, `sky`,
  `groundcolor`, `horizon`, `weather` are all "at most one" per
  the §6.3 table, but only `wall` got a duplicate row;
- a scene block with no `ground` line (§6.3: "**REQUIRED** — a
  block without it is an error", but the error is not in §9);
- prop `scale` outside 0.25–4 (§6.3 states the range; §9 has the
  member-scale row but no prop-scale row);
- duplicate prop ids, and duplicate member ids within one block
  (both stated as laws in §6.3, neither in §9).

Fix: one §9 row per law, in the table's established style.

### 8. Medium — `story_check` face checks cannot distinguish `happy` from `joyful`, or `bored`'s brows from plain neutral

§10's face check asserts style ids only, and §10 itself notes "a
`happy` face is asserted as eyes happy-arc, mouth grin, brows
raised". But `joyful` (§3.11) is the *same* style triple — it
differs from `happy` only in the grin openness scalar, which the
checker does not assert. Likewise `bored` asserts as
tired-half / flat / neutral — identical styles to a granular
`face eyes tired-half mouth flat brows neutral`, because
`bored`'s lowered brows live in the browRaise −0.2 scalar. So an
author following §10's advice ("write checks for the beats you
would otherwise verify by eye: … the face after each `face`
statement") writes a check that passes even if the compiler
emitted the wrong one of these expressions. The guide never
warns that face checks are style-granular and scalar-blind.
Fix: a note in §10 (and ideally a check on the compiled key's
expression where the script used the named form).

### 9. Low — §3.11 overgeneralises the pre-first-key face; `youngster` is the exception an author will hit

§3.11: "Before a member's first face key it wears the face its
scene character was cast with (**in the built-in scenes, the
registry default face: dot eyes, smile mouth, neutral brows**)."
But `youngster` only ever appears in *built* scenes, and its
cast face is its own head-spec face (happy-arc / smile / raised,
per §7.1 and §11) — not the registry default. An author asserting
a youngster's opening face from §3.11's parenthetical will assert
the wrong styles. §11 states the exception correctly; §3.11, the
section an author actually reads while writing `face` statements,
does not cross-reference it. Fix: "(…the registry default face —
except `youngster`, whose cast face is its own; see §7.1)".

### 10. Low — Held props: persistence across other verbs is never stated outright

§3.14 defines hold as a step track, from which an experienced
reader infers the prop stays in hand through `walk`, `move`,
`pose`, `jump` and cuts (cuts *are* stated: "hold state …
carries across cuts"). But the plain author question — "if the
kid walks across the stage holding the book, does she keep it?" —
is answered nowhere in so many words. The worked example
(the-gift) has the adult "carry" the book, yet §3.14's own
three-line excerpt shows only hold statements, no motion. One
sentence — "nothing but a later `hold` statement changes the
hand: walking, posing, jumping and scaling all leave the held
prop in it" — closes it. Related gap: whether a `hold` statement
may be written for a member before the first scene that casts
them (legal for other verbs per §6.4) is not addressed for hold.

### 11. Low — All eighteen kinds are holdable, including a `house`; the guide never confirms or cautions this

§3.14 says "one of the eighteen registry props" with no
restriction, so `at 2: kid hold house` is legal and draws a house
at 0.55 × scale in a child's hand. The guide carefully flags the
held `kite` ("reads as the resting kite carried in the hand"),
but says nothing about the other absurd-at-hand-scale kinds
(`door`, `window`, `rug`, `tree`). A fresh author cannot tell
whether the full-registry reading is intended or an oversight.
Fix: one clause — "every kind is holdable, even the large ones;
the drawing is the registry shape at hand scale, plausible or
not — plausibility is the author's call."

### 12. Low — The granular `face` form cannot reproduce `bored`'s lowered brows (or `joyful`'s open grin); the limitation is not stated where the form is taught

§3.11 says the granular form "sets styles only; the scalar
settings stay whatever the tracked face carries." The
consequence is never drawn: there is no granular way to get
`bored`'s browRaise −0.2 or `joyful`'s fully-open grin, because
both live in scalars only the named form pins. An author who
wants "`bored`, but with worried brows" cannot build it — the
named form sets all three aspects *and* the scalars, the
granular form can then change the brow *style* but the −0.2
raise survives from the tracked face in ways the guide doesn't
walk through. Fix: a sentence in the granular paragraph stating
which expression qualities are scalar-only and reachable only
via the named form.

### 13. Low — `sky` in a wall block is silently unused, while `sun` in a wall block is a hard error; the asymmetry is easy to miss

§6.3 (Interiors) does state both halves — "a `sky` line in a
wall block is simply unused" vs. the `dsl.sunIndoors` error —
but the §6.3 block-lines table, the place an author checks while
writing the block, gives the `sky` row no room caveat ("Sky
colour (above the horizon)"), and the `wall` row only says "no
sun allowed". An author who writes both `sky` and `wall`
expecting either an error or a tinted wall band gets a silent
no-op. Fix: add "(ignored in a `wall` block)" to the `sky` row.

### 14. Low — Window placement: no guidance tying the window's `y` to the wall band it should hang on

§6.3 (Interiors) gives exactly one worked placement —
`prop window as window at 280 1200 scale 1.6` "hangs the frame
on the wall band" — for an unstated ground/horizon. The general
prop law says `at <x> <y>` is "where the prop's bottom-centre
touches the stage — normally the ground line", and the Interiors
paragraph rephrases it as "its `at` y is the bottom of its local
box", but nowhere does the guide say how to choose the y for a
given room: the wall band runs from the top of the stage to the
`horizon` line, the window is 100 × scale units tall from its y,
and it reads as "on the wall" only if y + height stays within
the band. With the §6.3 example's numbers an author can copy;
with their own ground (say 1400) and horizon they must derive
the band themselves from three separate paragraphs. Fix: one
worked line — "the window's y + 100·scale should not pass the
horizon line if it is to hang wholly on the wall."

### 15. Low — §7.1 flags three presets as "not cast by any v0.1 scene" but not `youngster`, which is in the same position

`elder`, `round-belly-dad` and `tall-slim` each carry the note
"*(Not cast by any v0.1 scene.)*". `youngster` — also absent
from both built-in scenes (§6's tables list only adult/kid and
worker) — carries no such note, so a fresh author scanning §7.1
may go looking for the youngster in `first-meeting`. Fix: add
the same note (or "cast only via scene blocks, §6.3") to the
`youngster` row.

### 16. Low — No worked example anywhere of a room inside a multi-scene story, or of snow

The Batch 27 worked example (the-visit) is a single room; the
Batch 20 multi-scene example (the-outing) is two outdoor scenes.
An author planning the natural combination — room → outdoors →
room, with the §6.3 form law forcing *every* block to be built
with `scene new` — has no example showing a room block beside an
outdoor built block, nor any statement of whether anything
special happens at a cut into a room (it doesn't, presumably —
but the guide makes the reader presume). Similarly, weather's
only worked example is rain (the-storm); `weather snow` is
documented but never shown. Fix: one short multi-scene example
with a room, in §6.4 or the Batch 27 note.

### 17. Low — The `door` "does not open", but the guide gives no recipe for an entrance beat

The prop table says of `door`: "scenery: it does not open", and
§5.3/`place` cover teleports generally — but a new author's
first interior story almost always wants "she comes in through
the door", and nothing connects the dots: cast/place the member
at the door's x in the new scene (or `place` at the cut time),
because there is no enter verb and the door will not move. One
sentence in the Interiors paragraph would save every author
rediscovering it.

### 18. Low — The held prop follows the hand through poses, but §3.14's drawing paragraph never says so

§3.14: the prop's "local bottom-centre sits at the member's
right-hand anchor" — from which it follows that `pose wave-right`
with a held book raises the book overhead, and `pose jump` takes
it into the air. §7.2's `wave-left` row even hints at the
interaction ("when the right hand is busy (say, holding
something, §3.14)"). But §3.14 itself never states "the anchor
is the *posed* hand, so the prop rides every pose", and an
author could reasonably expect the prop to stay at the resting
hand. Fix: one clause in the "How it is drawn" bullet.

## What reads well (for the record)

- The `hold <dur>` vs `hold <kind>` name collision is handled
  head-on in §3.14's first bullet and again in §12 — the single
  most dangerous piece of Batch 26 naming is the best-documented
  thing in the batch.
- The interiors trio of differences (floor default `#C89B6D` vs
  outdoor `#8ED081`, sky unused, sun an error) is stated in one
  place in §6.3 and repeated correctly in the Batch 27 note and
  the §12 quick reference — the floor-default trap is exactly
  the kind of thing these reviews usually catch, and it is
  covered.
- `youngster`'s measured width/height and stride rows are
  present in §7.3 and §7.4 alongside the original presets — no
  "see the batch report" dead ends.
- The `bored` row in §3.11's expression table gives styles *and*
  the browRaise scalar, so the named form is fully specified;
  the gap in finding 12 is only about the granular form.
- `wave-left`'s "a different pose, not a facing rename" is
  stated three times (§7.2, the Batch 28 note, the §7.2 closing
  paragraph) — appropriately, since it is the pose a reader is
  most likely to misunderstand.
