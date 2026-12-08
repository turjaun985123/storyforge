# Character Builder — Batch 24: CAMERA FOLLOW + STORY-VIEWER COMPLETION

## Part 1 — `camera follow`
The Batch-22 backlog's most cinematic gap. Design (canonical):

- `CameraKey` gains optional `follow: memberId`. A follow key always
  carries an explicit `zoom` (the compiler resolves the tracked zoom
  when the statement omits it) and NO meaningful x/y (the fields stay
  present for shape stability — the compiler writes the member's
  tracked x and the scene ground-based y AT THE KEY TIME as the
  nominal values; sampling ignores them while follow is active —
  record this in the fixture so nobody "fixes" it).
  **Nominal-x reading (pinned by the Batch-24 §3.1 resolution):**
  "the member's tracked x" is the DSL compiler's FILE-ORDER tracked
  state at the statement — the tracked position after every
  preceding statement in file order. A preceding `walk` therefore
  contributes its TARGET (the tracked state a walk leaves behind,
  exactly as `move`/`pose in`/`hold` consume it), NOT the walk's
  first generated key. All five compilers landed on this reading;
  the fixture's first derivation (the walk's first key, 300) was
  corrected to it (820) under PARITY-CAMERA-FOLLOW §3.1/§10 — see
  INTEGRATION-CAMERA-FOLLOW.md.
- **Sampling law (function evaluation):** every camera key resolves to
  a centre FUNCTION of t: a static key is constant (x, y); a follow
  key is `target(t) = (memberX(t), activeSceneGroundY − 400)` where
  memberX(t) is that member's sampled x at t and activeSceneGroundY
  is the ground line of the scene active at t. For a segment from key
  A (starting key, its ease governs) to key B:
  `centre(t) = lerp(centreA(t), centreB(t), easeProgress)` — both
  endpoints evaluated AT t. Static→static reproduces today's law
  exactly (regression-pinned by the Batch-14 fixture). After the last
  key, its function holds (a trailing follow key follows forever).
  Zoom lerps the same way between key zooms (follow keys carry
  theirs). The existing sample-time clamp applies last, unchanged.
- DSL: `at <t>: camera follow <member> [zoom <z>] [smooth]` — smooth
  sets the starting-key ease like other camera verbs. Follow ends
  when any other camera statement lands (set/move/reset write static
  keys). Unknown member = error. `follow` with a member named
  `camera` is impossible (reserved id, already rejected).
- Fixture story `the-follow` (first-meeting stage): kid walks
  300→820 over 4s from t=1; `camera follow kid zoom 1.6` at t=1;
  `camera move to 540 1000 zoom 1 over 2 smooth` at t=6 (glide off
  the member); samples at t=0, 1, 2, 3, 5, 6, 7, 8 pinned exactly in
  TS + Rust (member x at those times comes from the story sampler —
  the camera sampler consumes sampled members; both backends must
  produce identical numbers).
- Players: playground, agent-stories, story-viewer, export template
  all implement the same law (they sample members already).
- ONE adopted SVG frame: the-follow at t=3 (mid-follow, zoom 1.6,
  kid mid-walk centred per the law) — read-verify the framing.

## Part 2 — story-viewer completion (Batch-21 open item O1)
`examples/story-viewer.html` tables completed from canonical data:
presets 3/7 → 7/7 (add elder, round-belly-dad, tall-slim, youngster
incl. its carried face), hand types 3/6 → 6/6, foot types 1/6 → 6/6.
Its five built-in stories must still play identically (they use only
previously-supported types — regression by construction; the coverage
doc flips the rows to Implemented with the batch cited).
`tests/PLAYER-COVERAGE.md` updated for both parts.
