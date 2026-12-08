# Character Builder — Batch 30: TRANSITIONS

Three smoothness upgrades: faces blend, dancing is one verb,
camera can cut.

## 1. Face blends
`Keyframe.faceBlend?: number` (seconds > 0) — authored only via the
DSL (§3); absent = the Batch-18 step law, unchanged. When the
resolved face key at time t carries `faceBlend: b` and t is inside
[t_key, t_key + b): the sampled face is a blend from the PREVIOUS
resolved face (the face in effect just before this key — the prior
face key's face, else the scene character's own face) to this key's
face:
- every numeric field of the resolved FaceSpec (eye openness, mouth
  openness, browRaise, gaze x/y — whatever numeric fields the
  resolved face carries) lerps linearly with u = (t − t_key)/b;
- style-id fields (eye/mouth/brow style) take the SOURCE face's ids
  while u < 0.5, the TARGET's from u = 0.5.
At/after t_key + b the face is exactly the key's face. Blending is a
sampling law only — keyframes store the plain face + blend seconds;
renderers consume the sampled face as today. A blend on the FIRST
face key blends from the character's own face. Blend windows may
overlap later keys: the latest face key ≤ t governs (its blend
window measured from its own t), as with steps.

## 2. Dance sugar
`at <t>: <member> dance for <dur>` (dur > 0) writes ordinary pose
keys: dance-a at t, then alternating dance-b/dance-a every 1.0s
while the key time is < t + dur (so `dance for 3.5` at t=2 writes
keys at 2, 3, 4, 5). Keys are plain pose keys (not marked generated);
tracked pose ends as the last written pose. Collisions with existing
keys follow the ordinary same-time merge/conflict law.

## 3. Camera cut
`CameraKey.cut?: true` — authored via `at <t>: camera cut to <x> <y>
zoom <z>`. Sampling: a segment whose END key carries `cut` holds the
START key's resolved centre/zoom for the whole segment (no glide);
at the end key's t the new state applies. (Function-valued endpoints
from Batch 24 still resolve per t; the hold uses the start key's
function evaluated at t.) Static segments without cut are unchanged.
DSL also accepts `camera cut` with a follow target?
No — cut takes explicit x/y/zoom only this batch.

**Leading-cut seed (Batch 30 coordinator ruling, amending the
"first key" case the original text left open):** when a `cut` is
the script's FIRST camera statement and its t > 0, every compiler
first writes the tracked static seed key {t: 0, x: 540, y: 960,
zoom: 1} — the tracked state materialised as a key, as `move`
materialises its start key. A leading cut therefore does NOT reach
backwards: before its t the static full-stage state holds, and the
segment into the cut key holds that seed per the segment law. A
cut at t = 0 needs no seed; a cut after any earlier camera key
holds that key's state. Sampler law is unchanged. (Recorded in
INTEGRATION-TRANSITIONS.md.)

## 4. Example — the-recital (pinned shape)
first-meeting, 12s: kid `dance for 5` at 2 (keys 2..6), adult face
sad at 1 then `face happy blend 2` at 4 (mid-blend sample at 5 pins
u=0.5: styles target, numerics halfway), camera cut at 7 to
(620, 1100) zoom 1.7, kid says "Did you see?" at 8, camera reset at
10, kid bow at 10.5. story_check ≥12 checks incl. face checks with
numeric aspects at blend midpoint. ONE adopted frame at t=5
(mid-blend face, kid mid-dance).
