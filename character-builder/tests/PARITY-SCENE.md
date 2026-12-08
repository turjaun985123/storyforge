# SCENE Parity — How TS (Three.js) vs Rust (wgpu) Sameness Is Checked in CI

Status: `UNVERIFIED — CI pending`
Scope: SCENE batch only (`SPEC-SCENE.md`, Shared Contract v0.1, Batch 8).
Golden source: `tests/fixtures/scene-golden.json`
Pattern: mirrors `tests/PARITY-ASSEMBLY.md` (and LEGS/FEET before it);
read those for the part and assembly reasoning — this file states the
scene-specific contract: how assembled characters are *placed* on a
stage, and the gates that prove both backends place them identically.

## 1. The law being enforced

Every earlier batch proved geometry in a character's own space.
Scene is the first layer where a character meets a *stage*: a scale,
a facing mirror, and a ground snap that must land the character's
derived ground exactly on an authored line, in a 1080×1920 portrait
frame the audience actually sees. A backend can pass every assembly
gate and still build a different scene: the mirror applied to the
outlines but not the joints, the ground snap computed from the
unscaled groundY so a scaled character floats, the translate scaled
along with the rig so the character drifts sideways, or the cast
painted in reverse order so the kid stands *behind* the adult's wave.

The parity contract, from the spec:

> For each cast member, `rig = assembleCharacter(character, pose)`;
> with `s = scale ?? 1`, `m = facing === 'left' ? −1 : +1`, and
> `T = (x, groundLineY − s · rig.groundY)`, every body point maps as
> `stagePoint(p) = (T.x + m · s · p.x, T.y + s · p.y)`. Background
> shapes are stage-space geometry derived from the `BackgroundSpec`.
> TS and Rust must agree **within 0.5 rig units** on the placed
> joints and bboxes, **exactly** on the ground contact and the
> background shapes — and the placement is part of the contract,
> because the mirror does not commute with reading joint names as
> screen positions (§2, naming note).

This is the layer episodes are authored against. If preview and
final render place differently, every scene approved in preview
ships with characters standing somewhere else — sunk, floating, or
facing the wrong way.

## 2. Fixture format (`scene-golden.json`)

Top level:

| Field | Meaning |
|---|---|
| `fixtureVersion` | Format version (`0.1`). Bump on format change, not on value change. |
| `status` / `scope` | `UNVERIFIED — CI pending`; states that expected values were computed from the placement law composed over the assembly rigs, never captured from a renderer. |
| `toleranceRigUnits` | `0.5`. The only tolerance the *numeric* gates (§3) may use. The ground-contact gate (§4) and background gate (§3.5) do **not** use it — they are exact. |
| `groundContactTolerance` | `1e-6`. The ground snap is exact by construction (`ty` is computed from `rig.groundY`); anything larger than float noise is a different snap, not an approximation of it. |
| `coordinateLaw` | Stage space: origin top-left, `+x` right, `+y` DOWN, rig units; stage 1080×1920. Plus the **naming note** below. |
| `placementLaw` | The canonical placement (above). Mirror applies to outlines AND joints, x only. |
| `groundLaw` | Placed `groundY` == scene `groundLineY` exactly; footless members' placed ankles are also on the line; placed `bbox.maxY` (ankle-cap skin) is below the line by design and is never the ground. |
| `backgroundLaw` | Horizon → sky rect `(0, 0, W, horizonY)`, ground rect `(0, horizonY, W, H − horizonY)`, optional sun circle last (painter's order sky, ground, sun). Compared exactly. |
| `drawOrderLaw` | Scene order `[background, …cast in authored order]`, compared exactly. |
| `resolutionLaw` | The authored scene references presets/poses **by id**; the fixture inlines the resolved specs/poses so registry drift surfaces as a joint diff. |
| `presetLaw` | Inlined specs are the assembly-golden inputs verbatim (registry fills `#FFFFFF`, kid torso `widthTop 0.40`, kid pinned absolutes, both characters footless). |

**Naming note (load-bearing).** Joint names are the *rig's* names,
carried through placement unchanged — placement transforms
coordinates, it never renames. The kid faces left, so the kid's
`shoulderL` (body x −16.15) lands at stage x 716.15, screen-*right*
of the kid's centre, and `shoulderR` at 683.85. A backend that
"helpfully" swaps L/R names after mirroring produces a rig whose
joints disagree with its own outlines (the outlines keep the
geometry; the names would lie about it) and fails §3 by exactly
twice each joint's |x| offset. Screen-side reading of a placed
character is a *renderer* concern; the rig's identity is anatomical.

The single fixture (`scene` + `expected`): the authored example
scene **`first-meeting`** exactly as SPEC-SCENE.md / the example
scene registry define it — horizon background (sky `#BFE7FF`,
ground `#8ED081`, `horizonY` = `groundLineY` = 1500, sun at
(880, 260) r 90 `#FFD93D`); cast `adult` (preset `regular-adult`,
pose `wave-right`, x 340, facing right, scale 1) and `kid` (preset
`kid`, pose `rest`, x 700, facing **left**, scale 1). Per member,
`expected` carries:

- `joints` — all 17 stage-space joints (the assembly joint set,
  placed), plus `headCentre` (the placed head centre; pins head
  placement independently, as in ASSEMBLY).
- `groundY` — 1500, the scene line (checked exactly, §4).
- `bbox` — min/max over the member's placed outlines. Note both
  members' `bbox.maxY` sits *below* 1500 (adult 1505.941609, kid
  1505.050368): that is the ankle-cap skin point, not a stance
  error — see the ground law.
- `outlinePointCounts` — the assembly counts, unchanged by
  placement (head 64, torso 64, arms 66, hands 48, legs 66):
  placement is a rigid map, it neither adds nor drops points.

**The adult's right arm is the one non-REST pose in the fixture**,
computed from the canonical arm FK with the WAVE_RIGHT angles
(shoulderAngle −150, elbowBend −15; forearm angle −165°), shown in
full in the fixture's `formula.adult`. Everything else about the
adult is the assembly-golden REST rig verbatim. A cross-check that
falls out and is pinned here: the waved `handAnchorR` lands at
stage (308.629753, 1063.664889) — *above* the head centre
(340, 1151.825233) and left of it (the −150° swing raises the arm
on the inward side, per the pose library's sign law). A wave that
lands beside the body, or mirrored to the screen-right, has the
sign or the mirror wrong (§5).

**The kid is the assembly rig mirrored**, per the fixture's
`formula.kid`: `stage = (700 − body.x, 1308.051049 + body.y)`. No
kid number in this fixture was computed any other way — the mirror
IS the computation, which is what makes the fixture an honest test
of a backend's mirror rather than of its arithmetic.

## 3. Numeric gate (blocking, runs on every PR)

Harness contract (integrator wires the two dumpers; names follow the
established pattern — `scripts/dump_scene.mjs`,
`rust/bin/dump_scene.rs`, `scripts/compare_scene.py`):

1. **TS dumper** — loads the authored `first-meeting` scene (from
   the example-scene registry, by id), resolves each member's preset
   and pose through the character/pose registries, assembles, places,
   and writes `{members: [{id, joints, headCentre, groundY, bbox,
   outlinePointCounts}], backgroundShapes, drawOrder}` JSON.
   Resolving through the registries is mandatory: the fixture
   inlines the resolved specs precisely so a registry drift fails
   here (§2, resolution law).
2. **Rust dumper** — the mirrored Rust scene assembly, same JSON
   shape, same resolution path.
3. **Comparator — joints** — per member, per backend: all 17 joints
   + `headCentre`, Euclidean distance to expected **≤ 0.5 rig
   units**; no coordinate may be `NaN`/`Infinity`. Cross-checks, per
   backend, same tolerance unless stated:
   - the placed neck must sit at `(x, groundLineY − s · rig.groundY)`
     — equivalently `neck.y + s · (rig height above ground)`; in
     practice: `ankleL.y` and `ankleR.y` are checked *exactly* in
     §4, and a neck that disagrees with the ankles' snap means two
     different `ty` values were used inside one member (outlines
     placed with one, joints with another);
   - `|handAnchor − wrist|` and `|footAnchor − ankle|` must still
     equal 6 per side (placement is rigid: scale 1 here, so the
     stub lengths survive unscaled; for a scaled member the check
     is `6 · s` — see §8 for why no scaled member is fixtured yet).
4. **Comparator — bbox** — per member: all four edges within
   ≤ 0.5 of expected, per backend, AND the two backends' edges must
   agree with each other within ≤ 0.5 (passing golden in opposite
   directions is still a fail).
5. **Comparator — background shapes (EXACT)** — the produced shape
   list must equal `expected.backgroundShapes` exactly: same count,
   same order (sky, ground, sun), same kind, and every numeric field
   and fill string *equal*, no tolerance. These are authored
   integers and colour strings passed through a derivation with no
   floating-point freedom (rect heights are subtractions of
   integers); any diff is a logic error, not rounding. A `flat`
   background is not fixtured here (see §8) but obeys the same
   exactness when it is.
6. **Comparator — outlines (shape)** — per member, per part: point
   count equals `expected.outlinePointCounts` EXACTLY (automatic
   fail, before distances). Full stage-space outline comparison is
   the assembly gate's job composed with this gate's joint check —
   placement is a per-point rigid map of outlines the ASSEMBLY gate
   already pins, and the placed joints + bbox pin the map. A future
   full-outline scene fixture may extend this without changing the
   law.
7. **Comparator — draw order** — the produced scene `drawOrder`
   must equal `[background, adult, kid]` EXACTLY, element by
   element. Cast order is paint semantics: the kid authored second
   paints in front of the adult wherever they overlap.
8. The comparator prints, per member: per-joint distances (worst
   joint named), bbox diffs, the §4 ground verdicts, the background
   verdict, and the draw-order verdict. This report is a required
   CI artifact; "failed" with no report is a harness bug, not a
   pass.

Floating-point note: as in every prior batch, TS `number` and Rust
`f64` are both IEEE-754 doubles and the placement math is one
multiply and one addition per coordinate over assembly values, so a
correct pair of implementations should agree to ~1e-9. The 0.5
tolerance is headroom for a future fixed-point or `f32` GPU-side
path — it is **not** permission for a different snap, a renamed
joint, or a reordered cast.

## 4. Ground-contact gate (blocking, EXACT, runs on every PR)

The scene exists so characters *stand somewhere*. This gate has no
0.5 anywhere in it.

1. **Placed groundY** — for every member, the dumper's reported
   `groundY` must equal the scene `groundLineY` (1500) within
   **1e-6**. The snap is exact by construction (`ty = groundLineY −
   s · rig.groundY`); a member reporting anything else used a
   different ground than the scene authored.
2. **Footless ankle contact** — both members of this fixture are
   footless, so each member's placed `ankleL.y` and `ankleR.y` must
   also equal 1500 within 1e-6. (For a footed member the check is
   the drawn sole line instead: placed `footAnchor.y + s · soleY`
   per foot, per the FEET ruling — `worker-at-dawn`'s worker is the
   standing example, round-trip-gated in §5 and promoted to a
   numeric fixture when the scene batch's fixtures are extended,
   per §7.)
3. **Ground point** — the member's placed ground point must be
   `(x, groundLineY)` exactly (within 1e-6): i.e. the body point
   `(0, rig.groundY)` maps to stage `(340, 1500)` for the adult and
   `(700, 1500)` for the kid. The comparator derives this from the
   placed joints: the midpoint of the two placed ankles must sit at
   `(x + m · s · ankleBodyX, 1500)` with y exact — a member can
   pass check 1 by *reporting* 1500 while its geometry stands
   elsewhere; this check reads the geometry.
4. **Horizon coincidence (this fixture)** — `first-meeting`
   authors `horizonY == groundLineY`, so the ground rect's top edge
   and both members' contact line are the same stage y (1500). The
   comparator asserts the background ground rect starts at 1500
   (already covered by §3.5 exactness) AND the contacts land on it
   (checks 1–3): a scene where characters stand on the line but the
   *painted* ground starts elsewhere is a scene bug this gate
   exists to catch. (In general `horizonY` and `groundLineY` may
   differ; the coincidence is this fixture's authored choice, not
   a law.)

## 5. Serialize round-trip gate (blocking, runs on every PR)

A scene is *data the agent authors* — a `SceneSpec` that does not
survive serialization is a scene that changes between the story
file and the render. This gate covers **both example scenes**
(`first-meeting` and `worker-at-dawn`), not only the numeric
fixture:

1. **Example-scene registry gate** — `listExampleSceneIds()` (or
   the Rust equivalent) must return exactly `['first-meeting',
   'worker-at-dawn']`, no more, no fewer; every scene must build
   without error, and every referenced preset id (`regular-adult`,
   `kid`, `broad-worker`) and pose id (`wave-right`, `rest`,
   `step`) must resolve through the character/pose registries. The
   scenes ship with the casts SPEC-SCENE.md authors: first-meeting
   footless ×2; worker-at-dawn's worker shod (shoe feet, from the
   `broad-worker` preset) — a scene or preset that gains or loses
   feet, a member, or a sun fails here.
2. **Round-trip** — for each scene: `scene2 = deserialize(serialize(scene))`
   (JSON, the story-file format) must deep-equal `scene` on every
   authored field — stage, `groundLineY`, the full background
   (including the sun's presence in first-meeting and its *absence*
   in worker-at-dawn: an absent optional must stay absent, not
   round-trip into a default sun), and every cast member's id,
   character/pose references, `x`, and the *presence* of the
   optional `scale`/`facing` fields (kid's `facing: 'left'` must
   survive; the adult's omitted facing must stay omitted-or-default
   per the serializer's documented law — what may not happen is a
   silent flip).
3. **Rig stability** — assembling and placing `scene2` must produce
   a scene rig identical to placing `scene`: per member, all
   joints, `groundY`, `bbox` within ≤ 0.5 (in practice ~1e-9),
   point counts and scene `drawOrder` exact. Run in BOTH backends,
   for both scenes. For `worker-at-dawn` this is currently the
   worker's only cross-backend check (its numeric fixture is
   future work, §8): the two backends' placed worker rigs must
   agree with *each other* within ≤ 0.5 on every joint and bbox
   edge, and its drawn-sole contact (footAnchor + sole law, §4.2)
   must land on 1450 within 1e-6 in both.
4. **Resolution is not serialization** — members reference
   characters and poses by id in the authored format. A serializer
   that inlines the resolved `CharacterSpec` into the scene file
   (or, worse, the placed rig) has changed the format: the
   round-trip deep-equal (step 2) is over the *authored* shape, and
   a file that grows a rig fails it.
5. **Mutation check** — assembling/placing must not mutate the
   input scene, the resolved preset specs, or the poses:
   deep-compare all of them against pristine copies after
   placement, in both backends. A backend that writes placed
   coordinates back into the shared preset spec poisons every later
   scene using that preset (the failure surfaces one episode later,
   which is why it is gated here).

## 6. Contact-sheet visual gate (blocking for release, advisory on PRs)

Numbers prove the placement; they do not prove the picture — and
the scene is the first layer with a picture worth the name.

1. Each backend renders `first-meeting` (and, for the release
   sheet, `worker-at-dawn`) at the authored stage size into a
   scene sheet, transparent outside the stage, PNG. The
   first-meeting cell must show: sky above / ground below the
   horizon at 1500, the sun disc at (880, 260) r 90, the adult at
   x 340 waving (raised right hand above the head, tipped inward),
   the kid at x 700 facing the adult (mirrored rig, toes/ankles on
   the line), both members' ankles touching the ground line, and
   2-px crosses at both members' necks and ankles.
2. CI compares the two sheets:
   - per-scene pixel difference: ≥ 99.5% of pixels must match
     within 8/255 per channel (allowance is for anti-aliasing edges
     only);
   - no connected differing region larger than 25 px² outside a
     1-px band around the outline strokes and the horizon edge
     (catches a sun painted under the ground rect, a member painted
     behind the background, the cast order flipped where the wave
     overlaps — the paint-order failure class, which the numeric
     gate catches as data and this gate catches as paint).
3. Both sheets are uploaded as CI artifacts on every run, pass or
   fail, so a human can eyeball the scene: two recognisable
   stickmen standing ON the horizon line (not sunk to the ankle
   caps, not floating), the kid visibly a kid and facing the adult,
   the wave reading as a wave. The sheets must be indistinguishable
   at normal viewing size.
4. The sheet is a **comparison between backends**, never a golden
   image to re-capture: an intentional look change is a spec/design
   change and goes through review, not a fixture refresh.

## 7. What a failure means (read the ground first, then the mirror)

| Symptom in the diff | Likely cause |
|---|---|
| A member's placed `groundY` ≠ 1500, or ankles off the line by the same amount on both feet | **Ground snap fork:** `ty` computed from something other than the member's own `rig.groundY` — the authored `horizonY`, a hardcoded stage fraction, or the *other* member's groundY. The snap is per-member and exact (§4); fix the placement, never the fixture |
| Ankles BELOW the line by 5.94 (adult) / 5.05 (kid) — i.e. by the ankle-cap depth | **Ground derived from skin:** the character was stood on `bbox.maxY` (the ankle cap) instead of `groundY = max(ankle.y)` — the PARITY-LEGS ground-line law, one layer up. `bbox.maxY` is a correct *bbox*; it is not a stance |
| Ankles below the line by ~5.94 in stage units but the member also reports `groundY` 1500 | Stood on the `footAnchor` (ankle + the 6-unit stub, projected) while *reporting* the authored line — §4.3 exists for exactly this: the gate reads geometry, not the report |
| A member floats/sinks by `(s − 1) · groundY` or stands right at scale 1 but wrong at any other scale | **Snap used the unscaled ground:** `ty = groundLineY − rig.groundY` with the scale applied only to the points. The law is `ty = groundLineY − s · rig.groundY` — the ground point is a rig point and scales like one |
| A member is displaced sideways by `(s − 1) · x` (or by `2 · x` under mirror) | **Translate scaled/mirrored with the rig:** `tx` is a stage coordinate, not a rig point — it is never multiplied by `s` or `m`. Only the rig's own coordinates pass through `m · s` |
| Kid's joints are the adult-style unmirrored values (shoulderL at 683.85 instead of 716.15) while the kid's OUTLINES are mirrored (or vice versa) | **Mirror dropped on one output:** `mirrorX = −1` for `facing: 'left'` must transform joints AND outlines through the same placement. A character whose skeleton and skin disagree is the scene layer's version of the assembly mirror bug |
| Kid is a perfect mirror but every joint name reads swapped vs the fixture (shoulderL where shoulderR is expected, values otherwise mirror-correct) | **Joints renamed after mirroring:** placement transforms coordinates, never names (§2 naming note). The "screen-side" reading is a renderer concern; renaming makes the rig lie about which arm is which (the wave arm of a mirrored waver would change identity) |
| Kid faces left but is also upside-down / y values mirrored about the stage centre | **Mirror applied to y as well as x:** facing is an x-only flip. A y flip means the transform was written as a generic "flip" instead of the placement law — and the ground snap then *coincidentally* still lands near the line only when `ty` absorbed it, which the joint diff will show |
| Mirror applied twice (kid identical to an unmirrored placement except translated) | The rig was mirrored once in assembly (a `facing` field leaked into `assembleCharacter`) and once in placement. Facing is the SCENE layer's field; assembly never sees it |
| Adult's wave is on the screen-right arm / hand below the head | The WAVE_RIGHT angles were applied to the left arm, or the pose was mirrored before assembly. Poses are body-space data (both scenes resolve them identically); only placement mirrors, and only for `facing: 'left'` — the adult faces right |
| Adult's `handAnchorR` is at the REST position (stage y ≈ 1353.72) | The pose id `wave-right` did not resolve — a default/REST pose was substituted silently. Resolution failures must throw (registry law), never fall back |
| Background ground rect starts at 1450 or 1920, sun missing, sun under the ground rect | Background built from the wrong scene (1450 is `worker-at-dawn`'s line — cross-scene data leak), or shapes emitted in the wrong painter's order / the sun emitted before the ground rect that then covers it. Shapes are exact (§3.5): any of these is a logic error, not rounding |
| Background rect heights off by the stage height (sky h 1920, ground h 1920 or negative) | Rects built as `(0, 0, W, H)` absolutes instead of the horizon split: sky is `horizonY` tall, ground is `H − horizonY`. The exact gate catches it as data |
| `drawOrder` is `[kid, adult, background]` or `[background, kid, adult]` | **Paint-order fork:** background must be first (it is the back), cast in authored order (later = in front). Reversed cast order is invisible in the numeric joints and visible only where members overlap — which is why the order itself is gated exactly |
| Round-trip gate: `facing` lost, sun gained/lost, `worker-at-dawn` differs | Serializer dropped an optional or materialised a default (classic: absent `sun` deserialising to a default sun object; omitted `scale` returning as 0 instead of absent/1). Optionals are data (§5.2) |
| Round-trip gate: rig differs but the scene deep-equals | Resolved ids drifted between the two resolutions (registry state mutated by the first assembly — see §5.5), or the deserializer trusted a cached rig over re-resolution |
| Second placement of the same scene differs from the first | **Input mutation:** placement wrote stage coordinates back into the body rig or the preset spec. REST-on-a-mutated-rig compounds exactly as in the assembly mutation failure |
| Numeric gates pass, scene sheet fails | Painter divergence: background fill/stroke handling, member paint order in the renderer (not the data), or the horizon edge AA. Fix the painter/render list, do not touch the fixture |
| Both backends fail golden identically | The fixture/formula is in question: stop, raise it as a spec amendment. Never fix by re-goldening from renderer output |

**Merge rule:** a red numeric gate (§3), a red ground-contact gate
(§4), or a red round-trip gate (§5) blocks merge, full stop. A red
scene sheet blocks release; on a PR it requires a named human
waiver recorded in the PR, with both sheets attached.

## 8. Changing the fixtures

- Fixtures change only when a placement, background, or assembly
  formula changes, and a formula change is a **spec change**: amend
  `SPEC-SCENE.md` (or the owning lower spec, if the change is
  really there) and the `formula` / law fields in the same PR,
  recompute the expected values from the new formula, and state in
  the PR which members, joints, and derived numbers moved and why.
- Re-generating expected values from either renderer's output —
  for any reason, including "they agree with each other now" — is
  forbidden. Two renderers can be wrong together; the composed
  formulas are the ground truth.
- New example scenes are added to the round-trip gate (§5) in the
  same PR that registers them; a scene without round-trip coverage
  does not ship. A new scene becomes a *numeric* fixture (§3) when
  it exercises a placement path the existing fixture does not —
  the standing candidates, in order: **`worker-at-dawn`** (first
  footed member: drawn-sole ground law under placement, §4.2), the
  first scene with a member at **scale ≠ 1** (the scaled-snap and
  `6 · s` stub checks), the first **`flat`** background (exact
  one-rect shape), the first scene with **overlapping members**
  (cast order as paint, not just data). That judgement is recorded
  in the PR.
- New poses in a fixture are **additive**: a second posed member
  must state its angles in the fixture's `formula` field and must
  not change the REST-derived values. The kid's REST mirror here is
  load-bearing: it is the mirror proof every later scene stands on.

## 9. Not covered by this gate (later batches)

`worker-at-dawn` as a *numeric* fixture (it is round-trip +
cross-backend gated in §5.3; its STEP pose and drawn-sole contact
get golden values when promoted per §8), members at scale ≠ 1 or
with authored `facing` on a posed (non-REST) rig as numeric
fixtures, `flat` backgrounds and sun-less horizons as numeric
fixtures (the background law is stated generally and gated exactly
when fixtured), more than two cast members, off-stage or partially
off-stage placement (negative x, members wider than the stage —
placement is arithmetic and does not clip; whether the *model*
should reject an off-stage member is a validation question, not a
parity one), character–character collision/overlap resolution
(there is none — cast order is the whole law), props and set
dressing, camera framing/movement (the stage is the frame in this
batch), dialogue/captions, and any animation/timeline parity (a
scene is a still; the story layer animates between scenes). Each
follows the established pattern: formula first, values computed,
tolerance 0.5 rig units, ground exact, no re-goldening.
