# STORY Batch — Integration Report (2026-12-08)

Status: **CI-GREEN** — run **47962527892** SUCCESS on main `4f334b2`, step-verified,
9/9 jobs green (HEAD, TORSO, ARMS, HANDS, LEGS, FEET, ASSEMBLY, SCENE, STORY),
green on the FIRST CI push; no fix round needed, no fixture re-goldened.
Comparator log read directly: "PARITY OK".
- §3 samples (7 times × 2 members × 2 backends): TS worst joint **0.000001**,
  pose diffs **0.000000**; Rust worst joint **0.000071** (t=0/t=6 adult
  handAnchorR), worst pose diff **0.000001**; ground contact OK everywhere
  (placedGroundY + support-ankle max == 1500 within 1e-6, both backends).
- §3.6 segment identity matched exactly, including ease `smooth` reported on
  segments 0→1.5 and 4.5→6 (the ease gate — ruling 1 proven as data).
- §4 walk expansion EXACT for both backends (9 keys, facing/ease on every key —
  ruling 3) + walkPose spot pins.
- §5 round-trip (TS): registry exactly `['the-wave']`; registry story ==
  fixture story (annotations stripped, 1e-6); kid walk subsequence ==
  expandedKeys verbatim; JSON round-trip exact (adult pose ids stay ids,
  hold key unmerged); sample stability worst joint **0**; mutation check OK.
  Rust side: mutation + re-sample stability asserted inside dump_story
  ("mutation + stability checks OK").
- All 4 rulings applied: SPEC-STORY.md example text + exampleStories.ts
  (ease on t0/t4.5; kid hold key prepended — track is 11 keys), walk.ts +
  story.rs generators (facing on every key; Rust WalkKeyParams gained
  `facing`), sample.ts deduped onto interpolate.ts (numbers unmoved —
  TS pose diffs are 0.000000 against the fixture).
- One interpretation recorded: the fixture's `walkGeneration.expandedKeys`
  carry a `phase` annotation per key; that is fixture metadata (the
  authored kid track keys do not carry it, and §4.2 requires the track
  keys verbatim), so the generators do NOT emit `phase` — the comparator
  checks the Keyframe fields (t/pose/x/facing/ease) exactly and verifies
  the phase annotation against the key's quarter-cycle index instead.

## Open items (non-blocking)
- Rust JSON-TEXT story round-trip not run (crate is serde-only) — TS covers
  the JSON-text round-trip; Rust covers mutation + stability in the dumper.
  Same standing item as ASSEMBLY §4 / SCENE §5.
- Player visual gate (PARITY-STORY §6) not in CI — release-blocking only,
  same as prior batches.
- Accepted limit stands: both smooth samples sit at u=0.5 (smooth==linear
  in value); the ease is pinned via segment identity (§3.6). A non-midpoint
  smooth sample remains the first fixture-extension candidate.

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
