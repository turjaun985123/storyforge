# Character Builder — Shared Contract v0.1 (SCENE batch, Batch 8)

Project: storyforge / character-builder (all part batches + ASSEMBLY CI-green)
Purpose: a SCENE = stage + background + cast of assembled characters, placed and
ground-snapped, identical in both backends. This is what episodes are built from.
Charter: 2D stickman characters in a dimensional-feeling stage; 9:16 portrait first.

## Rules
- Scope: SCENE MODEL ONLY. No timeline/animation, no dialogue, no camera moves,
  no new part types. Reuse assembleCharacter + presets + poses as-is.
- Assigned files only, `UNVERIFIED — CI pending`, no local builds/tests.

## Stage & coordinates
Stage space: origin top-left, +x right, +y DOWN, units = rig units.
Default stage: width 1080, height 1920 (9:16). SceneSpec carries its own size.
`groundLineY` (in stage space) is AUTHORED per scene (default 1500 on the 1920
stage): every cast member's own groundY is snapped onto it exactly.

## Data model

```ts
interface SceneSpec {
  name: string;
  stage: { width: number; height: number };
  groundLineY: number;
  background: BackgroundSpec;
  cast: CastMember[];
}
type BackgroundSpec =
  | { kind: 'flat'; colour: string }
  | { kind: 'horizon'; sky: string; ground: string; horizonY: number } // horizonY in stage units
  | { kind: 'horizon'; sky: string; ground: string; horizonY: number;
      sun?: { x: number; y: number; r: number; colour: string } };
interface CastMember {
  id: string;                       // unique in scene, e.g. 'hero'
  character: string;                // preset id OR an inline CharacterSpec (union)
  pose?: string;                    // pose id OR inline CharacterPose (union)
  x: number;                        // stage x of the character's ground point
  scale?: number;                   // default 1, range 0.3..3
  facing?: 'right' | 'left';        // default 'right'; left mirrors the whole rig
}
```

## Placement law (canonical)
For a member: rig = assembleCharacter(character, pose). Ground point of the rig in
body space is (0, rig.groundY) mapped through: scale s, mirror m = facing==='left'
? -1 : 1, translate T = (x, groundLineY - s * rig.groundY):
stagePoint = (T.x + m * s * p.x, T.y + s * p.y).
So the character's ground lands EXACTLY on groundLineY at stage x, whatever its
pose or footwear. Facing mirror applies to outlines AND joints (x only).
SceneRig output: per member { id, outlines (stage space), joints (stage space),
groundY (= scene groundLineY), bbox }, background shapes as stage-space geometry
(flat: one rect; horizon: sky rect + ground rect + optional sun circle),
stage size, drawOrder: background first, then cast in authored order (later
members in front).

## Example scenes (authored data, exactly these)
1. `first-meeting`: horizon bg (sky #BFE7FF, ground #8ED081, horizonY = groundLineY
   1500, sun at (880, 260, r 90, #FFD93D)); cast: regular-adult 'adult' at x 340
   pose WAVE_RIGHT; kid 'kid' at x 700 pose REST, facing left.
2. `worker-at-dawn`: horizon bg (sky #FFE3B3, ground #B08968, horizonY 1450,
   groundLineY 1450, no sun); cast: broad-worker 'worker' at x 540 pose STEP.
