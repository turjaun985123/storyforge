# Character Builder — Shared Contract v0.1 (ASSEMBLY batch, Batch 7)

Project: storyforge / character-builder (HEAD, TORSO, ARMS, HANDS, LEGS, FEET all CI-green)
Purpose: ONE CharacterSpec -> a complete body-space rig both backends build identically.
This is the layer the story agent will author. Charter: recognisable stickman, 2D parts,
footless by default (feet optional), identity consistency (a preset IS a character).

## Rules
- Scope: ASSEMBLY ONLY (no new part types, no story DSL, no animation/timeline).
- Reuse the existing part APIs and attach files; do not re-derive part geometry.
  Where an attach helper exists (attachLeg, attachFoot, hand placement, head/torso
  anchors), assembly calls it. Read the part sources before writing.
- EFFECTIVE-VALUES LAW + all prior coordinate laws hold. Body space: origin at the
  torso's local origin (hip centre top of torso local space, exactly as torso spec:
  torso local origin), +x right, +y DOWN. Ground line is DERIVED (see below).
- Assigned files only, `UNVERIFIED — CI pending`, no local builds/tests.

## Data model

```ts
interface CharacterSpec {
  name: string;
  head: HeadSpec; torso: TorsoSpec;
  armLeft: ArmSpec; armRight: ArmSpec;       // side fields set accordingly
  handLeft?: HandSpec; handRight?: HandSpec; // default: round hands size 13
  legLeft: LegSpec; legRight: LegSpec;
  footLeft?: FootSpec; footRight?: FootSpec; // absent = footless (DEFAULT)
  palette?: { skin?: string };               // reserved; parts carry own fills
}
interface CharacterPose {                     // angles in degrees, part-spec fields
  armLeft: { shoulderAngle: number; elbowBend: number };
  armRight: { shoulderAngle: number; elbowBend: number };
  legLeft: { hipAngle: number; kneeBend: number };
  legRight: { hipAngle: number; kneeBend: number };
  torsoBend: number; torsoLean: number;       // applied to torso spec for the pose
}
REST_POSE: arms (10, 8) both sides (slight natural hang — mirror handled by side),
legs (8, 0) both, torso bend 0 lean 0. Pose application copies specs with pose fields
overwritten — specs are never mutated.
```

## Assembly output (canonical)
`assembleCharacter(spec, pose = REST_POSE)` returns:
- `outlines`: per part, body-space point arrays: torso, head, armLeft, armRight,
  handLeft?, handRight?, legLeft, legRight, footLeft?, footRight?
- `joints`: neck, shoulderL/R, elbowL/R, wristL/R, handAnchorL/R, hipL/R (torso
  anchors), kneeL/R, ankleL/R, footAnchorL/R — all body space, computed through the
  parts' own anchor functions.
- `groundY`: if any foot present: max over present feet of the DRAWN sole line
  (footAnchorBody.y + foot soleY, FEET ruling 2); else max(ankleL.y, ankleR.y).
- `height`: groundY − min y over all outlines (top of head normally).
- `bbox`: min/max over all outlines.
- `drawOrder`: [legLeft, legRight, footLeft?, footRight?, torso, armLeft, armRight,
  handLeft?, handRight?, head] (legs behind torso hem; head last/on top).
Head placement: via torso anchors neck point and the head part's own attach
convention (read src/parts/head + torso anchors) — assembly does not invent one.

## Presets (registry, exactly these ids)
`regular-adult` (all regular/round defaults), `kid` (kid torso/arms/legs/hands,
round head), `elder` (elder-thin arms+legs, slim torso, oval-tall head, sandal feet
optional — presets ship FOOTLESS except `worker`), `broad-worker` (broad torso,
muscular arms+legs, shoe feet), `round-belly-dad` (round-belly torso, regular limbs),
`tall-slim` (slim torso, long arms+legs, long head). Presets are full CharacterSpecs
built from part registries.
