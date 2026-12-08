# Interiors Parity — How Room Scenes Are Checked in CI

Scope: **SPEC-INTERIORS.md** (Batch 27) — the `wall <#hex>`
scene-block line and the room background it selects
(`{ kind: 'room', wall, floor, horizonY }`, compiler rule
R20), the `dsl.sunIndoors` error, and the three new prop
registry kinds (`window`, `door`, `rug`; registry 15 → 18
kinds, 48 → 58 primitives) — layered on the scene block of
SPEC-PROPS (Batch 15), the registry law of SPEC-PROPS-PLUS
(Batch 23), and the hold law of SPEC-HELD (Batch 26). The
canonical story (`the-visit`: a room with a wall, a raised
window, a flower and a front rug; the kid carries a
watering-can across the room, crouches to water the
flower, and stands up happy while the elder delivers the
closing line) must compile in **all five compilers** — TS
`src/dsl/`, Rust `src/wgpu/dsl.rs`, the CLI, and the two
inline page compilers (playground + agent-stories, via the
Batch-21 extraction harnesses) — to exactly the story
pinned in `tests/fixtures/interiors-golden.json`; its
samples must match the pinned rows; the three new kinds'
primitive lists must agree across the TS registry, the
Rust mirror registry, all four page/template tables, and
the fixture; its assert file must pass under
`story_check` (14 checks); and ONE SVG frame (t=8.5, the
watering beat) is adopted under the render protocol.

Status of this document: **UNVERIFIED — CI pending**
(Batch 27). The expected story and sampling rows in the
fixture were derived by hand from SPEC-INTERIORS and the
pinned laws of the earlier batches — never captured from
a compiler, sampler, checker, or renderer run. The one
exception is the registry data for the three new kinds:
registry lists are copied verbatim from the landed TS
registry, which is the canonical source for registry data
(the Batch 15/23 law). Three DERIVE items are recorded in
the fixture's `openDerivationRisks` for the coordinator
to discharge in the open at the gate's first run.

## 1. The law being enforced

1. **A `wall` line makes the block a room.** A scene
   block carrying one `wall <#hex>` line compiles its
   background as `{ kind: 'room', wall, floor, horizonY }`
   (R20): `wall` is the authored colour; `floor` is the
   block's `groundcolor`, with an **indoor default of
   #C89B6D** when no groundcolor line was authored — NOT
   the horizon path's ground default #8ED081; `horizonY`
   follows the horizon law (the `horizon` line, else the
   ground line). A `sky` line in a wall block is unused —
   the room has no sky field.
2. **A room never has a sun.** A block carrying BOTH
   `wall` and `sun` is a compile error, `dsl.sunIndoors`,
   reported at the block's `scene new` line (the
   block-scalar diagnostics' convention), and the story
   is withheld. In the model, the room background variant
   carries no sun field at all, so an indoor sun is
   unrepresentable, not merely unchecked.
3. **`wall` is a block scalar.** At most one per block;
   a second `wall` line is the parser's duplicate-scalar
   diagnostic at the second line, and the story is
   withheld.
4. **No wall line, no change.** A block without a `wall`
   line takes the horizon path untouched — same fields,
   same defaults, same bytes. Every pre-Batch-27 block
   compiles byte-identically (§9).
5. **A room renders as two bands and no sun.** The
   render list carries a wall rect (y 0 → horizonY, role
   'wall') and a floor rect (horizonY → stage bottom,
   role 'floor'), exactly the horizon geometry with
   different roles and colours, and NO sun element —
   ever, whatever the story. Players draw the same two
   bands and skip any sun for room scenes.
6. **The registry grows append-only.** `window` (5
   primitives), `door` (3) and `rug` (2) are appended
   after `watering-can`, in that order: 18 kinds, 58
   primitives. The 15 prior kinds are byte-identical to
   props-golden.json's registry. The new kinds are
   ordinary kinds everywhere: placeable in blocks (any
   layer, any scale), holdable, and present in every
   surface's table (TS registry, Rust mirror, playground,
   agent-stories, story-viewer, export template) with
   IDENTICAL primitive lists — one owner per surface,
   no duplicate blocks (the Batch 24/26 census law).
7. **Prop y is a contact point, not a ground snap.**
   Scene validation pins only finite prop x/y; nothing
   re-seats a prop onto the ground line. A window is
   authored raised (the-visit: y 1200, scale 1.6, so its
   frame hangs on the wall band); doors, rugs and
   furniture stand on the ground line as usual.

## 2. Fixture format (`interiors-golden.json`)

- `script.text` — the pinned script: `the-visit`, one
  built room scene, duration 14, nine block lines and six
  statements, with the derivation note in `script.note`.
  Byte-identical to `examples/v11/the-visit.story`.
- `expectedStory` — the full StorySpec: the built room
  scene (room background, 3 props, 2 cast), ONE track
  (the kid's, 18 keys incl. the bare seed and the 13
  generated walk keys), the single dialogue line; NO
  `scenes`, NO `camera`, NO `weather`.
- `expectedStoryDerivation[]` — field by field (R20
  background, prop/cast emission, the trackless elder,
  R2 hold-key x-completion, the walk expansion and its
  no-facing reading, R1 poses, R14 face, R11 dialogue).
- `interiorsLaw` — §1 in the fixture's own words.
- `roomBackground` — the pinned background object and
  its derivation (the indoor floor default is the trap
  it exists to catch).
- `newKinds` — the three registry descriptors verbatim
  from the landed TS registry, with `kindOrder` extended
  to 18.
- `sampling[]` — `{t, elder: {...}, kid: {...}, why}` at
  t = 0, 1, 3.5, 5, 7, 8.5, 10, 14.
- `storyCheck` — the assert file's census (14 checks,
  3 hold, 1 scene) and the pinned check shapes.
- `errorCases[]` — `{id, name, script, expectStory: null,
  expectDiagnostics: [{line, contains[]}]}` × 2, matched
  under `errorMatchLaw` (the sun case also pins the
  diagnostic `code`).

## 3. Compile gate (blocking, runs on every PR)

For the canonical script, independently per compiler —
**five** of them: TS (`src/dsl/`), Rust
(`src/wgpu/dsl.rs`), the CLI (`scripts/compile_story.mjs`),
and the two inline page compilers (playground and
agent-stories, extracted by the Batch-21 harnesses;
the-visit joins the INLINE corpus as a
pinned-expectation story):

- compilation succeeds with no error diagnostics;
- the StorySpec deep-equals `expectedStory` — **including**
  the room background `{floor: '#C89B6D', horizonY: 1560,
  kind: 'room', wall: '#F3E5CF'}` (indoor floor default,
  no sun/sky/ground field), the raised window placement
  `{x: 280, y: 1200, scale: 1.6, layer: 'back'}`, the
  rug's `layer: 'front'`, the ABSENCE of a scale field
  on the flower, the elder's absence from `tracks`, the
  kid's bare `{t: 0}` seed, the hold key
  `{hold: 'watering-can', t: 1, x: 450}`, and the 13
  walk keys with NO facing field on any of them;
- the canonical JSON of every compiler's output and of
  `expectedStory` is byte-identical across all five
  compilers;
- the compiled story passes `validateStory` with zero
  errors (in particular scene validation of the room
  background and of the three new-kind placements), and
  its serialize → deserialize round-trip reproduces it
  exactly — the room background round-trips as a room;
- the two error cases each return NO story and a
  diagnostic matched under `errorMatchLaw` (sun indoors
  at the block line with code `dsl.sunIndoors`;
  duplicate wall at the second wall line).

### 3.1 Coordinator cross-check duty (DERIVE items 1–3)

The fixture's `openDerivationRisks` record three items
the coordinator discharges in the open at the first run:
(1) the raised window placement (y 1200 — if a backend
re-seats or rejects off-ground prop placements, all
backends will agree with each other and disagree with
the fixture at that one placement); (2) the no-facing
reading of the 13 walk keys (R4 + R10); (3) the room
background's exact field set (confirmation against the
landed model type + R20). If the landed implementations
agree with each other but not with a DERIVE item, amend
the SPEC first, then the derivation, then the
implementation — in that order (PARITY-WEATHER §3.1
precedent). A silent fixture edit to match output is
re-goldening either way.

## 4. Sampling gate (blocking, runs on every PR)

Sample the compiled the-visit in both backends (TS +
Rust samplers) and assert every row of `sampling[]`:

| t | kid | elder | What it pins |
|---|---|---|---|
| 0 | x 450, rest, hold ABSENT | x 330, no hold field | The bare seed key creates NO hold field; the trackless elder samples from scene state. |
| 1 | hold `"watering-can"` | — | The hold key switches AT its key time. |
| 3.5 | x 570, hold `"watering-can"` | — | Mid-walk, exactly on generated key k=6; the hold step is untouched by the walk. |
| 5 | x 690, hold `"watering-can"` | — | Walk end: arrived beside the flower (760). |
| 7 | pose lerp(crouch, rest, 3/7), hold `"watering-can"` | — | The watering beat. COORDINATOR CORRECTION: pose LERPS across the segment [5.5, 9] (SPEC-STORY law) — the row pins the exact lerped object, not the crouch label (see the fixture's `coordinatorCorrections`). |
| 8.5 | pose lerp(crouch, rest, 6/7), hold `"watering-can"` | x 330, rest | The adoption instant; the elder's line is active ([8, 11)). Same correction: the kid is 6/7 of the way back to standing, residual bend only. |
| 10 | pose rest, hold `"watering-can"` | — | Stood back up (t=9), happy face (t=9.5); the can is still held. |
| 14 | hold `"watering-can"` | — | The end sample (clamped): the last keys still rule. |

Plus the regression probe: sampling a pre-Batch-27
story yields a horizon (or flat) background and no room
anywhere — the room kind appears only where a `wall`
line authored it.

## 5. Registry gate (blocking, runs on every PR)

The three new kinds are data, and data parity is gated
like the Batch 15/23 registry:

- the TS registry (`src/props/registry.ts`), the Rust
  mirror registry (`src/wgpu/scene.rs` /
  `src/wgpu/prop.rs`), and the four page/template tables
  (playground, agent-stories, story-viewer, export
  template) each hold `window`, `door`, `rug` with
  primitive lists deep-equal to the fixture's `newKinds`
  (window 5, door 3, rug 2 — the rug's two 16-point
  polygons point-for-point);
- the census law: each surface carries each of the 18
  kind ids EXACTLY ONCE (no duplicate keys — the
  Batch 24/26 defect class), and the 15 prior kinds are
  unchanged everywhere;
- the compiled the-visit's placed primitives for its
  window/flower/rug placements follow the placed-prop
  law of props-golden (stage transform of the registry
  primitives at the authored x/y/scale).

## 6. story_check gate (blocking, runs on every PR)

Run `scripts/story_check.mjs` on
`examples/v11/the-visit.story` +
`examples/v11/the-visit.assert.json`: all **14 checks
pass** (3 hold, 3 x, 2 ground, 2 pose, 1 scene, 1 face,
1 say, 1 nosay). COORDINATOR CORRECTIONS: the crouch pose
check sits at t=5.5 — the exact crouch key time, where the
sampled pose IS the library crouch; at the originally
authored t=7 the pose is mid-lerp toward rest (see §4).
And the nosay check sits at t=12, not the authored t=10:
nosay asserts global silence, and the elder's line [8, 11)
is active at t=10 (see the fixture's
`coordinatorCorrections`).
Two shapes matter to this batch:

```
{"t": 0, "field": "scene", "value": "room"}
{"t": 1, "member": "kid", "field": "hold", "kind": "watering-can"}
```

The `scene` check (Batch 20) asserts the active scene's
name — here it pins that the story's one scene is the
built room. The elder's `hold: 'none'` check at t=9
exercises the absent-field case on a member with NO
track at all ('none' means empty hand — null or absent;
PARITY-HELD §6).

## 7. Frame adoption (blocking for the render surface)

ONE frame: `the-visit` at t=8.5, pinned in
`render-golden.json` (`the-visit-t8.5.svg`,
sha256/byteLength null until adoption) with its script
recorded verbatim in that fixture's `theVisitScript`
block.

Adoption follows the PARITY-RENDER §2 protocol exactly:
in the adoption run the TS and Rust renderers must
ALREADY agree byte-for-byte (a divergent run adopts
nothing); the coordinator then reads the frame in full
and verifies, against the story state pinned in §4
(kid at x 690 holding the watering-can, pose lerped 6/7
from crouch toward rest — nearly standing, residual
bend; elder at rest at x 330; caption active):

- the ROOM is drawn: a wall rect in `#F3E5CF` from y 0
  to 1560 and a floor rect in `#C89B6D` from 1560 to
  1920 — and NO sun element anywhere (a sun in this
  frame is an automatic reject);
- draw order: background → back props (window, flower)
  → cast → front props (the rug, drawn OVER the floor
  and under nobody's feet visually — it is a front-layer
  entry after the cast entries);
- the window's five rects at the raised placement
  (frame `#8A5A2B`, panes `#BFE7FF`, muntins over the
  panes) hanging on the wall band; the flower at 760 on
  the ground line;
- the kid at the flower (x 690, the §4 lerped pose) with a
  `held:watering-can` entry immediately after its hand
  entries (the can is the mirror-sensitive kind.
  ADOPTION NOTE, Batch 27 close-out: this text originally
  expected the spout to reach toward the flower at +x —
  but in the canonical Batch-23 registry the can's spout
  and rose sit at local −x, so under the Batch-26 held
  transform the right-facing kid carries the can at the
  forward hand with the spout trailing toward −x. The
  registry data is canonical and was NOT changed to fit
  the prose; the adopted frame (run 48011655527) was
  verified against the corrected reading — can body at
  the forward (right) hand anchor, entry immediately
  after the hand entries — and the orientation question
  is logged as an open item in INTEGRATION-INTERIORS.md);
  the elder at rest with NO held entry;
- face entries after each head path: default faces
  (the kid's happy key is at t=9.5, AFTER this frame —
  a happy kid here is a reject);
- the caption group shows `elder: It is growing
  nicely.` (the line spans [8, 11));
- identity camera transform (the story authors no
  camera statements); canonical number formatting;
  final newline.

Only after that verification are the bytes pinned into
`tests/fixtures/render/the-visit-t8.5.svg` and the
manifest's sha256/byteLength filled. From then on the
frame is byte-gated like every other golden frame.
Until adoption completes, this batch's render surface
is NOT green and the batch report must say so.

## 8. Player law (rendering; checked by review, not by the sampler gate)

Every surface that plays stories — playground,
agent-stories, story-viewer, and the export player
template — treats a room scene under the same law:

- the background draws as the wall band above horizonY
  and the floor band below it, in the scene's colours;
  NO sun is drawn for a room scene, even if a
  hand-built story smuggles one into a horizon
  background's place;
- the three new kinds draw from the same registry
  tables as every other kind (§5's census applies to
  the players first of all — they are the surfaces
  readers actually see);
- a surface that renders a room as a horizon (sky
  colour, sun) or drops the new kinds is wrong, however
  green its compile gate is.

Player pixels are reviewed by eye; no pixel gate exists.

## 9. Regression gate (blocking, runs on every PR)

- **Every prior fixture is the regression oracle.** All
  prior compile gates re-run unchanged (DSL, DSL-V02,
  DIALOGUE, CAMERA, CAMERA-FOLLOW, SCENES, EPISODE,
  PROPS, PROPS-PLUS, WEATHER, HELD, INLINE corpus): no
  prior script gains or loses a byte — in particular no
  prior scene block gains a room background, and no
  prior background gains or loses a field.
- **The registry stays append-only:** the 15 prior
  kinds' primitives are byte-identical in every surface
  (§5); all 15 prior golden frames re-verify (no room
  bands, no new-kind elements appear in old stories).
- All 25 prior CI jobs pass unchanged; the interiors
  gate is additive CI (an existing job extends, or a
  dedicated job is added — the coordinator's wiring
  choice, recorded in the batch report).

## 10. Coverage-doc update (blocking for the batch report)

`tests/PLAYER-COVERAGE.md` is updated in this batch: a
**room backgrounds** row and a **window / door / rug
props** row per surface — model compilers, playground,
agent-stories, story-viewer, export template — marked
Implemented with Batch 27 cited where §§1–6's laws are
implemented, or the gap stated plainly where it is not.

## 11. What a failure means (read the section that failed first)

| Symptom | Likely cause | Where to look |
|---|---|---|
| §3: room floor is `#8ED081` | The horizon ground default leaked into the room path | §1.1 — the indoor floor default is #C89B6D (R20) |
| §3: background has a `sun` (or `sky`/`ground`) field | The horizon object was reused for the room | §1.1/§1.2 — the room variant has exactly {floor, horizonY, kind, wall} |
| §3: sun-indoors error missing, or at the sun line | The check ran at parse time or reported the wrong line | §1.2 — compile error `dsl.sunIndoors` at the BLOCK's line |
| §3: duplicate wall accepted | `wall` not registered as a block scalar | §1.3 — at most one, parser duplicate diagnostic |
| §3: the window placement lost its y (1560) or scale | The placement was re-seated to the ground line or scale dropped | §1.7 — prop y is a contact point; scale emits when authored |
| §3: an elder track appeared (or the kid's seed vanished) | Track seeding changed | Fixture derivation — say writes no key; first authored key at t=1 inserts the bare seed |
| §3: walk keys carry `facing` | Facing was stamped without an authored source | §3.1 DERIVE item 2 — R4 + R10: agreeing travel, no authored facing, no stamp |
| §5: a surface's rug has 15 or 17 points, or different colours | The table was re-derived instead of copied | §1.6 — registry lists are copied verbatim from the TS registry |
| §5: a kind appears twice in a page table | The duplicate-block defect (Batch 24/26 class) | §5 census — exactly once per surface |
| §7: a sun in the adopted frame | The renderer drew the horizon sun path for a room | §1.5 — rooms never draw a sun; reject the adoption |
| §7: the kid wears happy at t=8.5 | Face sampling anticipated the t=9.5 key | §7 — the happy key is AFTER the frame |
| §9: a prior fixture or frame moved | The interiors work leaked into wall-free stories | §9 stop-and-fix — fix the implementation; never edit a prior fixture |

## 12. Changing the fixtures

- The canonical script, the expected story, the
  sampling rows, the new-kind registry lists, and their
  derivations change **together**, in one commit, and
  only when SPEC-INTERIORS changes. Never edit an
  expected value to match a compiler's, sampler's,
  checker's, or renderer's current output — that is
  re-goldening; the fixture's authority is the hand
  derivation from the spec (registry data excepted: its
  authority is the landed TS registry, and a registry
  change lands in registry + fixture + mirrors in the
  same commit, per the Batch 15 law).
- The one sanctioned exception path is the DERIVE
  discharge (§3.1): if the landed implementations agree
  with each other but not with a recorded DERIVE item,
  amend the SPEC first, then the derivation, then the
  implementation — in that order, in the open, in one
  commit series, with the batch report recording it. A
  silent fixture edit to match output is re-goldening
  even then.
- New error cases are appended, never edited in place.
  A deliberate diagnostic rewording updates `contains`
  in the same commit and says so in the commit message.

## 13. Not covered by this gate (later batches)

- **Weather in a room** — the spec does not forbid a
  `weather` line in a wall block, but no fixture pins
  the combination; authors should not rely on it until
  a batch pins what rain indoors means.
- **Wall decoration beyond props** — no wallpaper
  patterns, skirting, or picture frames as background
  features; decoration is props (the window kind) or
  nothing.
- **Lighting** — a room has no light model: the lamp
  kind indoors is a drawn shape, not a light source,
  and there is no day/night variant of the room
  background beyond the authored colours.
- **Doors that open** — the door kind is a static
  registry shape; there is no open/closed state and no
  walking-through beat (a cut is how members leave a
  room).
- **Multi-room stories byte-pinned** — cuts between two
  room scenes (or room → outdoors) follow the Batch-20
  laws and the-visit's room compiles the same way in
  any position, but no multi-scene room fixture exists
  yet.
- **Player pixels** — the room's look in the players is
  player law (§8), reviewed by eye; no pixel gate
  exists for any player in this project.
