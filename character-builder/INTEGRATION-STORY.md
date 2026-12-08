# STORY Batch — Integration Report (2026-12-08)

Status: **LANDED — UNVERIFIED (CI round pending)**

## Landed (10 agents, ~2,900 lines + fixtures)
story/types (180), interpolate (256), walk (208 — cycles=2 → 9 keys), sample (260),
validate (340) + serialize (96), exampleStories (143), storyPlayer (245),
story-viewer.html (806 — plays the-wave), Rust story.rs (462),
story-golden.json (the-wave fully inlined, resolved tracks, 7 samples with segment
diagnostics) + PARITY-STORY.md (pose ≤0.01°, walk-expansion EXACT, segment-identity
gate, round-trip).

## Canonical rulings (fixture + sampling law win; amend code/spec to match)
1. **Ease placement:** ease sits on the STARTING key of the eased segment. The
   Wave's adult keys are: {0, rest, ease smooth}, {1.5, wave-right},
   {4.5, wave-right, ease smooth}, {6, rest}. Amend SPEC-STORY.md's example text
   and exampleStories.ts (which authored ease on t1.5/t6 literally).
2. **Kid hold key:** the kid track (11 keys) opens with an explicit hold key
   {t:0, pose rest, x:940, facing left}, then the 9 generated walk keys, then
   {t:6, rest, facing left}. Amend SPEC-STORY.md + exampleStories.ts (prepend
   the hold key; do NOT bake it into generateWalkKeys).
3. **Walk-expansion EXACT:** read story-golden.json's walkGeneration.expandedKeys
   and make TS generateWalkKeys and Rust generate_walk_keys produce exactly
   those key objects (fields, facing placement, ease) for the fixtured call.
4. **Dedupe:** sample.ts delegates to interpolate.ts (resolveTrack/sampleTrack/
   lerpPose/applyEase) — remove sample.ts's private copies; numbers must not move.

## CI round scope
- Wire story.rs; STORY job mirroring SCENE: tsc strict, TS story dumper
  (sampleStory at the 7 fixture times from the fixture story verbatim; dump
  per-member pose fields/x/scale/facing + fixtured joints + segment diagnostics),
  Rust story dumper (sample_member_state + placed joints), comparator per
  PARITY-STORY §3 (pose ≤0.01, x/scale ≤0.001, joints ≤0.5, segment identity,
  ground geometry check 1e-6) + walk-expansion gate §4 EXACT (both backends,
  and the shipped example story's kid track contains the same walk keys) +
  round-trip §5. Previous 8 jobs untouched.
- Known limit (accepted): both smooth samples sit at u=0.5 where smooth==linear
  in value; ease is pinned via segment-identity (ease field) instead. A
  non-midpoint smooth sample is the first fixture-extension candidate.
