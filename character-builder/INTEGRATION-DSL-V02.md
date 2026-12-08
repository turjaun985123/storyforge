# DSL v0.2 Integration (Batch 12)

Status: **CI pending** — this document records the integration
rulings and seams applied by the CI coordinator; the verdict
section at the end is completed from the CI run.

Scope: SPEC-DSL-V02.md — pose `in` transition sugar (P1),
`hold` sugar (P2), walk auto-facing (P7), and the DSL.md guide
data (P3/P4/P9). Gate: tests/PARITY-DSL-V02.md, fixture
tests/fixtures/dsl-v02-golden.json, comparator
scripts/compare_dsl_v02.py, CI job `dsl-v02`. The regression law
(PARITY-DSL-V02 §5) is enforced by the pre-existing `dsl-parity`
and `agent-test` jobs, re-run unchanged.

## Ruling 1 — Walk auto-facing is OPPOSITION-ONLY (the R10 alignment)

SPEC-DSL-V02 §3's letter says a walk "sets the member's tracked
facing to the travel direction BEFORE generating keys" and "the
generated keys carry that facing". Read literally
(always-set-and-carry), that stamps a facing onto every generated
walk key — including walks in v0.1 scripts that already travel
WITH an unauthored scene facing. Three of the five regression
stories contain such walks (the-approach adult rightward and kid
leftward, hide-and-seek adult rightward — all unauthored, all
travelling with the scene facing): their v0.1 canonical bytes
carry NO facing on those keys, so the literal reading moves
regression bytes and trips PARITY-DSL-V02 §5.3's stop rule.

The regression law outranks the feature (SPEC-DSL-V02 §3 says so
itself: "This changes compilation ONLY for scripts whose walk
direction opposes the previously tracked facing"). The pinned
reading, implemented identically in both compilers (TS R10, Rust
rule 15):

- An explicit `facing <dir>` suffix wins and is authored
  (exactly the v0.1 R4/rule-7 authored-facing behaviour).
- Otherwise, when the travel direction OPPOSES the tracked
  facing, the member turns to the travel direction before
  generation; the generated keys carry it, and it becomes the
  tracked + authored facing. (This is the moonwalk trap, and it
  is the case the fixture's walk-auto-facing script pins: scene
  facing left, walk right, every key `facing:'right'`.)
- When travel AGREES with the tracked facing — or the walk goes
  nowhere — v0.1 law decides unchanged: keys carry the tracked
  facing only when a statement authored one.

Verified against the tree before the fix: every walk in the-wave
and the four agent-test stories either authored its facing first
(place/face) or already travels with it, so no regression output
moves. The Rust compiler as landed implemented the literal
always-set reading; it was aligned to opposition-only in this
integration (code + rule 15 header rewritten).

## Ruling 2 — `hold`'s "nothing to hold" is the AUTHORED-STATE reading

SPEC-DSL-V02 §2: "Error if no state is tracked yet (nothing to
hold)". The fixture (case hold-with-no-prior-state) pins the
reading: the state a hold repeats is established by the member's
prior AUTHORED statements (place/pose/move/walk/face);
scene-seeded pose/x/facing are resolution defaults, not an
authored state. Both compilers now carry an explicit
`stateAuthored`/`state_authored` flag set by those five verbs
(scale does NOT establish holdable state — it is absent from the
fixture note's list). A member with no tracked pose at all also
has nothing to hold. The pose a hold key writes is still the
tracked pose (which may be the scene pose when an x/facing
statement authored the state but no pose statement ran). Check
order aligned across backends: duration, state, range.

As landed, TS keyed the error on `trackedPose === undefined`
(never true for scene-posed members — the fixture case would
have compiled clean) and Rust on "no key created yet" (which
counts scale). Both were aligned to the flag.

## Ruling 3 — A transition whose start errors drops the whole statement

When a `pose ... in <dur>` start errors (non-positive duration,
negative start, generated-key collision, or a conflicting
authored pose at t − dur), the statement authors NO arrival key
and changes NO tracked state — the same treatment as an unknown
pose id. As landed, TS authored the arrival unconditionally,
which in the fixture's collision case added a spurious
`dsl.keyConflict` against the walk's closing key on top of the
pinned collision diagnostic (the error-case law pins the exact
diagnostic set); Rust dropped the statement on some paths but
not on the merge-conflict path. Both now drop uniformly
(TS: `insertTransitionStartKey` returns success; Rust: the
bespoke merge sets `blocked` and `continue`s).

## Ruling 4 — The transition start-key merge (bespoke, both backends)

Merging a start key into an existing key at t − dur, aligned to
the TS compiler's `insertTransitionStartKey`:

- A GENERATED key there is the collision diagnostic (never
  rewritten).
- A different AUTHORED pose there is a conflict.
- A compiler-CARRIED (implicit) pose there YIELDS to the tracked
  pose. SPEC-DSL-V02 §1's "must not carry a different pose"
  speaks of authored poses; the carried-pose default doctrine
  (compiler R3 / Rust rule 9, from the Batch 11 morning-shift
  ruling — a carried pose is not an authored set) governs the
  carried case. The Rust compiler as landed pinned a conflict
  for the carried case ("the spec pins a conflict"); that
  over-reading was aligned to the doctrine.
- A given ease OVERWRITES the existing key's ease (`in` owns
  the segment it creates); no ease given leaves the existing
  ease alone. The Rust compiler as landed cleared the existing
  ease unconditionally before merging; aligned.

This merge surface is unfixtured in v0.2 (PARITY-DSL-V02 §9
already lists it as the first candidate for a fourth feature
script); the ruling is recorded here so the future fixture pins
THIS behaviour.

## Seams closed in this integration

1. `src/dsl/diagnostics.ts` kept its own `DSL_VERBS` list
   without `'hold'` (grammar.ts/parser.ts already had it) —
   `'hold'` added.
2. The TS compiler's `adaptStatement` read the transition
   duration as `inDuration ?? transitionDuration ?? duration`;
   the parser landed the field as `transitionDur`. The adapter
   now reads `transitionDur` first (the widened view keeps the
   other spellings as fallbacks).
3. DSL.md §7.3/§7.4 TABLE SLOTs filled from
   `examples/v02/guide-data.md`: widths for `regular-adult`
   (160.409 / 80.204) and `kid` (120.000 / 60.000); the other
   four presets are marked "not yet measured" (the assembly
   fixture pins no REST bbox for them — no number invented);
   the per-preset stride table (114.235 / 73.876 / 110.247 /
   110.828 / 114.235 / 133.634) filled in full.
4. CI job `dsl-v02` wired per PARITY-DSL-V02 §§3–4 + §6:
   gen inputs from the fixture, TS dump (dump_dsl.mjs), Rust
   dump (dump_dsl bin), compare_dsl_v02.py, and story_check on
   examples/v02/the-rescue.story. All 11 previous jobs
   untouched.

## Open items (non-blocking, carried forward)

- The `in` start-key merge into an existing authored key
  (Ruling 4) and the explicit walk `facing` suffix /
  zero-distance auto-facing cases remain unfixtured
  (PARITY-DSL-V02 §9) — first candidates for new feature
  scripts.
- Widths for elder / broad-worker / round-belly-dad /
  tall-slim and any per-part width breakdown remain unmeasured
  (no assembly fixture bbox); DSL.md says so honestly.
- `in`/`hold` against inline (non-id) poses and inline scenes
  remain unfixtured (§9).
- P5 (relative timing/placement), P6 (props/hiding), P8 (scene
  defaults) remain DSL v0.3 proposals — not in this batch.

## CI verdict

(completed from the CI run — see the coordinator report.)
