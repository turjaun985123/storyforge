# Character Builder — Batch 12: DSL v0.2 (from AGENT-TEST-REPORT proposals)

Implements P1, P2, P7 + guide data P3/P4/P9. v0.1 scripts MUST compile to the
identical output as before (the-wave + 4 agent-test stories are regression
fixtures). All changes are additive.

## New syntax

1. **Transition sugar (P1 + P2)** — a pose statement may carry a duration:
   ```
   at <t>: <member> pose <pose-id> in <dur> [smooth] [facing <dir>]
   ```
   Meaning: the member ARRIVES at the pose at time t; the transition starts
   at t - dur. Compilation: a key at t - dur carrying the member's pose BEFORE
   this statement (tracked pose, or the scene pose if none) with
   ease = smooth if given; and the pose key at t (no ease). If a key already
   exists at t - dur: merge — it must not carry a different pose (conflict
   error if it does); its ease is set/overwritten by this statement's ease
   (documented: `in` owns the eased segment it creates). Errors: t - dur < 0,
   or t - dur collides with a generated walk/move key of the same member
   (diagnostic naming the collision — v0.2 does not rewrite generated keys).
   Without `in`, pose statements behave exactly as v0.1.

2. **Hold sugar (P2)**:
   ```
   at <t>: <member> hold <dur>
   ```
   Compilation: repeats the member's tracked full state (pose id when the
   tracked pose is a plain id, x, facing) in a key at t + dur — guaranteeing
   the state at t holds unchanged until t + dur. Error if no state is tracked
   yet (nothing to hold) or t + dur > duration. If a key exists at t + dur it
   must agree on pose (conflict otherwise); hold never overwrites x/facing of
   an existing key, it only adds the pose if absent... PIN: hold writes
   {t+dur, pose: trackedPoseId?} ONLY (x/facing carry forward naturally);
   if the member's tracked pose is an inline pose, hold writes the inline pose.

3. **Walk auto-facing (P7)** — a `walk` statement now sets the member's
   tracked facing to the travel direction (toX > fromX → right, < → left,
   = → unchanged) BEFORE generating keys, UNLESS the statement carries an
   explicit `facing <dir>` suffix:
   ```
   at <t>: <member> walk to <x> over <dur> cycles <n> [facing <dir>]
   ```
   The generated keys carry that facing (as v0.1 generated keys carry the
   tracked facing). This changes compilation ONLY for scripts whose walk
   direction opposes the previously tracked facing (the moonwalk trap);
   the-wave and the agent-test stories are unaffected (verify: their walks
   either authored facing first or already travel with it — the regression
   gate decides; if any regression story changes output, STOP: the change is
   not additive for that story and the coordinator reports it instead of
   editing the story).

## Guide data (P3/P4/P9) — DSL.md additions, no code
- Character width table per preset (from assembly bboxes at REST: full width
  and half-width), and per-part widths for spacing.
- Walk pacing table: stride length per cycle ≈ 2 × leg swing — give the
  practical rule: distance per cycle for regular legs, and cycles ≈
  distance / 120 as a starting rule (compute the real numbers from the walk
  formula + leg lengths and print the table per preset leg type).
- The compile command (scripts/compile_story.mjs usage), diagnostics severity
  explained (errors block, warnings don't), generated-key collision rules,
  move's "current x" defined as file-order tracked x.

## Regression law
the-wave canonical bytes unchanged; the 4 agent-test stories' canonical bytes
unchanged; all 11 prior CI jobs green. New v0.2 fixture: one new story using
`in`, `hold`, and an auto-facing walk, with its compiled output pinned.
