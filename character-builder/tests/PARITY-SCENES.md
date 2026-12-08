# Scenes Parity — How Multi-Scene Stories (Cuts) Are Checked in CI

Scope: the multi-scene layer of **SPEC-SCENES.md** (Batch 20) —
multiple scene blocks per script, the `scenes` cut list on the
StorySpec, the DSL `cut to` statement, active-scene sampling with
global absolute-time member tracks, and the story_check `scene`
kind. Layered on everything before it: parts, assembly, scenes,
stories, DSL, dialogue, camera, props, render, faces, expressions,
poses+ (Batches 1–19). Until this batch, a story lived in exactly
one scene: the compiler rejected a second scene form outright
(R13's both-forms law) and the sampler never chose between scenes.
This gate pins the two-scene compile (legacy field + cut list),
the cut-boundary samples, and — the batch's central law — state
carrying across a cut through the global track.

Status of this document: **CI-GREEN — Batch 20 closed** (runs
47988717844 adoption + 47989157484 pinned verification, 20/20
jobs step-verified; compile parity canonical-exact, sampling
pins exact including the state-carry pins, cut semantics §5
all four cases exact in both backends, error wording §7 exact).
The frame the-outing-t8 was adopted from run 47988717844 under
the §6 protocol. Two coordinator fix rounds are part of the
record: a missed `scenes: None` in a Rust dumper literal, and
a disclosed fixture sampling-derivation correction (§3).

Fixture: `tests/fixtures/scenes-golden.json`.

## 1. The law being enforced

1. **Opening scene twice over.** A story with 2+ scenes carries
   BOTH the legacy `scene` field (the opening scene, so every
   pre-Batch-20 consumer keeps working) AND `scenes`: a cut list
   sorted by t, starting at t=0, whose first entry's scene is
   deep-equal to the legacy field. A single-scene story carries
   NO `scenes` field — absent stays absent, every byte identical
   to before this batch.
2. **Active scene.** The scene in force at time t is the last
   cut with cut.t ≤ t. A cut fires exactly at its t (at t=5.9
   the-outing is still home; at t=6 it is park). The sampled
   frame surfaces the active scene's name (custom scenes by
   their authored name, example scenes by their example id).
3. **Global absolute-time tracks.** A member's track belongs to
   the STORY, not to a scene. Pose/x/face/facing/yOff at time t
   resolve from the track at absolute t, regardless of which
   scene is active — state carries across a cut with no seam.
   Tracked state seeds from the OPENING scene's cast (the kid's
   tracked x starts at home's 620, never at park's 480). A member
   with no track is seated by the ACTIVE scene's cast entry
   (the adult stands at 400 in home, 300 in park — the cut
   re-seats it). A member absent from the active scene is not
   drawn; its track still resolves if it returns in a later
   scene.
4. **Cuts are story-level.** `at <t>: cut to <name>` creates no
   member key, touches no tracked state, and appears in the
   compiled story only as its `scenes` entry. Dialogue and
   camera remain global across cuts, unchanged.
5. **DSL surface.** Scene blocks (example-id or `scene new`)
   may repeat before the statements; block names must be unique;
   the FIRST block opens the story. A cut must have t > 0, must
   name a defined scene, and no two cuts share a t. Cutting to
   the currently-active scene is legal (a re-cut). Track
   statements may reference any member defined in ANY scene;
   a member defined in NO scene keeps the existing
   unknown-member error.

## 2. Compile gate (blocking, runs on every PR)

Compile the fixture's `script.text` (byte-identical to
`examples/v06/the-outing.story`) with both DSL compilers. The
canonical JSON of each result must equal the canonical JSON of
the fixture's `expectedStory` byte-for-byte:

- `scene` = the home SceneSpec in canonical R13 form (defaults
  pinned: sky `#BFE7FF`, ground `#8ED081`, horizonY = ground
  line; authored pose `rest` always emitted; facing absent when
  unauthored; prop scale absent when unauthored).
- `scenes` = `[{t:0, scene: home}, {t:6, scene: park}]`, the
  park SceneSpec carrying its authored colours (sky `#CDEAC0`,
  ground `#74C365`) — a backend that applies the defaults to
  the second block, drops the second block, or emits `scenes`
  for a single-scene story fails here.
- `tracks` = exactly the kid's track: the bare hold key `{t:0}`
  (R5 plain form — the kid's first statement is a face, not a
  walk), the face key `{t:3, x:620, face: happy}` (R2 completes
  the first created key with the OPENING scene's x; the face is
  deep-equal to the expressions registry's `happy` entry), and
  the five walk keys (620→700 over [7, 9], cycles 1, ease
  `linear`, `facing: 'right'` on every key — the explicit R10
  suffix). The adult, having only `say` statements, has NO
  track (R11).
- `dialogue` = the two adult lines sorted by (start, memberId);
  no `camera` field.

## 3. Sampling gate (blocking, runs on every PR)

Sample the compiled the-outing at t = 0, 5.9, 6, 8, 11 with both
samplers and compare against the fixture's `sampling` table:
active scene name, per-member presence, x, pose (id or the exact
inline pose object), facing where pinned, face style ids +
expression name, and the active dialogue list. The pins that
carry the batch:

- **Cut boundary:** scene `home` at 5.9, `park` at 6 — a sampler
  that fires the cut early, late, or by rounding fails.
- **State carry (t=6):** the kid stands at x **620** in the
  park — its global track value — NOT at the park cast x 480,
  and its face is still `happy` (keyed at t=3 in the home
  scene). A sampler that re-seeds member state from the active
  scene's cast at a cut fails here even if its compile was
  perfect.
- **Pose segment across the cut (t=5.9, t=6):** the kid's pose
  is the SPEC-STORY segment lerp rest → walkPose(0) between
  its t=3 and t=7 keys (u = 0.725 / 0.75; legs hip 2.2 / 2,
  torsoBend 0.029 / 0.03) — the segment spans the cut and the
  cut does not disturb it. (The fixture's first derivation
  pinned `rest` here; that was a hand-derivation error against
  the pinned segment law, corrected by the coordinator with
  the reason recorded in the fixture — the Batch 18 §5
  precedent. No code moved.)
- **Untracked re-seat (t=6):** the adult stands at x 300 (park
  cast), not 400 — a sampler that freezes an untracked member
  at its opening-scene position fails.
- **Mid-walk (t=8):** kid x = **660** exactly (the walk's
  middle key: f = (8−7)/2 = 0.5 over 620→700), pose =
  walkPose(0.5) verbatim, facing `right`, face `happy`.
- **Post-walk (t=11):** kid x 700 with the closing inline pose
  (walkPose(1) — a sampled pose after a walk is the closing
  key's inline pose, NOT the `rest` id); the adult's second
  line is the active dialogue.

## 4. story_check gate (blocking, runs on every PR)

`scripts/story_check.mjs` run against
`examples/v06/the-outing.story` with
`examples/v06/the-outing.assert.json` must pass every check, and
in particular the five `scene` checks pinned in the fixture's
`storyCheckScene` ({t:0, home}, {t:5.9, home}, {t:6, park},
{t:8, park}, {t:11, park}) in the shape
`{t, field: 'scene', value}`. The fixture pins the checks so
the shipped assert file and this gate cannot drift apart: if
the assert file's scene checks change, the fixture changes in
the same commit, with the reason stated. The assert file's
further x/face checks (kid x 620 at t=6, kid x 660 and face
happy at t=8) are the same values §3 pins. The scene checks run
on the TS sampler (story_check's surface, as in every prior
batch); cross-backend sampling equality is §3's job.

## 5. Cut-semantics gate (blocking, runs on every PR)

Beyond the one pinned story, the gate verifies the §1 law 5
edges against the compilers directly (small generated scripts,
expectations stated here, not in the fixture):

- **Re-cut:** `cut to park` at 6 followed by `cut to park`
  again at 9 compiles; `scenes` gains both entries; sampling
  at 9.5 is park with member state from the global tracks.
- **Cut back:** `cut to park` at 6 then `cut to home` at 9
  compiles; sampling at 10 is home, and the kid's track state
  (x, face) is whatever its absolute-time track says — the
  return home does not rewind it.
- **Example-scene blocks:** two `scene <example-id>` blocks
  (e.g. `first-meeting` then `worker-at-dawn`) with a cut
  between them compile; the cut targets the example ids, and
  the sampled scene name is the example id.
- **Cross-scene member reference:** a statement naming a member
  that exists only in a NON-opening scene compiles (the member
  is simply not drawn until its scene is active).

If an implementation cannot express one of these, the batch is
not done — these are spec law (SPEC-SCENES §DSL), not optional
extensions. (The four NEGATIVE cases are the fixture's error
gate, §7.)

## 6. SVG frame adoption (blocking for the render surface; the batch's adoption run)

One new golden frame: `the-outing-t8.svg` — the park scene with
the kid mid-walk, adopted under the PARITY-RENDER §2 protocol
via the PARITY-RENDER §9 fixture-change path (the frame entry
in `render-golden.json` is a sibling deliverable of this batch):

1. In the adoption CI run, both renderers generate the frame
   fresh (the-outing compiled, sampled/rendered at t=8).
2. **Precondition: TS and Rust outputs agree byte-for-byte**
   before the frame may be adopted; a divergent frame adopts
   nothing.
3. The coordinator READS the generated SVG in full and
   verifies: the identity world-group transform (the-outing
   has no camera); the PARK background (sky `#CDEAC0`, ground
   `#74C365`, horizon 1450 — not the home scene's); the park
   props (tree, bush) placed and the home house ABSENT; draw
   order with face entries immediately after each member's
   head path; the kid at x 660 in the walkPose(0.5) stance
   facing right with the happy face (5 face entries), grounded
   on the park ground line 1450; the adult at x 300 in `rest`
   with the neutral face; caption ABSENT (no dialogue window
   covers t=8 — [1, 3) and [10, 11.5) both miss it); canonical
   number formatting and the final newline.
4. Only then are the bytes copied to `tests/fixtures/render/`
   and the frame's `sha256`/`byteLength` filled in
   `render-golden.json` (null until this moment), and the
   pinned-verification run must pass with PARITY-RENDER §3's
   byte gate extended to the new frame. Until that run passes,
   the render surface for this frame is not green and the batch
   report must say so.

## 7. Error gate (blocking, runs on every PR — wording pin LANDED)

The fixture's four `errorCases` — cut at t=0, cut to an unknown
scene, duplicate scene name, two cuts at the same t — must
behave as pinned under the fixture's `errorMatchLaw`: no story;
a matching error diagnostic at the pinned line (8 / 5 / 5 / 9
respectively) containing the pinned substrings; diagnostics in
ascending line order; the diagnostic set exactly the pinned
set. The unknown-scene case additionally pins the SPEC-SCENES
content law: the diagnostic LISTS the defined scenes (`home`
is a required substring).

**Wording pin (LANDED — the coordinator's completion step):**
the `cut` statement was new in this batch, so neither compiler's
diagnostic wording existed when the fixture was authored; the
coordinator has pinned the landed compilers' exact messages +
TS codes into the fixture and cleared the markers (the Batch 18
§8 pattern — it changes no law, only the recorded wording):
`dsl.badCut`, `dsl.unknownCutScene`, `dsl.duplicateSceneName`,
`dsl.cutConflict`, with both backends carrying identical message
text. The gate requires message/code EQUALITY in both backends.
The pinned lines, substrings, and no-story expectations block
as before.

## 8. Regression gate (blocking, runs on every PR)

All earlier gates re-run unchanged: PARITY-HEAD through
PARITY-POSES-PLUS, including the DSL, dialogue, camera, props,
render, faces, expressions, and agent-test gates. Multi-scene
support is additive: every earlier fixture's canonical bytes
must be identical — in particular no earlier expected story
gains a `scenes` field, and the props batch's both-forms case
(example header + ONE block) still errors exactly as pinned
(the law is now: forms may repeat as BLOCKS, but an example-id
header and blocks still do not mix — if the landed Batch 20
compiler reads that law differently, the props fixture and
this document are amended together, with the reason stated).
If an earlier compile or sample moves, the failure belongs to
that batch's gate; fixtures are not re-derived to match a
drifted model.

## 9. What a failure means

| Failure | Likely cause | Fix |
| --- | --- | --- |
| `scenes` missing, or `scene` ≠ `scenes[0].scene` | The compiler emits only one of the two fields | Emit both: legacy field = opening scene, cut list starting at t=0 with the same scene |
| Single-scene story gained a `scenes` field | The cut list is emitted unconditionally | Emit `scenes` only for 2+ scenes (absent stays absent) |
| Second block compiled with default colours | Block state (sky/groundcolor/prop/cast accumulators) not reset per block | Reset per block; each block is a full R13 build |
| Kid at x 480 at t=6 or t=8 | Sampler re-seeds tracked members from the active scene's cast at a cut | Tracks are global: the active scene seats only UNTRACKED members; tracked state never re-seeds |
| Kid's face neutral at t=6/8 | Face state kept per-scene, or the face track was dropped at the cut | Face resolves from the global track at absolute t (§1 law 3) |
| Adult still at x 400 at t=6 | Untracked member frozen at its opening-scene seat | An untracked member's seat is the ACTIVE scene's cast entry |
| Scene still `home` at t=6 | Cut selection uses cut.t < t instead of ≤ | Active scene = last cut with cut.t ≤ t |
| Kid x at t=8 ≠ 660 | Walk generated from the park cast x (480), or wrong walk span | fromX is the TRACKED x (620); the script's walk is `over 2 cycles 1` from t=7 |
| Caption/dialogue missing after the cut | Dialogue list reset per scene | Dialogue is global (R11 list on the story, not the scene) |
| Error case produces a story, or fires on the wrong line | The cut/block validation fell through or attributed the first block | Validate per §1 law 5; duplicate-name errors land on the REUSING block's header line |

## 10. Changing these fixtures

The laws, story source, and expectations in
`scenes-golden.json` change only with a SPEC-SCENES (or upstream
spec) change, with the change note stating which law moved.
Two scheduled exceptions: (1) the §7 wording pin — filling in
the landed compilers' exact messages/codes and clearing the
`PENDING-COORDINATOR` markers is the coordinator's completion
step, recorded in the batch report; (2) if the sibling-authored
`examples/v06/the-outing.story` lands with text differing from
the fixture's `script.text`, the FIXTURE is canonical and the
file is aligned to it (never the reverse). The the-outing SVG
frame, once adopted, changes only by re-running the §6
protocol in full. Re-deriving any expectation from a failing
run's output to turn this gate green is forbidden.

## 11. Not covered by this gate (later batches / review-only)

- **Presence variation.** Both members of the-outing exist in
  both scenes, so the not-drawn-when-absent law (§1 law 3) is
  stated but never exercised by a pinned sample; §5's
  cross-scene reference case covers compilation only. A story
  whose cast changes across a cut is the natural extension
  fixture.
- **Cuts mid-walk / mid-move.** The pinned walk starts after
  the cut; a walk spanning a cut (keys on both sides) follows
  from the global-track law but is not fixture-pinned.
- **Camera across cuts.** The camera track is global by law;
  no pinned story combines a camera move with a cut, and the
  clamp is applied against the ACTIVE scene's frame at sample
  time (both scenes share the 1080×1920 stage, so this is
  currently unobservable).
- **More than two scenes / cuts at the story's final instant.**
  The list law is general, but only two scenes and one cut are
  pinned.
- **Players and the export template.** They consume the sampled
  frame (active scene included) through the same render path
  law, but — as with every player surface in this programme —
  their drawing is review-only. The machine gates are §§2–7.
