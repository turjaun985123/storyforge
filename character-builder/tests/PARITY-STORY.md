# STORY Parity — How TS (Three.js) vs Rust (wgpu) Sameness Is Checked in CI

Status: `UNVERIFIED — CI pending`
Scope: STORY/TIMELINE batch only (`SPEC-STORY.md`, Shared Contract v0.1, Batch 9).
Golden source: `tests/fixtures/story-golden.json`
Pattern: mirrors `tests/PARITY-SCENE.md` (and ASSEMBLY before it);
read those for the assembly and placement reasoning — this file states
the story-specific contract: how a *frame at time t* is derived from
keyframed tracks, and the gates that prove both backends derive the
same frame.

## 1. The law being enforced

Every earlier batch proved a still. Story is the first layer with
*time*: a pose that exists only as the interpolation of two keys, an
ease that belongs to one end of a segment and not the other, a field
a key never authored that must arrive from three keys ago — or from
the scene. A backend can pass every scene gate and still animate
differently: ease applied from the wrong key (the wave rises
linearly and snaps back smooth), facing lerped or flipped mid-segment,
a missing pose silently replaced by REST instead of the carried one,
the ground snap frozen at the base scene's groundY so a walking
character's feet skate above and below the line twice per stride.

The parity contract, from the spec:

> Resolve every key to a FULL state first (missing pose/x/scale/facing
> carried forward from earlier keys, the first key falling back to the
> scene member's authored state). In the segment `[k_i, k_{i+1}]`
> containing `t`, with `u = (t − k_i.t) / (k_{i+1}.t − k_i.t)` and `u'`
> eased by the **starting** key's ease (`linear`: `u`; `smooth`:
> `u·u·(3−2u)`), every pose field and `x`/`scale` lerp with the same
> `u'`; `facing` is a step — the starting key's resolved facing, for
> the whole segment. The sampled states override the base scene and
> the modified scene is assembled and placed, with the ground snap
> re-derived from the **sampled** rig. TS and Rust must agree on the
> sampled pose fields within **0.01°**, on `x`/`scale` within
> **0.001**, and on the placed joints within **0.5 rig units**, at
> every fixtured sample time.

This is the layer episodes are timed against. If preview and final
render sample differently, every approved beat lands on a different
frame — the wave peaks early, the kid arrives late, the feet slide.

## 2. Fixture format (`story-golden.json`)

Top level:

| Field | Meaning |
|---|---|
| `fixtureVersion` | Format version (`0.1`). Bump on format change, not on value change. |
| `status` / `scope` | `UNVERIFIED — CI pending`; states that expected values were computed from the sampling law composed over the assembly FK and placement law, never captured from a renderer or a player. |
| `toleranceRigUnits` | `0.5`. The placed-joint tolerance (§3). |
| `poseToleranceDeg` | `0.01`. The sampled-pose tolerance (§3) — two orders tighter than the joint gate, because a pose error is an authoring error, not a rounding path: both backends lerp the same doubles. |
| `xTolerance` / `scaleTolerance` | `0.001` each (§3). Same reasoning: `x` is one lerp of authored numbers. |
| `groundContactTolerance` | `1e-6`. The per-sample ground snap is exact by construction (PARITY-SCENE §4, one layer up). |
| `coordinateLaw` | Stage space per PARITY-SCENE; pose space per SPEC-ASSEMBLY (degrees, plain lerp, no wrapping); joint names are the rig's through every layer. |
| `samplingLaw` | The contract in §1, stated in full in the fixture. |
| `easeLaw` / `easePlacementLaw` | Ease belongs to the key the segment **starts** at. In `the-wave` the smooth segments are 0→1.5 and 4.5→6, so the eases sit on the adult keys at **t=0 and t=4.5** (see §7, "ease on the wrong key"). |
| `carryForwardLaw` | Resolution before interpolation, with the scene member as the first key's fallback. The fully resolved tracks are pinned in `resolvedTracks`. |
| `facingLaw` | Facing is a step function, never interpolated, and no key in this story changes it — any flip at any sample is a bug. |
| `walkLaw` | The canonical `walkPose(phase)` formula and the `generateWalkKeys` emission law (quarter-cycle boundaries, `cycles·4 + 1` keys, x lerped across the whole walk, ease `linear`), stated in full in the fixture. |
| `holdKeyLaw` | The kid's track opens with an explicit hold key at t=0 (data model: first key at t=0 REQUIRED) because the walk starts at t=0.5. See §2.1. |
| `groundSnapLaw` | The snap is re-derived per sample from the sampled rig's own groundY. See §2.2. |
| `howComputed` / `formula` | The FK chains used (adult `handAnchorR`, kid `ankleL`, walk expansion), each cross-verified against the assembly/scene goldens before being trusted at interpolated values. |

The single fixture: the authored example story **`the-wave`**
(duration 6) over the **`first-meeting`** scene (inlined verbatim
from `scene-golden.json`, resolved cast included). Two tracks:

- **adult** — authored with pose **ids**: keys at t=0 (`rest`, x 340,
  ease `smooth`), t=1.5 (`wave-right`), t=4.5 (`wave-right`, ease
  `smooth`), t=6 (`rest`). Only the first key authors `x`; 340 is
  carried through every later key.
- **kid** — the t=0 hold key, then the **expanded walk keys** (the
  `generateWalkKeys('kid', {fromX 940, toX 700, startT 0.5,
  duration 3, cycles 2})` output inlined verbatim — 9 keys, inline
  `walkPose` poses, `facing: 'left'`, ease `linear`), then the final
  key at t=6 (`rest`, `facing: 'left'`, x carried at 700). The same
  9 keys are pinned a second time in `walkGeneration.expandedKeys`
  for the expansion gate (§4).

**Samples** — 7 times, chosen to interrogate distinct machinery:
t=0 (both tracks on their first keys), 0.75 (the adult's smooth
midpoint **and** a kid walk interior, u=2/3), 1.5 (adult exactly on
the wave key; kid mid-stride with the *left* ankle swung off the
ground), 2 (kid exactly on a cycle-boundary key), 3.5 (kid exactly
on the last walk key; adult holding the wave), 5.25 (the adult's
smooth midpoint on the way back **and** the kid's linear settle
segment, u=0.7), 6 (both tracks on their final keys). Per sample,
per member, `expected` carries: the segment it was sampled from
(`fromKeyT`, `toKeyT`, `u`, `easedU`, `ease` — diagnostics, so a
failure names the segment before it names a number), the full
resolved **pose** (all 10 fields), **x**, **scale**, **facing**, the
sampled rig's own `rigGroundY`, and one placed joint — adult
`handAnchorR`, kid `ankleL`.

**A note on the two midpoints (honest limit, and how the gate
closes it).** Both smooth-segment samples sit at u=0.5, where
`smooth(0.5) = 0.5 = linear(0.5)`: the midpoint *values* cannot
distinguish the ease — they pin the lerp (the exact average of the
two resolved poses) and nothing more. The ease is therefore gated
through the segment diagnostics: each sample's expected segment
names the governing `ease`, and §3.6 requires the dumper's reported
segment — including the ease it actually applied and the `easedU`
it computed — to match. A sampler that reads the ease from the
wrong key reports the wrong ease for the segment and fails there,
where it is cheap. Discriminating the ease *curve* numerically at
a non-midpoint time is future work (§8).

### 2.1 The hold key is load-bearing

The kid stands at x=940 in `rest` for the first half-second. That
state exists in no key of the walk generator and in no scene field
(the scene places the kid at x=700) — it exists only as the hold
key's authored `x` plus the scene-pose fallback for its pose. A
sampler that treats the walk keys as the whole track starts the kid
at 700, or in `walkPose(0)` at 940, or already lerping at t=0. The
t=0 sample (pose = REST exactly, x = 940 exactly) catches all three.

### 2.2 The ground moves with the pose

The kid's body-space groundY is 191.948951 at rest, 193.0 at
`walkPose(0)` (legs straight down), 190.088846 mid-stride. Placement
must use the sampled frame's groundY: the support ankle is then at
stage y 1500 (within 1e-6) at **every** sample — including t=1.5,
where the *named* joint `ankleL` is the swing ankle and sits at
1492.847033, 7.15 above the line, because `legRight` is the support.
A backend that snaps once from the base scene (groundY 191.948951)
plants the kid 1.05 too low at the cycle boundaries and 1.86 too
high mid-stride — a skate the joint gate (§3) and the ground gate
(§3.4) both catch, from different directions.

## 3. Numeric gate (blocking, runs on every PR)

Harness contract (integrator wires the two dumpers; names follow the
established pattern — `scripts/dump_story.mjs`,
`rust/bin/dump_story.rs`, `scripts/compare_story.py`):

1. **TS dumper** — loads the authored `the-wave` story (from the
   story registry, by id), samples it at the 7 fixture times with
   `sampleStory`, and writes per sample, per member: the full sampled
   pose, `x`, `scale`, `facing`, the sampled rig's `groundY`, and the
   placed `handAnchorR` (adult) / `ankleL` (kid). Sampling through
   the registry + `sampleStory` is mandatory: the fixture inlines
   the authored story precisely so registry or resolution drift
   fails here.
2. **Rust dumper** — the mirrored Rust story sampling, same JSON
   shape, same resolution path.
3. **Comparator — sampled state** — per sample, per member, per
   backend:
   - every pose field (4 limbs × 2 angles, `torsoBend`, `torsoLean`)
     within **0.01°** of expected (bend/lean are unitless ratios;
     the same 0.01 bound applies);
   - `x` within **0.001**, `scale` within **0.001**;
   - `facing` **exactly** equal (it is a string, not a number — a
     near-miss is a flip);
   - no field may be `NaN`/`Infinity`.
   Cross-backend: the two backends' sampled states must also agree
   with each other within the same bounds (passing golden in
   opposite directions is still a fail).
4. **Comparator — placed joints + ground** — per sample, per member:
   the fixtured joint within **0.5 rig units** of expected, per
   backend and cross-backend. Plus the ground checks, **exact**
   within 1e-6, read from geometry, not from a reported field:
   - the member's placed `groundY` == 1500;
   - the support contact: at every sample, `max(ankleL.y, ankleR.y)`
     of the placed sampled rig == 1500 — at t=1.5 that is `ankleR`,
     and the comparator must check the max, not a named ankle
     (§2.2); the fixtured `ankleL` values are compared as joints
     (step 4, 0.5 gate) and, where `ankleL` IS the support
     (t = 0, 0.75, 2, 3.5, 5.25, 6), its y must also equal 1500
     within 1e-6.
5. **Segment diagnostics** — the comparator prints, per sample and
   member: the segment (key times, `u`, `easedU`), the worst pose
   field with its diff, the joint distance, and the ground verdict.
   This report is a required CI artifact; "failed" with no report
   is a harness bug, not a pass.
6. **Comparator — segment identity (EXACT / near-exact)** — per
   sample, per member: the dumper's reported `fromKeyT`, `toKeyT`,
   and `ease` must equal the fixture's segment **exactly**, and its
   reported `u` and `easedU` must match within 0.001. This is the
   ease gate (§2, midpoint note): the fixtured smooth samples sit
   at u=0.5, where the curves coincide in value, so the ease a
   sampler *applied* is compared as data. A sampler may not omit
   the segment block; a missing block is a fail, not a skip.

Floating-point note: TS `number` and Rust `f64` are both IEEE-754
doubles; resolution is data movement and sampling is a handful of
lerps over authored numbers, so a correct pair of implementations
agrees to ~1e-9 on pose and `x`. The 0.01 / 0.001 bounds are headroom
for a future fixed-point path — they are **not** permission for a
different ease, a different fallback, or a re-based segment. The
fixture's values are rounded to 6 decimals; a 1e-6 disagreement
with a lower batch's pinned value (rounding-chain residue, e.g. the
adult's wave `handAnchorR` y) is inside every gate and is not a diff.

## 4. Walk-expansion gate (blocking, runs on every PR)

`generateWalkKeys` is a formula, and its output is data the fixture
pins **twice** — this gate is exact, with no tolerance beyond the
fixture's 6-decimal rounding:

1. Call `generateWalkKeys('kid', {fromX: 940, toX: 700, startT: 0.5,
   duration: 3, cycles: 2})` in each backend. The result must have
   exactly **9 keys** and must deep-equal
   `walkGeneration.expandedKeys`: same `t` values (0.5, 0.875, 1.25,
   1.625, 2.0, 2.375, 2.75, 3.125, 3.5), same phases, same `x`
   values (940, 910, …, 700 — lerped across the WHOLE walk, not per
   cycle), same full pose objects, `facing: 'left'` and
   `ease: 'linear'` on every key. (The story spec authors the walk
   keys as carrying the kid's facing; a generator that omits
   `facing` and relies on carry-forward happens to sample the same
   in THIS story because the hold key carries `'left'` — the gate
   compares the keys as authored, so the omission fails here, where
   it is cheap, instead of in a story where it would bite.)
2. The same 9 keys, as a subsequence (t from 0.5 to 3.5), must
   appear verbatim in the authored kid track of the story registry's
   `the-wave` — i.e. the shipped story really is built from the
   generator's output, not from a hand-copied lookalike that drifts
   when the formula is amended.
3. `walkPose` spot pins, both backends: `walkPose(0)` = legs 0/0,
   arms 10/8, bend 0.04; `walkPose(0.25)` = legLeft {20, 0},
   legRight {−20, 30}, armLeft {−2, 8}, armRight {22, 8};
   `walkPose(0.5)` == `walkPose(0)` (the sin(π) residue is ~1e-16
   and must round to it at 6 decimals); `walkPose(1.25)` ==
   `walkPose(0.25)` (phase is mod 1).

## 5. Serialize round-trip gate (blocking, runs on every PR)

A story is *data the agent authors* — a `StorySpec` that does not
survive serialization is a story that changes between the story
file and the render. This gate covers **`the-wave`** (the batch's
only registered story):

1. **Story registry gate** — `listStoryIds()` (or the Rust
   equivalent) must return exactly `['the-wave']`; the story must
   build without error; every referenced scene (`first-meeting`),
   preset, and pose id (`rest`, `wave-right`) must resolve. The
   story ships with the cast and tracks SPEC-STORY.md authors:
   adult 4 keys, kid 11 keys (hold + 9 walk + final) — a story that
   gains or loses a key, a track, or a sun fails here.
2. **Round-trip** — `story2 = deserialize(serialize(story))` (JSON,
   the story-file format) must deep-equal `story` on every authored
   field: duration, the full scene (per PARITY-SCENE §5, including
   the sun's presence and the kid member's `facing: 'left'`), and
   every track key — the adult's pose **ids** (a serializer that
   inlines resolved poses has changed the format: resolution is not
   serialization, PARITY-SCENE §5.4 one layer up), the kid's inline
   walk poses, and the *presence* of every optional field (the
   adult t=1.5 key's absent `ease` must stay absent-or-default per
   the serializer's documented law; the hold key must survive as a
   key, not be "helpfully" merged into the walk).
3. **Sample stability** — sampling `story2` at the 7 fixture times
   must reproduce §3's expected samples within the §3 bounds, in
   BOTH backends. A round-trip that preserves the data but loses
   the *animation* (e.g. eases dropped in a way deep-equal was
   configured to ignore) fails here instead.
4. **Mutation check** — sampling must not mutate the story, its
   tracks or keys, the resolved poses/presets, or the base scene:
   deep-compare all of them against pristine copies after sampling
   at all 7 times, in both backends. A sampler that writes resolved
   values back into the authored keys poisons the next sample
   (sampling t=6 then t=0 is the classic tell — §7).

## 6. Player visual gate (blocking for release, advisory on PRs)

Numbers prove the sampling; they do not prove the playback — and
the player is where a correct sampler can still be betrayed by a
stateful viewer (accumulated transforms, a clock that drifts, a
scrub that lands on a different frame than a play-through).

1. Each backend's player renders `the-wave` at the authored stage
   size and captures **stills at the 7 fixture times**, by two
   routes: (a) seek/scrub directly to each time from a cold start;
   (b) play through from t=0 and capture on arrival. All 14 stills
   per backend enter the comparison.
2. CI compares the stills (TS player vs Rust-backend frames, and
   route (a) vs route (b) within each player):
   - per-still pixel difference: ≥ 99.5% of pixels must match
     within 8/255 per channel (allowance is for anti-aliasing edges
     only);
   - no connected differing region larger than 25 px² outside a
     1-px band around the outline strokes and the horizon edge
     (catches the wave on the wrong arm, the kid a stride out of
     phase, a character painted a ground-snap off — the classes the
     numeric gate catches as data and this gate catches as paint).
3. Determinism is part of the gate: route (a) and route (b) stills
   at the same time must be indistinguishable under the same
   thresholds. A player whose frame depends on how you arrived at
   it has state the model does not — that is a player bug, and it
   is gated here, not excused as a viewer detail.
4. All stills are uploaded as CI artifacts on every run, pass or
   fail, so a human can eyeball the beats: the kid standing at the
   right edge, walking in against the stride the numbers describe,
   arriving as the adult's wave comes down. The stills must be
   indistinguishable at normal viewing size.
5. The stills are a **comparison between backends and routes**,
   never golden images to re-capture: an intentional look change
   is a spec/design change and goes through review, not a fixture
   refresh.

## 7. What a failure means (read the segment first, then the ease, then the fallback)

| Symptom in the diff | Likely cause |
|---|---|
| Segment block for t=0.75 / t=5.25 reports `ease: 'linear'`, or `easedU` computed by the linear formula, while every value matches | **Ease read from the wrong key (or ignored):** at u=0.5 the curves coincide in value (§2 midpoint note), so the ONLY symptom at the fixtured times is the reported segment itself — which is why §3.6 gates it exactly. The ease lives on the STARTING key: segment 0→1.5 is governed by t=0's `smooth`, segment 4.5→6 by t=4.5's `smooth`. Reading t=1.5's / t=6's (absent) ease yields `linear` — and would diverge in value at any non-midpoint time |
| Adult's midpoint pose is not the exact average of rest and wave (e.g. shoulder −80 or −60 instead of −70) | **Ease curve substituted:** a curve other than smoothstep was applied (ease-in-out cubic, cosine, a spring). At u=0.5 most symmetric curves also give 0.5 — a midpoint off 0.5 means the lerp itself, not just the curve, is wrong: check for angle wrapping (below) and for `u` computed against the wrong segment length |
| Every field of a segment is eased with a *different* curve (x smooth, pose linear) | **Per-field easing:** one `u'` per segment, computed once, applied to pose AND x/scale alike (SPEC-STORY sampling law). Splitting the ease by field is a second sampler hiding inside the first |
| Kid at t=0 is at x=700, or in `walkPose(0)`, or already mid-lerp toward it | **Hold key dropped / track misread:** the walk keys were treated as the whole track (first key t=0.5), so the sampler fell back to the scene state or the first walk key for t<0.5. The data model requires a key at t=0; the authored track has one (§2.1) |
| Kid's pose at t=5.25 has legs at 8/0 but torsoBend 0.04 (or legs at 0/0 with bend 0) | **Carry-forward ran per-field-group instead of per-key:** the final key authors pose `rest` as a unit — resolution replaces the WHOLE pose, then lerps it against walkPose(0) as a unit (bend 0.04→0 gives 0.012 at u=0.7; legs 0→8 give 5.6). A bend stuck at 0.04 means the final key's pose never replaced the walk pose; legs stuck at 0 mean the reverse |
| A member's pose mid-segment equals the NEXT key's pose pulled early, or the previous segment's end state | **Carry-forward ran backwards / resolution after interpolation:** keys must be resolved to full states BEFORE any lerp (fixture `resolvedTracks` pins them). Interpolating raw keys and filling gaps afterwards fills them from the wrong side of the segment |
| Kid's x at t=0.75 is 910 or 940 instead of 920 | **x sampled at the wrong u or treated as a step:** x lerps between the RESOLVED key values of the segment (940 → 910 at u=2/3 → 920). 910 means the segment was sampled at its end key (u miscomputed as 1, or the segment misidentified); 940 held flat means x was treated as a step like facing — x is numeric and lerps, only facing steps |
| Facing flips at a sample, or a member gradually "turns" (mirror applied fractionally) | **Facing lerped:** facing is a step over the starting key's resolved value, full stop. A fractional mirror means facing was fed through the numeric lerp path; a flip at an interior sample means it was read from the end key |
| Both ankles off the line by the same amount, varying by sample (kid: −1.05 at t=2/3.5, +1.86 mid-stride signs per §2.2) | **Ground snap frozen at the base scene:** placement used the scene member's groundY (191.948951) instead of re-deriving it from the sampled rig. The snap is per-frame (§2.2); fix the sampler's placement call, never the fixture |
| Kid's `ankleL` at t=1.5 reported as a ground failure at 1492.847033 | **Gate misread, not a sampler bug:** at t=1.5 `legRight` is the support (ankleR at 1500 exactly); `ankleL` is the swing ankle and 1492.847033 is its correct joint value. The ground check is on the MAX of the ankles (§3.4) |
| Adult's wave peaks at t=1.5 in one backend and is still rising in the other; poses differ by a clean fraction of the rest→wave distance | **Segment boundary disagreement:** one backend treats a key time as the end of the previous segment with the previous ease, the other as the start of the next. On a key the resolved STATE is identical either way (the fixture's key-time samples pin it); a state diff on a key means one side interpolated toward the wrong neighbour — or wrapped the angle (next row) |
| Interpolated angles take the long way (adult shoulder passes through +90 instead of −70 at the midpoint) | **Angle wrapping / shortest-path logic:** pose lerp is PLAIN lerp in degrees (SPEC-STORY). −70 is the only correct midpoint of 10 and −150 |
| Sampling t=6 then t=0 gives a different t=0 than sampling t=0 first; second play-through differs from the first | **Input mutation:** the sampler wrote resolved/interpolated values back into the authored keys (or the shared pose/preset objects). Sampling is pure (§5.4); the poisoned key is the one whose authored form changed |
| Pose diffs are all ≈ 1e-16-scale, or walk keys differ in the 15th decimal at phase 0.5 | **sin(π) residue:** `walkPose(0.5)` computes sin(π) ≈ 1.2e-16, not 0. At the fixture's 6-decimal rounding it IS 0 (§4.3). A diff larger than that is not this |
| Round-trip gate: adult keys return with inline poses, kid keys return merged or re-ordered, eases lost | Serializer resolved, merged, or re-sorted what it should have copied (§5.2). Keys are authored data; sorting is the sampler's validation concern, and the authored order here is already sorted |
| Numeric gates pass, player stills fail (or routes disagree) | Player state: accumulated transform, clock drift, or a scrub path that bypasses `sampleStory`. Fix the player, do not touch the fixture |
| Both backends fail golden identically | The fixture/formula is in question: stop, raise it as a spec amendment. Never fix by re-goldening from player output |

**Merge rule:** a red numeric gate (§3), a red walk-expansion gate
(§4), or a red round-trip gate (§5) blocks merge, full stop. A red
player sheet blocks release; on a PR it requires a named human
waiver recorded in the PR, with the stills attached.

## 8. Changing the fixtures

- Fixtures change only when a sampling, walk, or lower-layer formula
  changes, and a formula change is a **spec change**: amend
  `SPEC-STORY.md` (or the owning lower spec) and the `formula` / law
  fields in the same PR, recompute the expected values from the new
  formula, and state in the PR which samples, fields, and joints
  moved and why.
- Re-generating expected values from either backend's sampler or
  player output — for any reason, including "they agree with each
  other now" — is forbidden. Two samplers can be wrong together;
  the composed laws are the ground truth.
- New stories are added to the round-trip gate (§5) in the same PR
  that registers them; a story without round-trip coverage does not
  ship. A new story becomes a *numeric* fixture (§3) when it
  exercises a sampling path `the-wave` does not — the standing
  candidates, in order: the first **non-midpoint sample on a
  smooth segment** (u ≠ 0.5, where the ease curve becomes
  numerically distinguishable from linear — §2 midpoint note), the
  first story with a **facing change** on
  a key (the step law at a boundary), the first with **scale** keys
  (scaled snap under sampling, `6 · s` stubs), the first with a
  **trackless member** beside tracked ones (hold-the-scene-state
  law), the first with a key **after a gap** (hold-last-key across
  a long tail), the first **multi-cycle walk with a turn** (walk +
  facing step composed). That judgement is recorded in the PR.
- New sample times are **additive**: a new time must state which
  law it interrogates (as §2 does for the existing 7) and must not
  change the existing samples' values.

## 9. Not covered by this gate (later batches)

Dialogue/captions and their timing, audio, camera framing/movement
over time, transitions between stories/scenes, looping playback
(the model samples a clamped `t`; loop policy is a player concern),
stories with facing changes or scale keys as *numeric* fixtures
(the laws are stated generally and gated when fixtured, per §8),
members without tracks as a numeric fixture, more than two cast
members, walk cycles longer than 2 or with authored ease on walk
keys (the generator's law is linear), in-betweening of the base
scene itself (background/stage are constant across a story in this
batch), and full-outline comparison at sample times (the sampled
pose + one placed joint per member pin the frame, as the placed
joints + bbox pin the scene in PARITY-SCENE §3.6). Each follows the
established pattern: law first, values computed, pose tolerance
0.01°, ground exact, no re-goldening.
