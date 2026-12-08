// storyforge / character-builder — Three.js preview backend: LEG
// UNVERIFIED — CI pending
//
// Builds a camera-facing 2D leg for the browser preview from a SAMPLED
// outline (see SPEC-LEGS.md: `sampleLegOutline(spec, segments)` is the
// parity contract — this file never invents its own outline, it renders
// the points it is given, so the preview shows exactly what the wgpu
// backend will draw).
//
// Coordinate law (SPEC-LEGS.md): leg local space, origin = hip point,
// +x = OUTWARD (away from the body), +y DOWN (screen space), units = rig
// units. Local space always uses +x outward for BOTH sides; the attach /
// pose step mirrors a left leg into body space (see `poseLegOnTorso`).
// Three.js is +y UP, so every rig point is converted exactly once, at the
// boundary, by `toThree()` (y is negated). The leg itself stays a flat 2D
// tapered shape in the XY plane facing +Z — grown along the leg bones,
// never a 3D-modelled leg (charter). Characters are FOOTLESS BY DEFAULT:
// this batch ends at the ankle plus a foot anchor; feet/shoes are a
// later batch.

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Shared data model — imported from the shared model modules. Leg types
// come from ../parts/leg/types (SPEC-LEGS.md shared data model); the point
// type and head model come from ../parts/head/types, torso types from
// ../parts/torso/types.
// ---------------------------------------------------------------------------

import type { RigPoint } from '../parts/head/types';

export type { HeadAnchors, HeadSpec, HeadTypeId } from '../parts/head/types';

import type { LegJoints, LegSpec } from '../parts/leg/types';

export type { LegJoints, LegSpec, LegTypeId } from '../parts/leg/types';

import type { TorsoAnchors, TorsoSpec } from '../parts/torso/types';

export type { TorsoAnchors, TorsoSpec, TorsoTypeId } from '../parts/torso/types';

/** A sampled outline point, in rig units relative to the hip point. */
export type LegOutlinePoint = RigPoint;

/** One leg ready to render: its spec plus the sampled outline for it. */
export interface LegRenderInput {
  spec: LegSpec;
  outline: LegOutlinePoint[];
  /** Computed joints (FK), only needed for joint / foot-anchor markers. */
  joints?: LegJoints;
}

// ---------------------------------------------------------------------------
// Options / scene bundle
// ---------------------------------------------------------------------------

export interface LegPreviewOptions {
  /** Rig units visible vertically in the portrait frame. Default 420. */
  viewHeight?: number;
  /** Background colour of the preview scene. Default '#20242c'. */
  background?: string;
  /** Z distance of the camera from the leg plane. Default 100. */
  cameraZ?: number;
}

export interface LegPortraitScene {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  leg: THREE.Group;
  width: number;
  height: number;
}

export const PREVIEW_WIDTH = 1080;
export const PREVIEW_HEIGHT = 1920;

// ---------------------------------------------------------------------------
// Coordinate conversion — the ONLY place rig space becomes Three.js space.
// ---------------------------------------------------------------------------

function toThree(p: LegOutlinePoint, z = 0): THREE.Vector3 {
  return new THREE.Vector3(p.x, -p.y, z);
}

/** Rig-space (x, y-down) -> local group position (y-up). */
function rigPos(x: number, yDown: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, -yDown, z);
}

// ---------------------------------------------------------------------------
// Fill: THREE.Shape from the sampled outline points -> flat filled mesh.
// ---------------------------------------------------------------------------

export function buildLegFill(
  spec: LegSpec,
  outline: LegOutlinePoint[],
): THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial> {
  if (outline.length < 3) {
    throw new Error(
      `legPreview: outline for '${spec.type}' (${spec.side}) needs >= 3 points, got ${outline.length}`,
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
  mesh.name = `leg-fill:${spec.type}:${spec.side}`;
  return mesh;
}

// ---------------------------------------------------------------------------
// Outline: the same sampled points as a closed Line loop, slightly in front
// of the fill so it never z-fights. (THREE.LineBasicMaterial is 1px on most
// platforms; the width-true outline is the wgpu backend's job — parity is in
// the sampled POINTS, which are identical here. `spec.outlineWidth` is kept
// in userData so tooling can read the authored width from the preview too.)
// ---------------------------------------------------------------------------

export function buildLegOutline(
  spec: LegSpec,
  outline: LegOutlinePoint[],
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
  loop.name = `leg-outline:${spec.type}:${spec.side}`;
  loop.userData.outlineWidth = spec.outlineWidth;
  return loop;
}

// ---------------------------------------------------------------------------
// Joint markers (preview-only debug aid): small discs at the FK joints —
// hip, knee, ankle — and at the foot anchor where the later feet batch
// will attach. These are NOT part of the character painting; they exist
// so a reviewer can see the FK / attachment law on the contact sheet /
// in tooling. Off by default.
// ---------------------------------------------------------------------------

const JOINT_Z = 0.4;

function jointMarker(point: RigPoint, colour: string, name: string): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(3, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(colour), side: THREE.DoubleSide }),
  );
  mesh.position.copy(rigPos(point.x, point.y, JOINT_Z));
  mesh.name = `joint:${name}`;
  return mesh;
}

export function buildLegJointMarkers(
  joints: LegJoints,
  colour = '#ffcf5c',
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'leg-joints';
  group.add(jointMarker(joints.hip, colour, 'hip'));
  group.add(jointMarker(joints.knee, colour, 'knee'));
  group.add(jointMarker(joints.ankle, colour, 'ankle'));
  group.add(jointMarker(joints.footAnchor, '#5cc8ff', 'footAnchor'));
  return group;
}

// ---------------------------------------------------------------------------
// Whole leg + camera-facing law
// ---------------------------------------------------------------------------

export interface BuildLegOptions {
  /** Also draw the joint / foot-anchor markers (review/debug only). Default false. */
  showJoints?: boolean;
  /** Required when showJoints is true: the leg's computed FK joints. */
  joints?: LegJoints;
}

export function buildLeg(
  spec: LegSpec,
  outline: LegOutlinePoint[],
  options: BuildLegOptions = {},
): THREE.Group {
  const leg = new THREE.Group();
  leg.name = `leg:${spec.type}:${spec.side}`;
  leg.add(buildLegFill(spec, outline));
  leg.add(buildLegOutline(spec, outline));
  if (options.showJoints) {
    if (!options.joints) {
      throw new Error('legPreview: showJoints requires options.joints');
    }
    leg.add(buildLegJointMarkers(options.joints));
  }
  // The leg's local origin IS its hip point (SPEC-LEGS.md coordinate
  // law); stash it so pose helpers / callers never have to assume it.
  leg.userData.hipAnchor = { x: 0, y: 0 } satisfies RigPoint;
  leg.userData.spec = spec;
  return leg;
}

/**
 * Camera-facing law: the painted leg always turns to face the camera.
 * Call once per frame (or after any camera move) in the preview loop.
 * The leg is planar, so copying the camera quaternion keeps it parallel
 * to the image plane with no perspective skew of the painting.
 */
export function faceCamera(part: THREE.Object3D, camera: THREE.Camera): void {
  part.quaternion.copy(camera.quaternion);
}

// ---------------------------------------------------------------------------
// Pose helper: place ONE leg on a torso, in torso space.
//
// - The torso-space hip anchor comes from the torso's computed anchors
//   (the attach step's output): `hipR` for a right leg, `hipL` for a
//   left leg (SPEC-TORSO.md TorsoAnchors).
// - Leg local space always uses +x OUTWARD (SPEC-LEGS.md). In torso space
//   outward for the RIGHT leg is +x, but for the LEFT leg it is -x, so a
//   left leg group is mirrored with scale.x = -1. The fill material is
//   DoubleSide and the outline is a LineLoop, so the mirrored painting
//   renders identically; the sampled points themselves are untouched.
// - The leg group is positioned (through rigPos, the single y-flip
//   boundary) so its local origin — the hip point — lands exactly on the
//   torso hip anchor. No overlap inset is applied: the outline's hip cap
//   already rounds over the joint, and the hip point is a true FK
//   origin, not a tangent contact.
// ---------------------------------------------------------------------------

/** The torso-space hip anchor a leg attaches to, by side. */
export function hipAnchorFor(spec: LegSpec, torsoAnchors: TorsoAnchors): RigPoint {
  return spec.side === 'left' ? torsoAnchors.hipL : torsoAnchors.hipR;
}

export function poseLegOnTorso(
  input: LegRenderInput,
  torsoAnchors: TorsoAnchors,
  options: BuildLegOptions = {},
): THREE.Group {
  const { spec, outline } = input;
  const leg = buildLeg(spec, outline, {
    showJoints: options.showJoints ?? false,
    joints: options.joints ?? input.joints,
  });

  const hip = hipAnchorFor(spec, torsoAnchors);
  leg.position.copy(rigPos(hip.x, hip.y, 0));
  if (spec.side === 'left') {
    leg.scale.x = -1; // local +x outward -> torso -x (see header above)
  }
  leg.name = `leg-posed:${spec.type}:${spec.side}`;
  leg.userData.hipInTorsoSpace = hip;
  leg.userData.torsoSpace = true;
  return leg;
}

/**
 * Both legs posed on the same torso: a convenience wrapper over
 * poseLegOnTorso for the common two-leg lower-body assembly. Each input
 * carries its own side in its spec; the pair is returned as one group in
 * torso space (add it to a torso-space group, e.g. next to buildTorso's
 * output, and the hips coincide).
 */
export function buildLegPair(
  left: LegRenderInput,
  right: LegRenderInput,
  torsoAnchors: TorsoAnchors,
  options: BuildLegOptions = {},
): THREE.Group {
  if (left.spec.side !== 'left') {
    throw new Error(`legPreview: buildLegPair left input has side '${left.spec.side}'`);
  }
  if (right.spec.side !== 'right') {
    throw new Error(`legPreview: buildLegPair right input has side '${right.spec.side}'`);
  }
  const pair = new THREE.Group();
  pair.name = 'leg-pair';
  pair.add(poseLegOnTorso(left, torsoAnchors, options));
  pair.add(poseLegOnTorso(right, torsoAnchors, options));
  return pair;
}

// ---------------------------------------------------------------------------
// 1080x1920 portrait scene setup
// ---------------------------------------------------------------------------

export function createPortraitCamera(
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
  options: LegPreviewOptions = {},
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

export function createLegScene(
  spec: LegSpec,
  outline: LegOutlinePoint[],
  options: LegPreviewOptions = {},
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
): LegPortraitScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.background ?? '#20242c');

  const camera = createPortraitCamera(width, height, options);
  const leg = buildLeg(spec, outline);
  faceCamera(leg, camera);
  scene.add(leg);

  return { scene, camera, leg, width, height };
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
