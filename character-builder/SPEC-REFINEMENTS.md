# Character Builder — Batch 31: REFINEMENTS

Three recorded backlog items closed: weather intensity, held-prop
flip, and a facing check kind.

## 1. Weather intensity
`SceneSpec.weatherIntensity?: 'light' | 'heavy'` (absent = normal;
absent stays absent). DSL scene blocks: `weather rain heavy`,
`weather snow light` — an optional third token; without it the
compiled scene carries NO intensity field (byte-identical to
Batch 25). Element laws (Batch-25 formulas, only the count N and
the fall speed change):
- rain: light N=45 speed 600 · normal N=90 speed 900 · heavy N=140
  speed 1200 (y = ((i*389+97) mod 1920 + floor(t*speed)) mod 1920)
- snow: light N=40 fall 90 · normal N=70 fall 140 · heavy N=110
  fall 200 (cy = (i*271+53 + floor(t*fall)) mod 1920; drift unchanged)
Weather elements are a pure function of (kind, intensity, t) in both
renderers. story_check's `weather` kind (Batch 29) gains an optional
`intensity` expectation.

## 2. Hold flip
`Keyframe.holdFlip?: boolean` — a companion step-track field to
`hold`: it resolves exactly like hold (latest key carrying the field
≤ t; `hold` statements set it: plain `hold <kind>` sets flip false,
`hold <kind> flip` sets it true; `hold none` clears both). Sampled
member state exposes the resolved flip beside hold (present under
the same presence law). Render: when flip is true, the held prop's
local x is mirrored (lx → −lx) BEFORE the facing mirror is applied
— so flip composes with facing (flip + facing-left = back to
unflipped orientation, mirrored position law unchanged apart from
the prop's own geometry). This exists for asymmetric props like the
watering-can, whose spout sits at local −x: a right-facing holder
with flip pours forward. story_check `hold` checks gain an optional
`flip: true|false` expectation (absent = don't care).

## 3. Facing check kind
story_check gains `{t, member, field: 'facing', kind: 'left'|'right'}`
— asserts the sampled member's facing at t. (The Batch-29 carried
gap: facing was the one tracked state with no check kind.)

## 4. Example — the-garden-shift (pinned shape)
Two built scenes, 14s: (1) garden, `weather rain light`, gran
(elder) holds a watering-can FLIPPED from t=1 and waters the flowers
(crouch at 4), kid watches; (2) fade cut at 8 to the same garden in
`weather rain heavy`, kid runs in holding an umbrella, gran waves.
story_check ≥14 checks incl. weather+intensity, hold flip true/false
rows, facing checks. ONE adopted frame: scene 2 at t=10 (heavy rain
— 140 streaks, kid + umbrella).
