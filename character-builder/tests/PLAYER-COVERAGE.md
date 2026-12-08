# Player Coverage — Per-Surface Feature Audit

Companion deliverable of **SPEC-INLINE.md** (Batch 21). This is the
written audit of the four player surfaces — the story-viewer
(`examples/story-viewer.html`), the DSL playground
(`examples/dsl-playground.html`), the agent-stories page
(`examples/agent-stories.html`), and the export player template
(`scripts/export_player_template.html`) — against the feature set
of the canonical model. Compiled-output parity for the two pages
that carry compilers is machine-gated by PARITY-INLINE; everything
drawn or played remains **review-only**, as with every player
surface in this programme. Marks:

- **Gated** — compile output for this feature is compared against
  the canonical fixtures in CI (PARITY-INLINE corpus cells).
- **Implemented** — present in the surface's code, verified by
  reading it (this audit); behaviour is review-only, not gated.
- **Partial** — present with a named gap (see the cell note).
- **Missing** — not present; recorded as an open item below.

Audit basis: full read-throughs of all four surfaces in Batch 21
(story-viewer 1,627 lines; playground 2,518; export template
1,299; agent-stories after its Batch-21 ports), plus the
Batch 17–20 player-wiring batches. Updated in Batch 23 (props
registry 9 → 15 kinds, presets 6 → 7 on all surfaces),
Batch 24 (camera-follow row; story-viewer table completion
closing O1's table gaps; F2 prop-duplicate fix), Batch 25
(weather + fade-cuts rows — PARITY-WEATHER §9), and Batch 26
(held-props row — PARITY-HELD §12; stale duplicate prop-kind
blocks removed from the playground and the export template —
the final census is 15 unique kinds on all four surfaces),
and Batch 27 (props registry 15 → 18 kinds — window, door,
rug; room-backgrounds row — PARITY-INTERIORS §8; the census
now stands at 18 unique kinds on all four surfaces, gated
by the INTERIORS job), and Batch 30 (face-blend, dance-sugar
and camera-cut rows — PARITY-TRANSITIONS; `the-recital` is a
pinned INLINE corpus story, which also gates the pages'
leading-cut seed key), and Batch 31 (weather-intensity and
hold-flip rows — PARITY-REFINEMENTS; `the-garden-shift` is a
pinned INLINE corpus story, which also gates the pages'
intensity tokens and the holdFlip write law).

## Coverage table

| Feature | Story-viewer | Playground | Agent-stories | Export template |
| --- | --- | --- | --- | --- |
| Presets (7) | Implemented (7/7) — **completed in Batch 24** (was 3/7, see O1) | Implemented (7/7) | Implemented (7/7) | Implemented (7/7) |
| Inline CharacterSpecs | **Missing** (O1, residual) | **Missing** (O2) | Not audited (O3) | Implemented (`resolveCharacter`) |
| Part types (per part) | Implemented — head/torso/arm/leg 6/6, hand 6/6, foot 6/6 — **completed in Batch 24** (was hand 3/6, foot 1/6, see O1) | Implemented | Implemented | Implemented |
| Poses (11) | Implemented | Implemented | Implemented | Implemented |
| Walk (canonical `walkPose` + key generation) | Implemented (note N1) | Implemented + compile **gated** | Implemented + compile **gated** | Implemented (compiled keys — no generator on this surface, by design) |
| Move / scale / facing (track sampling) | Implemented | Implemented + compile **gated** | Implemented + compile **gated** | Implemented |
| Dialogue captions | Implemented | Implemented + compile **gated** | Implemented + compile **gated** | Implemented |
| Camera (incl. sample-time clamp) | Implemented | Implemented + compile **gated** | Implemented + compile **gated** | Implemented |
| Camera follow (Batch 24) | Implemented (playback — function-evaluation law; no compiler on this surface) | Implemented + compile **gated** (Batch 24: verb port + follow sampler; `the-follow` is a pinned INLINE corpus story) | Implemented + compile **gated** (Batch 24: verb port + follow sampler; `the-follow` is a pinned INLINE corpus story) | Implemented (playback — function-evaluation law) |
| Props (18 kinds, back + front layers) | Implemented (18/18 — registry completed in Batch 23 at 15, extended in Batch 27 with window/door/rug; duplicate-key drift removed in Batch 24, see F2) | Implemented + compile **gated** | Implemented + compile **gated** | Implemented |
| Room backgrounds (Batch 27 — `wall` line, wall/floor bands, no sun) | Implemented (playback — two bands, no sun drawn for a room scene) | Implemented + compile **gated** (Batch 27: `wall` line port; `the-visit` is a pinned INLINE corpus story) + playback (bands) | Implemented + compile **gated** (Batch 27: `wall` line port; pinned corpus) + playback (bands) | Implemented (playback — two bands, no sun) |
| Scenes / cuts (multi-scene stories) | Implemented | Implemented + compile **gated** | Implemented + compile **gated** | Implemented |
| Weather (Batch 25 — `weather rain\|snow`, deterministic screen-space field) | Implemented (playback — `weatherElements` formulas + active-scene rule; no compiler on this surface) | Implemented + compile **gated** (Batch 25: `weather` block line port; `the-storm` + `snow-day` are pinned INLINE corpus stories) + playback (field drawn after the world group, before the fade overlay) | Implemented + compile **gated** (Batch 25: `weather` block line port; pinned INLINE corpus stories) + playback (same draw order) | Implemented (playback — same formulas, screen space after the world, before the fade overlay) |
| Fade cuts (Batch 25 — `cut … fade <dur>`, fade-through-black) | Implemented (playback — `fadeAlphaAt` triangle law, black rect after weather, under captions) | Implemented + compile **gated** (Batch 25: fade suffix port; the-storm's `fade: 1.2` is byte-pinned by the INLINE corpus) + playback (same overlay law) | Implemented + compile **gated** (Batch 25: fade suffix port; pinned corpus) + playback (same overlay law) | Implemented (playback — same overlay law) |
| Held props (Batch 26 — `hold <kind>` / `hold none`, right-hand anchor, scale 0.55) | Implemented (playback — sampled hold track drives the held entry after the hands; no compiler on this surface) | Implemented + compile **gated** (Batch 26: verb port incl. the `hold <dur>` disambiguation; `the-gift` is a pinned INLINE corpus story) + playback (held entry drawn after the member's hands) | Implemented + compile **gated** (Batch 26: verb port; pinned corpus) + playback (same entry position) | Implemented (playback — compiled hold keys sampled; held entry after the hands, before the weather field) |
| Face blends (Batch 30 — `face … blend <dur>`, numerics lerp, styles switch at u = 0.5) | Implemented (playback — blend resolved at rig-build from the sampled blend fields) | Implemented + compile **gated** (Batch 30: blend suffix port; `the-recital` is a pinned INLINE corpus story) + playback | Implemented + compile **gated** (Batch 30: blend suffix port; pinned corpus) + playback | Implemented (playback — blend applied at draw time) |
| Dance sugar (Batch 30 — `dance for <dur>`, ordinary alternating pose keys) | Implemented (playback — the expansion arrives as compiled pose keys; no generator on this surface) | Implemented + compile **gated** (Batch 30: verb port; the expansion is byte-pinned by the INLINE corpus) | Implemented + compile **gated** (Batch 30: verb port; pinned corpus) | Implemented (playback — compiled pose keys) |
| Camera cut (Batch 30 — `camera cut to …`, incoming segment holds; leading cut seeds the static key) | Implemented (playback — cut-hold segment law in the camera sampler) | Implemented + compile **gated** (Batch 30: verb port incl. the leading-cut seed; the seed + cut keys are byte-pinned by the INLINE corpus) + playback | Implemented + compile **gated** (Batch 30: verb port incl. the leading-cut seed; pinned corpus) + playback | Implemented (playback — cut-hold segment law) |
| Weather intensity (Batch 31 — `weather rain light\|heavy`, count + speed table, absent = normal) | Implemented (playback — intensity tables in the field generator; no compiler on this surface) | Implemented + compile **gated** (Batch 31: third weather token port; `the-garden-shift` is a pinned INLINE corpus story) + playback (field generated with the scene's intensity) | Implemented + compile **gated** (Batch 31: third weather token port; pinned corpus) + playback | Implemented (playback — intensity tables) |
| Hold flip (Batch 31 — `hold <kind> flip`, local-x mirror before the facing mirror; every hold statement writes holdFlip) | Implemented (playback — compiled holdFlip keys sampled; flipped held entry) | Implemented + compile **gated** (Batch 31: `flip` suffix port incl. the write law; `the-garden-shift` is a pinned INLINE corpus story) + playback (flipped held entry) | Implemented + compile **gated** (Batch 31: `flip` suffix port; pinned corpus) + playback | Implemented (playback — compiled holdFlip keys sampled; flipped held entry) |
| Facing checks (Batch 31 — story_check `facing` kind) | n/a — checker surface only (scripts/story_check.mjs; gated by the REFINEMENTS job's 26-check run) | n/a | n/a | n/a |
| Expressions (sampled faces) | Implemented (playback; named-expression resolution n/a — no compiler) | Implemented + compile **gated** (Batch 21 port) | Implemented + compile **gated** (Batch 21 port: verb, face track, head-group override) | Implemented (playback) |
| yOff / jump | Implemented — **fixed in Batch 21** (was divergent, see F1) | Implemented + compile **gated** | Implemented (verb added in Batch 21) + compile **gated** | Implemented (playback of compiled yOff keys) |
| Face mirroring (left-facing members) | Implemented | Implemented | Implemented (note N2) | Implemented |

Notes:

- **N3 (Batch 25 model surfaces):** the canonical model
  compilers (TS `src/dsl/`, Rust `src/wgpu/dsl.rs`, the CLI)
  are not columns of this table — their weather/fade compile
  parity, the element fields, and the fade law are gated
  directly by PARITY-WEATHER §§3–5 (the WEATHER CI job). The
  weather/fade rows above cover the four player surfaces
  against the same laws.
- **N4 (Batch 26 model surfaces):** the canonical model
  compilers' hold compile parity, the presence-law sampling,
  and the render-list entry are gated directly by
  PARITY-HELD §§3–5 (the HELD CI job); the held-props row
  above covers the four player surfaces against the same
  laws. Player PLAYBACK of the held entry is review-only
  (no pixel gate exists for any surface) — the byte gate for
  the held entry is the adopted the-gift-t6.5 frame
  (PARITY-HELD §7).
- **N1 (story-viewer walk):** its `generateWalkKeys` stamps
  `facing` only on the first generated key, not on every key as
  the canonical generator does. Behaviourally equivalent on this
  surface because its `resolveTrack` carries facing forward and
  its sampler steps it — but the emitted key shape differs from
  canonical. The viewer plays pre-compiled stories, so no gate
  consumes its generator; recorded here for honesty.
- **N2 (agent-stories eye spacing):** the page's face generators
  follow the centre-to-centre spacing reading, where the model's
  `eyes.ts` places eyes at ±spacing·radius and `mouthBrows.ts`
  places brows at ±spacing/2·radius — the model's own known
  inconsistency, mirrored verbatim by the gated backends
  (PARITY-FACES). A recorded divergence on a review-only surface,
  not a gate failure.

## Fixed in this batch

- **F2 (story-viewer prop-table duplicates, Batch 24):** the
  viewer's `PROP_KINDS` table carried the six Batch-23 kinds
  twice — the canonical registry block (Batch 23 coordinator)
  followed by a second block with a sibling agent's spec-draft
  values for `ball`, `book`, `flower`, `umbrella` and
  `watering-can`, which WON under JS object semantics. The viewer
  therefore drew those five kinds with non-canonical colours and
  coordinates. Batch 24 removed the duplicate block; the canonical
  registry values (verified against `src/props/registry.ts`) now
  govern. Review-only surface, so no gate caught it — found by
  the Batch-24 story-viewer agent's read-through.
- **F1 (story-viewer yOff):** the viewer's `resolveTrack` carried
  `yOff` forward across keys (`key.yOff ?? state.yOff`), while the
  canonical law (SPEC-POSES-PLUS; `src/story/interpolate.ts`) is
  per-key: a key without yOff contributes 0, never carried. The
  code even carried a comment claiming the per-key law while
  implementing the carry. Batch 21 aligned the code and the
  comment to the canonical law. The divergence was masked for
  DSL-compiled stories because the `jump` sugar writes explicit
  yOff 0 launch/landing keys; a hand-authored track that set yOff
  once and omitted it later would have stayed airborne in the
  viewer while grounding in the canonical model.

## Open items (recorded, not fixed — with reasons)

- **O1 — story-viewer preset/part gaps. CLOSED in Batch 24**
  (SPEC-CAMERA-FOLLOW Part 2) for the tables: the viewer now
  carries all 7 presets (`regular-adult`, `kid`, `broad-worker`,
  `elder`, `round-belly-dad`, `tall-slim`, `youngster` incl. its
  carried face), all 6 hand types and all 6 foot types, ported
  from canonical data. Its five built-in stories use only
  previously-supported types, so their playback is unchanged by
  construction. **Residual (still open):** the viewer still has
  no inline CharacterSpec resolution path (`buildScene` treats
  `member.character` as a preset-id string) — the same residual
  as O2/O3, kept open for the reason recorded there.
- **O2 — playground inline CharacterSpecs.** The playground's
  compiler accepts preset ids only in `cast` lines, and its
  player resolves `member.character` as a preset id — an inline
  CharacterSpec can neither be authored nor played there.
  Reason: pre-existing limitation, not Batch-18/20 drift — the
  canonical DSL itself authors cast members by preset, so no
  `.story` script can produce an inline spec; support would only
  matter for hand-authored compiled stories, which are the export
  template's surface (implemented there). Out of this batch's
  scope.
- **O3 — agent-stories inline CharacterSpecs.** Not audited in
  this batch: the page's cast resolution is preset-based in all
  stories it ships and in the gated corpus. Same reasoning as O2
  applies; recorded so the cell is an explicit unknown rather
  than an implied pass.
- **O4 — story-viewer built-in the-outing demo numbers.** The
  viewer's hand-authored compiled demo of `the-outing` carries
  its own walk numbers (kid x ≈ 647 mid-walk) where the canonical
  model produces 660 (INTEGRATION-SCENES, recorded there). The
  demo is illustrative, review-only, and not produced by any
  compiler; aligning it means re-authoring the literal from the
  canonical compile. Recorded, not fixed.
- **O5 — page diagnostic wording.** Playground and agent-stories
  error message text/codes are unpinned by design (PARITY-INLINE
  §3 gates verdicts only). A page whose message misleads while
  rejecting correctly passes the gate; wording quality stays a
  review matter.

## What this audit is not

Sampling and drawing on all four surfaces remain review-only: no
pixel or sampled-geometry gate covers the pages (the SVG frame
gate covers the canonical renderer, not the pages). "Implemented"
above means the code path exists and was read against the
canonical law in this batch — not that CI proves the drawn
result. The one behavioural divergence found by reading (F1) was
fixed in this batch precisely because it contradicted a pinned
canonical law; the remaining gaps are capability gaps (O1–O3),
not law violations.
