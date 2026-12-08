# Integration Report — Batch 28: POSES+2 + REGISTRY DERIVATION

Status: **CI-GREEN — 27/27 jobs** (runs `48014388500` + `48014935536`,
both step-verified; the second is the close-out run confirming the
adopted frame byte-gated in full mode, no pending frames left).

Batch 28 (SPEC-POSES2.md) did three things: appended six poses to
the library, killed the hand-kept `PROP_KINDS` copies in both DSL
compilers by deriving them from the prop registry, and added the
example story `the-talent-show`.

## What shipped

- **Six new poses (library 11 → 17, append-only):** `bow`,
  `clap`, `shrug`, `wave-left`, `dance-a`, `dance-b` with
  SPEC-POSES2 §1's exact values, landed identically in the TS
  library (`src/character/poses.ts`), the Rust mirror
  (`src/wgpu/scene.rs` `resolve_pose`), and all four page/template
  POSES tables. The existing 11 poses are byte-untouched;
  `poses-plus-golden.json` is unchanged.
- **Registry derivation (the root fix):** TS
  `src/dsl/compiler.ts`'s `PROP_KINDS` is now the registry's
  `PROP_KIND_IDS` (no import cycle — the registry imports only
  props/types). On the Rust side, `scene.rs` gained
  `PropKind::ALL` + `PropKind::from_id` as the canonical table;
  `dsl.rs` (const + 18-arm match deleted), `story.rs`
  (`validate_holds`), `svg.rs` (held-prop lookup) and
  `dump_props.rs` all derive from it. No `PROP_KINDS` reference
  remains in `src/wgpu/` + `rust/bin/`. Survivor lists (TS
  mouth/brow style lists; Rust face-style, preset and expression
  id lists) carry justifying comments at their sites — the full
  census is PARITY-POSES2 §8. TS `EYE_STYLE_IDS` was also derived
  (from `EYE_STYLE_FNS`' keys) as a sweep find.
- **The tripwire (PROPS job):** `scripts/check_tripwire.mjs`
  generates, FROM the registry at test time, a `prop <kind>` scene
  script and a `hold <kind>` script for every one of the 18 kinds;
  both compilers must compile all 36 clean, with the kind present
  in the compiled scene props / hold key. The TS registry's
  kindOrder and both Rust registry surfaces' kindOrders must equal
  the generated list exactly. A future registry addition the
  compilers have not followed now fails CI by construction.
- **Example:** `examples/v12/the-talent-show.story` (12s,
  first-meeting): the kid dances dance-a/dance-b alternating every
  1s from t=2 to t=8, the adult claps at 2/4/6, the kid turns
  joyful at 8.5, bows at 9, the adult says "Bravo!" at 9.2 and
  waves-left at 9.5. `story_check` runs its 18 checks.
- **Gate (new `poses2-parity` job, the 27th):** registry (17 ids,
  both backends) + page pose-table census (17 ids in order, new
  six values pinned, all four surfaces) + 12 assembled-joint
  fixtures + five-compiler compile (INLINE corpus gained the
  story as a pinned entry) + sampling rows + story_check count
  pin. The sampling gate reuses the SCENES sampling dumpers
  (`dump_scenes` pair).

## DERIVE discharges (all in the fixture's favour)

- **Joints:** all 12 pose fixtures (6 poses × regular-adult + kid)
  were hand-derived by the fixture author; the TS + Rust assembly
  dumpers agree with every joint — **worst distance 0.000000**
  across 12 × 17 joints + headCentre + groundY. Nothing moved.
- **expectedStory:** byte-identical across TS, Rust, CLI and both
  inline pages.
- **Sampling angles:** worst diff 0.00e+00 after the one
  correction below.

## Fix rounds (one, consolidated)

Run `48013912210` (batch commit `389fffc`) came back **26/27**:
every job green except `poses2-parity`, whose comparator reported
exactly one item, identically in both backends — the t=8.5 kid
`poseAngles` pin. The fixture had derived the pose segment as
[8, 9] dance-a → bow, treating the face key at 8.5 as invisible
to pose interpolation. The canonical sampling law lerps between
surrounding **resolved** keys, and the resolved face key carries
the pose (dance-a), so at t=8.5 the sampled pose is dance-a
exactly and the lerp runs over [8.5, 9]. Fixture derivation
error, corrected with the law cited (the Batch 20/22/27
precedent; no code moved): the t=8.5 row now pins `poseId:
dance-a` + the joyful face step, and a new t=8.75 row pins the
segment midpoint angles — the very values the original row
computed, at the correct t. Fix commit `a1f3596`; run
`48014388500` **SUCCESS 27/27**, step-verified (comparator +
story_check 18/18 + all four tripwire steps + RENDER adoption
agreement all green).

Coordinator harness work in the batch commit: the four Rust
dumpers' `POSE_IDS` lists extended 11 → 17 (`dump_pose`,
`dump_scenes`, `dump_episode`, `dump_weather` — the TS halves
derive from `listPoseIds()`; `dump_pose`'s `NEW_POSE_IDS` still
names the Batch-19 six, whose assembled entries the POSES+ gate
pins); the POSES+ comparator's registry expectation extended to
the 17 ids (its fixture pins unchanged); new `dump_poses2`
TS/Rust dumper pair; the INLINE corpus extension.

## Frame adoption — `the-talent-show-t4.5.svg`

Adopted under PARITY-RENDER §2 from run `48014388500`: TS ==
Rust byte-identical (**28,404 B, sha256
`e5340990929cb7b7899b94912de6ceedef41e931432dace7ee0b414deb25f392`**),
then read in full against PARITY-POSES2 §6: identity world-group
transform `translate(540 960) scale(1) translate(-540 -960)`;
first-meeting horizon (sky `#BFE7FF` 0..1500, ground `#8ED081`
1500..1920) + sun circle (880, 260) r 90 `#FFD93D`; 26 paths =
16 body + 10 face entries across the two members (both wear
their DEFAULT faces — the joyful key is at t=8.5, after this
frame); **no caption group** (the "Bravo!" window [9.2, 11) is
inactive at t=4.5); trailing newline. The kid's symmetric dance
midpoint and the adult's exact clap at this t are pinned
numerically by the POSES-2 sampling gate. 17th pinned frame,
first dance frame.

## Open items

- height/bbox for wave-left (adult) and dance-a/dance-b (both
  presets) remain `heightPending` — outline-derived, the
  poses-plus jump precedent (PARITY-POSES2 §12). Joints and
  groundY are pinned.
- The new poses are joint-pinned only on regular-adult + kid
  (the Batch-19 pattern); the other five presets carry the poses
  through the shared library, ungated per-preset.
- Dance as a *verb* (alternation sugar) remains a future language
  decision; the example authors the alternation as ordinary pose
  keys.
- The Rust dumper enumeration lists (`POSE_IDS` etc.) stay
  hand-kept harness inputs — poses/presets have no Rust `ALL`
  table to derive from (recorded in the §8 census).
