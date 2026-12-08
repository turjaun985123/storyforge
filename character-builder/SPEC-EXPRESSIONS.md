# Character Builder — Batch 18: EXPRESSIONS

Faces exist but never change. Stories need feelings: this batch adds
step-tracked face state to the timeline, named expressions, and a DSL verb.

## Model (TS canonical, Rust mirrors)
- `Keyframe.face?: FaceSpec` — a FULL resolved face (the head model's
  FaceSpec shape). Absent = no change.
- Sampling: face is a STEP track like facing — the active face at t is the
  latest keyframe (t_key ≤ t) carrying `face`; before any such key, the
  scene character's own head face. The sampled member's head face is
  replaced by the active face (render list/SVG/players already consume the
  head face, so they follow automatically).
- Scene/character model unchanged.

## Expression presets (one registry, both backends)
FaceSpec combos over the HEAD styles (eyes / mouth / brows + openness,
gaze, raise fields where the style uses them):
- neutral: dot / smile / neutral (the registry default)
- happy: happy-arc / grin / raised
- joyful: happy-arc / grin openness high / raised — OPTIONAL, only if the
  mouth openness field supports it cleanly; otherwise omit and say so
- sad: dot / sad / worried
- surprised: surprised-o / open-o / raised
- angry: dot / flat / angry
- worried: dot / flat / worried
- sleepy: closed / flat / neutral
- thinking: dot with gaze offset (the eyes gaze field) / flat / neutral
The registry file documents each combo's exact field values; both backends
embed the same table (parity-gated by the fixture).

## DSL
- `at <t>: <member> face <expression-id>` — writes a key at t carrying the
  expression's full face, merged onto nothing (expression is complete).
- `at <t>: <member> face eyes <style> mouth <style> brows <style>` — any
  non-empty subset in that fixed order; merges onto the member's TRACKED
  face (starting from the scene character's face) and writes the merged
  full face.
- Tracked face state lives in the compiler beside tracked pose/x/facing.
  Same-time merge/conflict law applies (two face statements at the same t
  for one member merge if they touch different aspects; same aspect twice
  = conflict error).
- Errors: unknown expression id (list the ids), unknown style id (list
  valid styles for that aspect), empty face statement.
- v0.1/v0.2/v0.3 scripts without face statements compile byte-identically
  (face keys simply never appear). Keyframes in canonical JSON gain `face`
  only when a face statement wrote one.

## Example + gates
- `examples/v04/the-news.story` on first-meeting: kid at 700 rest; at 2
  adult says "We won a prize!" (dialogue), kid face surprised; at 4 kid
  face happy + pose wave-right; adult face happy at 4.5. Duration 7.
- Fixture pins: the compiled story (face keys exact), sampled faces at
  t = 0/1.9/2/3.9/4/7 (style ids per aspect), face-entry style geometry at
  t=3 via the story face dump (surprised-o eyes + open-o mouth outlines
  present), and story_check `face` checks.
- One new SVG golden frame: the-news t=3 (surprised kid + caption) —
  adoption protocol.
- story_check gains a `face` check kind: {t, member, eyes?, mouth?,
  brows?} asserting sampled style ids.
