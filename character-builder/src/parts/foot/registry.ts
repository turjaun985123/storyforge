/**
 * storyforge / character-builder — foot part: foot-type registry.
 *
 * UNVERIFIED — CI pending.
 *
 * Maps every FootTypeId to a descriptor carrying that type's default
 * parameters (SPEC-FEET.md, "Shared data model" / "Outline"). The outline
 * geometry itself lives in the geometry layer: each type there is a pure
 * function from a FootSpec to outline points, applying the type's
 * intrinsic superellipse formula (exponent n and ryFactor per
 * SPEC-FEET.md) around the blob centre, with the flat-sole clamp at
 * soleY = height - ANKLE_DROP. This file holds data and lookup only —
 * no rendering, no Three.js import.
 *
 * EFFECTIVE-VALUES LAW (from the ARMS integration): the defaults below
 * are final, effective values — most visibly 'boot' carries its full
 * height (26, shaft included) and 'kid-shoe' its smaller length (19)
 * directly, not as multipliers. Samplers consume spec fields as authored
 * and never re-scale them; anything type-specific that belongs in a spec
 * field is baked in here, at creation time.
 */

import type { FootSpec, FootTypeId } from './types';

/** Default parameters for one foot type — all effective values. */
export interface FootTypeDefaults {
  /** Heel-to-toe length in rig units (spec range 16..40). */
  length: number;
  /** Sole-to-top height at the ankle in rig units (spec range 7..20; 'boot' 26, shaft included). */
  height: number;
  /** Hex colour, e.g. '#FFFFFF'. */
  fill: string;
  /** Hex colour. */
  outline: string;
  /** Outline stroke width in rig units. */
  outlineWidth: number;
}

/** One registry entry: identity and defaults for a foot type. */
export interface FootTypeDescriptor {
  id: FootTypeId;
  /** Short human-readable name, e.g. 'Shoe'. */
  label: string;
  /** One-line description of the foot's shape and its typical use. */
  description: string;
  defaults: FootTypeDefaults;
}

const BASE_DEFAULTS: FootTypeDefaults = {
  length: 27,
  height: 12,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

function descriptor(
  id: FootTypeId,
  label: string,
  description: string,
  defaults: Partial<FootTypeDefaults>,
): FootTypeDescriptor {
  return {
    id,
    label,
    description,
    defaults: { ...BASE_DEFAULTS, ...defaults },
  };
}

const BUILT_IN_DESCRIPTORS: readonly FootTypeDescriptor[] = [
  descriptor(
    'round-toe',
    'Round Toe',
    'Superellipse blob (n = 2.4, ryFactor 0.52); soft rounded bare-shoe silhouette, the most neutral foot.',
    {},
  ),
  descriptor(
    'shoe',
    'Shoe',
    'Superellipse blob (n = 3.0, ryFactor 0.55); flatter, dress-shoe read with a crisper sole line.',
    {},
  ),
  descriptor(
    'sneaker',
    'Sneaker',
    'Superellipse blob (n = 2.8, ryFactor 0.62); chunkier trainer silhouette, taller at the ankle.',
    {},
  ),
  descriptor(
    'boot',
    'Boot',
    'Superellipse blob (n = 2.6, ryFactor 1.05); registry default height 26 (effective value, shaft included) rising above the ankle.',
    { height: 26 },
  ),
  descriptor(
    'kid-shoe',
    'Kid Shoe',
    'Superellipse blob (n = 2.6, ryFactor 0.55); registry default length 19 (effective value, not a multiplier) at child size.',
    { length: 19 },
  ),
  descriptor(
    'sandal',
    'Sandal',
    'Superellipse blob (n = 3.4, ryFactor 0.34); flat, thin open-shoe silhouette hugging the sole line.',
    {},
  ),
];

const registry = new Map<FootTypeId, FootTypeDescriptor>(
  BUILT_IN_DESCRIPTORS.map((entry) => [entry.id, entry]),
);

/** The live registry map: foot type id -> descriptor. */
export const FOOT_TYPE_REGISTRY: ReadonlyMap<FootTypeId, FootTypeDescriptor> =
  registry;

/**
 * Register a foot type descriptor. Replaces any existing descriptor
 * with the same id, so project-specific variants can override a
 * built-in type. Returns the descriptor that was stored.
 */
export function registerFootType(entry: FootTypeDescriptor): FootTypeDescriptor {
  registry.set(entry.id, entry);
  return entry;
}

/**
 * Look up the descriptor for a foot type id.
 * Throws on an unknown id: an unregistered type is an authoring error
 * and must fail before render, not silently fall back to another shape.
 */
export function getFootType(id: FootTypeId): FootTypeDescriptor {
  const entry = registry.get(id);
  if (entry === undefined) {
    throw new Error(`Unknown foot type: ${id}`);
  }
  return entry;
}

/** True when a descriptor is registered for the given foot type id. */
export function hasFootType(id: FootTypeId): boolean {
  return registry.has(id);
}

/** All registered foot type descriptors, in registration order. */
export function listFootTypes(): FootTypeDescriptor[] {
  return [...registry.values()];
}

/** All registered foot type ids, in registration order. */
export function listFootTypeIds(): FootTypeId[] {
  return [...registry.keys()];
}

/**
 * Build a complete default FootSpec for a foot type from the
 * descriptor's effective default values. `overrides` are shallow-merged
 * over the result. Mirrors the head / torso / arm / hand registries'
 * create functions.
 */
export function createDefaultFootSpec(
  id: FootTypeId,
  overrides: Partial<FootSpec> = {},
): FootSpec {
  const { defaults } = getFootType(id);
  const spec: FootSpec = {
    type: id,
    length: defaults.length,
    height: defaults.height,
    fill: defaults.fill,
    outline: defaults.outline,
    outlineWidth: defaults.outlineWidth,
  };
  return { ...spec, ...overrides };
}
