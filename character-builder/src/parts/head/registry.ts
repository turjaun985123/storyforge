/**
 * storyforge / character-builder — head part: head-type registry.
 *
 * UNVERIFIED — CI pending.
 *
 * Maps every HeadTypeId to a descriptor carrying that type's default
 * parameters and default face-placement hints (SPEC-HEAD.md, "Head type
 * registry"). The outline geometry itself lives in the geometry layer:
 * each type there is a pure function from (radius, squashX, squashY) to
 * outline points. This file holds data and lookup only — no rendering,
 * no Three.js import.
 */

import type {
  FaceSpec,
  HeadAnchors,
  HeadSpec,
  HeadTypeId,
} from './types';

/** Default shape parameters for one head type. */
export interface HeadTypeDefaults {
  /** Base radius in rig units (spec range 40..80). */
  radius: number;
  /** Vertical scale (spec range 0.65..1.10). */
  squashY: number;
  /** Horizontal scale (spec range 0.80..1.25). */
  squashX: number;
  /** Hex colour, e.g. '#FFFFFF'. */
  fill: string;
  /** Hex colour. */
  outline: string;
  /** Outline stroke width in rig units. */
  outlineWidth: number;
}

/**
 * Default face placement for one head type: the starting FaceSpec a new
 * character of this type gets before any expression is applied.
 */
export interface HeadTypeFaceHints {
  eyes: Pick<FaceSpec['eyes'], 'spacing' | 'y'>;
  mouth: Pick<FaceSpec['mouth'], 'width' | 'y'>;
  brows: Pick<FaceSpec['brows'], 'y'>;
}

/** One registry entry: identity, defaults, and face hints for a head type. */
export interface HeadTypeDescriptor {
  id: HeadTypeId;
  /** Short human-readable name, e.g. 'Round'. */
  label: string;
  /** One-line description of the silhouette and its typical use. */
  description: string;
  defaults: HeadTypeDefaults;
  faceHints: HeadTypeFaceHints;
}

const BASE_DEFAULTS: HeadTypeDefaults = {
  radius: 60,
  squashY: 1.0,
  squashX: 1.0,
  fill: '#FFFFFF',
  outline: '#111111',
  outlineWidth: 5,
};

const BASE_FACE_HINTS: HeadTypeFaceHints = {
  eyes: { spacing: 0.38, y: -0.1 },
  mouth: { width: 0.42, y: 0.38 },
  brows: { y: -0.38 },
};

function descriptor(
  id: HeadTypeId,
  label: string,
  description: string,
  defaults: Partial<HeadTypeDefaults>,
  faceHints: {
    eyes?: Partial<HeadTypeFaceHints['eyes']>;
    mouth?: Partial<HeadTypeFaceHints['mouth']>;
    brows?: Partial<HeadTypeFaceHints['brows']>;
  } = {},
): HeadTypeDescriptor {
  return {
    id,
    label,
    description,
    defaults: { ...BASE_DEFAULTS, ...defaults },
    faceHints: {
      eyes: { ...BASE_FACE_HINTS.eyes, ...faceHints.eyes },
      mouth: { ...BASE_FACE_HINTS.mouth, ...faceHints.mouth },
      brows: { ...BASE_FACE_HINTS.brows, ...faceHints.brows },
    },
  };
}

const BUILT_IN_DESCRIPTORS: readonly HeadTypeDescriptor[] = [
  descriptor(
    'round',
    'Round',
    'Plain circle head; the default, most readable stickman silhouette.',
    {},
  ),
  descriptor(
    'oval-tall',
    'Oval Tall',
    'Vertically stretched oval; taller, slimmer characters.',
    { squashY: 1.1, squashX: 0.9 },
    { eyes: { y: -0.14 }, mouth: { y: 0.42 }, brows: { y: -0.42 } },
  ),
  descriptor(
    'wide-flat',
    'Wide Flat',
    'Horizontally stretched, flattened oval; broad, squat characters.',
    { squashY: 0.8, squashX: 1.15 },
    { eyes: { spacing: 0.42, y: -0.06 }, mouth: { y: 0.32 }, brows: { y: -0.32 } },
  ),
  descriptor(
    'round-square',
    'Round Square',
    'Squarish head with generously rounded corners; blocky, sturdy feel.',
    { squashY: 0.95, squashX: 1.05 },
    { eyes: { spacing: 0.4 }, mouth: { width: 0.46 } },
  ),
  descriptor(
    'pear',
    'Pear',
    'Narrower crown widening toward the jaw; soft, heavy-chinned feel.',
    { squashY: 1.05, squashX: 0.95 },
    { eyes: { y: -0.18 }, mouth: { y: 0.34 }, brows: { y: -0.44 } },
  ),
  descriptor(
    'long',
    'Long',
    'Elongated vertical head; lanky, solemn characters.',
    { squashY: 1.1, squashX: 0.85 },
    { eyes: { spacing: 0.34, y: -0.18 }, mouth: { y: 0.46 }, brows: { y: -0.46 } },
  ),
];

const registry = new Map<HeadTypeId, HeadTypeDescriptor>(
  BUILT_IN_DESCRIPTORS.map((entry) => [entry.id, entry]),
);

/** The live registry map: head type id -> descriptor. */
export const HEAD_TYPE_REGISTRY: ReadonlyMap<HeadTypeId, HeadTypeDescriptor> =
  registry;

/**
 * Register a head type descriptor. Replaces any existing descriptor with
 * the same id, so project-specific variants can override a built-in type.
 * Returns the descriptor that was stored.
 */
export function registerHeadType(
  entry: HeadTypeDescriptor,
): HeadTypeDescriptor {
  registry.set(entry.id, entry);
  return entry;
}

/**
 * Look up the descriptor for a head type id.
 * Throws on an unknown id: an unregistered type is an authoring error and
 * must fail before render, not silently fall back to another shape.
 */
export function getHeadType(id: HeadTypeId): HeadTypeDescriptor {
  const entry = registry.get(id);
  if (entry === undefined) {
    throw new Error(`Unknown head type: ${id}`);
  }
  return entry;
}

/** True when a descriptor is registered for the given head type id. */
export function hasHeadType(id: HeadTypeId): boolean {
  return registry.has(id);
}

/** All registered head type descriptors, in registration order. */
export function listHeadTypes(): HeadTypeDescriptor[] {
  return [...registry.values()];
}

/** All registered head type ids, in registration order. */
export function listHeadTypeIds(): HeadTypeId[] {
  return [...registry.keys()];
}

/**
 * Ellipse-approximation anchors for a shape, used only to seed a default
 * spec. The geometry layer recomputes exact anchors from the sampled
 * outline of the concrete head type; these values are not authoritative.
 */
function seedAnchors(radius: number, squashX: number, squashY: number): HeadAnchors {
  const rx = radius * squashX;
  const ry = radius * squashY;
  return {
    top: { x: 0, y: -ry },
    left: { x: -rx, y: 0 },
    right: { x: rx, y: 0 },
    chin: { x: 0, y: ry },
    neck: { x: 0, y: ry },
    faceCentre: { x: 0, y: 0 },
  };
}

/**
 * Build a complete default HeadSpec for a head type: the descriptor's
 * default shape parameters plus a neutral default face placed from the
 * descriptor's face hints. `overrides` are shallow-merged over the result
 * (a `face` or `anchors` override replaces the default wholesale).
 */
export function createDefaultHeadSpec(
  id: HeadTypeId,
  overrides: Partial<HeadSpec> = {},
): HeadSpec {
  const { defaults, faceHints } = getHeadType(id);
  const spec: HeadSpec = {
    type: id,
    radius: defaults.radius,
    squashY: defaults.squashY,
    squashX: defaults.squashX,
    fill: defaults.fill,
    outline: defaults.outline,
    outlineWidth: defaults.outlineWidth,
    face: {
      eyes: {
        style: 'dot',
        openness: 1,
        gazeX: 0,
        gazeY: 0,
        spacing: faceHints.eyes.spacing,
        y: faceHints.eyes.y,
      },
      mouth: {
        style: 'smile',
        openness: 0,
        width: faceHints.mouth.width,
        y: faceHints.mouth.y,
      },
      brows: {
        style: 'neutral',
        raise: 0,
        y: faceHints.brows.y,
      },
    },
    anchors: seedAnchors(defaults.radius, defaults.squashX, defaults.squashY),
  };
  return { ...spec, ...overrides };
}
