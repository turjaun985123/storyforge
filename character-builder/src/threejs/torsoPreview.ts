// storyforge / character-builder — Three.js preview backend: TORSO
// UNVERIFIED — CI pending
//
// Builds a camera-facing 2D torso for the browser preview from a SAMPLED
// outline (see SPEC-TORSO.md: `sampleTorsoOutline(spec, segments)` is the
// parity contract — this file never invents its own outline, it renders the
// points it is given, so the preview shows exactly what the wgpu backend
// will draw).
//
// Coordinate law (SPEC-TORSO.md): torso local space, origin = neck point,
// +x right, +y DOWN (screen space), units = rig units. Three.js is +y UP,
// so every rig point is converted exactly once, at the boundary, by
// `toThree()` (y is negated). The torso itself stays a flat 2D shape in the
// XY plane facing +Z — a painted vector torso in 3D space, never a
// 3D-modelled torso (charter).
//
// Head attachment: the head's local origin is its CENTRE (SPEC-HEAD.md) and
// its `anchors.neck` is the join point on the head. `buildUpperBody` places
// the head so that point coincides with the torso's neck anchor.

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Shared data model — imported from the shared model modules. Torso types
// come from ../parts/torso/types (SPEC-TORSO.md shared data model); the
// point type and the head model come from ../parts/head/types.
// ---------------------------------------------------------------------------

import type { RigPoint } from '../parts/head/types';

export type { HeadAnchors, HeadSpec, HeadTypeId } from '../parts/head/types';

import type { TorsoAnchors, TorsoSpec } from '../parts/torso/types';

export type { TorsoAnchors, TorsoSpec, TorsoTypeId } from '../parts/torso/types';

/** A sampled outline point, in rig units relative to the torso neck point. */
export type TorsoOutlinePoint = RigPoint;

// ---------------------------------------------------------------------------
// Options / scene bundle
// ---------------------------------------------------------------------------

export interface TorsoPreviewOptions {
  /** Rig units visible vertically in the portrait frame. Default 420. */
  viewHeight?: number;
  /** Background colour of the preview scene. Default '#20242c'. */
  background?: string;
  /** Z distance of the camera from the torso plane. Default 100. */
  cameraZ?: number;
}

export interface TorsoPortraitScene {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  torso: THREE.Group;
  width: number;
  height: number;
}

export const PREVIEW_WIDTH = 1080;
export const PREVIEW_HEIGHT = 1920;

// ---------------------------------------------------------------------------
// Coordinate conversion — the ONLY place rig space becomes Three.js space.
// ---------------------------------------------------------------------------

function toThree(p: TorsoOutlinePoint, z = 0): THREE.Vector3 {
  return new THREE.Vector3(p.x, -p.y, z);
}

/** Rig-space (x, y-down) -> local group position (y-up). */
function rigPos(x: number, yDown: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, -yDown, z);
}

// ---------------------------------------------------------------------------
// Fill: THREE.Shape from the sampled outline points -> flat filled mesh.
// ---------------------------------------------------------------------------

export function buildTorsoFill(
  spec: TorsoSpec,
  outline: TorsoOutlinePoint[],
): THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial> {
  if (outline.length < 3) {
    throw new Error(
      `torsoPreview: outline for '${spec.type}' needs >= 3 points, got ${outline.length}`,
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
    color: new THREE.Color(spec.fill),
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `torso-fill:${spec.type}`;
  return mesh;
}

// ---------------------------------------------------------------------------
// Outline: the same sampled points as a closed Line loop, slightly in front
// of the fill so it never z-fights. (THREE.LineBasicMaterial is 1px on most
// platforms; the width-true outline is the wgpu backend's job — parity is in
// the sampled POINTS, which are identical here. `spec.outlineWidth` is kept
// in userData so tooling can read the authored width from the preview too.)
// ---------------------------------------------------------------------------

export function buildTorsoOutline(
  spec: TorsoSpec,
  outline: TorsoOutlinePoint[],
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
    color: new THREE.Color(spec.outline),
  });
  const loop = new THREE.LineLoop(geometry, material);
  loop.name = `torso-outline:${spec.type}`;
  loop.userData.outlineWidth = spec.outlineWidth;
  return loop;
}

// ---------------------------------------------------------------------------
// Anchor markers (preview-only debug aid): small discs at the torso anchors
// where later parts attach — neck, shoulders, waist, chest, hips. These are
// NOT part of the character painting; they exist so a reviewer can see the
// attachment law on the contact sheet / in tooling. Off by default.
// ---------------------------------------------------------------------------

const ANCHOR_Z = 0.4;

function anchorMarker(point: RigPoint, colour: string, name: string): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(3, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(colour), side: THREE.DoubleSide }),
  );
  mesh.position.copy(rigPos(point.x, point.y, ANCHOR_Z));
  mesh.name = `anchor:${name}`;
  return mesh;
}

export function buildAnchorMarkers(
  anchors: TorsoAnchors,
  colour = '#ffcf5c',
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'torso-anchors';
  group.add(anchorMarker(anchors.neck, colour, 'neck'));
  group.add(anchorMarker(anchors.shoulderL, colour, 'shoulderL'));
  group.add(anchorMarker(anchors.shoulderR, colour, 'shoulderR'));
  group.add(anchorMarker(anchors.waistL, colour, 'waistL'));
  group.add(anchorMarker(anchors.waistR, colour, 'waistR'));
  group.add(anchorMarker(anchors.chest, colour, 'chest'));
  group.add(anchorMarker(anchors.hipL, colour, 'hipL'));
  group.add(anchorMarker(anchors.hipR, colour, 'hipR'));
  group.add(anchorMarker(anchors.hipCentre, colour, 'hipCentre'));
  return group;
}

// ---------------------------------------------------------------------------
// Whole torso + camera-facing law
// ---------------------------------------------------------------------------

export interface BuildTorsoOptions {
  /** Also draw the anchor markers (review/debug only). Default false. */
  showAnchors?: boolean;
  /** Required when showAnchors is true: the computed torso anchors. */
  anchors?: TorsoAnchors;
}

export function buildTorso(
  spec: TorsoSpec,
  outline: TorsoOutlinePoint[],
  options: BuildTorsoOptions = {},
): THREE.Group {
  const torso = new THREE.Group();
  torso.name = `torso:${spec.type}`;
  torso.add(buildTorsoFill(spec, outline));
  torso.add(buildTorsoOutline(spec, outline));
  if (options.showAnchors) {
    if (!options.anchors) {
      throw new Error('torsoPreview: showAnchors requires options.anchors');
    }
    torso.add(buildAnchorMarkers(options.anchors));
    // Stash the neck anchor on the group so buildUpperBody can read the
    // torso's own anchor instead of assuming it (see below).
    torso.userData.neckAnchor = options.anchors.neck;
  }
  return torso;
}

/**
 * Camera-facing law: the painted torso always turns to face the camera.
 * Call once per frame (or after any camera move) in the preview loop.
 * The torso is planar, so copying the camera quaternion keeps it parallel
 * to the image plane with no perspective skew of the painting.
 */
export function faceCamera(part: THREE.Object3D, camera: THREE.Camera): void {
  part.quaternion.copy(camera.quaternion);
}

// ---------------------------------------------------------------------------
// Upper body assembly: head + torso joined at the neck anchor.
//
// - Torso local origin IS its neck anchor (SPEC-TORSO.md coordinate law).
//   If the torso group carries a computed neck anchor in
//   `userData.neckAnchor` (set by buildTorso with showAnchors, or by the
//   caller), that point is used instead of assuming (0,0).
// - `neckOffset` is the HEAD's neck anchor in head-local rig coordinates
//   (head centre = origin, +y down) — i.e. `headSpec.anchors.neck`. For a
//   default round head this is roughly (0, +radius * squashY): the join
//   point sits on the bottom of the head outline.
// - The head group is positioned so its neck anchor lands exactly on the
//   torso neck anchor: headCentre(rig) = torsoNeck - neckOffset, converted
//   once through rigPos(). The head therefore sits ABOVE the torso in
//   screen space (its centre ends up at negative rig y).
// - Neither input group is reparented destructively beyond being added to
//   the returned group; both keep their local transforms at identity, as
//   built by buildHead / buildTorso.
// ---------------------------------------------------------------------------

export function buildUpperBody(
  headGroup: THREE.Group,
  torsoGroup: THREE.Group,
  neckOffset: RigPoint,
): THREE.Group {
  const upperBody = new THREE.Group();
  upperBody.name = 'upper-body';

  upperBody.add(torsoGroup);

  const torsoNeck: RigPoint =
    (torsoGroup.userData.neckAnchor as RigPoint | undefined) ?? { x: 0, y: 0 };

  const headCentre = rigPos(
    torsoNeck.x - neckOffset.x,
    torsoNeck.y - neckOffset.y,
    0,
  );
  headGroup.position.copy(headCentre);
  upperBody.add(headGroup);

  upperBody.userData.neckAnchor = torsoNeck;
  upperBody.userData.headNeckOffset = neckOffset;
  return upperBody;
}

// ---------------------------------------------------------------------------
// 1080x1920 portrait scene setup
// ---------------------------------------------------------------------------

export function createPortraitCamera(
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
  options: TorsoPreviewOptions = {},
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

export function createTorsoScene(
  spec: TorsoSpec,
  outline: TorsoOutlinePoint[],
  options: TorsoPreviewOptions = {},
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
): TorsoPortraitScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.background ?? '#20242c');

  const camera = createPortraitCamera(width, height, options);
  const torso = buildTorso(spec, outline);
  faceCamera(torso, camera);
  scene.add(torso);

  return { scene, camera, torso, width, height };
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
