/**
 * storyforge / character-builder — character assembly: preset registry.
 *
 * UNVERIFIED — CI pending.
 *
 * The built-in characters (SPEC-ASSEMBLY.md, "Presets"; `youngster`
 * added by SPEC-PROPS-PLUS.md §2, Batch 23). A preset
 * IS a character: identity consistency means the same preset id always
 * builds the same combination of part types, so a story can cast
 * `elder` in every scene and get the same person.
 *
 * Every part spec is built through the part registries'
 * createDefault*Spec functions — no part parameters are re-authored
 * here, so the EFFECTIVE-VALUES LAW holds: a preset carries exactly
 * the registry defaults for its chosen types, nothing re-scaled.
 * Side fields are set at creation: armLeft / legLeft are built with
 * side 'left', armRight / legRight with side 'right' (HandSpec and
 * FootSpec carry no side field; the assembly layer mirrors them).
 *
 * Feet: footless is the default law. Only `broad-worker` ships with
 * feet (shoe); every other preset omits footLeft / footRight entirely.
 *
 * getPreset() builds a FRESH CharacterSpec on every call — pose
 * application and authoring copy specs, and a shared cached spec
 * would leak mutations between scenes. This file holds data and
 * lookup only — no geometry, no rendering, no Three.js import.
 */

import { createDefaultHeadSpec } from '../parts/head/registry';
import type { FaceSpec, HeadTypeId } from '../parts/head/types';
import { createDefaultTorsoSpec } from '../parts/torso/registry';
import type { TorsoTypeId } from '../parts/torso/types';
import { createDefaultArmSpec } from '../parts/arm/registry';
import type { ArmTypeId } from '../parts/arm/types';
import { createDefaultHandSpec } from '../parts/hand/registry';
import type { HandTypeId } from '../parts/hand/types';
import { createDefaultLegSpec } from '../parts/leg/registry';
import type { LegTypeId } from '../parts/leg/types';
import { createDefaultFootSpec } from '../parts/foot/registry';
import type { FootTypeId } from '../parts/foot/types';
import type { CharacterSpec } from './types';

/**
 * The built-in preset ids: the six of SPEC-ASSEMBLY.md plus
 * `youngster` (SPEC-PROPS-PLUS.md §2, Batch 23).
 */
export type CharacterPresetId =
  | 'regular-adult'
  | 'kid'
  | 'elder'
  | 'broad-worker'
  | 'round-belly-dad'
  | 'tall-slim'
  | 'youngster';

/**
 * The part-type combination one preset casts. One type per slot:
 * left and right limbs always share a type (they differ only in
 * their side field). `foot` absent = footless.
 */
export interface PresetParts {
  head: HeadTypeId;
  torso: TorsoTypeId;
  arm: ArmTypeId;
  hand: HandTypeId;
  leg: LegTypeId;
  foot?: FootTypeId;
  /**
   * Optional default-face override, carried in the built head spec
   * in place of the head type's registry default face. Only
   * `youngster` sets it (SPEC-PROPS-PLUS.md §2): a preset-level face
   * is how two presets from the same part family stay
   * distinguishable at rest.
   */
  face?: FaceSpec;
}

/** One registry entry: identity, description, and parts for a preset. */
export interface CharacterPresetDescriptor {
  id: CharacterPresetId;
  /** Short human-readable name, e.g. 'Regular Adult'. */
  label: string;
  /** One-line description of the character and its typical casting. */
  description: string;
  /** The part types this preset casts; build via buildPresetSpec. */
  parts: PresetParts;
}

/**
 * Build a complete, fresh CharacterSpec from a part-type combination:
 * every part from its registry's create function, limbs created per
 * side so their side fields are set, feet only when a foot type is
 * given. The spec's `name` is the preset id, so a built character
 * always knows which preset cast it. When `parts.face` is set it
 * replaces the head's registry default face — deep-copied, like
 * every other part, so built specs never share a face object with
 * the descriptor or with each other.
 */
export function buildPresetSpec(
  id: CharacterPresetId,
  parts: PresetParts,
): CharacterSpec {
  const spec: CharacterSpec = {
    name: id,
    head: createDefaultHeadSpec(parts.head),
    torso: createDefaultTorsoSpec(parts.torso),
    armLeft: createDefaultArmSpec(parts.arm, 'left'),
    armRight: createDefaultArmSpec(parts.arm, 'right'),
    handLeft: createDefaultHandSpec(parts.hand),
    handRight: createDefaultHandSpec(parts.hand),
    legLeft: createDefaultLegSpec(parts.leg, 'left'),
    legRight: createDefaultLegSpec(parts.leg, 'right'),
  };
  if (parts.foot !== undefined) {
    spec.footLeft = createDefaultFootSpec(parts.foot);
    spec.footRight = createDefaultFootSpec(parts.foot);
  }
  if (parts.face !== undefined) {
    spec.head.face = {
      eyes: { ...parts.face.eyes },
      mouth: { ...parts.face.mouth },
      brows: { ...parts.face.brows },
    };
  }
  return spec;
}

function descriptor(
  id: CharacterPresetId,
  label: string,
  description: string,
  parts: PresetParts,
): CharacterPresetDescriptor {
  return { id, label, description, parts };
}

const BUILT_IN_DESCRIPTORS: readonly CharacterPresetDescriptor[] = [
  descriptor(
    'regular-adult',
    'Regular Adult',
    'All regular / round defaults; the neutral reference character.',
    { head: 'round', torso: 'regular', arm: 'regular', hand: 'round', leg: 'regular' },
  ),
  descriptor(
    'kid',
    'Kid',
    'Child proportions: kid torso, arms and legs, small round hands, round head.',
    { head: 'round', torso: 'kid', arm: 'kid', hand: 'kid-round', leg: 'kid' },
  ),
  descriptor(
    'elder',
    'Elder',
    'Frail elder: elder-thin arms and legs, slim torso, oval-tall head; footless.',
    { head: 'oval-tall', torso: 'slim', arm: 'elder-thin', hand: 'round', leg: 'elder-thin' },
  ),
  descriptor(
    'broad-worker',
    'Broad Worker',
    'Heavy worker: broad torso, muscular arms and legs; the one preset wearing shoes.',
    {
      head: 'round',
      torso: 'broad',
      arm: 'muscular',
      hand: 'round',
      leg: 'muscular',
      foot: 'shoe',
    },
  ),
  descriptor(
    'round-belly-dad',
    'Round-Belly Dad',
    'Jolly dad build: round-belly torso with regular limbs and a round head.',
    { head: 'round', torso: 'round-belly', arm: 'regular', hand: 'round', leg: 'regular' },
  ),
  descriptor(
    'tall-slim',
    'Tall Slim',
    'Lanky figure: slim torso, long arms, legs, hands and a long head.',
    { head: 'long', torso: 'slim', arm: 'long', hand: 'long', leg: 'long' },
  ),
  // SPEC-PROPS-PLUS.md §2 (Batch 23): the second child. Kid-family
  // parts on an oval-tall head, footless, with a preset-level default
  // face so the two children read differently at rest (Batch-22
  // finding B1). Face derivation: styles per the spec (happy-arc /
  // smile / raised); scalars from the canonical expression combos
  // (happy-arc openness 1, raised raise 0.5 — the `happy` combo's
  // values; smile openness 0 and gaze 0/0 are the registry
  // defaults); placement fields are the oval-tall head registry's
  // face hints, exactly what createDefaultHeadSpec('oval-tall')
  // would place — the override changes the expression worn, never
  // where the features sit.
  descriptor(
    'youngster',
    'Youngster',
    'Second child: kid torso, arms and legs, small round hands, oval-tall head; wears a cheerful default face (happy-arc eyes, raised brows) unlike the kid\u2019s neutral one.',
    {
      head: 'oval-tall',
      torso: 'kid',
      arm: 'kid',
      hand: 'kid-round',
      leg: 'kid',
      face: {
        eyes: { style: 'happy-arc', openness: 1, gazeX: 0, gazeY: 0, spacing: 0.38, y: -0.14 },
        mouth: { style: 'smile', openness: 0, width: 0.42, y: 0.42 },
        brows: { style: 'raised', raise: 0.5, y: -0.42 },
      },
    },
  ),
];

const registry = new Map<CharacterPresetId, CharacterPresetDescriptor>(
  BUILT_IN_DESCRIPTORS.map((entry) => [entry.id, entry]),
);

/** The live registry map: preset id -> descriptor. */
export const CHARACTER_PRESETS: ReadonlyMap<
  CharacterPresetId,
  CharacterPresetDescriptor
> = registry;

/**
 * Register a preset descriptor. Replaces any existing descriptor with
 * the same id, so project-specific casts can override a built-in
 * preset. Returns the descriptor that was stored.
 */
export function registerPreset(
  entry: CharacterPresetDescriptor,
): CharacterPresetDescriptor {
  registry.set(entry.id, entry);
  return entry;
}

/**
 * Look up the descriptor for a preset id.
 * Throws on an unknown id: an unregistered preset is an authoring
 * error and must fail before render, not silently fall back to
 * another character.
 */
export function getPresetDescriptor(
  id: CharacterPresetId,
): CharacterPresetDescriptor {
  const entry = registry.get(id);
  if (entry === undefined) {
    throw new Error(`Unknown character preset: ${id}`);
  }
  return entry;
}

/** True when a descriptor is registered for the given preset id. */
export function hasPreset(id: CharacterPresetId): boolean {
  return registry.has(id);
}

/** All registered preset descriptors, in registration order. */
export function listPresets(): CharacterPresetDescriptor[] {
  return [...registry.values()];
}

/** All registered preset ids, in registration order. */
export function listPresetIds(): CharacterPresetId[] {
  return [...registry.keys()];
}

/**
 * Build the CharacterSpec for a preset id. A fresh spec is built on
 * every call (see the header: no shared cached specs). Throws on an
 * unknown id, via getPresetDescriptor.
 */
export function getPreset(id: CharacterPresetId): CharacterSpec {
  const { parts } = getPresetDescriptor(id);
  return buildPresetSpec(id, parts);
}
