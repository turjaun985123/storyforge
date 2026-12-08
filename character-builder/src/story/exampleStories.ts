/**
 * storyforge / character-builder — story: authored example stories.
 *
 * UNVERIFIED — CI pending.
 *
 * The one built-in example story (SPEC-STORY.md, "Example story —
 * authored, exactly this"): 'the-wave'. It is the reference timeline
 * the story batch is proven against: an adult waves while a kid walks
 * in and stops — if both backends sample this story to the same frame
 * at any t, the timeline model works.
 *
 * The base scene is embedded BY VALUE: getExampleScene('first-
 * meeting') from src/scene/exampleScenes.ts returns a fresh deep
 * copy, and that copy is the story's scene — a story owns its scene
 * data, so editing a standalone scene afterwards can never silently
 * re-stage an authored story. Characters and (non-walk) poses are
 * referenced by id inside the scene / keys exactly as the scene
 * authored them ('regular-adult', 'kid', 'rest', 'wave-right').
 *
 * KID TRACK — WALK KEYS: built by generateWalkKeys from
 * src/story/walk.ts (the canonical SPEC-STORY.md walk helper):
 * { fromX: 940, toX: 700, startT: 0.5, duration: 3, cycles: 2,
 * facing: 'left' } → 4 * 2 + 1 = 9 keys at quarter-cycle boundaries
 * (t 0.5, 0.875, ..., 3.5; x lerped 940 -> 700 across the whole
 * walk; ease 'linear'; facing 'left' on EVERY key, per
 * INTEGRATION-STORY ruling 3). The generator's poses come from
 * walkPose(phase) verbatim — including its floating-point residue
 * at phase 0.5 (sin(π) ≈ 1.2e-16, not an authored exact 0); that is
 * the canonical generator output, not data to clean up by hand.
 *
 * TWO INTEGRATION RULINGS applied here (INTEGRATION-STORY.md,
 * fixture + sampling law win over the spec's loose example prose):
 * 1. Ease placement. A key's ease governs the segment STARTING at
 *    that key, so the adult's smooth segments (0 -> 1.5 rise,
 *    4.5 -> 6 settle) carry ease 'smooth' on the t0 and t4.5 keys —
 *    NOT on t1.5 / t6 as the original example text listed them.
 *    SPEC-STORY.md's example text is amended to match.
 * 2. Kid hold key. The data model requires a track's first key at
 *    t = 0, but the walk starts at t = 0.5 — so the kid track opens
 *    with an explicit hold key { t: 0, pose 'rest', x: 940,
 *    facing: 'left' } (the kid stands at the walk's start point in
 *    the scene pose for the first half-second). The hold key is
 *    authored HERE, in the story — it is NOT baked into
 *    generateWalkKeys.
 *
 * getExampleStory() returns a FRESH deep copy on every call — the
 * sampling law never mutates a story, and callers must not be able
 * to either. This file holds data and lookup only — no sampling, no
 * geometry, no rendering, no Three.js import.
 */

import { getExampleScene } from '../scene/exampleScenes';
import type { StorySpec } from './types';
import { generateWalkKeys } from './walk';

/** The one built-in example story id (SPEC-STORY.md, exactly this). */
export type ExampleStoryId = 'the-wave';

/**
 * the-wave — an adult waves a greeting while a kid walks in and
 * stops in front of them. Scene: first-meeting (by value), 6 seconds.
 *
 * Track 'adult' (4 keys): at rest, waves (smooth), holds the wave,
 * returns to rest (smooth). The eases sit on the STARTING keys of
 * the eased segments (ruling 1): t0 and t4.5. The adult never
 * moves: x 340 is authored on the first key and carries forward;
 * facing/scale stay at the scene's authored values.
 *
 * Track 'kid' (11 keys): the t0 hold key (ruling 2), the 9
 * generateWalkKeys keys (t 0.5..3.5, x 940 -> 700, facing 'left'
 * on every key), then a final key at t 6 — pose 'rest',
 * facing 'left'. Between t 3.5 and t 6 the pose lerps from the
 * walk-end centre pose back to rest while x holds at 700 (carried
 * forward), so the kid settles into the scene's rest stance in
 * front of the adult.
 */
export const THE_WAVE: StorySpec = {
  name: 'the-wave',
  scene: getExampleScene('first-meeting'),
  duration: 6,
  tracks: [
    {
      memberId: 'adult',
      keys: [
        { t: 0, pose: 'rest', x: 340, ease: 'smooth' },
        { t: 1.5, pose: 'wave-right' },
        { t: 4.5, pose: 'wave-right', ease: 'smooth' },
        { t: 6, pose: 'rest' },
      ],
    },
    {
      memberId: 'kid',
      keys: [
        { t: 0, pose: 'rest', x: 940, facing: 'left' },
        ...generateWalkKeys({
          fromX: 940,
          toX: 700,
          startT: 0.5,
          duration: 3,
          cycles: 2,
          facing: 'left',
        }),
        { t: 6, pose: 'rest', facing: 'left' },
      ],
    },
  ],
  // SPEC-DIALOGUE: the-wave predates speech; nobody says anything.
  dialogue: [],
};

/** The example story registry, keyed by story id (= story name). */
export const EXAMPLE_STORIES: ReadonlyMap<ExampleStoryId, StorySpec> = new Map<
  ExampleStoryId,
  StorySpec
>([['the-wave', THE_WAVE]]);

/** True when `id` names a built-in example story. */
export function hasExampleStory(id: string): id is ExampleStoryId {
  return EXAMPLE_STORIES.has(id as ExampleStoryId);
}

/** The built-in example story ids, in authored order. */
export function listExampleStoryIds(): ExampleStoryId[] {
  return [...EXAMPLE_STORIES.keys()];
}

/**
 * The named example story as a FRESH deep copy (see header: no shared
 * cached story, so callers can never mutate the authored data).
 * Throws on an unknown id — fail before render, never fall back to a
 * different story silently.
 */
export function getExampleStory(id: ExampleStoryId): StorySpec {
  const story = EXAMPLE_STORIES.get(id);
  if (!story) {
    throw new Error(
      `unknown example story id '${id}' (known: ${listExampleStoryIds().join(', ')})`,
    );
  }
  return JSON.parse(JSON.stringify(story)) as StorySpec;
}

/** Every built-in example story, each a fresh deep copy, in authored order. */
export function listExampleStories(): StorySpec[] {
  return listExampleStoryIds().map((id) => getExampleStory(id));
}
