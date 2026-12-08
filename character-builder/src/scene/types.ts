/**
 * storyforge / character-builder — scene: shared data-model types.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-SCENE.md, "Stage & coordinates", "Data model"
 * and "Placement law". These types are the contract shared by both
 * render backends (Three.js preview and wgpu/Rust final): TS and Rust
 * place the SAME SceneSpec into the SAME stage-space SceneRig, never
 * separate models. A scene is what episodes are built from: a stage,
 * a background, and a cast of assembled characters.
 *
 * Scope law (SPEC-SCENE): SCENE MODEL ONLY. No timeline / animation,
 * no dialogue, no camera moves, no new part types. Characters come
 * from the assembly batch as-is (assembleCharacter + presets + poses).
 * SPEC-PROPS (Batch 15) adds one thing to this layer: placed props
 * (PropPlacement on the spec; PlacedProp on the rig) — the prop
 * kinds themselves live in src/props/, not here.
 *
 * Charter: 2D stickman characters in a dimensional-feeling stage —
 * never 3D-modelled characters. Portrait 9:16 first.
 *
 * Coordinate law: STAGE space — origin at the stage's TOP-LEFT,
 * +x right, +y DOWN (screen space), units = rig units. The default
 * stage is 1080 x 1920 (9:16), but every SceneSpec carries its own
 * size. Body space (see character/types.ts) is a different space:
 * a cast member's outlines and joints exist in body space inside the
 * assembly, and in stage space inside a SceneRig — never mixed.
 *
 * Ground law: `groundLineY` is AUTHORED per scene (default 1500 on
 * the 1920 stage). Placement snaps every cast member's own derived
 * groundY onto it EXACTLY (see the placement law on PlacedCharacter),
 * whatever the member's pose or footwear — a shod character and a
 * footless character stand on the same line.
 */

import type {
  CharacterBBox,
  CharacterJoints,
  CharacterOutlines,
  CharacterPose,
  CharacterSpec,
} from '../character/types';
import type { PlacedPropPrimitive } from '../props/place';
import type { PropLayer, PropPlacement } from '../props/types';
import type { CharacterPresetId } from '../character/presets';
import type { PoseId } from '../character/poses';

export type {
  CharacterBBox,
  CharacterJoints,
  CharacterOutlines,
  CharacterPose,
  CharacterSpec,
} from '../character/types';
export type { CharacterPresetId } from '../character/presets';
export type { PoseId } from '../character/poses';

/** A point in rig units, in STAGE space unless stated otherwise. */
export interface StagePoint {
  x: number;
  y: number;
}

/** Stage dimensions in rig units. Default stage: 1080 x 1920 (9:16). */
export interface StageSize {
  width: number;
  height: number;
}

/**
 * The sun disc of a horizon background, authored in stage space:
 * centre (x, y) and radius r, all in rig units.
 */
export interface SunSpec {
  x: number;
  y: number;
  r: number;
  colour: string;
}

/**
 * What fills the stage behind the cast. Three kinds:
 *
 * - 'flat': one solid colour over the whole stage.
 * - 'horizon': a sky band above `horizonY` and a ground band below
 *   it, plus an optional sun disc. `horizonY` is in stage units
 *   (stage space, +y down). In the example scenes horizonY equals
 *   the scene's groundLineY, but the two are authored independently:
 *   the horizon is where the backdrop changes colour, the ground
 *   line is where feet rest.
 * - 'room' (SPEC-INTERIORS §1): an interior — a wall band above
 *   `horizonY` and a floor band below it, rendered as two bands
 *   exactly like horizon, but a room NEVER has a sun (the variant
 *   carries no sun field at all, so a sun indoors is
 *   unrepresentable, not merely unchecked). `horizonY` is the
 *   wall/floor split, authored independently of groundLineY just
 *   as for horizon.
 *
 * Colours are hex strings, as everywhere in the builder.
 */
export type BackgroundSpec =
  | { kind: 'flat'; colour: string }
  | {
      kind: 'horizon';
      sky: string;
      ground: string;
      horizonY: number;
      sun?: SunSpec;
    }
  | { kind: 'room'; wall: string; floor: string; horizonY: number };

/**
 * A character reference in a cast member: either a preset id from
 * the character registry ('regular-adult', 'kid', 'elder',
 * 'broad-worker', 'round-belly-dad', 'tall-slim') or a complete
 * inline CharacterSpec. Resolution (preset lookup) happens at scene
 * assembly; an unknown id is an error there, never a silent default.
 */
export type CharacterRef = CharacterPresetId | CharacterSpec;

/**
 * A pose reference in a cast member: either a pose id from the pose
 * library ('rest', 'wave-right', 'step', 'sit-prep', 'think' — the
 * library ids of the REST / WAVE_RIGHT / STEP / SIT_PREP / THINK
 * poses) or a complete inline CharacterPose. Absent = REST.
 */
export type PoseRef = PoseId | CharacterPose;

/** Which way a cast member faces. 'left' mirrors the whole rig in x. */
export type Facing = 'right' | 'left';

/**
 * One member of a scene's cast: WHO stands WHERE, in what pose,
 * facing which way. Everything geometric (outlines, joints, ground)
 * is derived by scene assembly from the character + pose — a cast
 * member authors placement only.
 *
 * `x` is the stage-space x of the character's ground point: after
 * placement, the point of the rig that rests on the ground line sits
 * at (x, scene.groundLineY) exactly.
 *
 * `scale` defaults to 1; authored range 0.3..3. It scales the whole
 * rig uniformly about its ground point, so a scaled character still
 * stands exactly on the ground line.
 *
 * `facing` defaults to 'right'. 'left' mirrors the whole assembled
 * rig in x about the ground point (outlines AND joints), so a
 * left-facing character is the exact mirror of the right-facing one.
 */
export interface CastMember {
  /** Unique within the scene, e.g. 'hero'. Duplicates are an error. */
  id: string;
  /** Preset id or inline CharacterSpec (see CharacterRef). */
  character: CharacterRef;
  /** Pose id or inline CharacterPose; absent = REST. */
  pose?: PoseRef;
  /** Stage-space x of the character's ground point, rig units. */
  x: number;
  /**
   * Vertical offset of the character's ground point, stage units
   * (SPEC-POSES-PLUS): the ground point lands at
   * scene.groundLineY + yOff instead of scene.groundLineY.
   * Negative = up (airborne), positive = below the line.
   * Default 0. Still scenes never author it — the story sampler
   * sets it on its scene copy from the member's keyframe track.
   */
  yOff?: number;
  /** Uniform scale about the ground point; default 1, range 0.3..3. */
  scale?: number;
  /** Default 'right'; 'left' mirrors the whole rig in x. */
  facing?: Facing;
}

/**
 * Prop data model (SPEC-PROPS): the placement a scene authors and
 * the local-space primitives a prop kind is built from are owned by
 * src/props/types.ts — ONE spelling for the whole builder, re-exported
 * here so scene consumers keep importing from scene/types. In short:
 * a PropPlacement sets a prop kind down at a stage-space ground
 * contact point (x, y) with an optional scale (default 1, range
 * 0.25..4) and a layer ('back' draws before the cast, 'front'
 * after); the placement transform of a local point (lx, ly) is
 * (x + lx * s, y - ly * s) — local y points UP, stage y DOWN.
 */
export type {
  PropKind,
  PropLayer,
  PropPlacement,
  PropPrimitive,
} from '../props/types';

/**
 * The weather over a scene (SPEC-WEATHER §1): 'rain' or 'snow'.
 * Absent on SceneSpec.weather = no weather. Weather is a pure
 * function of (kind, t) — see scene/weather.ts weatherElements for
 * the deterministic element fields both backends compute.
 */
export type WeatherKind = 'rain' | 'snow';

/**
 * How much weather (SPEC-REFINEMENTS §1): 'light' or 'heavy'.
 * Absent on SceneSpec.weatherIntensity = normal — the Batch-25
 * element field exactly (rain 90 streaks at speed 900, snow 70
 * flakes at fall 140).
 */
export type WeatherIntensity = 'light' | 'heavy';

/**
 * A complete, authorable scene: stage + background + cast. This is
 * the unit the story agent writes per shot and the unit both
 * backends realise identically.
 */
export interface SceneSpec {
  /** Scene name, e.g. 'first-meeting'. */
  name: string;
  /** Stage size in rig units (default stage 1080 x 1920). */
  stage: StageSize;
  /**
   * Authored ground line in stage space: every cast member's ground
   * rests exactly on this y (default 1500 on the 1920 stage).
   */
  groundLineY: number;
  background: BackgroundSpec;
  /** Cast in authored order — later members draw IN FRONT of earlier ones. */
  cast: CastMember[];
  /**
   * Placed props (SPEC-PROPS), in authored order within each layer.
   * ABSENT = no props (the example scenes author none, and absence
   * stays absent through serialisation); assembly splits them into
   * the rig's backProps / frontProps.
   */
  props?: PropPlacement[];
  /**
   * Weather over the scene (SPEC-WEATHER §1): 'rain' or 'snow'.
   * ABSENT = no weather (the built-in example scenes author none,
   * and absence stays absent through serialisation). Weather draws
   * in screen space over the world; its elements are derived from
   * (kind, t) by scene/weather.ts — never authored per-frame.
   */
  weather?: WeatherKind;
  /**
   * Weather intensity (SPEC-REFINEMENTS §1): 'light' or 'heavy'.
   * ABSENT = normal (the built-in example scenes author none, and
   * absence stays absent through serialisation), so a scene
   * without it compiles and renders byte-identically to Batch 25.
   * Only meaningful beside `weather`; it changes only the element
   * count and fall speed in scene/weather.ts.
   */
  weatherIntensity?: WeatherIntensity;
}

/**
 * One piece of background geometry in stage space, derived from a
 * BackgroundSpec by scene assembly — never authored directly.
 *
 * - 'flat' background -> one rect covering the whole stage
 *   (role 'flat').
 * - 'horizon' background -> a sky rect from y 0 to horizonY
 *   (role 'sky'), a ground rect from horizonY to the stage bottom
 *   (role 'ground'), and, when a sun is authored, one circle
 *   (role 'sun') after the rects, so the disc paints over the sky.
 * - 'room' background -> a wall rect from y 0 to horizonY
 *   (role 'wall') and a floor rect from horizonY to the stage
 *   bottom (role 'floor'). Never a sun circle.
 *
 * Rects are axis-aligned, given by their top-left corner and size;
 * circles by centre and radius. All values in stage-space rig units.
 */
export type SceneShape =
  | {
      kind: 'rect';
      role: 'flat' | 'sky' | 'ground' | 'wall' | 'floor';
      x: number;
      y: number;
      width: number;
      height: number;
      fill: string;
    }
  | {
      kind: 'circle';
      role: 'sun';
      cx: number;
      cy: number;
      r: number;
      fill: string;
    };

/**
 * One cast member after placement: the assembled character realised
 * in STAGE space. Everything in it is computed, nothing authored.
 *
 * Placement law (canonical, SPEC-SCENE): with rig =
 * assembleCharacter(character, pose), scale s (default 1) and mirror
 * m = facing === 'left' ? -1 : 1, every body-space point p maps to
 *
 *   stagePoint = (x + m * s * p.x, groundLineY - s * rig.groundY + s * p.y)
 *
 * i.e. translate T = (x, groundLineY - s * rig.groundY). The rig's
 * ground point (0, rig.groundY) therefore lands exactly on
 * (x, groundLineY), and this member's `groundY` IS the scene's
 * groundLineY — by construction, not by rounding. The mirror applies
 * to outlines AND joints (x only; y is never mirrored).
 *
 * With a member `yOff` (SPEC-POSES-PLUS — set by story sampling,
 * never in a still scene) the translate's y gains the offset
 * unscaled: T = (x, groundLineY + yOff - s * rig.groundY), the
 * ground point lands on (x, groundLineY + yOff), and this member's
 * `groundY` reports groundLineY + yOff.
 */
export interface PlacedCharacter {
  /** The cast member's id, copied from CastMember.id. */
  id: string;
  /**
   * The RESOLVED CharacterSpec this member was assembled from (the
   * preset's spec when the member referenced a preset id, else the
   * inline spec). Carried on the placed rig because renderers need
   * it as the paint source — an AssembledCharacter deliberately
   * carries no spec or colours (ASSEMBLY ruling; INTEGRATION-SCENE
   * ruling 2). It is the spec BEFORE placement: placement never
   * writes stage coordinates into it.
   */
  character: CharacterSpec;
  /** Stage-space outlines per part (the rig's CharacterOutlines, placed). */
  outlines: CharacterOutlines;
  /** Stage-space joints / anchors (the rig's CharacterJoints, placed). */
  joints: CharacterJoints;
  /** The scene's groundLineY plus the member's yOff (0 in still scenes) — see the placement law above. */
  groundY: number;
  /** Bounding box over this member's placed outlines, stage space. */
  bbox: CharacterBBox;
}

/**
 * One prop primitive after placement, in STAGE space (SPEC-PROPS):
 * +y DOWN, rects by their TOP-LEFT corner. The placed shape and the
 * transform that produces it are owned by src/props/place.ts —
 * re-exported here so scene consumers keep one import site.
 */
export type { PlacedPropPrimitive } from '../props/place';

/**
 * One prop after placement: its kind's primitives realised in stage
 * space by the SPEC-PROPS placement transform. Everything computed,
 * nothing authored beyond the placement it came from.
 */
export interface PlacedProp {
  /** The placement's id, copied from PropPlacement.id. */
  id: string;
  /** The prop kind id, copied from PropPlacement.kind. */
  kind: string;
  /** The layer this prop draws on (placement layer, default 'back'). */
  layer: PropLayer;
  /** Stage-space primitives, in the kind's authored primitive order. */
  primitives: PlacedPropPrimitive[];
}

/**
 * Paint order for a scene, back to front: the literal entry
 * 'background' first (all SceneShapes, in array order), then one
 * entry 'prop:<id>' per BACK prop in authored order, then one entry
 * per cast member — the member's id — in authored cast order, so
 * later members draw in front of earlier ones, then one 'prop:<id>'
 * entry per FRONT prop in authored order. A scene with no props
 * spells exactly ['background', ...castIds], as before. Each
 * member's own parts keep the character drawOrder from the assembly
 * batch. Renderers draw in exactly this order and never re-sort.
 */
export type SceneDrawOrder = string[];

/**
 * The output of assembling a SceneSpec: a complete, render-ready
 * scene in stage space. Both backends must produce this identically
 * from the same SceneSpec (parity tolerance per the batch gates).
 */
export interface SceneRig {
  /** The scene's name, copied from SceneSpec.name. */
  name: string;
  /** Stage size in rig units, copied from SceneSpec.stage. */
  stage: StageSize;
  /** The authored ground line, copied from SceneSpec.groundLineY. */
  groundLineY: number;
  /** Background geometry in stage space, back to front (see SceneShape). */
  background: SceneShape[];
  /**
   * Placed BACK props (layer 'back', the default), in authored
   * order — drawn after the background, before the cast. Empty when
   * the scene authors no back props.
   */
  backProps: PlacedProp[];
  /** Placed cast members, in authored cast order (see PlacedCharacter). */
  cast: PlacedCharacter[];
  /**
   * Placed FRONT props (layer 'front'), in authored order — drawn
   * after the cast. Empty when the scene authors no front props.
   */
  frontProps: PlacedProp[];
  /** Back-to-front paint order: 'background', back props, cast ids, front props (see SceneDrawOrder). */
  drawOrder: SceneDrawOrder;
  /**
   * The scene's weather, copied from SceneSpec.weather
   * (SPEC-WEATHER §1); absent when the scene authors none.
   * Renderers read it from the rig (sampled frames included) and
   * derive the screen-space elements for time t via
   * scene/weather.ts weatherElements.
   */
  weather?: WeatherKind;
  /**
   * The scene's weather intensity, copied from
   * SceneSpec.weatherIntensity (SPEC-REFINEMENTS §1); absent =
   * normal. Renderers pass it to weatherElements beside the kind.
   */
  weatherIntensity?: WeatherIntensity;
}
