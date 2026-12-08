# Character Builder — Shared Contract v0.1 (STORY/TIMELINE batch, Batch 9)

Project: storyforge / character-builder (parts + ASSEMBLY + SCENE CI-green)
Purpose: a STORY = a scene + time. Keyframed poses/positions per cast member,
sampled deterministically — TS and Rust must produce the same frame at time t.
This is the animation core the story agent will author against.

## Rules
- Scope: TIMELINE SAMPLING ONLY. No renderer playback loop in the model layer
  (the Three.js player is a viewer), no dialogue/subtitles, no camera, no audio.
- Assigned files only, `UNVERIFIED — CI pending`, no local builds/tests.

## Data model

```ts
interface StorySpec {
  name: string;
  scene: SceneSpec;            // base scene (cast, stage, background)
  duration: number;            // seconds, > 0
  tracks: MemberTrack[];       // at most one track per cast member id
}
interface MemberTrack {
  memberId: string;            // must exist in scene.cast
  keys: Keyframe[];            // sorted by t, first key at t = 0 REQUIRED
}
interface Keyframe {
  t: number;                   // seconds, 0..duration
  pose?: PoseRef;              // pose id or inline CharacterPose
  x?: number; scale?: number; facing?: 'left' | 'right';
  ease?: 'linear' | 'smooth';  // easing of the segment STARTING at this key
}
```
Members without a track hold their scene state for the whole story.

## Sampling law (canonical)
`sampleStory(story, t)`:
- Clamp t into [0, duration].
- Per member: find the segment [k_i, k_{i+1}] containing t (before the first key
  — impossible, first key is at 0; after the last key, hold the last key).
- Segment progress u = (t - k_i.t) / (k_{i+1}.t - k_i.t); eased u' = u for
  'linear', u' = u*u*(3-2u) for 'smooth' (the STARTING key's ease, default linear).
- Numeric fields (x, scale): value = lerp(k_i, k_{i+1}, u') where a missing field
  on a key means "the member's resolved value at that key": resolve each key to a
  FULL state first — pose resolved to a full CharacterPose (missing pose = the
  previous key's pose, or the scene member's pose for the first key), x/scale/
  facing likewise carried forward from earlier keys, falling back to the scene
  member's authored values.
- Pose interpolation: every numeric field of CharacterPose lerps with the same
  u' (angles in degrees, plain lerp — no shortest-path wrapping; poses are
  authored within sane ranges).
- facing: STEP function — the starting key's facing holds for the whole segment.
- The sampled member states are applied over the base scene (pose/x/scale/facing
  overridden) and the result is `assembleScene` of the modified scene. Sampling
  never mutates the story.

## Walk helper (canonical formula)
`walkPose(phase)` (phase in cycles, any real number; p = phase mod 1):
- s = sin(2πp), c = sin(2π(p + 0.5)) (= -s for the other leg)
- legLeft  = { hipAngle: 20*s,  kneeBend: 30 * max(0, -s) }
- legRight = { hipAngle: -20*s, kneeBend: 30 * max(0, s) }
- armLeft  = { shoulderAngle: 10 - 12*s, elbowBend: 8 }
- armRight = { shoulderAngle: 10 + 12*s, elbowBend: 8 }
- torsoBend 0.04, torsoLean 0
`generateWalkKeys(memberId, {fromX, toX, startT, duration, cycles})` returns keys
at each quarter cycle boundary (5 keys per cycle: phases 0, .25, .5, .75, 1)
with pose = walkPose(phase) and x lerped across the whole walk; ease 'linear'.
When a facing is given for the walk, EVERY generated key carries it
(INTEGRATION-STORY ruling 3: the generated keys are pinned authored data —
see the story fixture's walkGeneration.expandedKeys).

## Example story (authored, exactly this)
`the-wave`: scene = first-meeting; duration 6.
- Track 'adult': keys: t0 pose rest x340 ease smooth; t1.5 pose wave-right;
  t4.5 pose wave-right ease smooth; t6 pose rest. (Ease sits on the STARTING
  key of each eased segment — ruling 1: the smooth segments are 0→1.5 and
  4.5→6, so the eases live on t0 and t4.5.)
- Track 'kid' (11 keys): an explicit hold key at t0 pose rest x940 facing
  left (the data model requires a first key at t = 0; the walk itself starts
  at 0.5 — ruling 2; the hold key is authored in the story, NOT baked into
  generateWalkKeys), then generateWalkKeys from x 940 to 700, startT 0.5,
  duration 3, cycles 2 (9 keys, facing left on every key), then a final key
  at t6 pose rest facing left.
