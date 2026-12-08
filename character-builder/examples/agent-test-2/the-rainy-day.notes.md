# the-rainy-day — author friction notes

Brief: 40s, 2 scenes, bored indoors → idea → jumping game → joyful
close. Everything below is from authoring against DSL.md only.

## What I wanted to express but couldn't

1. **Rain itself.** There is no weather of any kind: no rain lines,
   no window, no puddle prop. The whole "rainy day" is told by a
   grey `sky` colour, no `sun` line, and the lamp prop in front.
   The audience has to take the dialogue's word for it. A `window`
   prop (or a weather/background variant) is the single biggest
   missing piece for this brief.

2. **An interior.** A custom scene's background is always the
   horizon kind — a sky band over a ground band. My "living room"
   therefore has a grey *sky* above a brown *floor*, with the
   colour change at the ground line. It reads as a stage, not a
   room: no walls, no ceiling, no window in the wall. `groundcolor`
   as floor works, but there is no way to say "indoors".

3. **Sitting on the chair.** The `chair` prop is flat decoration
   and the `sit` pose does not lift the body — ground snapping
   keeps the member on the floor line, so "kid sits on the chair,
   bored" cannot actually be staged (the guide itself warns the
   scene must supply a seat at the right height, but a prop chair
   supplies nothing measurable). I dropped the sitting beat
   entirely and let the faces carry the boredom.

4. **Boredom.** There is no `bored` expression. I approximated it
   in two passes — `worried` for the kid, then `sleepy` for both —
   but bored is neither anxious nor drowsy; a sigh/yawn beat has
   no home in the expression table or the pose list.

## Friction while writing

5. **The same room twice.** Scene 2 is the identical room with the
   sun out, but a cut needs a second named block, so the whole
   block — every prop and cast line — is duplicated verbatim.
   Worse, the duplicated `cast` x values are half-lying: tracked
   members keep their track x across the cut (§6.4), so scene 2's
   `cast kid ... at 640` is not where the kid actually is by then
   (800, after the walk). The guide explains this well, but the
   syntax still invites you to write a position that will be
   ignored.

6. **The assert format is not in the guide.** DSL.md documents
   authoring and compiling in detail, but never the
   `.assert.json` check format — check kinds, field names, how a
   `say` check names its expected text, tolerances. I wrote the
   checks in the shape the guide's vocabulary implies (`face`
   aspects by style id, `yoff` in stage pixels, `scene` by block
   name); if a field name is wrong, that is a guide gap, not an
   author guess I could have avoided from DSL.md alone.

7. **Camera arithmetic by hand.** Zooming onto the thinking adult
   meant computing the §3.10 clamp ranges myself to be sure
   centre (400, 1100) at zoom 1.6 is legal (it is, barely:
   x ∈ [337.5, 742.5]). A `camera focus <member>` verb would remove
   a whole class of silent "you don't get what you asked for"
   framings.

8. **Repeated beats are copy-paste.** The jumping game is four
   `pose jump` + `jump` pairs, each written out in full, and the
   return to `rest` has to be scheduled by hand after every one
   (a jump pose otherwise lerps onward). There is no repeat or
   "again" construct; a longer game would be pure duplication.

9. **Small one:** turning the kid back toward the adult after the
   walk is `face left` — easy once you remember the walk's
   auto-facing turned him right (§3.4), but the beat is invisible
   in the script unless you hold that rule in your head while
   reading the walk line three scenes earlier in the file.

## What worked well

- The expression steps (§3.11) made the emotional arc trivial to
  write: worried → sleepy → thinking → happy → joyful is five
  one-liners, and the granular/named distinction never bit me.
- `jump` as sugar (§3.12) is exactly the right shape for a game
  beat — one line per hop, landing guaranteed.
- State carrying across the cut (§6.4) meant the joyful faces and
  the kid's walked-to position just *persisted* into scene 2;
  I only had to author what changed (colours, sun, one plant).
