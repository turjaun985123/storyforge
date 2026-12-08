# Held-Prop Parity — How Held Props Are Checked in CI

Scope: **SPEC-HELD.md** (Batch 26) — the `Keyframe.hold`
field (`string | null | absent`), the DSL statements
`at <t>: <member> hold <kind>` and `at <t>: <member> hold
none`, the hold step track in the samplers, the `held:<kind>`
render-list entry, and the `hold` kind in `story_check` —
layered on the prop registry of SPEC-PROPS (Batch 15, grown
Batch 23), the key/merge law of SPEC-DSL, and the step tracks
of SPEC-EXPRESSIONS (Batch 18). The canonical story
(`the-gift`: the adult holds a book, walks to the kid, and
hands it over at t=5; the kid holds it, turns happy, and says
thanks) must compile in **all five compilers** — TS
`src/dsl/`, Rust `src/wgpu/dsl.rs`, the CLI, and the two
inline page compilers (playground + agent-stories, via the
Batch-21 extraction harnesses) — to exactly the story pinned
in `tests/fixtures/held-golden.json`; its hold samples must
match the step law at the pinned times; its render list must
carry the kid's `held:book` entry with the pinned primitives;
its assert file must pass under `story_check` (13 checks,
5 of them the new `hold` kind); and ONE SVG frame (t=6.5,
the kid holding the book, caption up) is adopted under the
render protocol.

Status of this document: **CI-GREEN** (Batch 26) — runs
48006196410 (24/25; the HELD job's round-trip harness
defect, fixed in the fix round) and 48006733696 (25/25
jobs success, verified at job/step level twice). The
expected story, sampling rows, and held-entry primitives
in the fixture were derived by hand from SPEC-HELD, the
pinned key law of the earlier batches, the registry, and
scene-golden's placed joints — never captured from a
compiler, sampler, checker, or renderer run. All three
DERIVE items are discharged (the fixture's
`openDerivationRisks` carry the records; the only fixture
movement was the 1e-6 anchor-y derivation correction
recorded in the fixture's anchorSource). Evidence:
INTEGRATION-HELD.md.

## 1. The law being enforced

1. **Hold is a key field with three states.** `hold: "<kind>"`
   (holding that registry prop), `hold: null` (explicitly
   empty-handed), and no `hold` field at all (no change) are
   three distinct states, in the model and in canonical JSON.
   The DSL writes exactly two of them: `hold <kind>` writes
   the string, `hold none` writes the null. No other
   statement writes the field, and no compiler synthesizes
   it (a story with no hold statements compiles with no
   `hold` byte anywhere).
2. **Hold is a step track.** Resolution is carry-forward of
   the latest hold key at or before t — no lerp, no easing,
   no anticipation: the value switches AT its key time. The
   sampled member carries `hold` **iff** at least one hold
   key exists at or before t, with the resolved value
   (string or null). Before the first hold key the field is
   ABSENT — not null — so pre-Batch-26 stories, and
   not-yet-holding members of new stories, sample
   byte-identically to before.
3. **Hold merges like every field.** A hold statement
   writes onto the key at its t under the field-disjoint
   merge law: it may share a key with pose/x/face fields;
   two DIFFERENT hold values at one t for one member are a
   key conflict; the same value twice merges silently.
4. **A give is two statements.** There is no transfer verb:
   the giver's `hold none` and the receiver's `hold <kind>`
   at the same t, on different tracks, exchange the prop
   with no instant at which both or neither hold it.
5. **Kinds are validated.** A hold value that is not one of
   the 15 registry kind ids is a compile-time error (the
   unknown-prop-kind family) and the story is withheld;
   story-level validation applies the same check to
   hand-built stories. `hold none` is the only non-kind
   argument; there is no `hold <pose>`-style overloading —
   but note the §3.8 collision: `hold <dur>` (a NUMBER) is
   the v0.2 duration hold, `hold <kind>` / `hold none` (a
   WORD) is this batch's. The token kind disambiguates;
   a compiler that confuses them fails §3.
6. **The held prop is drawn at the right hand.** While the
   resolved hold is a kind, the member's render list
   carries ONE entry `held:<kind>` immediately AFTER the
   member's hand entries, containing the kind's registry
   primitives transformed by: `s = 0.55 × member scale`;
   anchor = the member's sampled `handAnchorR` (stage
   space); facing mirror around the anchor
   (`lx → facingSign · lx`); stage point
   `(anchorX + facingSign · lx · s, anchorY − ly · s)` —
   the prop's local bottom-centre sits at the hand. A null
   or absent hold draws NO entry. The transform is
   axis-aligned (scale + mirror, never rotation), so rects
   stay rects and circles stay circles.

## 2. Fixture format (`held-golden.json`)

- `script.text` — the pinned script: `the-gift`, scene
  `first-meeting`, duration 10, seven statements, with the
  derivation note in `script.note`. Byte-identical to
  `examples/v10/the-gift.story`.
- `expectedStory` — the full StorySpec: the first-meeting
  scene embedded verbatim, the two tracks (adult 5 keys,
  kid 3 keys incl. the bare seed), the single dialogue
  line; NO `camera`, NO `scenes`.
- `expectedStoryDerivation[]` — key by key (R2 first-key
  x-completion, R6 move keys, R14 face, R11 dialogue, the
  seed-key law).
- `holdLaw` — §1 in the fixture's own words.
- `samplingHold[]` — `{t, adult: {hold, holdFieldPresent,
  x}, kid: {hold, holdFieldPresent}, why}` at t = 0, 2, 4,
  5, 5.5, 6.5, 8, 10.
- `heldRenderEntry` — the kid's render-list entry at
  t=6.5: anchor (from scene-golden), scale factor,
  facing sign, the two placed book primitives, the
  transform derivation, and the DERIVE note on the entry's
  field composition.
- `storyCheck` — the assert file's census (13 checks,
  5 hold) and the pinned `hold` check shape.
- `errorCases[]` — `{id, name, script, expectStory: null,
  expectDiagnostics: [{line, contains[]}]}` × 3, matched
  under `errorMatchLaw`.

## 3. Compile gate (blocking, runs on every PR)

For the canonical script, independently per compiler — **five**
of them: TS (`src/dsl/`), Rust (`src/wgpu/dsl.rs`), the CLI
(`scripts/compile_story.mjs`), and the two inline page
compilers (playground and agent-stories, extracted by the
Batch-21 harnesses; the-gift joins the INLINE corpus as a
pinned-expectation story):

- compilation succeeds with no error diagnostics;
- the StorySpec deep-equals `expectedStory` — **including**
  the adult's `{hold: "book", t: 0, x: 340}` and
  `{hold: null, t: 5}` keys, the kid's bare `{t: 0}` seed
  and `{hold: "book", t: 5, x: 700}` key, and the ABSENCE
  of hold on every other key;
- the canonical JSON of every compiler's output and of
  `expectedStory` is byte-identical across all five
  compilers — `hold: null` must survive canonicalization
  as a present null, not be dropped as if absent;
- the compiled story passes `validateStory` with zero
  errors (in particular the hold validation: every hold
  string is a registry kind id), and its serialize →
  deserialize round-trip reproduces it exactly, null holds
  included — and a pre-Batch-26 story's round-trip stays
  hold-free (no synthesized `hold: null`);
- the three error cases each return NO story and a
  diagnostic matched under `errorMatchLaw`
  (unknown kind, same-t conflict, unknown member).

### 3.1 Coordinator cross-check duty (DERIVE item 1)

The fixture pins R2 first-key x-completion on HOLD-created
keys (adult t=0 → x 340; kid t=5 → x 700), by the
programme's established funnel law: the first authored key
of a track is completed with the member's tracked x
(pinned for face-created keys by the-news; generalised on
the pages in Batch 21). If the landed compilers agree with
each other but emit those two keys WITHOUT x, the
coordinator records the divergence in the batch report and
resolves it in the open — spec → fixture → implementation,
in that order (PARITY-WEATHER §3.1 precedent). The expected
resolution is that the compilers align to the funnel law;
a silent fixture edit to match output is re-goldening
either way.

## 4. Sampling gate (blocking, runs on every PR)

Sample the compiled the-gift in both backends (TS + Rust
samplers) and assert every row of `samplingHold[]`:

| t | adult hold | kid hold | What it pins |
|---|---|---|---|
| 0 | `"book"`, present | absent | The t=0 hold key is in effect from the first instant; the kid's bare seed key creates NO hold field. |
| 2 | `"book"` | absent | Mid-move (x = 430, the smooth midpoint): hold is a step, untouched by the motion segment. |
| 4 | `"book"` | absent | One second before the give, the kid STILL has no hold field — no anticipation. |
| 5 | `null`, present | `"book"`, present | The give at its exact instant: step tracks switch AT their key. |
| 5.5 | `null` | `"book"` | The face key at 5.5 touches neither member's hold. |
| 6.5 | `null` | `"book"` | The adoption instant. |
| 8 | `null` | `"book"` | Carry-forward past the caption window. |
| 10 | `null` | `"book"` | The end sample (clamped): the last hold keys still rule. |

Plus the regression probe: sampling a pre-Batch-26 story
(the-wave) yields NO `hold` field on any member at any
sampled t — the field's presence law is part of the gate,
not a hope.

## 5. Render-list gate (blocking, runs on every PR)

Build the render list for the compiled the-gift at t=6.5
in both backends and assert:

- the kid's entries include `held:book` **immediately
  after** the kid's hand entries (after `handR`/`handL` —
  whatever the list's hand-entry ids are, the held entry
  follows them and precedes any later member's entries);
- the entry's primitives deep-equal `heldRenderEntry`'s
  two rects exactly (canonical 6dp numbers): cover
  `(644.104115, 1375.485607, 28.6 × 35.2, #6741D9)`,
  pages `(646.854115, 1378.235607, 23.1 × 29.7, #FFF4E6)`;
- the adult — hold null since t=5 — has NO held entry;
- at t=2 the situation is inverted: the ADULT has a
  `held:book` entry (anchored at the adult's sampled
  handAnchorR at its mid-move placement) and the kid has
  none. (Only the kid-at-6.5 primitives are byte-pinned;
  the t=2 row pins presence/absence and the anchor law,
  because the adult's mid-move anchor is a sampler product
  the fixture deliberately does not hand-derive.)

### 5.1 Coordinator cross-check duty (DERIVE item 2)

`heldRenderEntry` pins the entry id (`held:book`) and the
primitive numbers; the landed render list's exact field
layout for the entry is aligned to this object's shape by
the coordinator at the gate's first run WITHOUT moving
the numbers. If the implementation's entry shape cannot
carry the pinned numbers, that is an implementation bug,
not a fixture edit.

## 6. story_check gate (blocking, runs on every PR)

Run `scripts/story_check.mjs` on
`examples/v10/the-gift.story` +
`examples/v10/the-gift.assert.json`: all **13 checks pass**
(5 hold, 2 x, 2 ground, 1 face, 1 say, 1 pose, 1 nosay).
The `hold` kind is new in this batch; its pinned shape is:

```
{"t": <s>, "member": "<id>", "field": "hold", "kind": "<kind-id>"}
{"t": <s>, "member": "<id>", "field": "hold", "kind": "none"}
```

A kind value passes when the member's RESOLVED hold at t
is that kind. `"none"` passes when the hand is empty —
resolved hold `null` **or** the hold field absent: both
are the same physical state, and the checker must not
distinguish them (the assert file's adult-at-5.5 check
exercises the present-null case; §4's t=0 kid row is the
absent case). The checker's known-field list and DSL.md
§10's table gain `hold` in this batch.

### 6.1 Cross-check discharged in-batch (DERIVE item 3)

The fixture's first draft of this shape put the
expectation in a `value` key; the landed checker
(`scripts/story_check.mjs`) implements it in a **`kind`**
key, with exactly the semantics above (its
`sampledHoldAt` returns null for both the absent and the
explicit-null case, so `"none"` covers both). The assert
file, DSL.md §10, and the fixture were aligned to the
landed `kind` shape before the gate's first CI run — no
CI round was spent on the mismatch, and the alignment is
recorded in the fixture's `openDerivationRisks` #3.

## 7. Frame adoption (blocking for the render surface)

ONE frame: `the-gift` at t=6.5, pinned in
`render-golden.json` (`the-gift-t6.5.svg`, sha256/byteLength
null until adoption) with its script recorded verbatim in
that fixture's `theGiftScript` block.

Adoption follows the PARITY-RENDER §2 protocol exactly: in
the adoption run the TS and Rust renderers must ALREADY
agree byte-for-byte (a divergent run adopts nothing); the
coordinator then reads the frame in full and verifies,
against the story state pinned in §4 (kid holding the book
at x 700 facing left, happy; adult at x 520 empty-handed;
caption active):

- first-meeting is drawn: horizon background (sky
  `#BFE7FF`, ground `#8ED081`, horizonY 1500) with the sun;
  NO props (the book is held, not placed — there is no
  `prop:` entry and no book-shaped scene prop);
- the kid's paths are followed, after its hand paths, by
  the held book: the two rect elements of §5 at the pinned
  coordinates — cover `#6741D9` under pages `#FFF4E6` —
  sitting at the kid's right hand (the hand on screen-left
  for the left-facing kid);
- the adult carries NO held element (its hand paths are
  followed by nothing);
- face entries after each head path: the kid wears HAPPY
  (happy-arc eyes, grin mouth, raised brows — the t=5.5
  face key), the adult its scene/default face;
- the caption group shows `kid: Thank you!` (the line
  spans [6, 8));
- identity camera transform (the story authors no camera
  statements); canonical number formatting; final newline.

Only after that verification are the bytes pinned into
`tests/fixtures/render/the-gift-t6.5.svg` and the
manifest's sha256/byteLength filled. From then on the
frame is byte-gated like every other golden frame. Until
adoption completes, this batch's render surface is NOT
green and the batch report must say so.

## 8. Player law (rendering; checked by review, not by the sampler gate)

Every surface that plays stories — playground,
agent-stories, story-viewer, and the export player
template — draws the held prop under the same law:

- the held entry is part of the member's render list, so
  any surface that draws render lists draws it in place —
  a player that special-cases it away, draws it at the
  member's origin instead of the hand anchor, skips the
  facing mirror, or uses a scale other than
  `0.55 × member scale` is wrong;
- a member whose hold resolves to null (or who has no
  hold field) draws exactly as before Batch 26;
- the INLINE corpus gate (§3) already proves the two page
  compilers compile the-gift to the pinned story; their
  drawing of the held entry is review-checked against §5's
  numbers in the batch's adoption read-through.

Player pixels are reviewed by eye; no pixel gate exists.

## 9. Regression gate (blocking, runs on every PR)

- **Every prior fixture is the regression oracle.** All
  prior compile gates re-run unchanged (DSL, DSL-V02,
  DIALOGUE, CAMERA, CAMERA-FOLLOW, SCENES, EPISODE,
  PROPS, PROPS-PLUS, WEATHER, INLINE corpus): no prior
  script gains or loses a byte, no prior key gains a
  `hold` field, no prior sampled member gains a `hold`
  field, and all 14 prior golden frames re-verify (no
  held entries appear in hold-free stories).
- **The grammar collision stays resolved:** every prior
  script using `hold <dur>` (the v0.2 duration hold —
  the-rescue and the agent-test corpora use it) compiles
  byte-identically; a parser that reads a duration as a
  kind (or a kind as a duration) fails here.
- All 24 prior CI jobs pass unchanged; the held gate is
  additive CI (an existing job extends, or a dedicated
  job is added — the coordinator's wiring choice,
  recorded in the batch report).

## 10. Coverage-doc update (blocking for the batch report)

`tests/PLAYER-COVERAGE.md` is updated in this batch: a
**held props** row per surface — model compilers,
playground, agent-stories, story-viewer, export
template — marked Implemented with Batch 26 cited where
§§1–6's laws are implemented, or the gap stated plainly
where it is not.

## 11. What a failure means (read the section that failed first)

| Symptom | Likely cause | Where to look |
|---|---|---|
| §3: adult t=0 / kid t=5 key lacks x | Hold keys bypass the first-key completion funnel | §3.1 — the funnel law (R2) covers every field's first key |
| §3: a `hold: null` key lost its null in canonical JSON | The canonicalizer treats null as absent | §1.1 — null is a VALUE; absent is a different state |
| §3: seed key carries `hold: null` | The seed-key insertion synthesized a hold | §1.2 — the seed is bare; presence starts at the first hold key |
| §3: `hold 2` (duration) now errors or compiles as a kind | The parser's token-kind disambiguation broke | §1.5 + §9 — number = duration hold, word = prop hold |
| §4: kid hold present at t=4 | The sampler anticipates the next key, or presence is keyed to the track, not to keys ≤ t | §1.2 — presence iff a hold key exists at or before t |
| §4: at t=5 the adult still holds (or the kid doesn't yet) | Step evaluated as (key.t < t) instead of (key.t <= t) | §4 t=5 row — steps switch AT their key time |
| §5: held entry before the hand entries, or after the next member | Entry inserted at the wrong list position | §1.6 — immediately AFTER the member's hand entries |
| §5: book drawn at the member's feet / origin | Anchor read as the member origin or ground point | §1.6 — the anchor is the sampled handAnchorR |
| §5: book unmirrored for a non-symmetric kind | The facing mirror was skipped because the book is symmetric | Fixture mirror note — the mirror applies; the book just hides it |
| §5: held scale is the prop's scene scale (1) | The 0.55 factor was dropped | §1.6 — s = 0.55 × member scale |
| §6: adult 'none' check fails while sampled hold is null | The checker requires the field present AND null, or compares against the string "none" in the model | §6 — 'none' means empty hand: null or absent |
| §7: a book appears as a scene prop | The held entry was emitted through the prop path | §7 — the book is a held entry, never a `prop:` entry |
| §9: a prior fixture or frame moved | The hold work leaked into hold-free stories | §9 stop-and-fix — fix the implementation; never edit a prior fixture |

## 12. Changing the fixtures

- The canonical script, the expected story, the sampling
  rows, the held-entry primitives, and their derivations
  change **together**, in one commit, and only when
  SPEC-HELD changes. Never edit an expected value to match
  a compiler's, sampler's, checker's, or renderer's
  current output — that is re-goldening; the fixture's
  authority is the hand derivation from the spec.
- The one sanctioned exception path is the DERIVE
  discharge (§3.1/§5.1/§6.1): if the landed
  implementations agree with each other but not with a
  recorded DERIVE item, amend the SPEC first, then the
  derivation, then the implementation — in that order, in
  the open, in one commit series, with the batch report
  recording it. A silent fixture edit to match output is
  re-goldening even then.
- New error cases are appended, never edited in place. A
  deliberate diagnostic rewording updates `contains` in
  the same commit and says so in the commit message.

## 13. Not covered by this gate (later batches)

- **Two hands / left-hand holds** — the held prop is
  always at the RIGHT hand anchor; there is no
  `hold … left` form and no two-prop juggling.
- **Held-prop animation** — the prop is rigid at the
  anchor (no swing, no string, no flying kite): a held
  kite is the resting kite drawn at the hand.
- **Hold + scale interplay beyond the law** — the
  `0.55 × member scale` factor is pinned; a member
  mid-`scale` transition samples its scale per frame and
  the held prop follows — stated, not fixtured.
- **Non-book kinds byte-pinned** — the transform is
  kind-agnostic and the book's numbers pin it; other
  kinds' held primitives are derived by the same formula
  but not individually fixtured (the watering-can is the
  mirror-sensitive one — first extension candidate).
- **Hold across cuts with presence changes** — hold is a
  global track like face/facing, so it carries across
  cuts by the Batch-20 law; no multi-scene hold fixture
  exists yet.
- **Player pixels** — the held prop's look in the players
  is player law (§8), reviewed by eye; no pixel gate
  exists for any player in this project.
