# Faces Parity — How Face Features in the Render Path Are Checked in CI

Scope: the faces layer of **SPEC-FACES.md** (Batch 17) — the HEAD
batch's face model (6 eye styles, 6 mouth styles, 5 brow styles,
face anchors) entering the render path: `buildRenderList` face
entries, both SVG renderers, and (review-only, §8) the players and
the export template. Layered on everything before it: parts,
assembly, scenes, stories, DSL, dialogue, camera, props, render
(Batches 1–16). Until this batch, every rendered head was a bare
outline in both backends — identically wrong, so no parity gate
could see it. This gate pins the face entries themselves (dump
parity, §2) and re-pins the SVG frames that change because faces
appear (re-adoption, §3).

Status of this document: **UNVERIFIED — CI pending** (written with
the batch; no local builds/tests were run). The SVG side of this
gate is NOT green until the re-adoption protocol of §3 completes;
the batch report must say so until then.

## 1. The law being enforced

1. **Face entries live in the render list.** Immediately after each
   member's head outline entry, `buildRenderList` emits that
   member's face entries in exactly this order:
   `face.browLeft`, `face.browRight`, `face.eyeLeft`,
   `face.eyeRight`, `face.mouth`. Entry shape is the part-entry
   shape: name, outline points in BODY space, fill. Existing part
   entries are untouched — the face entries are an insertion after
   the head, nothing else in the list moves (§5).
2. **Geometry is the HEAD face model.** Feature outlines come from
   the head face samplers (head-local space), placed by the head's
   face anchors — face centre, eye positions from centre-to-centre
   spacing, brows above the eyes, mouth below — composed with the
   head's placement in the assembled character. No new face geometry
   is invented at the render layer.
3. **Count law.** A member emits 5 face entries, or 3 when its head
   spec's brow style is `none` (no brow entries; eyes and mouth
   still emit). The count is per member, from that member's own
   head spec — never a global constant.
4. **Fill law.** Every face entry's fill is the head spec's face
   colour; default `#1A1A1A` when the spec carries none. Eyes,
   mouth, and brows share it in v1. Fills compare as exact strings.
5. **Both backends, same entries.** The Rust SVG painter mirrors
   the TS render list: same entries, same order, same fills, same
   body-space points (subject to the §2 tolerance). The players and
   the export template draw the same model (§8, review-only).

## 2. Face dump gate (blocking, runs on every PR)

For each of the 6 assembly presets — `regular-adult`, `kid`,
`elder`, `broad-worker`, `round-belly-dad`, `tall-slim` — assembled
at REST:

1. Dump the member's face entries from the TS render list and from
   the Rust mirror: per entry, its name, its fill, and its outline
   points in body space.
2. **Names** must match exactly, in the §1 order, with the §1 count
   for that preset's head spec (5, or 3 under brow `none`).
3. **Fills** must match exactly (string equality, §1 fill law).
4. **Points** must match per entry, point for point, in order:
   - **Target: exact after canonical 6dp pinning** — the same
     number law as canonical JSON (pin to 6 decimals, trailing
     zeros stripped). This is the expected outcome; the dump
     harness reports the worst point distance either way.
   - **Hard bound: every point within 0.5 rig units** of its
     counterpart (Euclidean distance). A point beyond 0.5 fails
     the gate outright; a point inside 0.5 but not exact after
     pinning also fails unless the batch report records it as a
     known, explained residue — exactness is the target, 0.5 is
     the tripwire, not a tolerance to aim at.

A preset whose head spec cannot be resolved, a missing entry on
one side only, or an entry-count mismatch is a gate failure, never
a skip.

## 3. SVG frame re-adoption gate (blocking; the faces batch's adoption run)

Faces change the bytes of every already-pinned frame. That is a
law change (SPEC-FACES), so the pinned SVGs change only through
the fixture-change path — PARITY-RENDER §9 via the adoption
protocol of PARITY-RENDER §2 — never by silent re-capture. The
same run also adopts the two NEW frames this batch adds. All five
frames go through the protocol together:

| Frame | Story | t | Status in this batch |
| --- | --- | --- | --- |
| `homecoming-t0.svg` | homecoming | 0 | re-adoption (faces appear) |
| `homecoming-t3.svg` | homecoming | 3 | re-adoption (faces appear) |
| `homecoming-t4.5.svg` | homecoming | 4.5 | NEW — first adoption |
| `homecoming-t7.svg` | homecoming | 7 | re-adoption (faces appear) |
| `wave-talk-t2.svg` | the-wave-talk | 2 | NEW — first adoption |

**Protocol (applied to all five frames, per frame):**

1. In the re-adoption CI run, both renderers generate all five
   frames fresh. The three old pinned files and their recorded
   hashes are NOT the oracle in this run — they describe pre-faces
   bytes and are superseded the moment this batch lands.
2. **Precondition: TS and Rust outputs must agree with each other
   byte-for-byte for a frame before that frame may be adopted.**
   A frame on which the backends diverge adopts nothing; adoption
   never papers over a TS/Rust divergence.
3. The coordinator READS each generated SVG in full and verifies
   it against SPEC-RENDER + SPEC-FACES element by element:
   - the canvas tag and the world-group transform string (both
     stories are static-camera: the identity transform verbatim);
   - background shapes and colours vs the assembled scene
     (homecoming: horizon defaults, back props `home`/`tree1`,
     front prop `lamp1` vs `props-golden.json` `placedProps`;
     the-wave-talk: first-meeting horizon background with sun,
     no props);
   - draw order: background → back props → cast → front props,
     and inside each member: render-list order with the face
     entries IMMEDIATELY after that member's head path;
   - **face entry counts per member per frame**, checked against
     the §1 count law using each member's compiled head spec
     (5 per member, 3 if that member's brow style is `none`) —
     the counts found are recorded in the batch report;
   - **caption presence per frame** (step 4's table);
   - number formatting under the canonical law, XML escaping,
     and the final newline.
4. **Caption expectations** (dialogue windows are half-open,
   `[start, start + duration)`):
   - homecoming t = 0, 3, 7: NO caption — the only line
     (`adult`, "Welcome home!", [3.5, 5.5)) is inactive at all
     three, as already pinned pre-faces.
   - homecoming t = 4.5: caption PRESENT — "Welcome home!" is
     active; the caption group sits outside the world group with
     the pinned rect and the text `adult: Welcome home!`. This
     is the first caption-bearing pinned frame (it closes the
     PARITY-RENDER §10 gap).
   - the-wave-talk t = 2: caption PRESENT — `adult` "Hello!"
     ([1.5, 4.0)) is active; text `adult: Hello!`. The other
     lines (kid "Hi!" [4.2, 5.7), adult "Let's play!" [5, 6))
     are not active at t = 2.
   - Pose facts the read-through also confirms: homecoming kid
     holds walk-end x 620 at t = 4.5 and t = 7, adult at rest
     x 500 throughout; wave-talk adult is in `wave-right` at
     t = 2 (key at 1.5, held to 4.5) and the kid is mid-walk
     (0.5 → 3.5, x 940 → 700).
5. Only after that verification does the coordinator copy the
   verified bytes into `tests/fixtures/render/` and refill each
   frame's `sha256` and `byteLength` in `render-golden.json`
   (the two new frames' fields are `null` until this moment; the
   three old frames' `reAdoption: 'faces-batch'` annotations are
   discharged in the same commit, and the fixture `status` is
   updated to record the re-adoption and its reason: faces).
6. From then on the five files are pinned like every other
   fixture: PARITY-RENDER §3's byte gate applies to all five
   (TS frame = Rust frame = pinned file, hashes equal), and any
   later byte change fails the gate.

Until step 5 completes, a `null` hash on a new frame — or a
mismatch against the three old frames' pre-faces hashes — is
expected ONLY inside the re-adoption run. In any later run both
are gate failures, not skips, and the faces surface is not green
until the pinned-verification run passes on all five frames.

## 4. Export gates under the new pins

PARITY-RENDER §4 (export_html embedded JSON) is unchanged — the
embedded story bytes do not depend on faces. PARITY-RENDER §5
(export_frames) compares its t = 0 and final (t = 7) frames
against the pinned homecoming files: those comparisons run
against the NEW pins, so the export gate is evaluated after §3's
re-adoption in the faces batch's CI sequence, never against the
superseded pre-faces pins.

## 5. Regression gate (blocking, runs on every PR)

All earlier gates re-run unchanged: PARITY-HEAD through
PARITY-RENDER, including the DSL, dialogue, camera, agent-test,
and props gates. Faces are additive to the render list: every
pre-existing part entry (names, points, fills, order) must remain
byte-identical — only the face entries after each head are new.
If a part outline, a compile, or any earlier canonical byte moves,
the failure belongs to that earlier batch's gate; the frames are
not re-adopted to match a moved model, and the face dump (§2) is
not re-derived from a drifted head model.

## 6. What a failure means

| Failure | Likely cause | Fix |
| --- | --- | --- |
| Face entry missing / extra in one backend's dump | That backend's painter skips or double-emits a feature (brow `none` handling is the first suspect) | Fix that backend's face emission to §1; never adjust the other side to match |
| Entry order differs (e.g. eyes before brows) | Order law implemented from memory, not §1 | Restore browLeft, browRight, eyeLeft, eyeRight, mouth |
| Fill mismatch | Face-colour field read from the wrong place, or default not `#1A1A1A` | Fix the fill source per §1; fills are exact strings |
| Points differ but within 0.5 | Anchor composition drift (centre-to-centre spacing, head placement offset) on one side | Fix the drifting side's anchor/placement composition; record any residue in the batch report |
| Points differ beyond 0.5 | Wrong sampler, wrong head-local → body transform, or a different head spec resolved | Fix the backend; the head golden fixtures arbitrate the geometry |
| TS ≠ Rust SVG in the re-adoption run | Renderer divergence | Adopt nothing for that frame; fix the divergence first (§3 step 2) |
| Caption missing at t = 4.5 / t = 2, or present at t = 0 / 3 / 7 | Active-window law broken, or the frame was rendered from the wrong story/time | Fix the renderer/sampling; the dialogue windows are pinned in the fixtures |
| Face entries not immediately after the head path | Painter emits faces as a separate pass or at list end | Emit in render-list order (§1); draw order is part of the bytes |
| Old-pin hash mismatch reported outside the re-adoption run | The re-adoption was not completed/committed, or a pinned file was edited | Complete §3 or restore the pinned file; investigate the edit |

## 7. Changing these fixtures

The frame list, laws, and story sources in `render-golden.json`
change only with a SPEC-RENDER / SPEC-FACES (or upstream spec)
change, with the change note stating which law moved. Pinned
`.svg` bytes change only by re-running the §3 protocol in full —
cross-backend agreement first, coordinator read-through second,
hashes/lengths refilled — and the commit must state that
re-adoption happened and why (this batch's reason: faces appear
in the render path). Re-capturing to turn a red gate green without
the read-through is forbidden; hash/length fields may never be
filled from an unverified render.

## 8. Not covered by this gate (later batches / review-only)

- **Players and the export template.** story-viewer, playground,
  agent-stories, and the export_html template replace their
  simplified default face with the real face model in this batch,
  but — as with every player surface in this programme — their
  drawing is review-only, not machine-gated. The machine gate is
  the model surface (§2 dump) and the SVG bytes (§3).
- **Face dumps beyond REST.** The dump gate pins REST only. Face
  placement under posed heads is covered only indirectly, through
  the §3 frames at their pinned times (wave, walk).
- **Face colour variants.** Only the head spec's face colour /
  `#1A1A1A` default path is pinned; per-feature colours are v1
  out of scope (SPEC-FACES fill law).
- **Caption XML escaping.** Neither new caption text
  ("Welcome home!", "Hello!") contains `&`, `<`, or `>`, so
  escaping remains spec-pinned but golden-unpinned.
- **A non-static camera frame.** Still unpinned (PARITY-RENDER
  §10); both §3 stories are static-camera.
