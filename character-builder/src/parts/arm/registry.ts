/**
 * storyforge / character-builder — arm part: arm-type registry.
 *
 * UNVERIFIED — CI pending.
 *
 * Maps every ArmTypeId to a descriptor carrying that type's default
 * parameters and its length / thickness multipliers (SPEC-ARMS.md,
 * "Types"). The outline geometry itself lives in the geometry layer:
 * each type there is a pure function from an ArmSpec to outline points,
 * applying the canonical FK and the tapered width profile along the
 * arm path. This file holds data and lookup only — no rendering, no
 * Three.js import.
 */

import type { ArmJoints, ArmSide, ArmSpec, ArmTypeId } from './types';

/** Default shape / pose parameters for one arm type. */
export interface ArmTypeDefaults {
  /** Shoulder-to-elbow length in rig units (spec range 45..110). */
  upperLength: number;
  /** Elbow-to-wrist length in rig units (spec range 40..100). */
  foreLength: number;
  /** Base half-width at the shoulder in rig units (spec range 5..16). */
  thickness: number;
  /** Upper-arm angle in degrees (spec range -20..170); 0 = hanging down. */
  shoulderAngle: number;
  /** Elbow bend in degrees (spec range 0..150); 0 = straight. */
  elbowBend: number;
  /** Hex colour, e.g. '#FFFFFF'. */
  fill: string;
  /** Hex colour. */
  outline: string;
  /** Outline stroke width in rig units. */
  outlineWidth: number;
}

/**
 * Length / thickness multipliers for one arm type (SPEC-ARMS.md,
 * canonical): a type's default upperLength, foreLength and thickness
 * are the shared base defaults (78 / 70 / 9) scaled by these
 * multipliers. Exception: 'kid' — the spec additionally pins absolute
 * defaults (upper 54, fore 46), which are what the descriptor carries;
 * its multipliers are recorded for profile use, not re-derived.
 */
export interface ArmMultipliers {
  /** Multiplier on the base upper-arm length (78). */
  upper: number;
  /** Multiplier on the base forearm length (70). */
  fore: number;
  /** Multiplier on the base thickness (9). */
  thickness: number;
}

/** One registry entry: identity, defaults, and multipliers for an arm type. */
export interface ArmTypeDescriptor {
  id: ArmTypeId;
  /** Short human-readable name, e.g. 'Regular'. */
  label: string;
  /** One-line description of the limb's build and its typical use. */
  description: string;
  defaults: ArmTypeDefaults;
  multipliers: ArmMultipliers;
}

const BASE_DEFAULTS: ArmTypeDefaults = {
  upperLength: 78,
  foreLength: 70,
  thickness: 9,
  shoulderAngle: 0,
  elbowBend: 0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

function descriptor(
  id: ArmTypeId,
  label: string,
  description: string,
  defaults: Partial<ArmTypeDefaults>,
  multipliers: ArmMultipliers,
): ArmTypeDescriptor {
  return {
    id,
    label,
    description,
    defaults: { ...BASE_DEFAULTS, ...defaults },
    multipliers,
  };
}

const BUILT_IN_DESCRIPTORS: readonly ArmTypeDescriptor[] = [
  descriptor(
    'slim',
    'Slim',
    'Same reach as regular but thin; wiry, younger or lightly built characters.',
    { thickness: 6.75 },
    { upper: 1.0, fore: 1.0, thickness: 0.75 },
  ),
  descriptor(
    'regular',
    'Regular',
    'Plain average arm; the default, most neutral stickman limb.',
    {},
    { upper: 1.0, fore: 1.0, thickness: 1.0 },
  ),
  descriptor(
    'long',
    'Long',
    'Extra reach on both bones, slightly thin; lanky or ape-like characters.',
    { upperLength: 92.04, foreLength: 80.5, thickness: 8.1 },
    { upper: 1.18, fore: 1.15, thickness: 0.9 },
  ),
  descriptor(
    'muscular',
    'Muscular',
    'Near-regular length but much thicker; strong, heavy characters.',
    { upperLength: 76.44, foreLength: 66.5, thickness: 13.05 },
    { upper: 0.98, fore: 0.95, thickness: 1.45 },
  ),
  descriptor(
    'kid',
    'Kid',
    'Short arm, child proportions; absolute defaults pinned by the spec (upper 54, fore 46).',
    { upperLength: 54, foreLength: 46, thickness: 7.65 },
    { upper: 0.68, fore: 0.65, thickness: 0.85 },
  ),
  descriptor(
    'elder-thin',
    'Elder Thin',
    'Near-regular length, very thin; frail or elder characters.',
    { upperLength: 75.66, foreLength: 66.5, thickness: 5.85 },
    { upper: 0.97, fore: 0.95, thickness: 0.65 },
  ),
];

const registry = new Map<ArmTypeId, ArmTypeDescriptor>(
  BUILT_IN_DESCRIPTORS.map((entry) => [entry.id, entry]),
);

/** The live registry map: arm type id -> descriptor. */
export const ARM_TYPE_REGISTRY: ReadonlyMap<ArmTypeId, ArmTypeDescriptor> =
  registry;

/**
 * Register an arm type descriptor. Replaces any existing descriptor
 * with the same id, so project-specific variants can override a
 * built-in type. Returns the descriptor that was stored.
 */
export function registerArmType(entry: ArmTypeDescriptor): ArmTypeDescriptor {
  registry.set(entry.id, entry);
  return entry;
}

/**
 * Look up the descriptor for an arm type id.
 * Throws on an unknown id: an unregistered type is an authoring error
 * and must fail before render, not silently fall back to another shape.
 */
export function getArmType(id: ArmTypeId): ArmTypeDescriptor {
  const entry = registry.get(id);
  if (entry === undefined) {
    throw new Error(`Unknown arm type: ${id}`);
  }
  return entry;
}

/** True when a descriptor is registered for the given arm type id. */
export function hasArmType(id: ArmTypeId): boolean {
  return registry.has(id);
}

/** All registered arm type descriptors, in registration order. */
export function listArmTypes(): ArmTypeDescriptor[] {
  return [...registry.values()];
}

/** All registered arm type ids, in registration order. */
export function listArmTypeIds(): ArmTypeId[] {
  return [...registry.keys()];
}

/**
 * Canonical FK (SPEC-ARMS.md) applied to a set of default parameters,
 * used only to seed a default spec's joints: shoulder at the local
 * origin, elbow / wrist along the two bone directions, handAnchor a
 * 6-unit stub past the wrist. The geometry layer recomputes exact
 * joints from the full spec; these values are not authoritative.
 */
function seedJoints(defaults: ArmTypeDefaults): ArmJoints {
  const upperRad = (defaults.shoulderAngle * Math.PI) / 180;
  const foreRad = ((defaults.shoulderAngle + defaults.elbowBend) * Math.PI) / 180;
  const dirUpper = { x: Math.sin(upperRad), y: Math.cos(upperRad) };
  const dirFore = { x: Math.sin(foreRad), y: Math.cos(foreRad) };
  const shoulder = { x: 0, y: 0 };
  const elbow = {
    x: shoulder.x + dirUpper.x * defaults.upperLength,
    y: shoulder.y + dirUpper.y * defaults.upperLength,
  };
  const wrist = {
    x: elbow.x + dirFore.x * defaults.foreLength,
    y: elbow.y + dirFore.y * defaults.foreLength,
  };
  const handAnchor = { x: wrist.x + dirFore.x * 6, y: wrist.y + dirFore.y * 6 };
  return { shoulder, elbow, wrist, handAnchor };
}

/**
 * Build a complete default ArmSpec for an arm type: the descriptor's
 * default shape / pose parameters, with joints seeded by the canonical
 * FK. The side defaults to 'right'; `overrides` are shallow-merged
 * over the result (a `joints` override replaces the seeded joints
 * wholesale). The (id, overrides) form mirrors the head / torso
 * registries' create functions.
 */
export function createDefaultArmSpec(id: ArmTypeId, overrides?: Partial<ArmSpec>): ArmSpec;
export function createDefaultArmSpec(
  id: ArmTypeId,
  side: ArmSide,
  overrides?: Partial<ArmSpec>,
): ArmSpec;
export function createDefaultArmSpec(
  id: ArmTypeId,
  sideOrOverrides: ArmSide | Partial<ArmSpec> = 'right',
  maybeOverrides: Partial<ArmSpec> = {},
): ArmSpec {
  const side: ArmSide =
    typeof sideOrOverrides === 'string' ? sideOrOverrides : 'right';
  const overrides: Partial<ArmSpec> =
    typeof sideOrOverrides === 'string' ? maybeOverrides : sideOrOverrides;
  const { defaults } = getArmType(id);
  const spec: ArmSpec = {
    type: id,
    side,
    upperLength: defaults.upperLength,
    foreLength: defaults.foreLength,
    thickness: defaults.thickness,
    shoulderAngle: defaults.shoulderAngle,
    elbowBend: defaults.elbowBend,
    fill: defaults.fill,
    outline: defaults.outline,
    outlineWidth: defaults.outlineWidth,
    joints: seedJoints(defaults),
  };
  return { ...spec, ...overrides };
}
