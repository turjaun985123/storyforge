# Character Builder — Batch 11: THE AGENT TEST

Purpose: prove (or disprove) that the DSL is agent-ready. Fresh author agents
write NEW stories reading ONLY `DSL.md` — no SPEC files, no source code.
If they succeed unaided, the library works. Their friction notes are the
DSL v0.2 roadmap.

## Rules for author agents
- Read ONLY `~/workspace/storyforge/character-builder/DSL.md`. Nothing else in
  the repo (the coordinator will verify honesty from their reports: they must
  list what they read).
- Write the story to `examples/agent-test/<name>.story`.
- Write assertions to `examples/agent-test/<name>.assert.json`:
  `{ "story": "<name>", "checks": [ ... ] }` where each check is one of:
  - `{ "t": <s>, "member": "<id>", "field": "x", "value": <number>, "tol": 1 }`
  - `{ "t": <s>, "member": "<id>", "field": "pose", "poseId": "<id>" }` (the
    member's sampled pose equals the named library pose at t — only valid at
    exact key times or holds)
  - `{ "t": <s>, "member": "<id>", "field": "ground" }` (member stands exactly
    on the ground line at t)
  At least 3 checks, covering the story's main beats.
- Write friction notes to `examples/agent-test/<name>.notes.md`: what was
  confusing, missing, or forced a workaround in DSL.md. Honest friction is a
  SUCCESS of this batch, not a failure.

## The four stories (briefs)
1. `morning-shift` (scene worker-at-dawn): the worker arrives walking from
   the left edge (start off-centre), stops mid-stage, thinks, then walks on
   to the right and scales down slightly as if leaving (scale 0.9 at the end
   is fine — or keep scale; author's choice within the brief's beats:
   walk in → pause + think → walk out).
2. `the-approach` (scene first-meeting): the adult walks toward the kid,
   stops, the kid steps closer (walk or move), adult waves (smooth), kid
   waves back.
3. `hide-and-seek` (scene first-meeting): the kid walks off to the right
   edge, the adult looks (think), walks after the kid, both end at rest
   together at the right side.
4. `the-farewell` (scene first-meeting): both start together; the adult
   walks away to the left, turns (face) back, waves; the kid waves back
   and stays.

## Gate (PARITY-AGENT-TEST)
Every story: compiles with ZERO error diagnostics in TS and Rust, canonical
JSON byte-identical across backends, all declared assertion checks pass at
sampling, ground checks exact. Friction notes collected into
AGENT-TEST-REPORT.md by the coordinator with a DSL v0.2 proposal list.
