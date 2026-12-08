# INTEGRATION-HELD — Batch 26 (HELD PROPS)

**Verdict: CI-GREEN — 25/25 jobs.** Runs `48006196410`
(24/25: the new HELD job failed on a defect in the
coordinator's own round-trip harness, see §4) and
`48006733696` (25/25 jobs success, verified at job/step
level twice, including the HELD comparator, story_check
and round-trip steps and the RENDER job byte-gating the
adopted frame in full mode). Batch commit `2a2a161`,
fix-round + adoption commit `d395a22`, on top of Batch
25's `68c9a7f`.

## 1. What landed

- **Model:** `Keyframe.hold?: string | null` — a
  three-state step track (kind id / explicit null from
  `hold none` / absent = no change). Presence law: the
  sampled member carries `hold` iff a hold key exists at
  or before t. Full surface: TS + Rust model, serializer
  (present-null survives the round-trip; the bare seed
  key stays hold-free), validator (`validate_holds` in
  Rust; TS validation likewise), canonical compilers
  (TS/Rust/CLI), both inline page compilers, story_check
  (`hold` check kind), all four player surfaces, DSL.md
  §3.14 + §10 + quick reference, README.
- **DSL:** `at <t>: <member> hold <kind>` / `hold none`,
  disambiguated from the v0.2 `hold <dur>` by token kind
  (number = duration, word = prop) in all four compilers.
  A give is two statements at one t on different members.
- **Render:** a `held:<kind>` entry immediately after the
  member's hand entries (before the head), primitives =
  the kind's registry primitives under s = 0.55 × member
  scale at the sampled `handAnchorR`, facing-mirrored
  around the anchor. TS `buildHeldPropEntry` in
  `src/character/renderList.ts`; Rust in `src/wgpu/svg.rs`.
- **Example:** `examples/v10/the-gift.story` (first-meeting,
  10 s) + 13 story_check checks (5 hold), all passing.
- **Gate:** dedicated 25th CI job `held-parity`
  (PARITY-HELD §§3–6): five-compiler compile agreement
  (INLINE corpus gained the-gift as its 8th pinned
  canonical script), presence-law sampling rows exact,
  the regression probe (the-wave samples hold-free),
  the render-list entry exact vs the fixture, the
  three-state serialize round-trip, 3 error cases
  (verdict + line gated; wording not — §5).

## 2. Coordinator wiring notes

- **svg.rs extraction:** the held transform was extracted
  into `pub fn held_entry_primitives` + `pub fn
  member_held_entry` so the Rust gate harness
  (`rust/bin/dump_held.rs`) exercises the frame renderer's
  own resolution + transform code. The renderer delegates
  to the same functions; element writing for placed and
  held props now shares one match (`stage_primitive_element`).
  The entry's POSITION is by construction in
  `member_elements` and is proven end-to-end by the
  adopted frame (§6); the TS harness checks the position
  on the render-list surface directly (sequence splice
  after `handRight`, before `head`).
- **Dedupe census (work item 1):** the stale second
  prop-kind block (draft values for ball/book/flower/
  umbrella/watering-can — e.g. ball `#F59F00`, book
  `#3B5BDB`/`#F8F5EC`, umbrella `#4C6EF5`) was removed
  from **both** `examples/dsl-playground.html` AND
  `scripts/export_player_template.html` (the template
  duplicate was found by the census; the brief expected
  only the playground). Final census: all four surfaces
  (playground, agent-stories, story-viewer, template)
  carry exactly 15 unique prop-kind keys, zero duplicates,
  values equal to `src/props/registry.ts`.

## 3. DERIVE discharges (fixture openDerivationRisks)

1. **First-key x-completion — fixture stood.** All five
   compilers compile the-gift byte-equal to the fixture:
   hold-created first keys carry the funnel-completed x
   (adult t=0 x 340, kid t=5 x 700). No side moved.
2. **Entry composition — aligned without moving numbers.**
   The landed TS shape is exactly `{name, kind,
   primitives}`; the fixture's `entryId` maps to `name`.
3. **story_check shape — resolved in-batch** before the
   first CI run (the `kind` key), by the fixture author.

## 4. The one failure and the fix round

Run `48006196410`'s HELD job failed at the round-trip
step: *"the-wave (pre-Batch-26) round-trip does not
reproduce the story exactly."* Root cause was in the
coordinator's harness, not the model: `check_held_roundtrip.mjs`
compared the deserialized story against the RAW Batch-10
fixture object, whose `expectedStory` predates dialogue
and has no `dialogue` field — while the serializer's
document law writes `dialogue: []` for an absent array
(the Batch 13 ruling: that normalization lives in the
comparators). The fix applies exactly that one
normalization to the expectation; no model code, no
fixture story, and no other check moved. Everything else
in the HELD job (compile dumps, determinism, sampling,
render list) had already passed as steps/artifacts in
that run, and the comparator + story_check steps passed
in the confirming run.

## 5. Fixture derivation correction (recorded openly)

The fixture's held-entry y pins were hand-derived from
scene-golden's anchor display `1410.685607` — itself the
6dp-rounded display of the full-precision anchor
`1410.68560608…`. Both backends agreed with each other
exactly at the pinned value `1410.685606`; the fixture's
three y digits (anchor, cover rect, pages rect) moved
1e-6, with the reason recorded in the fixture's
`anchorSource`. No implementation moved. (Batch 20/25
derivation-correction precedent; x values were exact and
did not move.)

## 6. Frame adoption — the-gift-t6.5.svg

Adopted under PARITY-RENDER §2 from run `48006196410`:
TS == Rust byte-for-byte (28,832 B, sha256
`4cc4f6435f6ef317d32ba0d3e75a1e36d5083516ac6a72657f3887492c3a4f53`),
pinned in `render-golden.json`. The coordinator read the
frame in full: first-meeting horizon (sky `#BFE7FF`,
ground `#8ED081`, horizonY 1500) + sun (880, 260, r 90);
NO `prop:` entries; the kid's two held rects (cover
`#6741D9` at 644.104115/1375.485606 28.6×35.2, pages
`#FFF4E6` at 646.854115/1378.235606 23.1×29.7) sit
immediately after the kid's hand paths, the book's
bottom edge on the hand anchor; the adult has NO held
element (empty-handed since t=5) and wears wave-right;
the kid wears the HAPPY face (happy-arc eyes, grin,
raised brows); caption `kid: Thank you!`; identity
camera transform; trailing newline. It is the
programme's 15th pinned frame and its first with a held
prop. The confirming run byte-gates it in full mode.

## 7. Error-wording note

The 3 error cases are gated on verdict + line + pinned
substrings. The Rust unknown-kind message ("unknown prop
kind 'telescope' (known: …)") differs in wording from
the TS message ("unknown prop kind 'telescope' in hold
for member 'adult' …") — the recorded backend-family
precedent; wording is deliberately not gated for this
case (PARITY-HELD §3).

## 8. Open items (recorded, not blocking)

- TS `buildHeldPropEntry` throws on an unknown kind
  while `svg.ts` gates with `isPropKind` and the Rust
  renderer paints nothing; `validate_holds` rejects
  upstream, so the divergence is unreachable through any
  compiler — deliberate, documented in PARITY-HELD §13.
- Malformed-number tokens (`hold 2x`) route differently
  in the Rust mirror (pre-existing `parse_num` divergence
  class).
- Not covered by this batch (by spec): two-hand/left-hand
  holds, held-prop animation, hold across cuts; non-book
  kinds are data-gated only — watering-can is the
  mirror-sensitive extension candidate for a future
  pinned frame.
- Player playback of the held entry is review-only (no
  pixel gate exists for any surface); PLAYER-COVERAGE
  carries the held row + note N4.
