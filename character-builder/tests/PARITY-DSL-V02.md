# DSL v0.2 Parity — How the v0.2 Features Are Checked in CI

Scope: the `.story` language extensions of **SPEC-DSL-V02.md** (Batch 12) —
pose `in` transition sugar, `hold` sugar, and walk auto-facing — layered on
the v0.1 language (SPEC-DSL.md, Batch 10). Three minimal scripts, one per
feature, must compile in **both** backends to exactly the tracks pinned in
`tests/fixtures/dsl-v02-golden.json`; three broken scripts must produce the
pinned diagnostics in both backends; and every v0.1 script must compile to
**byte-identical** output under v0.2. The v0.2 compilers are the v0.1
compilers extended — if a feature compiles differently in preview (TS) and
final render (Rust), or if v0.2 quietly changes what a v0.1 script means,
the agent-facing language forks and every downstream gate is undermined.

Status of this document: **UNVERIFIED — CI pending** (written with the
batch; no local builds/tests were run). The expected tracks in the fixture
were computed **by hand** from the compilation law — never captured from a
compiler run.

## 1. The law being enforced

1. **Additive only.** v0.2 adds syntax; it does not change the meaning of
   any v0.1 script. The one feature that touches existing behaviour is
   walk auto-facing (§5.3): it changes compilation *only* for a walk whose
   direction opposes the member's tracked facing and which carries no
   explicit `facing` suffix — the moonwalk trap. For every regression
   script (§5) even that change must not fire.
2. **One script, one story, both backends.** Each feature script in the
   fixture compiles — TS and Rust independently — to a StorySpec that
   deep-equals the fixture's `expectedStory` (with `sceneId` expanded to
   the example scene via each backend's scene registry, per the fixture's
   `sceneLaw`), and whose canonical JSON is byte-identical across
   backends (§3.3).
3. **The hand computation is the oracle.** The fixture's derivations cite
   the rule behind every key (SPEC-DSL-V02 §1/§2/§3, compiler rules
   R1–R7, the walk formula). A compiler that disagrees with a derivation
   is wrong until a spec change says otherwise; expected tracks are never
   edited to match a compiler's current output (no re-goldening, §8).
4. **Errors are data, not crashes.** The three error cases (§4) yield no
   StorySpec and the pinned diagnostics under the fixture's
   `errorMatchLaw` — collect-all, line-accurate, in both backends.
5. **Compiled stories must pass `validateStory`** (compiler law R7, as in
   v0.1): validation errors become diagnostics and block the story;
   warnings pass through and do not block.

## 2. Fixture format (`dsl-v02-golden.json`)

- `featureScripts[]` — each `{id, feature, script, derivation[],
  expectedStory, expectedTracksSummary}`. `script` is the exact script
  text. `expectedStory` is `{name, duration, sceneId, tracks}` — the
  scene is referenced by id, not copied (fixture `sceneLaw`).
  `derivation[]` is the hand computation, step by step, that produced
  `expectedStory.tracks`; it is part of the fixture's authority — a
  reviewer can re-derive every key without reading compiler code.
- `errorCases[]` — each `{id, name, script, expectStory: null,
  expectDiagnostics: [{line, contains[]}], note}`, in the v0.1 fixture's
  format, matched under `errorMatchLaw`.
- `regressionReferences[]` — pointers, not copies (§5). This fixture
  deliberately contains no byte copies of the v0.1 expected outputs: the
  regression gate reuses the original fixtures and bundles, so there is
  exactly one source of truth per expected value.
- `canonicalJsonLaw` — applies by reference from `dsl-golden.json`,
  including the 6-decimal pinning that makes `walkPose`'s sin(π) residue
  canonicalize to exactly 0 (load-bearing for the auto-facing script's
  phase-0.5 key).

## 3. Feature gate (blocking, runs on every PR)

### 3.1 `pose-in` — transition sugar

Script: `at 1: adult pose rest in 1 smooth` (the adult's scene pose is
`wave-right`, scene x 340). Pinned adult track, exactly 2 keys:

| Key | Fields | Why |
|---|---|---|
| t=0 | `pose:'wave-right', x:340, ease:'smooth'` | Transition start = 1 − 1 = 0; carries the pose BEFORE the statement (the tracked/scene pose) with the statement's `smooth` on it (SPEC-DSL-V02 §1). x=340 by R2 first-key x completion (scene x, authored by no statement). |
| t=1 | `pose:'rest'` | The arrival key: no ease, no x, no facing (SPEC-DSL-V02 §1; R2 completes only the first created key). |

No kid track; no R5 hold key (earliest key is already at t=0). A compiler
that puts the *arrival* pose on the start key, puts `smooth` on the
arrival key, or x-completes the arrival key fails this section by plain
deep-equal.

### 3.2 `hold` — hold sugar

Script: `at 0: kid place 940 facing left` then `at 1: kid hold 2`.
Pinned kid track, exactly 2 keys:

| Key | Fields | Why |
|---|---|---|
| t=0 | `pose:'rest', x:940, facing:'left'` | The place key (R3: place carries the member's scene pose id). |
| t=3 | `pose:'rest'` | The hold key at t + dur = 1 + 2. Per the SPEC-DSL-V02 §2 PIN it writes **pose only** — no `x`, no `facing` (they carry forward at sampling time). |

A compiler whose hold key repeats the full tracked state (x/facing
included) produces a *different key object* and fails deep-equal even
though sampling would coincide — the authored key set is the contract,
exactly as with walk facing (INTEGRATION-STORY ruling 3).

### 3.3 `walk-auto-facing` — walk auto-facing (P7)

Script: `at 0: kid walk to 900 over 2 cycles 1` — the kid's scene facing
is `left`, its scene x is 700, and **no facing is authored anywhere**.
Pinned kid track, exactly 5 keys: t = 0, 0.5, 1, 1.5, 2 with
x = 700, 750, 800, 850, 900, **every key carrying `facing:'right'` and
`ease:'linear'`**, poses = walkPose(0, 0.25, 0.5, 0.75, 1) per the
canonical formula (fixture derivation, steps 4–8). No hold key (first
key at t=0), no adult track.

This is the sharpest section of the gate: it is the one place v0.2
*deliberately* compiles a v0.1-expressible script differently (v0.1
emits the same 5 keys with **no** facing — compiler R4 — and the kid
moonwalks). The gate pins the new behaviour here and simultaneously
pins the old behaviour everywhere in §5.

### 3.4 Per-backend deep-equal + canonical bytes (blocking)

For each feature script, independently per backend (TS `src/dsl/`,
Rust `src/wgpu/dsl.rs`):

- compilation succeeds with no error diagnostics;
- the StorySpec deep-equals `expectedStory` (scene expanded per
  `sceneLaw`; numbers exact — all values are authored literals or the
  walk expansion already pinned to 6 decimals; no tolerance);
- the canonical JSON of both backends' outputs and of `expectedStory`
  is byte-identical (the §3.3-of-PARITY-DSL comparison, same law);
- each compiled story passes `validateStory` with zero errors.

### 3.5 Determinism

Compiling each feature script twice per backend yields identical
canonical bytes (the v0.1 determinism law, inherited).

## 4. Error-case gate (blocking, runs on every PR)

For each case in the fixture's `errorCases`, compile with **each**
backend and assert under `errorMatchLaw`: no StorySpec; every pinned
diagnostic matched at the same 1-based line with every substring;
ascending line order; exact diagnostic set (no case below tolerates
extras).

| Case | Line | What it pins |
|---|---|---|
| `in-collision-with-walk-key` | 5 | Arrival t=2.5, `in 1` → transition start 1.5, which is exactly a generated key of the walk at line 4 (keys at 0.5, 1, 1.5, 2, 2.5). v0.2 does not rewrite generated keys: diagnostic naming the collision (`collides`, `generated`, `1.5`) on the pose statement's line. |
| `hold-with-no-prior-state` | 4 | `hold` as the kid's first statement. Pins the reading of SPEC-DSL-V02 §2: the state a hold repeats is established by prior **authored** statements; scene-seeded defaults are not an authored state, so there is `nothing to hold`. |
| `in-negative-start` | 4 | Arrival t=0.5, `in 1` → start −0.5 < 0 (SPEC-DSL-V02 §1 error). Diagnostic names the start (`-0.5`, `before`) on the statement's line. |

Cross-backend diagnostic identity is asserted at (line, substrings)
level, as in v0.1 §4: wording may differ only outside pinned substrings.

## 5. Regression gate (blocking, runs on every PR)

v0.2 must not move a single byte of any v0.1 compilation. The gate
reuses the original oracles — this fixture holds references, not copies
(fixture `regressionReferences`).

### 5.1 the-wave

PARITY-DSL §3 re-run unchanged against the v0.2 compilers: TS compile,
Rust compile, CLI compile of `examples/the-wave.story` each canonicalize
to the bytes of `dsl-golden.json`'s `expectedStory`. (Why auto-facing
cannot fire: the kid is placed facing `left` and walks 940 → 700 —
leftward — so the travel direction equals the tracked facing and the
generated keys are unchanged.)

### 5.2 The four agent-test stories

PARITY-AGENT-TEST §§4–5 re-run unchanged: `morning-shift`,
`the-approach`, `hide-and-seek`, `the-farewell` each compile in both
backends to canonical bytes identical to their pre-v0.2 bytes (the
agent-test bundle is the oracle — cross-backend agreement plus the
frozen pre-v0.2 canonical strings recorded by the bundle comparator),
and every declared assertion still passes via the story checker.

### 5.3 The stop rule

If any §5.1/§5.2 output changes under v0.2, the batch **stops**: the
change is reported, the story is **not** edited, and no fixture is
re-pinned. Auto-facing is the only feature that could plausibly fire
(a regression story whose walk opposes its tracked facing without an
authored facing); SPEC-DSL-V02 §3 makes the regression law outrank the
feature, and this gate is where that is decided — by bytes, not by
inspection.

### 5.4 All prior jobs stay green

All 11 prior CI jobs (HEAD through AGENT-TEST) pass unchanged; the
v0.2 gate is additive CI, as the batch's other gates were.

## 6. The showcase story is assertion-gated, not golden-gated

The v0.2 showcase story **`the-rescue`** (`examples/v02/`, exercising
`in`, `hold`, and an auto-facing walk together in a real scene) is
deliberately **not** pinned in `dsl-v02-golden.json` and is not gated
by deep-equal against any golden. It is gated by its **story_check
assertion file** (`scripts/story_check.mjs`): the assertions declare
the beats that must land (positions, poses, ground contact at named
times), and the checker samples the compiled story and verifies them.

Rationale: a golden freezes a story's entire compiled output; the
showcase exists to prove the new verbs compose in an authored story,
and its assertions are the honest, minimal claim. The golden-pinned
surface of this batch is exactly the three minimal feature scripts
(§3), where every key is hand-derivable. If the showcase later needs
byte-level protection, it graduates to a golden through its own change
(§8) — it does not acquire one by being copied from compiler output.

## 7. What a failure means (read the section that failed first)

| Symptom | Likely cause | Where to look |
|---|---|---|
| §3.1: start key carries `pose:'rest'` (the arrival pose) | `in` implemented as a plain pose key at t with an ease, transition never materialized | SPEC-DSL-V02 §1: the start key carries the pose BEFORE the statement |
| §3.1: `smooth` on the t=1 key, or on neither | Ease attached to the arrival key instead of the start key the statement creates | SPEC-DSL-V02 §1 (`in` owns the segment it creates); cf. PARITY-DSL §2.2 |
| §3.1: t=1 key carries `x:340` | x completion applied to every key, not just the first created | Compiler R2 |
| §3.1: an extra `{t:0}` hold key, or two keys at t=0 | R5 hold insertion ran even though the transition start already sits at t=0, or the start key wasn't recognised as the t=0 key | Compiler R5; §3.1 table |
| §3.2: hold key carries `x`/`facing` | Hold implemented as full-state repeat, ignoring the PIN | SPEC-DSL-V02 §2 PIN: hold writes pose ONLY |
| §3.2: hold key at t=1 instead of t=3 | Hold written at the statement's own t (a marker) instead of t + dur | SPEC-DSL-V02 §2 |
| §3.3: walk keys carry no facing, or `facing:'left'` | Auto-facing not implemented, or the scene facing leaked into the generator instead of the travel direction | SPEC-DSL-V02 §3: facing is set from travel direction BEFORE generation |
| §3.3: facing on the first walk key only | Generator reverted to first-key-only facing | INTEGRATION-STORY ruling 3 (facing on EVERY generated key) |
| §3.3: phase-0.5 key differs by ~1e-16 | Canonical 6-decimal pinning skipped on one side | Fixture `canonicalJsonLaw` (by reference); PARITY-STORY §4 pins |
| §3.4 passes deep-equal, canonical bytes differ | Float formatting (`900.0`), key order, or a stray field in one backend | `canonicalJsonLaw`; PARITY-DSL §3.3 |
| §4 `in-collision…`: compiles clean, or errors on the walk line | Collision check missing, or attributed to the generated key's statement instead of the `in` statement | SPEC-DSL-V02 §1 (diagnostic naming the collision, on the pose statement) |
| §4 `hold-with-no-prior-state`: compiles clean | Scene-seeded state treated as holdable authored state | Fixture case note (the pinned reading of §2) |
| §4 `in-negative-start`: compiles clean, or the story is clamped to start at 0 | Negative start silently clamped instead of diagnosed | SPEC-DSL-V02 §1 (`t - dur < 0` is an error) |
| §5.1/§5.2: a v0.1 story's bytes moved | A v0.2 feature fired on a v0.1 script (auto-facing on an unauthored-facing walk is the prime suspect) | §5.3 stop rule — report, do not edit the story or re-pin |
| §6: showcase assertions fail but §3 passes | The verbs compose wrongly in an authored context (e.g. tracked-pose bookkeeping across statements) even though isolated features are right | The showcase's assertion file; compiler tracked-state rules |

## 8. Changing the fixtures

- The three feature scripts, their expected tracks, and their
  derivations change **together**, in one commit, and only when
  SPEC-DSL-V02 changes. Never edit an expected track to match a
  compiler's current output — that is re-goldening; the fixture's
  authority is the hand derivation from the spec.
- New error cases are appended, never edited in place (a pinned
  line/substring expectation is a regression test forever). A
  deliberate diagnostic rewording updates `contains` in the same
  commit and says so in the commit message.
- Regression references are never replaced by copies: if the-wave or
  an agent-test story legitimately changes, that change goes through
  its own batch's gate first (PARITY-DSL §8 / PARITY-AGENT-TEST §8),
  and this gate's references simply follow.
- If a derivation and a compiler disagree and the *spec* is genuinely
  ambiguous, the fix order is: amend SPEC-DSL-V02 to pin the reading,
  amend the derivation, then fix the compiler — in that order, in the
  open, in one commit series.

## 9. Not covered by this gate (later batches)

- **`in` / `hold` against inline (non-id) poses and inline scenes** —
  the hold PIN covers inline tracked poses in prose, but no fixture
  script exercises one (v0.1 scenes/poses are id-referenced in every
  shipped script); first candidate for a new feature script.
- **`in` merging into an existing authored key at t − dur** — the
  merge/ease-overwrite half of SPEC-DSL-V02 §1 (the collision case
  covers only the generated-key half). First candidate for a fourth
  feature script.
- **Auto-facing with `toX == fromX`** (facing unchanged) and the
  explicit `facing` suffix on `walk` overriding travel direction —
  specified, unfixtured.
- **Relative timing / placement (P5), props & hiding (P6), scene
  defaults (P8)** — proposed in AGENT-TEST-REPORT, not in v0.2's
  grammar; unknown verbs remain diagnostics.
- **Guide-data accuracy (P3/P4 tables in DSL.md)** — documentation,
  reviewed by hand; no numeric gate in this batch.
- **Performance, fuzzing** — as in v0.1, unmeasured and ungated.
