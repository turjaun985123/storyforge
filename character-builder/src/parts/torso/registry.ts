/**
 * storyforge / character-builder — torso part: torso-type registry.
 *
 * UNVERIFIED — CI pending.
 *
 * Maps every TorsoTypeId to a descriptor carrying that type's default
 * parameters and its intrinsic width-profile hints (SPEC-TORSO.md,
 * "Torso types"). The outline geometry itself lives in the geometry
 * layer: each type there is a pure function from a TorsoSpec to outline
 * points, applying the profile at sampled t along the spine
 * (top at t = 0, waist at t = 0.55, bottom at t = 1). This file holds
 * data and lookup only — no rendering, no Three.js import.
 */

import type { TorsoAnchors, TorsoSpec, TorsoTypeId } from './types';

/** Default shape parameters for one torso type. */
export interface TorsoTypeDefaults {
  /** Neck-to-hip distance in rig units (spec range 80..180). */
  length: number;
  /** Shoulder width as a fraction of length (spec range 0.25..0.65). */
  widthTop: number;
  /** Hip width as a fraction of length (spec range 0.20..0.60). */
  widthBottom: number;
  /** Spine forward bend (spec range -0.3..0.6). */
  bend: number;
  /** Sideways lean (spec range -0.3..0.3). */
  lean: number;
  /** Hex colour, e.g. '#FFFFFF'. */
  fill: string;
  /** Hex colour. */
  outline: string;
  /** Outline stroke width in rig units. */
  outlineWidth: number;
}

/**
 * Intrinsic width-profile multipliers for one torso type
 * (SPEC-TORSO.md, canonical): the authored width is interpolated
 * top (t = 0) -> waist (t = 0.55) -> bottom (t = 1) and scaled by
 * these multipliers along the way. `round-belly` additionally adds a
 * gaussian-ish bulge centred at its belly peak (t = 0.62).
 */
export interface TorsoProfileHints {
  /** Width multiplier at the shoulders (t = 0). */
  top: number;
  /** Width multiplier at the waist (t = 0.55). */
  waist: number;
  /** Width multiplier at the hips (t = 1). */
  bottom: number;
  /** Centre of the belly bulge along the spine; only 'round-belly' sets this. */
  bellyPeakT?: number;
}

/** One registry entry: identity, defaults, and profile hints for a torso type. */
export interface TorsoTypeDescriptor {
  id: TorsoTypeId;
  /** Short human-readable name, e.g. 'Regular'. */
  label: string;
  /** One-line description of the silhouette and its typical use. */
  description: string;
  defaults: TorsoTypeDefaults;
  profileHints: TorsoProfileHints;
}

const BASE_DEFAULTS: TorsoTypeDefaults = {
  length: 130,
  widthTop: 0.42,
  widthBottom: 0.34,
  bend: 0,
  lean: 0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

function descriptor(
  id: TorsoTypeId,
  label: string,
  description: string,
  defaults: Partial<TorsoTypeDefaults>,
  profileHints: TorsoProfileHints,
): TorsoTypeDescriptor {
  return {
    id,
    label,
    description,
    defaults: { ...BASE_DEFAULTS, ...defaults },
    profileHints,
  };
}

const BUILT_IN_DESCRIPTORS: readonly TorsoTypeDescriptor[] = [
  descriptor(
    'slim',
    'Slim',
    'Narrow, lightly built torso; slight frame, younger or wiry characters.',
    { length: 135, widthTop: 0.38, widthBottom: 0.3 },
    { top: 0.85, waist: 0.8, bottom: 0.85 },
  ),
  descriptor(
    'regular',
    'Regular',
    'Plain average torso; the default, most neutral stickman body.',
    {},
    { top: 1.0, waist: 0.92, bottom: 0.95 },
  ),
  descriptor(
    'broad',
    'Broad',
    'Wide shoulders and hips; heavy, strong, imposing characters.',
    { length: 132, widthTop: 0.52, widthBottom: 0.4 },
    { top: 1.25, waist: 1.05, bottom: 1.05 },
  ),
  descriptor(
    'round-belly',
    'Round Belly',
    'Soft torso with a belly bulge peaking at t = 0.62; jolly or elder characters.',
    { widthTop: 0.4, widthBottom: 0.36 },
    { top: 0.95, waist: 1.35, bottom: 1.0, bellyPeakT: 0.62 },
  ),
  descriptor(
    'athletic',
    'Athletic',
    'Broad chest tapering hard to a narrow waist; fit, heroic characters.',
    { length: 138, widthTop: 0.5, widthBottom: 0.32 },
    { top: 1.2, waist: 0.78, bottom: 0.9 },
  ),
  descriptor(
    'kid',
    'Kid',
    'Short, straighter torso; child proportions (pair with a shorter length).',
    { length: 85, widthTop: 0.4, widthBottom: 0.34 },
    { top: 0.95, waist: 0.95, bottom: 0.95 },
  ),
];

const registry = new Map<TorsoTypeId, TorsoTypeDescriptor>(
  BUILT_IN_DESCRIPTORS.map((entry) => [entry.id, entry]),
);

/** The live registry map: torso type id -> descriptor. */
export const TORSO_TYPE_REGISTRY: ReadonlyMap<TorsoTypeId, TorsoTypeDescriptor> =
  registry;

/**
 * Register a torso type descriptor. Replaces any existing descriptor
 * with the same id, so project-specific variants can override a
 * built-in type. Returns the descriptor that was stored.
 */
export function registerTorsoType(
  entry: TorsoTypeDescriptor,
): TorsoTypeDescriptor {
  registry.set(entry.id, entry);
  return entry;
}

/**
 * Look up the descriptor for a torso type id.
 * Throws on an unknown id: an unregistered type is an authoring error
 * and must fail before render, not silently fall back to another shape.
 */
export function getTorsoType(id: TorsoTypeId): TorsoTypeDescriptor {
  const entry = registry.get(id);
  if (entry === undefined) {
    throw new Error(`Unknown torso type: ${id}`);
  }
  return entry;
}

/** True when a descriptor is registered for the given torso type id. */
export function hasTorsoType(id: TorsoTypeId): boolean {
  return registry.has(id);
}

/** All registered torso type descriptors, in registration order. */
export function listTorsoTypes(): TorsoTypeDescriptor[] {
  return [...registry.values()];
}

/** All registered torso type ids, in registration order. */
export function listTorsoTypeIds(): TorsoTypeId[] {
  return [...registry.keys()];
}

/**
 * Straight-spine approximation anchors for a shape, used only to seed
 * a default spec: shoulders/hips are placed at ±half the authored width
 * (width fractions are full widths, as a fraction of length), the waist
 * at 55% of the length and the chest at 30%, with the sideways lean
 * shifting the spine linearly toward hipCentre. The geometry layer
 * recomputes exact anchors from the sampled outline and the true spine
 * curve (bend included); these values are not authoritative.
 */
function seedAnchors(defaults: TorsoTypeDefaults): TorsoAnchors {
  const { length, widthTop, widthBottom, lean } = defaults;
  const spineX = (t: number): number => lean * length * t;
  const waistT = 0.55;
  const waistHalfWidth =
    ((widthTop + widthBottom) / 2) * length * 0.5;
  return {
    neck: { x: 0, y: 0 },
    shoulderL: { x: -(widthTop * length) / 2, y: 0 },
    shoulderR: { x: (widthTop * length) / 2, y: 0 },
    hipL: { x: spineX(1) - (widthBottom * length) / 2, y: length },
    hipR: { x: spineX(1) + (widthBottom * length) / 2, y: length },
    hipCentre: { x: spineX(1), y: length },
    waistL: { x: spineX(waistT) - waistHalfWidth, y: waistT * length },
    waistR: { x: spineX(waistT) + waistHalfWidth, y: waistT * length },
    chest: { x: spineX(0.3), y: 0.3 * length },
  };
}

/**
 * Build a complete default TorsoSpec for a torso type: the descriptor's
 * default shape parameters, with anchors seeded by approximation.
 * `overrides` are shallow-merged over the result (an `anchors`
 * override replaces the seeded anchors wholesale).
 */
export function createDefaultTorsoSpec(
  id: TorsoTypeId,
  overrides: Partial<TorsoSpec> = {},
): TorsoSpec {
  const { defaults } = getTorsoType(id);
  const spec: TorsoSpec = {
    type: id,
    length: defaults.length,
    widthTop: defaults.widthTop,
    widthBottom: defaults.widthBottom,
    bend: defaults.bend,
    lean: defaults.lean,
    fill: defaults.fill,
    outline: defaults.outline,
    outlineWidth: defaults.outlineWidth,
    anchors: seedAnchors(defaults),
  };
  return { ...spec, ...overrides };
}
