/**
 * storyforge / character-builder — scene: authored example scenes.
 *
 * UNVERIFIED — CI pending.
 *
 * The two built-in example scenes (SPEC-SCENE.md, "Example scenes —
 * authored data, exactly these"). They are the reference castings the
 * scene batch is proven against: if these two scenes assemble and
 * ground-snap identically in both backends, the scene model works.
 *
 * Characters and poses are referenced BY ID ONLY — preset ids from
 * src/character/presets.ts ('regular-adult', 'kid', 'broad-worker')
 * and pose ids from src/character/poses.ts. SPEC-SCENE.md names the
 * poses WAVE_RIGHT / REST / STEP; the pose library's canonical ids
 * are the kebab-case strings 'wave-right' / 'rest' / 'step', and
 * those are what is authored here. Nothing is inlined: resolving an
 * id to a CharacterSpec / CharacterPose is the assembly layer's job,
 * so an example scene can never drift from the preset or pose it
 * names — identity consistency holds by construction.
 *
 * Stage for both scenes is the default 1080 x 1920 (9:16 portrait).
 * groundLineY is authored per scene and every cast member's own
 * groundY snaps onto it exactly (SPEC-SCENE.md placement law);
 * horizonY equals groundLineY in both scenes, so the characters stand
 * on the visible horizon line.
 *
 * getExampleScene() returns a FRESH deep copy on every call — scene
 * assembly and authoring may annotate or copy specs, and a shared
 * cached scene would leak mutations between episodes. This file
 * holds data and lookup only — no geometry, no rendering, no
 * Three.js import.
 */

import type { SceneSpec } from './types';

/** The two built-in example scene ids (SPEC-SCENE.md, exactly these). */
export type ExampleSceneId = 'first-meeting' | 'worker-at-dawn';

/**
 * first-meeting — an adult waves; a kid faces them.
 *
 * Horizon background: sky #BFE7FF over ground #8ED081, horizon at the
 * ground line (1500), sun at (880, 260) r 90 in #FFD93D.
 * Cast, in authored (draw) order:
 *   'adult' — preset 'regular-adult', pose 'wave-right', x 340,
 *             facing right (the default, so the field is omitted).
 *   'kid'   — preset 'kid', pose 'rest', x 700, facing LEFT (toward
 *             the adult; the whole rig mirrors, SPEC-SCENE.md).
 * Both at scale 1 (default, omitted).
 */
export const FIRST_MEETING: SceneSpec = {
  name: 'first-meeting',
  stage: { width: 1080, height: 1920 },
  groundLineY: 1500,
  background: {
    kind: 'horizon',
    sky: '#BFE7FF',
    ground: '#8ED081',
    horizonY: 1500,
    sun: { x: 880, y: 260, r: 90, colour: '#FFD93D' },
  },
  cast: [
    { id: 'adult', character: 'regular-adult', pose: 'wave-right', x: 340 },
    { id: 'kid', character: 'kid', pose: 'rest', x: 700, facing: 'left' },
  ],
};

/**
 * worker-at-dawn — the broad worker mid-step in warm morning light.
 *
 * Horizon background: sky #FFE3B3 over ground #B08968, horizon at the
 * ground line (1450), no sun. Cast:
 *   'worker' — preset 'broad-worker' (the one shod preset: shoe
 *              feet), pose 'step', x 540, facing right and scale 1
 *              (both defaults, omitted). The drawn-sole ground law
 *              still lands the worker exactly on groundLineY.
 */
export const WORKER_AT_DAWN: SceneSpec = {
  name: 'worker-at-dawn',
  stage: { width: 1080, height: 1920 },
  groundLineY: 1450,
  background: {
    kind: 'horizon',
    sky: '#FFE3B3',
    ground: '#B08968',
    horizonY: 1450,
  },
  cast: [{ id: 'worker', character: 'broad-worker', pose: 'step', x: 540 }],
};

/** The example scene registry, keyed by scene id (= scene name). */
export const EXAMPLE_SCENES: ReadonlyMap<ExampleSceneId, SceneSpec> = new Map<
  ExampleSceneId,
  SceneSpec
>([
  ['first-meeting', FIRST_MEETING],
  ['worker-at-dawn', WORKER_AT_DAWN],
]);

/** True when `id` names a built-in example scene. */
export function hasExampleScene(id: string): id is ExampleSceneId {
  return EXAMPLE_SCENES.has(id as ExampleSceneId);
}

/** The built-in example scene ids, in authored order. */
export function listExampleSceneIds(): ExampleSceneId[] {
  return [...EXAMPLE_SCENES.keys()];
}

/**
 * The named example scene as a FRESH deep copy (see header: no shared
 * cached scene, so callers can never mutate the authored data).
 * Throws on an unknown id — fail before render, never fall back to a
 * different scene silently.
 */
export function getExampleScene(id: ExampleSceneId): SceneSpec {
  const scene = EXAMPLE_SCENES.get(id);
  if (!scene) {
    throw new Error(
      `unknown example scene id '${id}' (known: ${listExampleSceneIds().join(', ')})`,
    );
  }
  return JSON.parse(JSON.stringify(scene)) as SceneSpec;
}

/** Every built-in example scene, each a fresh deep copy, in authored order. */
export function listExampleScenes(): SceneSpec[] {
  return listExampleSceneIds().map((id) => getExampleScene(id));
}
