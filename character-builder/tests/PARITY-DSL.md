# DSL Parity — How TS vs Rust Compiler Sameness Is Checked in CI

Scope: the `.story` text language (SPEC-DSL.md, Shared Contract v0.1, Batch 10).
One canonical script, `examples/the-wave.story`, must compile — in **both**
backends — to exactly the story already pinned by the STORY batch
(`story-golden.json`), and a set of broken scripts must produce the **same
diagnostics** in both backends. This gate is what lets an agent write scripts
instead of JSON: if the two compilers ever disagree, the agent's script means
different things in preview (Three.js/TS) and final render (wgpu/Rust), and
every downstream parity gate (SCENE, STORY) is silently undermined.

Status of this document: **UNVERIFIED — CI pending** (written with the batch;
no local builds/tests were run).

## 1. The law being enforced

1. **One script, one story.** Compiling `dsl-golden.json`'s `script.text` with
   the TS compiler and with the Rust compiler each yields a StorySpec that
   deep-equals `dsl-golden.json`'s `expectedStory`, and whose **canonical JSON**
   (fixture `canonicalJsonLaw`: sorted keys, no whitespace, integral numbers
   without a decimal point, shortest round-trip decimals otherwise) is
   **byte-identical** across the two backends and to the canonical form of
   `expectedStory`.
2. **The target is not new.** `expectedStory` is the story from
   `story-golden.json` (copied; see the fixture's `normalization` for the two
   annotation strippings). The DSL is a second front door to the *same* story —
   a compiler that produces a story the STORY gate would not recognise has
   failed even if both backends agree with each other.
3. **Errors are data, not crashes.** A broken script yields **no StorySpec**
   and a list of diagnostics `{line, message}`. Compilation collects **all**
   errors (never fail-fast, never a stack trace, never a panic across the
   boundary). Both backends must report the pinned diagnostics of
   `dsl-golden.json`'s `errorCases` under the fixture's `errorMatchLaw`.
4. **Compilation is deterministic and side-effect free.** Same input text →
   same output bytes, every run, regardless of statement order (statements may
   be authored out of time order; keys are sorted by the compiler), locale, or
   hash-map iteration order. Any nondeterminism is a parity failure even when
   a single run happens to match.
5. **The compiled story must pass `validateStory`.** Validation errors become
   diagnostics (with the statement line when known), per SPEC-DSL. A compiler
   that emits a story its own validator rejects has failed this gate.

## 2. Fixture format (`dsl-golden.json`)

- `script.text` — the canonical script, byte-for-byte (also checked into
  `examples/the-wave.story`; §3.4 pins that the two agree). Statements are
  verbatim SPEC-DSL's canonical example.
- `expectedStory` — the StorySpec the script compiles to. Adult track: 4 keys
  with `ease:'smooth'` on t=0 and t=4.5. Kid track: 11 keys — the `place` key
  at t=0 (pose `rest`, x 940, facing `left`), the 9 `generateWalkKeys` keys
  (facing on **every** key, per INTEGRATION-STORY ruling 3), and the t=6 rest
  key.
- `errorCases[]` — each `{id, name, script, expectStory: null,
  expectDiagnostics: [{line, contains[]}], note}`. `contains` lists
  case-sensitive substrings the diagnostic message at that line must contain.
- `canonicalJsonLaw` — the exact byte form used by the §3.3 comparison.
- `errorMatchLaw` — the exact matching rule used by §4.

### 2.1 Normalization (the only permitted differences from story-golden)

`expectedStory` differs from `story-golden.json`'s `story` in exactly two
ways, both documented in the fixture: `_`-prefixed annotation keys are
stripped (they are fixture commentary, not model data), and
`scene.resolvedCast` is omitted (it is a STORY-fixture derivation for the
sampler gate, not part of the authored StorySpec the compiler emits). Any
other difference — a field, a float, a key order inside a track — is a
failure, not a normalization.

### 2.2 The ease lands on the key the statement creates

SPEC-DSL's compilation law and INTEGRATION-STORY ruling 1 together pin the
subtlest point in the canonical script: `at 0: adult pose rest smooth` and
`at 4.5: adult pose wave-right smooth` produce keys whose **own** `ease` is
`smooth`, because ease belongs to the key the segment *starts* at and those
statements' segments (0→1.5 rise, 4.5→6 settle) start at the keys they
create. A compiler that writes the ease onto the *next* key (t=1.5 / t=6)
compiles the canonical script to a story whose sampling differs from
story-golden at every non-midpoint sample — §3 catches it as a plain
deep-equal failure on the adult track.

## 3. Compile gate (blocking, runs on every PR)

### 3.1 TS compile == fixture (deep-equal)

Compile `script.text` with the TS compiler (`src/dsl/`). Assert: success, no
**error** diagnostics, and the result deep-equals `expectedStory` (numbers
compared exactly — compilation is integer/rational arithmetic on authored
literals plus the walk expansion already pinned to 6 decimals by the STORY
batch; no tolerance is granted or needed). Warning-severity diagnostics may
pass through (compiler law R7: `validateStory` warnings — e.g. the scene
validator's crude stage-overflow estimate for the adult at x 340 — are
reported, not blocking, and do not alter the compiled story); §3.1's
original "no diagnostics" phrasing is read as "no error diagnostics", as
clarified in the DSL CI round (INTEGRATION-DSL.md).

### 3.2 Rust compile == fixture (deep-equal)

Compile the same text with the Rust compiler (`src/wgpu/dsl.rs`). Same
assertions, same expected value.

### 3.3 Canonical-JSON byte equality (blocking)

Canonicalize (per `canonicalJsonLaw`) all three values — TS output, Rust
output, `expectedStory` — and assert the byte strings are **identical**.
This is strictly stronger than §3.1/§3.2: it also pins key ordering, number
formatting (940, not 940.0; 0.875, not 0.87500000000000002), and the absence
of stray fields either backend might add (a `_role`-style annotation leaking
into compiler output fails here). Native serializer output is *not* compared
directly — `JSON.stringify` and serde differ on `940.0` vs `940` by design;
the canonicalizer is the contract.

### 3.4 Script file identity

`examples/the-wave.story` (the file agents and the playground load) must be
byte-identical to `script.text` in the fixture. If they drift, §3.1–3.3 pass
against the fixture while the shipped example compiles to something else —
this check closes that hole.

### 3.5 Compiled story passes the STORY gate's front door

The compiled story (either backend's) is fed to `validateStory`: zero
error-severity issues. (Sampling parity of the story itself is already
proven by PARITY-STORY; the DSL gate does not re-sample.)

## 4. Error-case gate (blocking, runs on every PR)

For each case in `errorCases`, compile `script` with **each** backend and
assert, independently per backend, under `errorMatchLaw`:

- compilation returns **no StorySpec** (not a partial one, not a
  best-effort one);
- every pinned diagnostic is matched by an actual diagnostic with the same
  **1-based line number** whose message contains **every** substring in
  `contains`;
- diagnostics are in ascending line order;
- the diagnostic set is exactly the pinned set, except where a case `note`
  explicitly tolerates extras (`statement-before-header`).

The pinned cases:

| Case | Line(s) | What it pins |
|---|---|---|
| `unknown-pose` | 4 | Pose ids resolve against the pose library; the message names the bad id (`backflip`). |
| `unknown-member` | 3 | Member ids resolve against the scene's cast; the message names `ghost`. |
| `unknown-scene` | 2 | v0.1 scenes are example scenes only; the message names `mars-base`. |
| `duplicate-t-conflict` | 4 | Equal-t keys merge only on disjoint fields; two poses at t=2 conflict, reported on the second statement's line. |
| `walk-cycles-zero` | 3 | `cycles` must be a positive integer; rejected at compile time, not by emitting a degenerate walk. |
| `statement-before-header` | 1 | The `story` header is the first statement; an action before it is a diagnostic, not an implicit story. |
| `collect-all-errors` | 3, 4, 5 | Three independent errors on three lines are **all** reported — the collect-all law. A fail-fast compiler fails here. |

Cross-backend diagnostic *identity* is asserted at the level of
(line, substrings): message wording may differ between backends only outside
the pinned substrings. If a future change wants fuller message parity, it
tightens `contains`, it does not weaken the line requirement.

## 5. CLI script gate (blocking, runs on every PR)

The batch ships a compile CLI (`scripts/compile_story.mjs`) so agents and
shell pipelines can compile without embedding the library. The gate runs it
as a black box:

1. **Happy path:** `compile_story.mjs examples/the-wave.story` exits 0 and
   its stdout, canonicalized, byte-equals the canonical form of
   `expectedStory` (§3.3's bytes — the same bytes, via a third route).
2. **Error path:** the CLI is run on the `collect-all-errors` script (written
   to a temp file by the harness): exit code is non-zero, stdout carries **no**
   StorySpec JSON, and stderr carries the three pinned diagnostics with their
   line numbers (line + substring match as in §4).
3. **No partial output:** on any error case, the CLI must not write a story
   file/stdout payload "for the parts that worked". Partial output is how
   broken scripts leak into renders.

## 6. Determinism gate (blocking, runs on every PR)

- Compile the canonical script **twice** in each backend: byte-identical
  canonical output across runs.
- Compile a **statement-shuffled** variant of the canonical script (the
  `at …` lines in a different file order, header and scene lines first):
  canonical output must equal §3.3's bytes. (Key sorting and file-order
  tracking of x/facing for walk defaults are both exercised by the canonical
  script's layout; the shuffle proves the compiler is not accidentally
  order-dependent beyond the SPEC-DSL law. The shuffle used by CI is fixed
  and checked in with the comparator, not generated randomly.)

## 7. What a failure means (read the section that failed first)

| Symptom | Likely cause | Where to look |
|---|---|---|
| §3.1/§3.2 deep-equal fails only on the adult track's `ease` fields | Ease written to the segment's *end* key instead of its start key | §2.2; SPEC-DSL compilation law; INTEGRATION-STORY ruling 1 |
| Deep-equal fails only on the kid hold key (missing `pose`, wrong `x`) | `place` compiled as a bare x/facing key, or hold key seeded from scene x (700) instead of the placed x (940) | SPEC-DSL pin: place keys carry the member's scene pose id |
| Deep-equal fails on kid walk keys' `facing` (present on first key only) | Walk expansion reverted to first-key-only facing | INTEGRATION-STORY ruling 3; PARITY-STORY §4 |
| §3.1 and §3.2 pass, §3.3 fails | Backends agree semantically but canonical form differs: float formatting (`940.0`), key order, or a leaked annotation field | `canonicalJsonLaw`; the backend that emits the non-canonical field |
| §3 passes, §3.4 fails | `examples/the-wave.story` edited without updating the fixture (or vice versa) | §8 — change both in the same commit |
| §4: a case yields a StorySpec | Error swallowed / statement skipped silently (unknown pose/member treated as no-op) | Compiler must return no story when any diagnostic exists |
| §4: only the first pinned diagnostic matched in `collect-all-errors` | Fail-fast error handling | SPEC-DSL: collect ALL errors |
| §4: diagnostic on the wrong line | Line counting off by one (blank/comment lines skipped in the count), or error attributed to the previous statement | Lines are 1-based physical lines of the script, blanks and comments included |
| §4 `duplicate-t-conflict`: error on line 3, or keys merged into one pose | Merge rule applied without the disjoint-fields test | SPEC-DSL compilation law (merge only disjoint fields) |
| §5: CLI exits 0 on an error case, or prints a partial story | CLI ignores the compiler's diagnostics or serializes a partial result | §5.3; the CLI is a thin wrapper — diagnostics are its contract |
| §6: shuffle changes the output | Per-member state (tracked x/facing, key sorting) depends on file order beyond the law | SPEC-DSL: tracked values follow file order *only* as the law states; keys are time-sorted |

## 8. Changing the fixtures

- The canonical script, `expectedStory`, and `examples/the-wave.story` change
  **together**, in one commit, and only when SPEC-DSL or the story model
  changes. Never edit `expectedStory` to match a compiler's current output —
  that is re-goldening; the fixture's authority comes from `story-golden.json`
  (see `expectedStorySource`). If a compiler disagrees with the fixture, the
  compiler is wrong until a spec change says otherwise.
- New error cases are appended, never edited in place: a pinned
  line/substring expectation that a compiler was fixed against is a
  regression test forever. If a diagnostic message is deliberately reworded,
  update `contains` in the same commit and say so in the commit message.
- Any change to the canonical script requires re-checking that the compiled
  story still equals the STORY batch's story; if the story itself is meant to
  change, that is a STORY batch change first (re-pin `story-golden.json`
  through its own gate), and the DSL fixture follows.

## 9. Not covered by this gate (later batches)

- **Verbs beyond v0.1** — dialogue/`say`, camera moves, `then`-style relative
  sequencing, inline scene authoring: no grammar exists yet, so nothing is
  pinned. Unknown verbs in v0.1 are diagnostics (a compiler that silently
  ignores an unrecognised statement fails the spirit of §4 even though no
  case pins it yet — first candidate for a new error case).
- **Inline `CharacterPose` / inline scene syntax** — v0.1 references poses and
  scenes by id only.
- **Playground parity** — `dsl-playground.html` compiles in the browser via
  the TS compiler; it inherits §3.1's correctness but has no separate gate.
- **Performance** — compile time for very long scripts is unmeasured and
  ungated.
- **Fuzzing** — no randomized script generation; the pinned error cases are
  the only malformed-input coverage.
