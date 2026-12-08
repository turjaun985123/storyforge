/**
 * storyforge / character-builder — hand part: hand-type registry.
 *
 * UNVERIFIED — CI pending.
 *
 * Maps every HandTypeId to a descriptor carrying that type's default
 * parameters (SPEC-HANDS.md, "Shared data model" / "Types"). The outline
 * geometry itself lives in the geometry layer: each type there is a pure
 * function from a HandSpec to outline points, applying the type's
 * intrinsic centre-relative shape formula around the hand centre
 * (0, size * 0.72). This file holds data and lookup only — no rendering,
 * no Three.js import.
 *
 * EFFECTIVE-VALUES LAW (from the ARMS integration): the defaults below
 * are final, effective values — most visibly 'kid-round' carries its
 * smaller size (10) directly, not a multiplier. Samplers consume spec
 * fields as authored and never re-scale them; anything type-specific
 * that belongs in a spec field is baked in here, at creation time.
 */

import type { HandSpec, HandTypeId } from './types';

/** Default parameters for one hand type — all effective values. */
export interface HandTypeDefaults {
  /** Hand radius in rig units (spec range 8..20). */
  size: number;
  /** Horizontal outline scale (spec range 0.8..1.25). */
  squashX: number;
  /** Vertical outline scale (spec range 0.8..1.3). */
  squashY: number;
  /** Hex colour, e.g. '#FFFFFF'. */
  fill: string;
  /** Hex colour. */
  outline: string;
  /** Outline stroke width in rig units. */
  outlineWidth: number;
}

/** One registry entry: identity and defaults for a hand type. */
export interface HandTypeDescriptor {
  id: HandTypeId;
  /** Short human-readable name, e.g. 'Round'. */
  label: string;
  /** One-line description of the hand's shape and its typical use. */
  description: string;
  defaults: HandTypeDefaults;
}

const BASE_DEFAULTS: HandTypeDefaults = {
  size: 13,
  squashX: 1.0,
  squashY: 1.0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

function descriptor(
  id: HandTypeId,
  label: string,
  description: string,
  defaults: Partial<HandTypeDefaults>,
): HandTypeDescriptor {
  return {
    id,
    label,
    description,
    defaults: { ...BASE_DEFAULTS, ...defaults },
  };
}

const BUILT_IN_DESCRIPTORS: readonly HandTypeDescriptor[] = [
  descriptor(
    'round',
    'Round',
    'Plain circular hand, factors 1.0 / 1.0; the default, most neutral stickman hand.',
    {},
  ),
  descriptor(
    'oval',
    'Oval',
    'Ellipse hand, factors 0.88 / 1.12; slightly longer, slimmer hands.',
    {},
  ),
  descriptor(
    'mitten',
    'Mitten',
    'Ellipse 0.95 / 1.05 plus one thumb bump; the only hand with a thumb, still no fingers.',
    {},
  ),
  descriptor(
    'soft-square',
    'Soft Square',
    'Superellipse hand (n = 3.2), factors 1.0 / 1.0; blockier, mitten-glove read.',
    {},
  ),
  descriptor(
    'kid-round',
    'Kid Round',
    'Circular hand at child size; registry default size 10 (effective value, not a multiplier).',
    { size: 10 },
  ),
  descriptor(
    'long',
    'Long',
    'Ellipse hand, factors 0.80 / 1.30; long, narrow hands for lanky characters.',
    {},
  ),
];

const registry = new Map<HandTypeId, HandTypeDescriptor>(
  BUILT_IN_DESCRIPTORS.map((entry) => [entry.id, entry]),
);

/** The live registry map: hand type id -> descriptor. */
export const HAND_TYPE_REGISTRY: ReadonlyMap<HandTypeId, HandTypeDescriptor> =
  registry;

/**
 * Register a hand type descriptor. Replaces any existing descriptor
 * with the same id, so project-specific variants can override a
 * built-in type. Returns the descriptor that was stored.
 */
export function registerHandType(entry: HandTypeDescriptor): HandTypeDescriptor {
  registry.set(entry.id, entry);
  return entry;
}

/**
 * Look up the descriptor for a hand type id.
 * Throws on an unknown id: an unregistered type is an authoring error
 * and must fail before render, not silently fall back to another shape.
 */
export function getHandType(id: HandTypeId): HandTypeDescriptor {
  const entry = registry.get(id);
  if (entry === undefined) {
    throw new Error(`Unknown hand type: ${id}`);
  }
  return entry;
}

/** True when a descriptor is registered for the given hand type id. */
export function hasHandType(id: HandTypeId): boolean {
  return registry.has(id);
}

/** All registered hand type descriptors, in registration order. */
export function listHandTypes(): HandTypeDescriptor[] {
  return [...registry.values()];
}

/** All registered hand type ids, in registration order. */
export function listHandTypeIds(): HandTypeId[] {
  return [...registry.keys()];
}

/**
 * Build a complete default HandSpec for a hand type from the
 * descriptor's effective default values. `overrides` are shallow-merged
 * over the result. Mirrors the head / torso / arm registries' create
 * functions.
 */
export function createDefaultHandSpec(
  id: HandTypeId,
  overrides: Partial<HandSpec> = {},
): HandSpec {
  const { defaults } = getHandType(id);
  const spec: HandSpec = {
    type: id,
    size: defaults.size,
    squashX: defaults.squashX,
    squashY: defaults.squashY,
    fill: defaults.fill,
    outline: defaults.outline,
    outlineWidth: defaults.outlineWidth,
  };
  return { ...spec, ...overrides };
}
