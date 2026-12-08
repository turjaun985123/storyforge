# Integration — Batch 30: TRANSITIONS

Status: **CI-GREEN — 29/29 jobs** (final green run `48051641760` on
commit `e8f9cef`, step-verified; close-out confirming run
`48052082934` on `9846eba`, 29/29 — the adopted frame byte-gated
in full mode). Spec: `SPEC-TRANSITIONS.md`. Gate:
`tests/PARITY-TRANSITIONS.md`; fixture:
`tests/fixtures/transitions-golden.json` (hand-derived).

## 1. What landed

Three smoothness features, all additive — stories without them
compile and sample byte-identically to Batch 29:

- **Face blends** (`face <expression-id> blend <dur>`): the key
  carries `faceBlend` seconds; sampling cross-fades from the
  previous resolved face (prior face key's face, else the
  character's own face) — every numeric field of the resolved
  FaceSpec lerps linearly with u = (t − t_key)/b, style ids are
  the source's while u < 0.5 and the target's from u = 0.5.
  Blending is sampling-only (story-level bookkeeping in
  `src/story/sample.ts` `activeFaceAt`/`blendFaces` + the Rust
  mirror); keyframes store the plain face + blend seconds.
- **Dance sugar** (`dance for <dur>`): writes ordinary,
  unmarked pose keys — dance-a at t, alternating every 1.0s
  while t + k < t + dur; tracked pose ends as the last written
  pose; ordinary merge/conflict law applies.
- **Camera cut** (`camera cut to <x> <y> zoom <z>`): the key
  carries `cut: true`; a segment whose END key is a cut holds
  the START key's resolved centre/zoom for the whole segment
  (a follow start key keeps tracking right up to the cut); the
  cut key's outgoing segment glides normally.

Surfaces: TS + Rust canonical compilers (TS R21–R23, Rust rule
26), CLI, both inline pages (compile + playback), the export
template + story-viewer (playback), `dump_dsl` emitting
`faceBlend` + `cut`, DSL.md (§3.2 dance, §3.10 cut, §3.11
blend), PLAYER-COVERAGE Batch-30 rows. Example:
`examples/v13/the-recital.story` (20 story_check checks),
joining the INLINE corpus as a pinned story.

## 2. The leading-cut ruling (the batch's one design decision)

A `camera cut` as a story's FIRST camera statement must not
reach backwards: under the plain Batch-14 before-first law the
cut's framing would have shown from t = 0 and the cut at t = 7
would have been invisible. **Parent ruling:** Agent 9's pinned
reading wins — when a cut is the first camera statement at
t > 0, every compiler first seeds the tracked static key
{t: 0, x: 540, y: 960, zoom: 1} (TS R23, Rust rule 26, both
inline pages; the CLI rides the TS compiler), so the compiled
track is [seed@0, cut@7, reset@10] for the-recital. Sampler law
unchanged. SPEC-TRANSITIONS §3 carries the amendment; the
fixture's `expectedStory` gained the seed key (its derivation
note records the supersession) and `openDerivationRisks[0]` is
discharged with the full record. The example author's assert
t=6.5 camera check, which had pinned the backwards-reaching
value, was corrected to {540, 960, 1} as an author derivation
error under the ruling (the batch's one sanctioned assert
change); the story file is untouched.

## 3. CI run history

| Run | Commit | Verdict |
|---|---|---|
| `48022145448` | `f80f938` (batch) | FAILURE 29/29 at TS typecheck — dance expansion `pose: string` vs `PoseRef` (TS2322) |
| `48022436009` | `80d405f` (fix 1) | FAILURE — INLINE job SUCCESS (five-compiler agreement on the-recital incl. the seed key, job-level verified); cargo jobs died on a Rust parse error in the dance loop (`t + i as f64 < end`) |
| `48022882150` | `5752027` (fix 2) | NOT RUN — all 29 jobs zero-step: turjaun985123 account Actions billing/spending-limit block (annotation verbatim in the earlier coordinator report). Batch paused here |
| `48022882150` (rerun after the repo went public) | `5752027` | FAILURE 28/29 — every job green except TRANSITIONS, which failed only at `story_check — the-recital` (2 of 20 checks); RENDER green incl. the pending frame's TS == Rust agreement check |
| `48051641760` | `e8f9cef` (fix 3) | **SUCCESS 29/29**, step-verified (jobs API: 29 jobs, 29 success) |

Fix rounds (each one consolidated push, nothing weakened):

1. `80d405f` — dance pose typed `as PoseRef` (house pattern).
2. `5752027` — Rust dance-loop cast parenthesised.
3. `e8f9cef` — **checker fix, not a model fix** (see §4).

## 4. The story_check face-source fix (fix round 3)

The rerun's two failing checks were the blend-midpoint face
checks (t=4.5 expected source styles + 0.125/0.125; t=5
expected 0.25/0.25). The canonical samplers were already
correct — the transitions comparator's sampling rows (full
FaceSpec objects, both backends) passed exactly. The divergent
surface was `scripts/story_check.mjs`: its `sampledFaceFull`
preferred `interpolate.sampleTrack`'s member state, whose face
is the STEP-law face (blending deliberately lives in
`story/sample`'s story-level bookkeeping, not in the segment
sampler), so the checker never saw a blend. Fix: the checker
now reads the sampled rig's placed-character head face FIRST —
that is `sampleStory`'s resolved active face (blend-resolved
inside a window; the active face otherwise; the character's
own face before any face key) — falling back to the member
state and the track-key step derivation as before. Outside a
blend window all sources agree, and every pre-Batch-30
story_check gate stayed green on the same run. No fixture row
and no assert moved; PARITY-TRANSITIONS §7's requirement that
the midpoint be asserted through the checker's numeric aspects
is what made this a checker fix rather than an assert edit
(the Batch-29 G4 checker-gap class).

## 5. Adoption — `the-recital-t5.svg` (21st pinned frame)

Adopted under PARITY-RENDER §2 from run `48022882150`'s RENDER
job: TS == Rust byte-identical, **28,353 bytes, sha256
`2f7ed83c0738d438cf359e1b09de938405835558692b9e6982906cf974a7f428`**,
copied to `tests/fixtures/render/the-recital-t5.svg` and pinned
in `render-golden.json`; byte-gated in full mode from the
close-out confirming run on. Coordinator read-verify against
the entry's pins:

- Canvas tag + **identity** world-group transform
  `translate(540 960) scale(1) translate(-540 -960)` — the t=7
  cut does not leak backwards.
- Background: sky `#BFE7FF` rect (0..1500), ground `#8ED081`
  rect (1500..1920), sun circle (880, 260) r 90 `#FFD93D`; no
  props, no weather, no fade overlay.
- Exactly **26 paths** (13 per member in render-list order:
  legs, torso, arms, hands, head, then browL/browR/eyeL/eyeR/
  mouth), **no caption** element (the kid's line window is
  [8, 10)), trailing newline present.
- Adult: head centre x 340 (scene x), wave-right arm raised;
  face entries show the **u = 0.5 blend** — eyes are 17-point
  happy-arc arcs (target style; the sad source's are dots),
  brows raised-style, mouth a downward grin arc of width
  25.2 (= 0.42 × R 60) at the halfway openness (the full
  FaceSpec midpoint itself is pinned exactly by the
  transitions sampling gate in both backends).
- Kid: head centre x 700, dot eyes + smile (default face),
  dance-b at t=5 — right arm thrown up beside the head, one
  leg lifted (outline max y 1484.3) and the supporting leg at
  the ground line; both members' standing outlines reach the
  1500 line (yOff 0 throughout).

## 6. Open items (recorded, non-blocking)

- Blends between faces whose placement fields differ are
  unobservable today (every expression pins the same
  placement) — placement lerp-vs-step unpinned (PARITY §12).
- A blend window overlapped by a later face key, a blend on
  the FIRST face key, and non-integer dance durations are
  law-stated but unfixtured.
- Camera cut onto a follow key / cut with a follow target
  remains excluded by the spec this batch.
- Carried language-gap backlog unchanged (weather
  intensity/wind, crossfade, dance/repeat beyond the sugar,
  `facing` check kind, give-proximity law, chair sittable,
  held-prop orientation, two-hand holds, custom props).
