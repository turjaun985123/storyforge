# CHECKER-NOTES — story_check readiness for AGENT-TEST round 3 (Batch 29)

**Agent 7/10 deliverable. AUDIT ONLY — the checker was NOT edited;
every fix below is the coordinator's to make.** Method: full read of
`scripts/story_check.mjs`, cross-read of `src/story/sample.ts`,
`src/story/camera.ts`, `src/story/expressions.ts`, SPEC-AGENT-TEST-3.md,
and the Batch-22 pattern in `tests/fixtures/episode-golden.json`.
No local builds/tests run — this is a source audit; behavioural
claims are read from the code, and CI remains the judge.

## Verdict in one paragraph

All ten check kinds the round-3 briefs name **exist**: `x`, `pose`,
`ground`, `say`, `nosay`, `camera`, `face`, `yoff`, `scene`, `hold`.
Five are fully ready against active scenes and rooms (`hold`,
`scene`, `ground`, `say`/`nosay`, `yoff`, plus `x`/`pose` with one
shared caveat). Four gaps and one authoring hazard stand between the
checker and the round-3 briefs as written: **no weather check, no
fade check (brief B), a face check that cannot tell `happy` from
`joyful` (brief C + showcase), a camera fallback derivation with no
follow law (brief C, latent), and no presence semantics for members
absent from the active scene (brief D)**. Details and severities
below.

## Coverage by brief

| Brief | Needs | Checker state |
|---|---|---|
| A — the-new-room (interior, hold + give, Batch-28 pose, dialogue, 2 expression changes) | hold ✓, pose ✓ (17-pose library incl. bow/clap/shrug), say/nosay ✓, face ✓, scene ✓, ground ✓ (room ground line is the scene's `groundLineY`, same law indoors) | **Ready**, except G6 (room-ness itself not assertable) |
| B — storm-dance (weather, fade cut, dance, camera move, dialogue both scenes) | pose ✓ (dance-a/dance-b are library poses; checks meaningful at exact key times, as always), camera ✓ (static/move keys via sampler), say ✓, scene ✓ | **NOT ready: G1 (weather), G2 (fade)** — the two headline devices of the brief are unverifiable |
| C — the-long-walk (camera follow, held prop throughout, cut, give, joyful) | hold ✓ (step track, global across the cut; giver/receiver read correctly from the exchange t), scene ✓, camera △ (works via the sampler path — see G4) | **Partial: G3 (joyful indistinguishable from happy), G4 (follow)** |
| D — gran-in-the-garden (3 scenes, cast variety, watering-can outdoors, sit/kneel, dialogue spanning a cut) | scene ✓, hold ✓, pose ✓ (sit/kneel), say ✓ (dialogue is global; a line spanning a cut is active on both sides), ground ✓ (active scene's line, Batch-22 fix) | **Partial: G5 (presence)** — cast variety across scenes is exactly what the checker cannot see |

## The gaps

### G1 — No `weather` check kind (brief B) — BLOCKING for B's weather beat
`story_check.mjs` contains no reference to weather at all. The data
is already in the checker's hands: `sampleStory` copies the ACTIVE
scene's `weather` through onto the sampled frame's rig
(`src/story/sample.ts`: "the assembled frame's rig carries the
ACTIVE scene's kind"), and the checker already loads that rig
(`rigAt`). But no check kind reads it, so an author cannot assert
"it is raining in scene 2" or "the snow scene is weather-free after
the cut". The `scene` check compares the scene NAME only — two
scenes could swap weather and every check would still pass.

### G2 — No `fade` check kind (brief B) — BLOCKING for B's fade beat
Same shape as G1: fade cuts exist in the model (`SceneCut.fade`,
`fadeAlphaAt` per Batch 25), the checker never reads them. An author
can assert the scene name before/after the cut but not that a fade
exists on the cut, nor the overlay alpha at any t (e.g. alpha 1
exactly at the cut, 0.5 mid-fade). Brief B's "fade cut" requirement
is currently provable only by the compile gate, not by any assert.

### G3 — `face` check compares style ids only: `happy` ≡ `joyful` (brief C, showcase) — BLOCKING for C's joyful beat
`faceStyleIds()` extracts only `eyes.style / mouth.style /
brows.style`, and the check compares those three strings. But the
expression registry (`src/story/expressions.ts`) defines:
- happy — happy-arc / grin / raised, mouth openness **0.5**, brow raise **0.5**
- joyful — happy-arc / grin / raised, mouth openness **1**, brow raise **0.8**

Identical style ids; the expressions differ ONLY in numeric fields
the checker discards. A `face` check written for joyful passes
verbatim on a member wearing happy, and vice versa. Brief C
requires "joyful face somewhere" and the showcase requires
"happy/joyful faces" — neither is precisely assertable today. (All
other expression pairs differ in at least one style id, so this
collision is specific to happy/joyful.) A fix needs the check to
also compare numeric fields (openness/raise/gaze) when the assert
names them — assert format is the coordinator's call.

### G4 — Camera fallback derivation has no follow law (brief C) — LATENT, not live
`sampledCameraAt` prefers `rig.camera`, and `sampleStory` ALWAYS
provides it (`camera: sampleCamera(story, time)`), and
`src/story/camera.ts` implements the full Batch-24 follow law
(endpoint functions evaluated at t, glide on/off, trailing follow).
**So camera checks during a follow work today, via the sampler.**
The gap is in the checker's own fallback, `deriveCameraAt`: it
lerps the keys' stored x/y/zoom as static centres and contains no
`follow` handling at all (the word does not appear in the file).
Under the follow law a follow key's stored x/y are NOMINAL and must
be ignored while follow is active; the fallback would instead
report the nominal centre, and would mis-lerp glide-off segments.
It is unreachable while the sampler keeps returning a well-formed
camera — but the checker's header still documents the fallback as
"the same state … under SPEC-CAMERA's sampling law", which has not
been true since Batch 24. If the sampler's camera field ever goes
missing or malformed, follow stories would silently check against
wrong centres instead of failing loud. Coordinator's choice:
implement follow in the fallback, or make the fallback fail loud
on any key carrying `follow`.

**Authoring hazard (not a checker bug):** a `camera` check asserts
the post-clamp centre. During a follow, the expected centre must be
hand-derived as (followed member's sampled x at t, ACTIVE scene's
groundLineY − 400), then clamped — near a stage edge the clamped
centre deliberately diverges from the member's x, and across a cut
the y re-anchors to the new scene's ground line. There is also no
way to assert "the camera is following member X" directly; the
centre is the only observable. Brief C authors should be warned
(via the coordinator's report / guide fix round) to place follow
camera checks mid-stage where clamp is inactive.

### G5 — No presence semantics: member-state checks sample off-stage members (brief D) — MODERATE
Two coupled facts:
1. The model sampler (`sampleStory`) seeds each track from the
   ACTIVE scene's cast entry and **skips members not in the active
   scene entirely** ("off-stage at t — not sampled, not drawn").
2. The checker seeds every track ONCE from the member's
   **first-appearance** cast entry (its all-scenes registry, the
   Batch-22 fix) and samples every tracked member at every t,
   regardless of which scene is active.

Consequences:
- There is **no `present` check kind**, so an author cannot assert
  "youngster is on stage in scene 2 / absent in scene 1" — brief
  D's cast-variety beat is unverifiable (the Batch-22 sampling
  fixture rows carry a `present` field; story_check never got the
  corresponding kind).
- `x`, `pose`, `face`, `yoff` and `hold` checks on a member ABSENT
  from the active scene still produce values from the global track
  and can PASS for a character who is not on stage. Only `ground`
  fails loud (member missing from the rig cast). An author can
  therefore write a green assert suite that never notices a member
  missing from a scene.
- Where a member's cast entries DIFFER across scenes (re-cast at a
  new x/pose in a later scene), the checker's first-appearance seed
  and the sampler's active-scene seed can disagree for times
  before the track's keys pin the field — member-state checks may
  then contradict what is actually drawn. (Narrow: needs differing
  re-cast entries plus an unpinned field; stated as a read-from-code
  divergence risk, not a reproduced failure.)

### G6 — No background/room check kind (brief A) — MINOR
The `scene` check compares names only. Nothing can assert the
active scene's background is a room (`kind: 'room'`), nor its
wall/floor colours, nor that a horizon scene carries a sun. Brief A
is an interior story whose room-ness rests on the scene name and
the compile gate. The sampled scene carries its background through
the rig the checker already loads, so the data is available if the
coordinator wants a `background` kind.

## Verified ready (no action needed)

- **hold** — sampler-preferred with step-law derivation from track
  keys; presence law honoured (authored null vs absent distinct);
  `kind: "none"` covers both; a give reads giver-empty /
  receiver-holding from the exchange t; tracks are global so holds
  carry across cuts exactly as the model does.
- **scene** — active scene by last cut ≤ t, memberless like
  `camera`; sampler-preferred (`sceneName`) with cut-law fallback.
- **ground** — ACTIVE scene's groundLineY (rig-preferred, cut-law
  fallback; the Batch-22 opening-scene bug is fixed), support point
  per PARITY-AGENT-TEST §5.1 (drawn sole for shod members, support
  ankle otherwise), exact to 1e-6. Rooms need nothing special: a
  room scene's ground line is its `groundLineY`.
- **say / nosay** — active dialogue from the sampled frame
  (sampler always provides it), `[start, start+duration)` law;
  dialogue is global, so brief D's line spanning a cut is assertable
  on both sides of it. `nosay` is global silence (member validated,
  verdict ignores who it names) — as documented.
- **yoff** — sampler-preferred, interpolation-law fallback, absent
  reads 0; per-key law (no carry-forward) respected by construction.
- **pose** — full 17-pose library via `getPose`/`hasPose` (Batch-28
  poses included); deep-equality at 1e-9, so checks are meaningful
  at exact key times and during holds — the long-standing law, not
  a regression. Dance alternation authored as 1s pose keys (brief
  B) is checkable at those key times.
- **x** — resolved-track sampling, tol default 1; member registry
  spans ALL scenes (first appearance wins), so members introduced
  by later scenes validate instead of erroring (Batch-22 fix).
- **Member validation** — checks naming a member in no scene fail
  loud as unknown; `camera`/`scene` checks are correctly memberless.

## Suggested coordinator fix list (not implemented here)

1. Add a `weather` check kind (active scene's weather at t, from
   the rig) — unblocks brief B.
2. Add a `fade` check kind (fade presence on the cut at/around t,
   or `fadeAlphaAt` within tol) — unblocks brief B.
3. Extend `face` checks with optional numeric aspects
   (mouth openness, brow raise at minimum) so happy ≠ joyful —
   unblocks brief C / showcase precision.
4. `deriveCameraAt`: implement the follow function law or fail
   loud on `follow` keys — closes the latent G4 divergence.
5. Add a `present` check kind (member in/out of the active scene's
   cast, from the rig) and consider warning when a member-state
   check targets an off-stage member — unblocks brief D's cast
   assertions.
6. Optionally add a `background` check kind (kind + colours) for
   brief A room assertions.

*End of audit. Checker untouched, per brief.*
