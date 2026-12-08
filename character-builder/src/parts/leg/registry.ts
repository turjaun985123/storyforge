/**
 * storyforge / character-builder — leg part: leg-type registry.
 *
 * UNVERIFIED — CI pending.
 *
 * Maps every LegTypeId to a descriptor carrying that type's default
 * parameters and its length / thickness multipliers (SPEC-LEGS.md,
 * "Types"). The outline geometry itself lives in the geometry layer:
 * each type there is a pure function from a LegSpec to outline points,
 * applying the canonical FK and the tapered width profile along the
 * leg path. This file holds data and lookup only — no rendering, no
 * Three.js import.
 *
 * Effective-values law (SPEC-LEGS.md): the defaults stored here are
 * already effective values — the multipliers below are applied ONCE,
 * here at creation time, and the geometry layer must never re-apply
 * them to a LegSpec.
 */

import type { LegJoints, LegSide, LegSpec, LegTypeId } from './types';

/** Default shape / pose parameters for one leg type. */
export interface LegTypeDefaults {
  /** Hip-to-knee length in rig units (spec range 50..115). */
  thighLength: number;
  /** Knee-to-ankle length in rig units (spec range 48..110). */
  shinLength: number;
  /** Base half-width at the hip in rig units (spec range 6..17). */
  thickness: number;
  /** Thigh angle in degrees (spec range -15..60); 0 = straight down. */
  hipAngle: number;
  /** Knee bend in degrees (spec range -10..120); 0 = straight. */
  kneeBend: number;
  /** Hex colour, e.g. '#FFFFFF'. */
  fill: string;
  /** Hex colour. */
  outline: string;
  /** Outline stroke width in rig units. */
  outlineWidth: number;
}

/**
 * Length / thickness multipliers for one leg type (SPEC-LEGS.md,
 * canonical): a type's default thighLength, shinLength and thickness
 * are the shared base defaults (85 / 82 / 10) scaled by these
 * multipliers. Exception: 'kid' — the spec pins absolute defaults
 * (thigh 56, shin 52, thickness 8.5), which are what the descriptor
 * carries; its multipliers are recorded for profile use, not re-derived.
 */
export interface LegMultipliers {
  /** Multiplier on the base thigh length (85). */
  thigh: number;
  /** Multiplier on the base shin length (82). */
  shin: number;
  /** Multiplier on the base thickness (10). */
  thickness: number;
}

/** One registry entry: identity, defaults, and multipliers for a leg type. */
export interface LegTypeDescriptor {
  id: LegTypeId;
  /** Short human-readable name, e.g. 'Regular'. */
  label: string;
  /** One-line description of the limb's build and its typical use. */
  description: string;
  defaults: LegTypeDefaults;
  multipliers: LegMultipliers;
}

const BASE_DEFAULTS: LegTypeDefaults = {
  thighLength: 85,
  shinLength: 82,
  thickness: 10,
  hipAngle: 8,
  kneeBend: 0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

function descriptor(
  id: LegTypeId,
  label: string,
  description: string,
  defaults: Partial<LegTypeDefaults>,
  multipliers: LegMultipliers,
): LegTypeDescriptor {
  return {
    id,
    label,
    description,
    defaults: { ...BASE_DEFAULTS, ...defaults },
    multipliers,
  };
}

const BUILT_IN_DESCRIPTORS: readonly LegTypeDescriptor[] = [
  descriptor(
    'slim',
    'Slim',
    'Same leg length as regular but thin; wiry, younger or lightly built characters.',
    { thickness: 7.8 },
    { thigh: 1.0, shin: 1.0, thickness: 0.78 },
  ),
  descriptor(
    'regular',
    'Regular',
    'Plain average leg; the default, most neutral stickman limb.',
    {},
    { thigh: 1.0, shin: 1.0, thickness: 1.0 },
  ),
  descriptor(
    'long',
    'Long',
    'Extra length on both bones, slightly thin; tall or lanky characters.',
    { thighLength: 98.6, shinLength: 96.76, thickness: 9.2 },
    { thigh: 1.16, shin: 1.18, thickness: 0.92 },
  ),
  descriptor(
    'muscular',
    'Muscular',
    'Near-regular length but much thicker; strong, heavy characters.',
    { thighLength: 83.3, shinLength: 78.72, thickness: 14.2 },
    { thigh: 0.98, shin: 0.96, thickness: 1.42 },
  ),
  descriptor(
    'kid',
    'Kid',
    'Short leg, child proportions; absolute defaults pinned by the spec (thigh 56, shin 52, thickness 8.5).',
    { thighLength: 56, shinLength: 52, thickness: 8.5 },
    { thigh: 0.6588, shin: 0.6341, thickness: 0.85 },
  ),
  descriptor(
    'elder-thin',
    'Elder Thin',
    'Near-regular length, very thin; frail or elder characters.',
    { thighLength: 82.45, shinLength: 78.72, thickness: 6.8 },
    { thigh: 0.97, shin: 0.96, thickness: 0.68 },
  ),
];

const registry = new Map<LegTypeId, LegTypeDescriptor>(
  BUILT_IN_DESCRIPTORS.map((entry) => [entry.id, entry]),
);

/** The live registry map: leg type id -> descriptor. */
export const LEG_TYPE_REGISTRY: ReadonlyMap<LegTypeId, LegTypeDescriptor> =
  registry;

/**
 * Register a leg type descriptor. Replaces any existing descriptor
 * with the same id, so project-specific variants can override a
 * built-in type. Returns the descriptor that was stored.
 */
export function registerLegType(entry: LegTypeDescriptor): LegTypeDescriptor {
  registry.set(entry.id, entry);
  return entry;
}

/**
 * Look up the descriptor for a leg type id.
 * Throws on an unknown id: an unregistered type is an authoring error
 * and must fail before render, not silently fall back to another shape.
 */
export function getLegType(id: LegTypeId): LegTypeDescriptor {
  const entry = registry.get(id);
  if (entry === undefined) {
    throw new Error(`Unknown leg type: ${id}`);
  }
  return entry;
}

/** True when a descriptor is registered for the given leg type id. */
export function hasLegType(id: LegTypeId): boolean {
  return registry.has(id);
}

/** All registered leg type descriptors, in registration order. */
export function listLegTypes(): LegTypeDescriptor[] {
  return [...registry.values()];
}

/** All registered leg type ids, in registration order. */
export function listLegTypeIds(): LegTypeId[] {
  return [...registry.keys()];
}

/**
 * Canonical FK (SPEC-LEGS.md) applied to a set of default parameters,
 * used only to seed a default spec's joints: hip at the local origin,
 * knee / ankle along the two bone directions (shin angle =
 * hipAngle - kneeBend, per the sign law), footAnchor a 6-unit stub
 * past the ankle. The geometry layer recomputes exact joints from
 * the full spec; these values are not authoritative.
 */
function seedJoints(defaults: LegTypeDefaults): LegJoints {
  const thighRad = (defaults.hipAngle * Math.PI) / 180;
  const shinRad = ((defaults.hipAngle - defaults.kneeBend) * Math.PI) / 180;
  const dirThigh = { x: Math.sin(thighRad), y: Math.cos(thighRad) };
  const dirShin = { x: Math.sin(shinRad), y: Math.cos(shinRad) };
  const hip = { x: 0, y: 0 };
  const knee = {
    x: hip.x + dirThigh.x * defaults.thighLength,
    y: hip.y + dirThigh.y * defaults.thighLength,
  };
  const ankle = {
    x: knee.x + dirShin.x * defaults.shinLength,
    y: knee.y + dirShin.y * defaults.shinLength,
  };
  const footAnchor = { x: ankle.x + dirShin.x * 6, y: ankle.y + dirShin.y * 6 };
  return { hip, knee, ankle, footAnchor };
}

/**
 * Build a complete default LegSpec for a leg type: the descriptor's
 * default shape / pose parameters, with joints seeded by the canonical
 * FK. The side defaults to 'right'; `overrides` are shallow-merged
 * over the result (a `joints` override replaces the seeded joints
 * wholesale). The (id, overrides) form mirrors the head / torso
 * registries' create functions.
 */
export function createDefaultLegSpec(id: LegTypeId, overrides?: Partial<LegSpec>): LegSpec;
export function createDefaultLegSpec(
  id: LegTypeId,
  side: LegSide,
  overrides?: Partial<LegSpec>,
): LegSpec;
export function createDefaultLegSpec(
  id: LegTypeId,
  sideOrOverrides: LegSide | Partial<LegSpec> = 'right',
  maybeOverrides: Partial<LegSpec> = {},
): LegSpec {
  const side: LegSide =
    typeof sideOrOverrides === 'string' ? sideOrOverrides : 'right';
  const overrides: Partial<LegSpec> =
    typeof sideOrOverrides === 'string' ? maybeOverrides : sideOrOverrides;
  const { defaults } = getLegType(id);
  const spec: LegSpec = {
    type: id,
    side,
    thighLength: defaults.thighLength,
    shinLength: defaults.shinLength,
    thickness: defaults.thickness,
    hipAngle: defaults.hipAngle,
    kneeBend: defaults.kneeBend,
    fill: defaults.fill,
    outline: defaults.outline,
    outlineWidth: defaults.outlineWidth,
    joints: seedJoints(defaults),
  };
  return { ...spec, ...overrides };
}
