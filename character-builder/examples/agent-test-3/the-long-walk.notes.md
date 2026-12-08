# the-long-walk — author notes (Agent Test Round 3, Author C)

Brief C: camera `follow` for a long walk, a held prop carried the whole
way, a second scene reached by `cut`, the prop given away near the end,
a `joyful` face somewhere. Duration 40s, two built scenes (`meadow` →
`home`), cast `adult` (regular-adult) + `kid` (kid) in both blocks.

## What the story does

The adult hands the kid a book (well — the kid `hold book`s it at t=1
while the adult speaks; there is no transfer verb, and the opening
hand-over is faked by starting the kid holding it). The kid walks
180 → 900 over 15s / 10 cycles under a following camera (zoom 1.6),
speaks twice mid-walk, the camera glides off to the full stage, a hard
cut takes us home, the kid walks the last stretch (900 → 700, turning
left automatically), and at t=31 the book changes hands
(`kid hold none` + `adult hold book` at the same t). Joyful face at
t=32, thanks, a left-handed wave (right hand busy — the guide's own
§7.2 tip), and a bow.

## Friction found while authoring (guide only)

1. **Follow + cut is under-exemplified.** §3.10 says a follow running
   across a cut re-aims at the new scene's ground line by itself, and
   §6.4 says the camera is not reset by a cut and to "write a camera
   statement at the cut time" for a new framing. But there is no worked
   example of ending a follow *around* a cut. I glided off with a
   `camera move … smooth` ending exactly at the cut (t=23), relying on
   the documented glide-off law (a `move` after a follow writes its
   start key as a follow key). It reads as legal, but I could not find
   a sentence that blesses "move ending at the cut instant" as the
   intended pattern, and I avoided putting `camera reset` and `cut`
   at the same t because no text says two story-level statements at
   one t compose.

2. **Tracked-x completion across cuts made me defensive.** §6.4's
   worked example shows an *untracked* adult being re-seated by the
   park cast line, and a *tracked* kid keeping its track x. My adult
   has pose keys (so it has a track) but no x-setting statement before
   the cut. Does its first pose key pin the meadow x (420) into the
   home scene, or does the home cast line (also writable) win? The
   guide's "first key is completed with the tracked values" sentence
   suggests the opening scene's x is carried, but the example never
   has a tracked-but-never-moved member. I sidestepped it: the adult
   is cast at x=420 in *both* blocks and the kid's home cast x is its
   walk destination (900), so every reading agrees. I also deliberately
   did not assert the adult's x after the cut. A one-sentence ruling
   ("a member with keys but no x key is / is not re-seated") would
   remove the guesswork.

3. **`joyful` cannot be asserted apart from `happy`.** The §10 face
   check names style ids only, and `happy` and `joyful` share
   eyes/mouth/brows styles (`happy-arc`/`grin`/`raised`) — they differ
   only in the grin openness scalar, which no check kind can name.
   My t=35 "joyful" check would pass identically if the story said
   `face happy`. Either the assert format needs an openness field or
   the guide should warn that the two expressions are
   check-indistinguishable.

4. **The follow clamp check needed hand arithmetic.** The camera check
   (§10) samples *after* the clamp, and §3.10 gives the clamp ranges,
   so my t=5 check (target x=228 → clamped centre 337.5 at zoom 1.6)
   is derivable — but only by combining the walk's constant-speed x,
   the follow target law, and the clamp formula from three different
   paragraphs. The `the-follow` prose walkthrough (§3.10) saved me;
   without it I would not have dared assert the clamped value. A
   worked follow assert example in §10 would help.

5. **Walk pacing at the calm edge.** Kid stride is 73.876/cycle
   (§7.4), so 720 units ⇒ round up to 10 cycles; at the guide's calm
   1–1.5 s/cycle that forces a 15s walk for the headline beat. That
   worked for a 40s piece, but the arithmetic (distance ÷ stride,
   round *up*, then duration from the pace band) takes three steps
   and the round-up rule's reason (rounding down glides) is easy to
   miss on a first read.

6. **No proximity law for giving.** §3.14's give is two statements at
   one t — nothing requires the two members to be near each other, so
   a hand-over can legally happen across the whole stage. I staged
   the kid's final walk to land 180 units from the adult (just over
   the 140.204 no-overlap sum from §7.3) so the give reads honestly,
   but the guide never says the *author* must arrange that; a note
   in §3.14 ("the library does not check distance — stage it") would
   match the chair/sit honesty notes elsewhere.

7. **Minor: the opening hand-over cannot be shown.** The brief wanted
   the prop carried the whole way, so the kid simply starts holding
   the book at t=1 while the adult is still speaking. A true
   adult→kid give at the start would need the adult to `hold book`
   first and the pair at one t — easy enough — but then the adult's
   hold key is another x-completion question (see point 2). I chose
   the simpler staging and note it here rather than hiding it.

## What was easy

- The §3.10 follow target law (`groundY − 400`) and the §7.4 stride
  table made the long walk fully computable on paper.
- `wave-left` existing (Batch 28) plus its §7.2 "right hand busy"
  cross-reference to §3.14 made the closing wave a one-liner.
- The same-t give pattern is stated exactly in §3.14 with the
  no-gap/no-double-hold reasoning; no improvisation needed there.
