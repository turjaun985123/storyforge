# Batch 18 — EXPRESSIONS: Integration Report

**Status: CI-GREEN, batch closed 2026-12-08.** Faces are no longer
static: a story can change a member's expression mid-timeline via
step-tracked `Keyframe.face` state, nine named expressions, and the
DSL `face` verb (named + granular forms), identically in both
backends.

## CI verdict trail (repo `turjaun985123/storyforge`, 18 jobs)

| Run | Commit | Verdict |
| --- | --- | --- |
| `47983738255` | `4e4e5f7` | FAILURE — all jobs red at cargo check (one E0277 in the new dump_story_face bin; every job cargo-checks all bins) |
| `47983965081` | `4088e98` | FAILURE — EXPRESSIONS job only; the other 17 jobs SUCCESS |
| `47984209333` | `4524bcf` | **SUCCESS — 18/18** (adoption run; every job step-verified) |
| `47984496741` | `678630b` | **SUCCESS — 18/18** (pinned verification; render byte gate over all 6 frames) |

## What the gate proves (expressions-parity job)

- **Registry (§2):** all nine expressions gated through compiled
  face keys (a probe script stepping one member through every
  expression) — TS and Rust compiled faces deep-equal the fixture
  table, every field.
- **Compile (§3):** the-news compiles byte-identically in TS, Rust
  and the CLI to the fixture's expectedStory (face keys exact:
  adult `{t:4.5, x:340, face:happy}`; kid `{t:2, x:700,
  face:surprised}`, `{t:4, pose:wave-right, face:happy}` merged);
  the-granular likewise (style-only cumulative merge; named
  `face neutral` resets the tracked face wholesale).
- **Sampling (§4):** sampled faces at t = 0/1.9/2/3.9/4/7 match the
  fixture table in both samplers — style ids and full FaceSpecs,
  including the step boundaries (kid surprised exactly at 2; adult
  still neutral at 4, happy at 7).
- **Geometry (§5):** story face dumps at t=3 (stage space): names,
  fills and the point-count signature match (kid surprised
  [9, 9, 48, 48, 24], adult neutral [2, 2, 24, 24, 17]);
  **207 points compared, worst distance 0.000000** — exact.
- **story_check (§6):** the-news passes all 13 assertions (7 face
  checks); the fixture's storyCheckFace pin equals the shipped
  assert file's face checks exactly.
- **Errors (§8):** all four cases (unknown expression, unknown
  style, empty statement, same-aspect conflict) produce no story
  and exactly the pinned diagnostics in both backends — with the
  coordinator's completion pin: exact message equality, plus TS
  codes `dsl.unknownExpression` / `dsl.unknownFaceStyle` /
  `dsl.parse` / `dsl.keyConflict`. No `PENDING-COORDINATOR`
  markers remain.

## Coordinator fix rounds

1. **Registry alignment (pre-push):** Rust `expressions.rs` had
   been authored before the TS registry landed; six scalar fields
   differed. Aligned to canonical TS: joyful raise 0.8, surprised
   mouth openness 0.8, angry raise −0.5, worried raise 0.3,
   sleepy raise −0.3, thinking gaze (0.6, −0.4). Every other field
   of all nine combos verified identical.
2. **Wiring (pre-push):** `pub mod expressions;` in rust/lib.rs;
   `face: None` in dump_story.rs's key literal; grammar.ts face
   pattern extended to the three Batch 18 forms; new bins
   registered in Cargo.toml.
3. **dump_dsl.rs dropped `Keyframe.face`** (pre-push catch): its
   hand-rolled key writer had no face field, so every Rust compile
   would have lost its face keys. `face_json` added.
4. **Error-wording alignment (pre-push):** the Rust parser's
   bare-`face` message inserted "for member '<id>'"; the TS
   parser's does not. Aligned at the source (`parse_face`) so the
   §8 exact pin holds for both backends.
5. **Fix round 1** (run `47983738255`): `String == &String`
   (E0277) in dump_story_face's member lookup — one deref.
6. **Fix round 2** (run `47983965081`): fixture derivation
   correction, no code touched — see below.

## The fixture correction (fix round 2)

The geometry gate failed on exactly four lines: the kid's
surprised-o eyes carried **48 points in both backends**, against
the fixture's hand-derived 24. Reading the sampler source settled
it: `surprisedOEye` emits TWO circle primitives (the outline "O"
plus its centred pupil), each converting to a 24-point loop under
the SPEC-FACES conversion law — 48 is correct, and the two
backends' points agreed exactly. The fixture's derivation had
assumed one circle. The counts and derivation text were corrected
to the source with the reason recorded in the fixture
(`geometry.members.kid.derivation`) and in PARITY-EXPRESSIONS §5;
no model or compiler byte moved. This is the derivation-error
case, not a re-golden: the gate's point comparison (the part that
can actually detect a backend defect) passed exactly throughout.

## Adoption — the-news-t3.svg (PARITY-EXPRESSIONS §7)

Run `47984209333` generated the frame fresh: TS and Rust agreed
byte-for-byte (30164 bytes) — the precondition. The coordinator
then read the SVG in full and verified: the identity world-group
transform (no camera); the first-meeting background (sky #BFE7FF /
ground #8ED081, horizon 1500, sun 880,260 r 90 #FFD93D); draw
order background → adult → kid → caption; face entries immediately
after each head path, 5 per member — the kid's matching the
surprised signature [9, 9, 48, 48, 24], inside the head bounds and
correctly mirrored for its left facing (browLeft on screen-right,
the Batch 17 placement-recovery law), the adult's the neutral
signature [2, 2, 24, 24, 17]; the kid at rest, x 700 (its happy +
wave-right key is at t=4); the adult in wave-right at x 340;
caption PRESENT outside the world group reading
`adult: We won a prize!` (the line spans [2, 4)); canonical number
formatting and the final newline. Only then were the bytes pinned
to `tests/fixtures/render/the-news-t3.svg` with sha256
`9201b9f4…` / 30164 bytes filled in render-golden.json, whose
`theNewsScript` block also gained the story's verbatim text. The
pinned-verification run `47984496741` passed the byte gate over
all 6 frames.

## Pending-coordinator items — all resolved

Error wording pinned (§8 above); R2 x-completion on face-created
first keys CONFIRMED against the landed compilers (both carry the
rule in their face-key insertion); granular style-only semantics
CONFIRMED by the byte-identical the-granular compile; the Rust
dump mirrors (dump_story_face, dump_expressions) and comparator
wired; the SVG frame adopted. The fixture's `pendingCoordinator`
list records each resolution. Fix 4 of the brief (older DSL error
fixtures with a `face <word>` case) was checked by sweep: none
exists — the behaviour change (old parse error → unknownExpression)
touches no pinned case.

## Open items (non-blocking)

- Six expressions (`joyful`, `sad`, `angry`, `worried`, `sleepy`,
  `thinking`) are registry-pinned only; no compiled story
  exercises them yet (PARITY-EXPRESSIONS §12).
- No fixture samples an expression on a non-round head; the
  registry's base-placement law means an expression face carries
  base placement values on `long`/`pear` heads — stated law,
  visually unreviewed.
- Granular-form geometry is compile-gated only; no dump pins a
  granular face's outlines.
- Players and the export template consume the sampled face
  (Batch 18 wiring) but remain review-only surfaces, as in every
  prior batch.
- Carried forward: non-static-camera SVG golden frame unpinned;
  caption XML escaping unpinned; `</script>` template limit.
