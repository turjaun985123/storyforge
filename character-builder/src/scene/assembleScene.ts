// UNVERIFIED — CI pending
// storyforge / character-builder — SCENE batch, the assembler:
// assembleScene(spec) -> a complete STAGE-SPACE rig.
//
// One SceneSpec in, one SceneRig out: background shapes as stage-space
// geometry, and every cast member assembled (character/assemble) and
// placed (scene/place: ground-snapped, scaled, facing-mirrored) in
// stage space, in authored order. This is the single entry point both
// backends (Three.js preview, wgpu/Rust final) mirror — the Rust
// scene.rs reproduces THIS module's composition.
//
// Composition law: this module derives NO geometry of its own.
//   character  assembleCharacter (character/assemble) — body-space rig
//   placement  placeCharacter (scene/place) — the canonical placement
//              law: T = (x, groundLineY - s * rig.groundY), mirror x
//              only for facing 'left'; the ground point lands EXACTLY
//              on (member.x, scene groundLineY)
//   background buildBackground (scene/background) — flat / horizon /
//              room shapes in stage space, painter's order (a room
//              threads through exactly like a horizon: two band
//              rects from buildBackground, never a sun)
// What lives here is only RESOLUTION and ORCHESTRATION: turning a
// cast member's preset-id / pose-id references into the specs and
// poses the assembly consumes, checking cast-id uniqueness, and
// assembling the SceneRig in authored order.
//
// Resolution law: a cast member's `character` is either a preset id
// (string -> character/presets getPreset, which throws on an unknown
// id) or an inline CharacterSpec used as-is. `pose` is either a pose
// id (string -> character/poses getPose), an inline CharacterPose, or
// absent -> REST_POSE. Pose ids are the pose library's kebab-case ids
// ('rest', 'wave-right', 'step', ...); the SPEC-SCENE prose spellings
// (REST, WAVE_RIGHT, STEP) are accepted as runtime aliases by
// normalising case and underscores before lookup. An unknown pose id
// throws — never a silent fallback.
//
// Cast ids must be unique in a scene: a duplicate id throws BEFORE
// any assembly work, with the duplicated id named in the message.
//
// Draw order (SPEC-SCENE + SPEC-PROPS): background first, then
// BACK props, then cast in authored order — later members stand in
// front of earlier ones — then FRONT props. SceneRig.drawOrder
// spells this out as ['background', ...'prop:<id>' (back),
// ...castIds, ...'prop:<id>' (front)] and the `cast` array itself
// is kept in authored order. A scene with no props spells exactly
// ['background', ...castIds], as before.
//
// Background shape spelling (INTEGRATION-SCENE.md ruling 1): the
// canonical SceneShape is scene/types' (rects with `width` /
// `height` and a `role`); scene/background returns THAT shape
// directly, so the shapes buildBackground emits go into the rig
// untouched — there is no adapter seam.

import { assembleCharacter } from '../character/assemble';
import { getPreset } from '../character/presets';
import type { CharacterPresetId } from '../character/presets';
import { getPose, hasPose } from '../character/poses';
import type { PoseId } from '../character/poses';
import { REST_POSE } from '../character/types';
import type { CharacterPose, CharacterSpec } from '../character/types';
import { placeProp } from '../props/place';
import { buildBackground } from './background';
import { placeCharacter } from './place';
import type {
  CastMember,
  PlacedProp,
  PropPlacement,
  SceneRig,
  SceneSpec,
} from './types';

// ---------------------------------------------------------------------------
// Resolution helpers
// ---------------------------------------------------------------------------

/**
 * Resolve a cast member's `character` field to a CharacterSpec: a
 * string is a preset id (getPreset throws on an unknown id, with the
 * id named); anything else is an inline CharacterSpec, used as-is.
 * Presets build a FRESH spec per call, so scenes never share specs.
 */
export function resolveCharacter(member: CastMember): CharacterSpec {
  if (typeof member.character === 'string') {
    return getPreset(member.character as CharacterPresetId);
  }
  return member.character;
}

/**
 * Resolve a cast member's `pose` field to a CharacterPose: absent ->
 * REST_POSE; a string is a pose id in the pose library (kebab-case
 * ids, with the SPEC-SCENE prose spellings REST / WAVE_RIGHT / STEP
 * accepted via case/underscore normalisation); anything else is an
 * inline CharacterPose, used as-is. An unknown pose id throws.
 */
export function resolvePose(member: CastMember): CharacterPose {
  if (member.pose === undefined) {
    return REST_POSE;
  }
  if (typeof member.pose === 'string') {
    const id = member.pose.toLowerCase().replace(/_/g, '-');
    if (!hasPose(id)) {
      throw new Error(
        `assembleScene: unknown pose id '${member.pose}' for cast member '${member.id}'`,
      );
    }
    return getPose(id as PoseId);
  }
  return member.pose;
}

// ---------------------------------------------------------------------------
// Prop placement (SPEC-PROPS)
// ---------------------------------------------------------------------------

/**
 * Place one authored prop into the rig's PlacedProp wrapper: the
 * geometry itself is props/place's placeProp (the SPEC-PROPS
 * placement transform, local y-up box -> stage-space primitives);
 * this wrapper only attaches the placement's identity (id, kind,
 * layer) that the rig's draw order and renderers address.
 */
export function placeSceneProp(placement: PropPlacement): PlacedProp {
  return {
    id: placement.id,
    kind: placement.kind,
    layer: placement.layer,
    primitives: placeProp(placement),
  };
}

// ---------------------------------------------------------------------------
// Scene assembly
// ---------------------------------------------------------------------------

/**
 * Assemble one scene into stage space.
 *
 * Cast ids are checked for duplicates FIRST — a duplicate throws
 * before any character is assembled, with the duplicated id named.
 * Each member is then resolved (preset id or inline character; pose
 * id, inline pose, or REST), assembled with assembleCharacter, and
 * placed onto the scene's groundLineY by placeCharacter. The
 * returned rig keeps the cast in authored order (later members in
 * front) and spells the paint order out in `drawOrder`.
 *
 * Throws on a duplicate cast id, an unknown preset or pose id, or
 * any error the character assembly itself raises (unknown part type,
 * degenerate part geometry, ...): a broken scene must fail loud,
 * never assemble silently with a member missing.
 */
export function assembleScene(spec: SceneSpec): SceneRig {
  const seen = new Set<string>();
  for (const member of spec.cast) {
    if (seen.has(member.id)) {
      throw new Error(
        `assembleScene: duplicate cast id '${member.id}' in scene '${spec.name}' — ` +
          `cast ids must be unique`,
      );
    }
    seen.add(member.id);
  }

  // Prop ids are their own namespace (SPEC-PROPS: props and members
  // share no namespace), checked the same way: duplicates throw
  // before any placement work, with the duplicated id named.
  const seenProps = new Set<string>();
  for (const prop of spec.props ?? []) {
    if (seenProps.has(prop.id)) {
      throw new Error(
        `assembleScene: duplicate prop id '${prop.id}' in scene '${spec.name}' — ` +
          `prop ids must be unique`,
      );
    }
    seenProps.add(prop.id);
  }

  const cast = spec.cast.map((member) => {
    const character = resolveCharacter(member);
    return placeCharacter(
      assembleCharacter(character, resolvePose(member)),
      member,
      spec.groundLineY,
      character,
    );
  });

  // Props split by layer, authored order kept within each layer:
  // back props paint after the background and before the cast,
  // front props after the cast (SPEC-PROPS draw order).
  const placedProps = (spec.props ?? []).map(placeSceneProp);
  const backProps = placedProps.filter((p) => p.layer === 'back');
  const frontProps = placedProps.filter((p) => p.layer === 'front');

  return {
    name: spec.name,
    stage: { width: spec.stage.width, height: spec.stage.height },
    groundLineY: spec.groundLineY,
    background: buildBackground(spec.background, spec.stage),
    backProps,
    cast,
    frontProps,
    drawOrder: [
      'background',
      ...backProps.map((p) => `prop:${p.id}`),
      ...cast.map((member) => member.id),
      ...frontProps.map((p) => `prop:${p.id}`),
    ],
    // Weather (SPEC-WEATHER §1) is copied through untouched: the
    // rig carries the spec's kind (absent stays absent); the
    // elements themselves are derived per-frame from (kind, t).
    ...(spec.weather !== undefined ? { weather: spec.weather } : {}),
    // Weather intensity (SPEC-REFINEMENTS §1) rides beside the
    // kind the same way: absent stays absent (= normal).
    ...(spec.weatherIntensity !== undefined
      ? { weatherIntensity: spec.weatherIntensity }
      : {}),
  };
}

/** Descriptive alias for assembleScene. */
export const assemble = assembleScene;
