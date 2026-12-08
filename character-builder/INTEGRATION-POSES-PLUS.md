# Batch 19 — POSES+ Integration Report

**Status: CI-GREEN, batch closed.** The pose library grows from five
poses to eleven (`sit`, `kneel`, `crouch`, `point-right`, `run`,
`jump` appended, originals untouched), `Keyframe.yOff` gives every
member a vertical-offset track (stage px, negative = up, resolved
per key — never carried forward), and the DSL gains the `jump`
sugar (`jump for <dur> [height <n>]`, default height 90) writing
three ordinary keys: launch `{yOff 0, ease smooth}`, apex
`{yOff −height, ease smooth}`, landing `{yOff 0, no ease}`.
Example: `examples/v05/the-jump.story` with a 14-check assert file
(7 `yoff` checks). Spec: `SPEC-POSES-PLUS.md`; gate:
`tests/PARITY-POSES-PLUS.md` over
`tests/fixtures/poses-plus-golden.json`.

## CI verdicts (repo `turjaun985123/storyforge`, 19 jobs)

| Run | Commit | Verdict |
| --- | --- | --- |
| 47986004254 | `c392575` | FAILURE — POSES+ job only; other 18 SUCCESS (incl. RENDER adoption agreement for the new frame) |
| 47986332418 | `611ecc5` | **SUCCESS — 19/19** (pinned verification; every POSES+ and RENDER step verified) |
| confirming run | report commit | **SUCCESS — 19/19** (see git log; report-only change) |

## Parity numbers (run 47986332418, comparator output)

- **Pose registry (§2):** both backends list exactly the eleven
  ids in append-only order; library values agree across backends
  on all eleven and deep-equal the fixture for the six new poses.
- **Assembled joints (§3):** worst distance **0.000000** across
  all six poses × both backends (17 joints + headCentre + groundY
  each); kneel's `ankle.y == knee.y` equality holds to 6dp on
  both sides in both backends; the fixture's self cross-checks
  (kneel arms == assembly-golden REST arms, point-right legs ==
  REST legs) hold exactly.
- **Compile (§4):** the-jump byte-identical in TS + Rust + CLI vs
  `expectedStory`; the height-omitted variant (`kid jump for 1`)
  compiles to the identical story in both backends — 90 is the
  default. The t=2 pose+jump merge into one key, the launch/apex
  `smooth` eases, the landing key's missing ease, and the explicit
  `yOff: 0`s all pin as specified.
- **Sampling (§5):** yOff exact at all six times (kid
  0/0/0/**−90**/0/0, adult 0), ground points 1410 at t=2.5 and
  1500 elsewhere; angle pins worst diff **3.33e-07** (the t=1 kid
  midpoint lerp rest→jump and the adult's armR lerp pins at
  u = ⅓/½/⅔/⅚).
- **story_check (§6):** the-jump 14/14 assertions pass; the
  fixture's `storyCheckYoff` set equals the shipped assert file's
  yoff checks exactly.
- **Errors (§8):** all 3 cases exact in both backends — messages
  pinned verbatim + TS code `dsl.parse` (completion pin below).

## Fix round (run 47986004254 → 47986332418)

1. **Rust `dump_dsl.rs` dropped `Keyframe.y_off`.** The Rust
   compiler produced yOff correctly all along (the §5 sampling
   gate read −90 from it via `dump_poses_plus`), but the DSL
   dumper's hand-rolled `key_json` writer omitted the field — the
   same defect class Batch 18 found for `face`. `yOff` emission
   added; inert for every prior story (no earlier key carries
   yOff, and the DSL/dialogue/camera/props/expressions jobs all
   stayed green).
2. **§8 completion pin.** The three jump error cases pinned with
   the landed compilers' exact wording, read from the run-1 CI
   dumps where TS and Rust agreed verbatim: parser layer in both
   backends (TS code `dsl.parse`) — `jump duration must be
   positive (got 0)`, `jump height must be positive (got 0)`,
   `jump height must be positive (got -30)`. The negative height
   is rejected by the parser's positivity check (the number lexer
   accepts `-30` as a token first). `errorMatchLaw` extended to
   message equality + TS code equality; PARITY-POSES-PLUS §8
   updated. No PENDING-COORDINATOR markers remain in the fixture.
3. **Coordinator pre-push fixes** (in the batch commit itself):
   `rust/bin/dump_story.rs` gained `y_off: None` in its Keyframe
   literal; the Rust DSL's jump keys are pushed as ORDINARY keys
   (generated flag removed — TS R15 alignment; rule 13's
   generated-key collision guard no longer applies to jump keys,
   exactly as in TS); `examples/story-viewer.html` gained the
   missing `sit-prep`/`think` pose-table entries (values from
   `src/character/poses.ts`), so all players now carry all 11
   poses (playground, agent-stories and the export template
   already had them).

## Adoption — the-jump-t2.5.svg (PARITY-RENDER §2)

Run 47986004254: TS == Rust byte-for-byte (28368 B) — agreement
precondition met. The coordinator then read the frame in full and
verified: identity transform; first-meeting horizon (sky
`#BFE7FF`, ground `#8ED081`, horizon 1500) + sun (880, 260, r 90);
draw order background → adult → kid; **kid airborne** — ground
point 1410 (leg outlines bottom out at the footAnchors,
1410 + 6·cos(−50°) ≈ 1413.9; nothing touches the 1500 line),
tucked jump pose with arms up (hands beside the head at y≈1145),
head centre exactly 90 above its grounded position; **adult
grounded at the u=0.5 mid-lerp** — right arm diagonal down-left
across the body (wrist ≈ (273, 1325)), i.e. shoulder −40/elbow 4,
NOT the pure point-right (which would be horizontal at y≈1204,
wrist x≈219) and not rest (hanging at x≈400); 5 neutral face
entries after each head, the kid's correctly mirrored for left
facing; **no caption** (the-jump has no dialogue); canonical
numbers, final newline. Pinned sha256 `ea200de4…` + byteLength
28368 in `render-golden.json`; run 47986332418 byte-gated all
seven frames in pinned mode.

## Open items (non-blocking)

- **`jump` pose height/bbox unpinned** (the fixture's
  `heightPending`): with both arms up, the assembled minY belongs
  to the hand/arm outline samplers, not to any joint; completing
  the pin requires a verified outline derivation, never a
  captured renderer bbox. Joints + groundY are pinned exactly.
- Poses on non-regular-adult presets are unpinned (values are
  preset-independent data over shared FK; only regular-adult
  assembly is gated here) — PARITY-POSES-PLUS §12.
- `jump` combined with `walk`/`move`, overlapping jumps, and a
  story ending mid-jump are legal-or-not per the merge law but
  unfixtured; non-default jump heights are pinned only through
  the sampling law's linearity (the arc is fixtured at height 90
  only, plus the default-height compile pin).
- Players (story-viewer, playground, agent-stories, export
  template) render poses/yOff review-only, as in every prior
  batch; the playground's inline compiler implements the jump
  sugar itself (agent-reported, not CI-gated).
- Carried forward: non-static-camera SVG golden frame unpinned;
  caption XML escaping unpinned; `</script>` export-template
  limit; eyes/brows spacing quirk (eyes ±spacing·R vs brows
  ±spacing/2·R) still mirrored verbatim in both gated backends.
