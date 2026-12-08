# the-new-room — author notes (Agent A, Batch 29)

Written from DSL.md only, per the honesty protocol. The story was
NOT compiled or checked locally (no local builds); everything
below is what the guide alone left me guessing about.

## What the story does

One built room scene (wall/groundcolor/horizon, window raised on
the wall, door on the ground line, rug front). Gran (elder) holds
a `book`, walks it across the room to the kid, hands it over at
t=13 (`hold none` + `hold book` at the same t), the kid bows
thanks, both clap, the kid carries the book to the rug and sits
to read, gran waves (`wave-left`) and walks to the door.
Expressions: kid surprised → happy → joyful; adult happy at the
end. Batch-28 poses used: bow, clap, wave-left.

## Friction points — where the guide was unclear or I guessed

1. **No complete room script exists in the guide.** §6.3's only
   full scene-block example (homecoming) is an outdoor scene.
   Interiors are described in prose; the Batch 27 worked example
   is referenced by file path only. So the exact block-line
   arrangement for a room — and whether block scalar order is
   enforced at all (must `ground` precede `wall`? may
   `groundcolor` follow `wall`?) — is never stated. I copied the
   §6.3 table's order (ground, groundcolor, wall, horizon) and
   guessed order is free among scalars.

2. **Does a cast line's `facing` make walk keys carry facing?**
   §5.2 says walk keys carry the tracked facing when "a `place`,
   `face` or pose-facing statement earlier in the file" set it.
   A `cast ... facing left` line is none of those, yet it seeds
   the member's tracked facing. For the kid's walk (660 → 520,
   travelling the way she already faces) I could not tell from
   the guide whether her generated keys carry `facing: 'left'`
   or no facing. It does not change what she does, but it changes
   the compiled bytes, and story_check has no facing check kind,
   so I could not assert it either way.

3. **Hold through a walk is an inference, not a statement.**
   §3.14 says hold is a step track and carries across cuts;
   §5.2 says walk keys never carry a *face*. Nothing says walk
   keys leave a held prop alone. My central beat (gran walks
   across the room still holding the book) assumes the held book
   survives the walk. Reasonable, but I had to infer it.

4. **story_check cannot distinguish `happy` from `joyful`.**
   §10's face check asserts style ids only; both expressions are
   happy-arc / grin / raised and differ only in scalar mouth
   openness. My t=18 "joyful" check would pass unchanged if the
   script said `happy`. The guide presents the check table
   without flagging this blind spot.

5. **No scale guidance for the indoor prop kinds.** Every prop
   shares the same 100-unit local box, and §6.3 only warns to
   judge sizes by scale, with the house (2.2 → 220 tall) as the
   one worked example. A `door` at scale 2 is 184 units tall —
   shorter than the kid (304.749). I guessed scale 3 (276 tall,
   still shorter than gran at 445.802). What scale makes a door
   read as a door next to these characters is nowhere stated;
   the same applies to window and rug.

6. **`horizon` ≠ `ground` inside a room is a guess.** Outdoors
   the guide is explicit that horizon is independent of the
   ground line. For rooms it only says horizon "still defaults
   to the ground line". I set horizon 1400 with ground 1560
   (wall/floor boundary above the feet) by outdoor analogy;
   no room example with differing values exists in the guide.

7. **Leaving through a door has no idiom.** The door "does not
   open" and there is no exit verb. I walked gran to the door
   and left her standing in front of it as the story ends.
   Whether authors are expected to walk members off-stage
   (x beyond the stage edge, §5.1 permits it) for exits is
   undiscussed — the two readings look very different.

8. **Sit + rug is unaddressed.** The guide warns that a `chair`
   does not raise a `sit` pose. It says nothing about `sit` on
   a flat `front` rug at the ground line. I assumed the
   combination reads fine (the rug is flat, the sit is at
   ground level), but the chair warning made me pause.

9. **Pose checks at exact key times rest on an unstated rule.**
   §10 warns pose checks are "only meaningful at exact key
   times or during holds". All my pose checks sit exactly on
   key times (bow at 13.5, clap at 17, wave-left at 30,
   wave-right at 36) and rely on a sample at a key time
   returning that key's pose exactly — the lerp-endpoint rule.
   It follows from §5.1, but the guide never states it in so
   many words, and half my assert file depends on it.

10. **§1's hard-limits paragraph is stale.** It says "Props
    come only from the 15-kind registry (§6.3)" while §6.3,
    §12 and the Batch 26/27 version notes all say eighteen
    kinds. The version notes correct it, but §1 reads as
    normative and a skimming author could plan around 15.

11. **Minor hesitation:** §7.1 annotates `elder` as "Not cast
    by any v0.1 scene", which briefly made me unsure whether
    casting it in a built scene was intended. §6.3's cast law
    clearly allows any preset, so I proceeded — but the
    annotation invites the doubt.

## Things that worked well from the guide alone

- The §3.14 give idiom (two statements at one t) is stated
  exactly and I used it verbatim.
- §7.4's per-preset stride table made all three walks
  computable without guessing (elder 110.247, kid 73.876;
  cycles rounded up per the rule).
- §7.3's half-width table let me verify cast spacing
  arithmetically (gran→kid gap after her walk: 180 ≥
  73.219 + 60.000).
- §10's assert table is complete enough that I could write
  33 checks covering every beat, including the `hold` kind
  with `"none"` for the emptied hand.
