# Expressions Parity — How Step-Tracked Faces Are Checked in CI

Scope: the expressions layer of **SPEC-EXPRESSIONS.md** (Batch 18) —
face state on the story timeline: the expression registry (nine named
combos), `Keyframe.face`, step sampling, the DSL `face` statements
(named and granular), the story face dump at a mid-story time, and the
story_check `face` kind. Layered on everything before it: parts,
assembly, scenes, stories, DSL, dialogue, camera, props, render,
faces (Batches 1–17). Until this batch, a character's face was fixed
at its scene value forever — identically static in both backends, so
no parity gate could see it. This gate pins the registry table, the
compiled face keys, the sampled faces at step boundaries, and the
geometry of a non-default face on a placed character.

Status of this document: **CI-GREEN — Batch 18 closed 2026-12-08**
(runs 47984209333 and 47984496741, all 18 jobs step-verified; see
INTEGRATION-EXPRESSIONS.md). Both coordinator completion items are
done: the error cases' exact diagnostic wording is pinned (§8) and
the new SVG frame is adopted (§7).

Fixture: `tests/fixtures/expressions-golden.json`.

## 1. The law being enforced

1. **One registry, complete faces.** Each expression id —
   `neutral`, `happy`, `joyful`, `sad`, `surprised`, `angry`,
   `worried`, `sleepy`, `thinking` — resolves to a COMPLETE
   FaceSpec (styles plus every scalar the styles consume). A
   keyframe's `face` is always that full object, never a partial
   override. Placement fields are the head registry's base hints in
   every combo (eyes spacing 0.38 / y −0.1, mouth width 0.42 /
   y 0.38, brows y −0.38): an expression changes how features are
   drawn, never where they sit. `neutral` is exactly the registry
   default face, so it restores a character's starting face.
2. **Step sampling.** The active face at t is the face of the
   latest keyframe with t_key ≤ t carrying `face`; before any such
   key, the scene character's own head face. Faces never blend
   (styles are discrete) and never pre-fire: the face changes
   exactly at the key's t.
3. **DSL compilation.** `face <expression-id>` writes a key at t
   carrying the registry combo, merged onto nothing. `face eyes
   <style> mouth <style> brows <style>` (any non-empty subset, in
   that order) merges the named aspects' STYLE ids onto the
   member's tracked face — seeded from the scene character's face,
   cumulative across statements — and writes the merged full face.
   The compiler's generic laws apply to face keys unchanged: R2
   first-key x-completion, R5 hold-key insertion, R6 same-time
   merge/conflict (two face statements at one t merge on disjoint
   aspects; the same aspect twice with different values is a
   conflict error; a `face` key and a `pose` key at the same t
   merge into one key).
4. **Additive only.** Scripts without face statements compile
   byte-identically to before this batch: no key gains a `face`
   field, no registry value leaks into any earlier fixture.

## 2. Registry gate (blocking, runs on every PR)

Dump the expression registry from both backends (TS
`EXPRESSION_REGISTRY`, Rust `src/wgpu/expressions.rs`) and deep-equal
against the fixture's `expressions` table: all nine ids, every field
of every FaceSpec — styles, openness, gazeX/gazeY, raise, and the
placement pins — exact after the canonical 6dp pin. A missing id
(e.g. an implementation that omits the spec-optional `joyful`), an
extra id, or one differing scalar fails. The registry is data, not
behaviour: there is no tolerance and no sampling shortcut.

## 3. Compile gate (blocking, runs on every PR)

1. Compile the fixture's `script.text` (byte-identical to
   `examples/v04/the-news.story`) with both DSL compilers. The
   canonical JSON of each result must equal the canonical JSON of
   the fixture's `expectedStory` byte-for-byte: scene verbatim,
   the single dialogue line, and the tracks — adult
   `[{t:0}, {t:4.5, x:340, face:happy}]`, kid
   `[{t:0}, {t:2, x:700, face:surprised}, {t:4, pose:'wave-right',
   face:happy}]` — with the face objects deep-equal to the §2
   registry entries.
2. Compile the fixture's `granularScript.text` the same way and
   compare against `granularExpectedStory`: the style-only merge
   (§1 law 3), the cumulative tracked face, and the named
   `face neutral` at t=3 REPLACING the tracked face wholesale (the
   reset pin — a compiler that merges named expressions onto the
   tracked face fails here).
3. A face field on any hold key, a partial face on any key, or a
   face key at a time no face statement authored is a failure of
   this gate, not a fixture amendment.

## 4. Sampling gate (blocking, runs on every PR)

Sample the compiled the-news at t = 0, 1.9, 2, 3.9, 4, 7 with both
samplers and compare each member's active face against the
fixture's `sampling` table: the three style ids per member per
time, and the full FaceSpec deep-equal to the named expression's
registry entry (pre-key samples deep-equal `neutral`, the scene
face of both round-headed members). The boundaries are the pin:
kid neutral at 1.9 vs surprised at 2 (step fires exactly at its t);
kid happy at 4 while the adult is STILL neutral at 4 (its happy
key is at 4.5 — tracks are per-member and independent); both happy
at 7.

## 5. Story face dump gate (blocking, runs on every PR)

Run the story face dump (`scripts/dump_story_face.mjs` and its Rust
mirror — same output shape: `{story, member, samples: [{t, face:
[{name, fill, outline}]}]}`, STAGE space) for the-news at t=3, for
both members:

1. **Names** in render-list order (`face.browLeft`,
   `face.browRight`, `face.eyeLeft`, `face.eyeRight`,
   `face.mouth`), five entries per member (neither active face uses
   brow `none`).
2. **Fills** exactly `#1A1A1A` (SPEC-FACES fill law default).
3. **Point counts** equal the fixture's `geometry` signature — kid
   (surprised) `[9, 9, 48, 48, 24]` — each surprised-o eye is
   TWO circle primitives (outline O + pupil), 24 points each
   under the conversion law; coordinator correction in Batch 18
   fix round 2, the original derivation assumed one — adult (neutral control)
   `[2, 2, 24, 24, 17]`. The counts are the style signature under
   the SPEC-FACES conversion law; a backend still painting the
   neutral face on the kid at t=3 fails here even if its points
   were self-consistent.
4. **Points** equal between backends per entry, point for point:
   target exact after the canonical 6dp pin; hard bound 0.5 rig
   units per point (the PARITY-FACES §2 law applied to story
   samples). Inside-0.5-but-not-exact must be recorded as an
   explained residue in the batch report, not silently passed.

The Rust mirror dump is part of this gate's wiring: if it has not
landed with the batch, the coordinator adds it (a bin over the Rust
sampler + face entries, modelled on the TS script) — the gate is
not green on the TS dump alone.

## 6. story_check gate (blocking, runs on every PR)

`scripts/story_check.mjs` run against `examples/v04/the-news.story`
with `examples/v04/the-news.assert.json` must pass every check, and
in particular the seven `face` checks pinned in the fixture's
`storyCheckFace` (kid neutral at 0; kid surprised at 2 and 3.9; kid
happy at 4 and 7; adult neutral at 4; adult happy at 7). The
fixture pins the checks so the shipped assert file and this gate
cannot drift apart: if the assert file's face checks change, the
fixture changes in the same commit, with the reason stated. The
face checks run on the TS sampler (story_check's surface, as in
every prior batch); cross-backend sampling equality is §4's job.

## 7. SVG frame adoption (blocking for the render surface; the batch's adoption run)

One new golden frame: `the-news-t3.svg` — the kid mid-surprise with
the caption active. It is adopted under the PARITY-RENDER §2
protocol via the PARITY-RENDER §9 fixture-change path, exactly as
the faces batch's frames were:

1. In the adoption CI run, both renderers generate the frame
   fresh (the-news compiled, sampled/rendered at t=3).
2. **Precondition: TS and Rust outputs agree byte-for-byte** before
   the frame may be adopted; a divergent frame adopts nothing.
3. The coordinator READS the generated SVG in full and verifies:
   the identity world-group transform (the-news has no camera);
   the first-meeting background (horizon defaults, sun at
   880,260 r 90); draw order with face entries immediately after
   each member's head path; face counts 5 per member with the
   kid's entries matching §5's surprised signature and the adult's
   the neutral one; the kid at x 700 in `rest` (its wave-right key
   is at t=4, not yet active), the adult at x 340 in the scene
   pose `wave-right`; caption PRESENT — the prize line covers
   [2, 4), so at t=3 the caption group (outside the world group,
   pinned rect) reads `adult: We won a prize!`; canonical number
   formatting and the final newline.
4. Only then are the bytes copied to `tests/fixtures/render/` and
   the frame's `sha256`/`byteLength` filled in `render-golden.json`
   (null until this moment), and the pinned-verification run must
   pass with PARITY-RENDER §3's byte gate extended to the new
   frame. Until that run passes, the render surface for this frame
   is not green and the batch report must say so.

## 8. Error gate (blocking, runs on every PR)

The fixture's four `errorCases` — unknown expression id
(`face ecstatic`), unknown style id (`face eyes sparkly`), empty
face statement (`face` with nothing after it), and the same-aspect
same-time conflict — must behave as pinned under the fixture's
`errorMatchLaw` (no story; a matching error diagnostic at the
pinned line containing the pinned substrings; diagnostics in
ascending line order; both backends independently). The messages
must also satisfy the SPEC-EXPRESSIONS content law: the unknown-id
diagnostics LIST the valid ids for their domain (expression ids /
that aspect's style ids).

**Wording pin (completed by the Batch 18 coordinator):** the exact
messages and TS diagnostic codes are pinned in the fixture's
errorCases (no `PENDING-COORDINATOR` markers remain there), taken
from the landed compilers — TS `dsl.unknownExpression` /
`dsl.unknownFaceStyle` / `dsl.parse` / `dsl.keyConflict` — and the
gate requires the matched diagnostic's message to EQUAL the pinned
message in both backends (the Rust dump strips its `line N: `
prefix, so the bodies compare directly). One wording divergence
was found and fixed at the source: the Rust parser's bare-`face`
message inserted "for member '<id>'" where the TS parser names no
member; `parse_face` now emits the TS text exactly.

## 9. Regression gate (blocking, runs on every PR)

All earlier gates re-run unchanged: PARITY-HEAD through
PARITY-FACES, including the DSL, dialogue, camera, props, render,
and agent-test gates. Expressions are additive: every earlier
fixture's canonical bytes must be identical (no `face` field
appears in any earlier expected story; the the-wave family's
compiles do not move). If an earlier compile or outline moves, the
failure belongs to that batch's gate; fixtures are not re-derived
to match a drifted model.

## 10. What a failure means

| Failure | Likely cause | Fix |
| --- | --- | --- |
| Registry dump differs from the fixture table | One backend's table was typed from memory, or `joyful` omitted | Fix the table to the fixture (which mirrors the landed TS registry); the registry is data |
| Face key carries a partial face | The compiler wrote only the authored aspects instead of the resolved full face | Resolve against the registry / tracked face at compile time; keys always carry complete FaceSpecs |
| the-granular t=3 key still shows granular edits | Named expression merged onto the tracked face | Named expressions replace wholesale (§1 law 3); granular statements are the merging form |
| Granular key lost an earlier edit (t=2 lost t=1's eyes) | Tracked face re-seeded per statement instead of cumulative | Seed once from the scene face; merge cumulatively in file order |
| Sampled face changes before its key (t=1.9 surprised) | Sampler rounds times or resolves face from the segment's END key | Face is a step from the STARTING key law: latest key with t_key ≤ t |
| Adult happy at t=4 | Face state shared across members, or the adult's 4.5 key misread as 4 | Face tracks are per-member; keys fire at their own t |
| Dump point counts differ (e.g. kid mouth 17 at t=3) | That backend's sampler/render list used the neutral face — the face track did not reach the render list | Fix the sampler → placed-character → render-list hand-off on that side |
| Points differ beyond 0.5 | Wrong head spec resolved, or placement recovery (PARITY-FACES) regressed | Fix the backend; the head/faces fixtures arbitrate the geometry |
| Caption missing in the §7 frame | The frame was rendered at the wrong t or from the wrong story | Re-check the adoption run's inputs; the window [2, 4) is pinned in the fixture |
| Error case produces a story, or no diagnostic | The face statement fell through to the facing verb or was silently ignored | `face` followed by a non-facing token is the expression form and must validate its ids |

## 11. Changing these fixtures

The registry table, laws, and story sources in
`expressions-golden.json` change only with a SPEC-EXPRESSIONS (or
upstream spec) change, with the change note stating which law
moved. The one scheduled exception is the §8 wording pin: filling
in the landed compilers' exact messages/codes and clearing the
`PENDING-COORDINATOR` markers is the coordinator's completion
step, recorded in the batch report — it changes no law, only the
recorded wording. The the-news SVG frame, once adopted, changes
only by re-running the §7 protocol in full. Re-deriving any
expectation from a failing run's output to turn this gate green is
forbidden.

## 12. Not covered by this gate (later batches / review-only)

- **Players and the export template.** They consume the sampled
  face through the same render path law, but — as with every
  player surface in this programme — their drawing is review-only.
  The machine gates are §§2–8.
- **Expressions in stories beyond the-news / the-granular.** Only
  `surprised`, `happy`, and `neutral` are exercised by a compiled
  story; `joyful`, `sad`, `angry`, `worried`, `sleepy`, `thinking`
  are pinned at the registry level (§2) only. A story exercising
  each combo is a natural extension.
- **Non-round heads under expressions.** The registry pins base
  placement for every combo (§1 law 1), so an expression face on a
  `long` or `pear` head carries base placement values in its key,
  not that head type's hints. That is the registry's stated law
  and §2 pins it — but no fixture samples an expression on a
  non-round head, so the visual consequence is unreviewed.
- **Granular geometry.** The granular form is compile-gated (§3)
  and style-sampled only implicitly; no dump pins a granular face's
  outlines (e.g. `closed` eyes with openness carried at 1).
- **Face transitions.** Faces are steps by law; there is no
  crossfade surface to gate.
