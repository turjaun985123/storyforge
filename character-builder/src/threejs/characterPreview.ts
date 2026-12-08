// storyforge / character-builder — Three.js preview backend: CHARACTER (assembly)
// UNVERIFIED — CI pending
//
// Renders a WHOLE assembled character (SPEC-ASSEMBLY.md) for the browser
// preview: one THREE.Group per render part, added in the assembly's
// `drawOrder` (legs behind the torso hem, feet after legs, arms and hands
// over the torso, head last / on top). This file consumes the ASSEMBLED
// rig — body-space outlines, joints, groundY, height and bbox produced by
// `assembleCharacter` in src/character/assemble.ts — and never recomputes
// part geometry: no FK, no samplers, no attach math live here, so the
// preview shows exactly the points the wgpu backend will draw from the
// same assembled rig (the parity contract of every earlier preview).
//
// Coordinate law (SPEC-ASSEMBLY.md): BODY space, origin = the torso's
// local origin, +x RIGHT, +y DOWN (screen space), units = rig units.
// Three.js is +y UP, so every rig point is converted exactly once, at the
// boundary, by `toThree()` / `rigPos()` (y is negated) — the SINGLE
// y-flip boundary for the whole character, exactly as in legPreview.ts.
// Each part stays a flat 2D painted shape in the XY plane facing +Z —
// grown from the shared part outlines, never a 3D-modelled character
// (charter). Characters are FOOTLESS BY DEFAULT: foot parts simply do
// not appear in `outlines` / `drawOrder` when the spec opts out, and this
// file renders whatever parts the assembly produced, no more.
//
// Ground line: the assembly DERIVES `groundY` (drawn sole line when feet
// are present, otherwise the lower ankle). The preview draws a single
// horizontal line at that height, spanning the character bbox, so a
// reviewer can see the character standing ON the line — it is a review
// aid, not part of the character painting.

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Shared data model — imported from the shared model modules. The
// assembled-rig types come from ../character/types (SPEC-ASSEMBLY.md
// shared data model, the assembly batch's types deliverable); the point
// type comes from ../parts/head/types, and the part spec types are
// re-exported for callers that build specs next to the preview.
// ---------------------------------------------------------------------------

import type { RigPoint } from '../parts/head/types';

export type { HeadSpec, HeadTypeId } from '../parts/head/types';
export type { TorsoSpec, TorsoTypeId } from '../parts/torso/types';
export type { ArmSpec, ArmTypeId } from '../parts/arm/types';
export type { HandSpec, HandTypeId } from '../parts/hand/types';
export type { LegSpec, LegTypeId } from '../parts/leg/types';
export type { FootSpec, FootTypeId } from '../parts/foot/types';

import type {
  AssembledCharacter,
  CharacterSpec,
} from '../character/types';
import { buildRenderList } from '../character/renderList';
import type { RenderPart } from '../character/renderList';

export type {
  AssembledCharacter,
  CharacterPose,
  CharacterSpec,
} from '../character/types';

/** A sampled outline point, in rig units in BODY space. */
export type CharacterOutlinePoint = RigPoint;

/**
 * The render parts of an assembled character, named exactly as in
 * `AssembledCharacter.outlines` / `drawOrder` (SPEC-ASSEMBLY.md).
 */
export type CharacterPartId =
  | 'legLeft'
  | 'legRight'
  | 'footLeft'
  | 'footRight'
  | 'torso'
  | 'armLeft'
  | 'armRight'
  | 'handLeft'
  | 'handRight'
  | 'head';

/** Fill / outline paint for one part, as authored on its part spec. */
export interface PartPaint {
  fill: string;
  outline: string;
  outlineWidth: number;
}

// ---------------------------------------------------------------------------
// Options / scene bundle
// ---------------------------------------------------------------------------

export interface CharacterPreviewOptions {
  /**
   * Rig units visible vertically in the portrait frame. Default: the
   * assembled character's height plus a 20% margin (scene helper only;
   * `buildCharacterGroup` itself is unscaled rig space).
   */
  viewHeight?: number;
  /** Background colour of the preview scene. Default '#20242c'. */
  background?: string;
  /** Z distance of the camera from the character plane. Default 100. */
  cameraZ?: number;
  /** Draw the derived ground line at `groundY`. Default true. */
  showGroundLine?: boolean;
  /** Ground line colour. Default '#3fbf6f'. */
  groundLineColor?: string;
  /** Also draw joint markers (review/debug only). Default false. */
  showJoints?: boolean;
}

export interface CharacterPortraitScene {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  character: THREE.Group;
  width: number;
  height: number;
}

export const PREVIEW_WIDTH = 1080;
export const PREVIEW_HEIGHT = 1920;

// ---------------------------------------------------------------------------
// Coordinate conversion — the ONLY place rig space becomes Three.js space.
// (Same law as legPreview.ts: rig +y is DOWN, Three.js +y is UP.)
// ---------------------------------------------------------------------------

function toThree(p: CharacterOutlinePoint, z = 0): THREE.Vector3 {
  return new THREE.Vector3(p.x, -p.y, z);
}

/** Rig-space (x, y-down) -> local group position (y-up). */
function rigPos(x: number, yDown: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, -yDown, z);
}

// ---------------------------------------------------------------------------
// Paint — a part's colours live on its part spec inside the character
// spec (parts carry their own fills, SPEC-ASSEMBLY.md). The canonical
// source is the assembly RENDER LIST (../character/renderList):
// buildRenderList(assembled, spec) pairs every body-space outline with
// its spec paint (including the default-hand fallback), in drawOrder.
// AssembledCharacter deliberately carries NO spec, so callers pass the
// CharacterSpec that produced the rig; this file never invents a
// colour for a part.
// ---------------------------------------------------------------------------

/** Map one render-list part to this preview's paint shape. */
function paintOf(part: RenderPart): PartPaint {
  return {
    fill: part.fill,
    outline: part.outlineColor,
    outlineWidth: part.outlineWidth,
  };
}

// ---------------------------------------------------------------------------
// Fill: THREE.Shape from the assembled body-space outline -> flat mesh.
// The points are used verbatim; only the y-flip boundary touches them.
// ---------------------------------------------------------------------------

export function buildPartFill(
  partId: CharacterPartId,
  outline: CharacterOutlinePoint[],
  paint: PartPaint,
): THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial> {
  if (outline.length < 3) {
    throw new Error(
      `characterPreview: outline for part '${partId}' needs >= 3 points, got ${outline.length}`,
    );
  }
  const shape = new THREE.Shape();
  const first = toThree(outline[0]);
  shape.moveTo(first.x, first.y);
  for (let i = 1; i < outline.length; i++) {
    const p = toThree(outline[i]);
    shape.lineTo(p.x, p.y);
  }
  shape.closePath();

  const geometry = new THREE.ShapeGeometry(shape);
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color(paint.fill),
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `character-fill:${partId}`;
  return mesh;
}

// ---------------------------------------------------------------------------
// Outline: the same assembled points as a closed Line loop, slightly in
// front of its own fill so it never z-fights. (THREE.LineBasicMaterial
// is 1px on most platforms; the width-true outline is the wgpu backend's
// job — parity is in the assembled POINTS, which are identical here.
// `paint.outlineWidth` is kept in userData so tooling can read the
// authored width from the preview too.)
// ---------------------------------------------------------------------------

export function buildPartOutline(
  partId: CharacterPartId,
  outline: CharacterOutlinePoint[],
  paint: PartPaint,
): THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial> {
  const positions = new Float32Array(outline.length * 3);
  outline.forEach((p, i) => {
    const v = toThree(p, 0.2);
    positions[i * 3] = v.x;
    positions[i * 3 + 1] = v.y;
    positions[i * 3 + 2] = v.z;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({
    color: new THREE.Color(paint.outline),
  });
  const loop = new THREE.LineLoop(geometry, material);
  loop.name = `character-outline:${partId}`;
  loop.userData.outlineWidth = paint.outlineWidth;
  return loop;
}

// ---------------------------------------------------------------------------
// One render part: fill + outline in a group named for the part. The
// group's z is set by buildCharacterGroup from the draw order so later
// parts (head last) paint over earlier ones (legs first).
// ---------------------------------------------------------------------------

export function buildCharacterPart(part: RenderPart): THREE.Group {
  const paint = paintOf(part);
  const group = new THREE.Group();
  group.name = `character-part:${part.partId}`;
  group.add(buildPartFill(part.partId, part.outline, paint));
  group.add(buildPartOutline(part.partId, part.outline, paint));
  group.userData.partId = part.partId;
  group.userData.paint = paint;
  return group;
}

// ---------------------------------------------------------------------------
// Ground line (preview-only review aid): a horizontal line at the
// assembly's derived `groundY`, spanning the character bbox with a small
// margin on each side. NOT part of the character painting.
// ---------------------------------------------------------------------------

export function buildGroundLine(
  assembled: AssembledCharacter,
  color = '#3fbf6f',
): THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial> {
  const margin = 20;
  const y = assembled.groundY;
  const from = toThree({ x: assembled.bbox.minX - margin, y }, 0.1);
  const to = toThree({ x: assembled.bbox.maxX + margin, y }, 0.1);
  const geometry = new THREE.BufferGeometry().setFromPoints([from, to]);
  const material = new THREE.LineBasicMaterial({
    color: new THREE.Color(color),
  });
  const line = new THREE.Line(geometry, material);
  line.name = 'character-ground-line';
  line.userData.groundY = y;
  return line;
}

// ---------------------------------------------------------------------------
// Joint markers (preview-only debug aid): small discs at the assembled
// body-space joints so a reviewer can see the anchor law on the contact
// sheet. These are NOT part of the character painting. Off by default.
// ---------------------------------------------------------------------------

const JOINT_Z = 0.5;

function jointMarker(point: RigPoint, colour: string, name: string): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(3, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(colour), side: THREE.DoubleSide }),
  );
  mesh.position.copy(rigPos(point.x, point.y, JOINT_Z));
  mesh.name = `joint:${name}`;
  return mesh;
}

export function buildCharacterJointMarkers(
  assembled: AssembledCharacter,
  colour = '#ffcf5c',
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'character-joints';
  const joints = assembled.joints as unknown as Record<string, RigPoint>;
  for (const [name, point] of Object.entries(joints)) {
    if (point && typeof point.x === 'number' && typeof point.y === 'number') {
      group.add(jointMarker(point, colour, name));
    }
  }
  return group;
}

// ---------------------------------------------------------------------------
// Whole character + camera-facing law
//
// Parts are added strictly in `assembled.drawOrder` (SPEC-ASSEMBLY.md:
// legs behind the torso hem, head on top). Each part group also gets a
// small +z step by draw index so the painter's order survives Three.js
// depth handling even where outlines overlap; the step is a preview
// depth aid only — the ORDER is the assembly's, never re-decided here.
// Parts named in drawOrder but absent from outlines (optional hands /
// feet the spec omitted) are skipped; outlines present but missing from
// drawOrder are an assembly bug and throw.
// ---------------------------------------------------------------------------

/** Z step between successive draw-order parts (preview depth aid). */
export const PART_Z_STEP = 0.3;

export interface BuildCharacterOptions {
  /** Draw the derived ground line at `groundY`. Default true. */
  showGroundLine?: boolean;
  /** Ground line colour. Default '#3fbf6f'. */
  groundLineColor?: string;
  /** Also draw the joint markers (review/debug only). Default false. */
  showJoints?: boolean;
}

export function buildCharacterGroup(
  assembled: AssembledCharacter,
  spec: CharacterSpec,
  options: BuildCharacterOptions = {},
): THREE.Group {
  const character = new THREE.Group();
  character.name = `character:${assembled.name}`;

  // The render list IS the draw order (legs first, head last), with
  // paint attached; z steps follow the list's own z indices.
  const renderList = buildRenderList(assembled, spec);
  const drawn = new Set<CharacterPartId>();
  for (const renderPart of renderList) {
    const part = buildCharacterPart(renderPart);
    part.position.z = renderPart.z * PART_Z_STEP;
    character.add(part);
    drawn.add(renderPart.partId);
  }

  for (const partId of Object.keys(assembled.outlines) as CharacterPartId[]) {
    if (assembled.outlines[partId] && !drawn.has(partId)) {
      throw new Error(
        `characterPreview: outline for part '${partId}' is missing from drawOrder`,
      );
    }
  }

  if (options.showGroundLine ?? true) {
    character.add(buildGroundLine(assembled, options.groundLineColor));
  }
  if (options.showJoints) {
    character.add(buildCharacterJointMarkers(assembled));
  }

  // The character group sits at the BODY-space origin (the torso's local
  // origin, SPEC-ASSEMBLY.md); scene helpers frame it from the bbox.
  character.userData.spec = spec;
  character.userData.groundY = assembled.groundY;
  character.userData.height = assembled.height;
  character.userData.bbox = assembled.bbox;
  character.userData.drawOrder = assembled.drawOrder;
  return character;
}

/**
 * Camera-facing law: the painted character always turns to face the
 * camera. Call once per frame (or after any camera move) in the preview
 * loop. The character is planar, so copying the camera quaternion keeps
 * it parallel to the image plane with no perspective skew of the
 * painting.
 */
export function faceCamera(part: THREE.Object3D, camera: THREE.Camera): void {
  part.quaternion.copy(camera.quaternion);
}

// ---------------------------------------------------------------------------
// 1080x1920 portrait scene setup
// ---------------------------------------------------------------------------

export function createPortraitCamera(
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
  options: CharacterPreviewOptions = {},
): THREE.OrthographicCamera {
  const viewHeight = options.viewHeight ?? 420;
  const aspect = width / height;
  const viewWidth = viewHeight * aspect;
  const camera = new THREE.OrthographicCamera(
    -viewWidth / 2,
    viewWidth / 2,
    viewHeight / 2,
    -viewHeight / 2,
    0.1,
    1000,
  );
  camera.position.set(0, 0, options.cameraZ ?? 100);
  camera.lookAt(0, 0, 0);
  return camera;
}

/**
 * Portrait scene framing the WHOLE character: the camera is centred on
 * the assembled bbox centre (through the same rigPos y-flip boundary)
 * and the default view height fits the character height plus a margin,
 * so the head top and the ground line are both in frame.
 */
export function createCharacterScene(
  assembled: AssembledCharacter,
  spec: CharacterSpec,
  options: CharacterPreviewOptions = {},
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
): CharacterPortraitScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.background ?? '#20242c');

  const viewHeight = options.viewHeight ?? Math.max(assembled.height * 1.2, 200);
  const camera = createPortraitCamera(width, height, {
    ...options,
    viewHeight,
  });

  const centreX = (assembled.bbox.minX + assembled.bbox.maxX) / 2;
  const centreYDown = (assembled.bbox.minY + assembled.bbox.maxY) / 2;
  const centre = rigPos(centreX, centreYDown, options.cameraZ ?? 100);
  camera.position.copy(centre);
  camera.lookAt(centre.x, centre.y, 0);

  const character = buildCharacterGroup(assembled, spec, {
    showGroundLine: options.showGroundLine,
    groundLineColor: options.groundLineColor,
    showJoints: options.showJoints,
  });
  faceCamera(character, camera);
  scene.add(character);

  return { scene, camera, character, width, height };
}

/** Renderer sized for the 1080x1920 portrait frame (CSS size scales it down). */
export function createPortraitRenderer(
  canvas: HTMLCanvasElement,
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(width, height, false);
  renderer.setPixelRatio(1);
  return renderer;
}
