// storyforge / character-builder — Three.js preview backend: ARM
// UNVERIFIED — CI pending
//
// Builds a camera-facing 2D arm for the browser preview from a SAMPLED
// outline (see SPEC-ARMS.md: `sampleArmOutline(spec, segments)` is the
// parity contract — this file never invents its own outline, it renders
// the points it is given, so the preview shows exactly what the wgpu
// backend will draw).
//
// Coordinate law (SPEC-ARMS.md): arm local space, origin = shoulder point,
// +x = OUTWARD (away from the body), +y DOWN (screen space), units = rig
// units. Local space always uses +x outward for BOTH sides; the attach /
// pose step mirrors a left arm into body space (see `poseArmOnTorso`).
// Three.js is +y UP, so every rig point is converted exactly once, at the
// boundary, by `toThree()` (y is negated). The arm itself stays a flat 2D
// tapered shape in the XY plane facing +Z — grown along the arm bones,
// never a 3D-modelled arm (charter). This batch ends at the wrist plus a
// hand anchor; hands are a later batch.

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Shared data model — imported from the shared model modules. Arm types
// come from ../parts/arm/types (SPEC-ARMS.md shared data model); the point
// type and head model come from ../parts/head/types, torso types from
// ../parts/torso/types.
// ---------------------------------------------------------------------------

import type { RigPoint } from '../parts/head/types';

export type { HeadAnchors, HeadSpec, HeadTypeId } from '../parts/head/types';

import type { ArmJoints, ArmSpec } from '../parts/arm/types';

export type { ArmJoints, ArmSpec, ArmTypeId } from '../parts/arm/types';

import type { TorsoAnchors, TorsoSpec } from '../parts/torso/types';

export type { TorsoAnchors, TorsoSpec, TorsoTypeId } from '../parts/torso/types';

/** A sampled outline point, in rig units relative to the shoulder point. */
export type ArmOutlinePoint = RigPoint;

/** One arm ready to render: its spec plus the sampled outline for it. */
export interface ArmRenderInput {
  spec: ArmSpec;
  outline: ArmOutlinePoint[];
  /** Computed joints (FK), only needed for joint / hand-anchor markers. */
  joints?: ArmJoints;
}

// ---------------------------------------------------------------------------
// Options / scene bundle
// ---------------------------------------------------------------------------

export interface ArmPreviewOptions {
  /** Rig units visible vertically in the portrait frame. Default 420. */
  viewHeight?: number;
  /** Background colour of the preview scene. Default '#20242c'. */
  background?: string;
  /** Z distance of the camera from the arm plane. Default 100. */
  cameraZ?: number;
}

export interface ArmPortraitScene {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  arm: THREE.Group;
  width: number;
  height: number;
}

export const PREVIEW_WIDTH = 1080;
export const PREVIEW_HEIGHT = 1920;

// ---------------------------------------------------------------------------
// Coordinate conversion — the ONLY place rig space becomes Three.js space.
// ---------------------------------------------------------------------------

function toThree(p: ArmOutlinePoint, z = 0): THREE.Vector3 {
  return new THREE.Vector3(p.x, -p.y, z);
}

/** Rig-space (x, y-down) -> local group position (y-up). */
function rigPos(x: number, yDown: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, -yDown, z);
}

// ---------------------------------------------------------------------------
// Fill: THREE.Shape from the sampled outline points -> flat filled mesh.
// ---------------------------------------------------------------------------

export function buildArmFill(
  spec: ArmSpec,
  outline: ArmOutlinePoint[],
): THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial> {
  if (outline.length < 3) {
    throw new Error(
      `armPreview: outline for '${spec.type}' (${spec.side}) needs >= 3 points, got ${outline.length}`,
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
  mesh.name = `arm-fill:${spec.type}:${spec.side}`;
  return mesh;
}

// ---------------------------------------------------------------------------
// Outline: the same sampled points as a closed Line loop, slightly in front
// of the fill so it never z-fights. (THREE.LineBasicMaterial is 1px on most
// platforms; the width-true outline is the wgpu backend's job — parity is in
// the sampled POINTS, which are identical here. `spec.outlineWidth` is kept
// in userData so tooling can read the authored width from the preview too.)
// ---------------------------------------------------------------------------

export function buildArmOutline(
  spec: ArmSpec,
  outline: ArmOutlinePoint[],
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
  loop.name = `arm-outline:${spec.type}:${spec.side}`;
  loop.userData.outlineWidth = spec.outlineWidth;
  return loop;
}

// ---------------------------------------------------------------------------
// Joint markers (preview-only debug aid): small discs at the FK joints —
// shoulder, elbow, wrist — and at the hand anchor where the later hand
// batch will attach. These are NOT part of the character painting; they
// exist so a reviewer can see the FK / attachment law on the contact
// sheet / in tooling. Off by default.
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

export function buildArmJointMarkers(
  joints: ArmJoints,
  colour = '#ffcf5c',
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'arm-joints';
  group.add(jointMarker(joints.shoulder, colour, 'shoulder'));
  group.add(jointMarker(joints.elbow, colour, 'elbow'));
  group.add(jointMarker(joints.wrist, colour, 'wrist'));
  group.add(jointMarker(joints.handAnchor, '#5cc8ff', 'handAnchor'));
  return group;
}

// ---------------------------------------------------------------------------
// Whole arm + camera-facing law
// ---------------------------------------------------------------------------

export interface BuildArmOptions {
  /** Also draw the joint / hand-anchor markers (review/debug only). Default false. */
  showJoints?: boolean;
  /** Required when showJoints is true: the arm's computed FK joints. */
  joints?: ArmJoints;
}

export function buildArm(
  spec: ArmSpec,
  outline: ArmOutlinePoint[],
  options: BuildArmOptions = {},
): THREE.Group {
  const arm = new THREE.Group();
  arm.name = `arm:${spec.type}:${spec.side}`;
  arm.add(buildArmFill(spec, outline));
  arm.add(buildArmOutline(spec, outline));
  if (options.showJoints) {
    if (!options.joints) {
      throw new Error('armPreview: showJoints requires options.joints');
    }
    arm.add(buildArmJointMarkers(options.joints));
  }
  // The arm's local origin IS its shoulder point (SPEC-ARMS.md coordinate
  // law); stash it so pose helpers / callers never have to assume it.
  arm.userData.shoulderAnchor = { x: 0, y: 0 } satisfies RigPoint;
  arm.userData.spec = spec;
  return arm;
}

/**
 * Camera-facing law: the painted arm always turns to face the camera.
 * Call once per frame (or after any camera move) in the preview loop.
 * The arm is planar, so copying the camera quaternion keeps it parallel
 * to the image plane with no perspective skew of the painting.
 */
export function faceCamera(part: THREE.Object3D, camera: THREE.Camera): void {
  part.quaternion.copy(camera.quaternion);
}

// ---------------------------------------------------------------------------
// Pose helper: place ONE arm on a torso, in torso space.
//
// - The torso-space shoulder anchor comes from the torso's computed
//   anchors (the attach step's output): `shoulderR` for a right arm,
//   `shoulderL` for a left arm (SPEC-TORSO.md TorsoAnchors).
// - Arm local space always uses +x OUTWARD (SPEC-ARMS.md). In torso space
//   outward for the RIGHT arm is +x, but for the LEFT arm it is -x, so a
//   left arm group is mirrored with scale.x = -1. The fill material is
//   DoubleSide and the outline is a LineLoop, so the mirrored painting
//   renders identically; the sampled points themselves are untouched.
// - The arm group is positioned (through rigPos, the single y-flip
//   boundary) so its local origin — the shoulder point — lands exactly
//   on the torso shoulder anchor. No overlap inset is applied: the
//   outline's shoulder cap already rounds over the joint, and the
//   shoulder point is a true FK origin, not a tangent contact.
// ---------------------------------------------------------------------------

/** The torso-space shoulder anchor an arm attaches to, by side. */
export function shoulderAnchorFor(spec: ArmSpec, torsoAnchors: TorsoAnchors): RigPoint {
  return spec.side === 'left' ? torsoAnchors.shoulderL : torsoAnchors.shoulderR;
}

export function poseArmOnTorso(
  input: ArmRenderInput,
  torsoAnchors: TorsoAnchors,
  options: BuildArmOptions = {},
): THREE.Group {
  const { spec, outline } = input;
  const arm = buildArm(spec, outline, {
    showJoints: options.showJoints ?? false,
    joints: options.joints ?? input.joints,
  });

  const shoulder = shoulderAnchorFor(spec, torsoAnchors);
  arm.position.copy(rigPos(shoulder.x, shoulder.y, 0));
  if (spec.side === 'left') {
    arm.scale.x = -1; // local +x outward -> torso -x (see header above)
  }
  arm.name = `arm-posed:${spec.type}:${spec.side}`;
  arm.userData.shoulderInTorsoSpace = shoulder;
  arm.userData.torsoSpace = true;
  return arm;
}

/**
 * Both arms posed on the same torso: a convenience wrapper over
 * poseArmOnTorso for the common two-arm upper-body assembly. Each input
 * carries its own side in its spec; the pair is returned as one group in
 * torso space (add it to a torso-space group, e.g. next to buildTorso's
 * output, and the shoulders coincide).
 */
export function buildArmPair(
  left: ArmRenderInput,
  right: ArmRenderInput,
  torsoAnchors: TorsoAnchors,
  options: BuildArmOptions = {},
): THREE.Group {
  if (left.spec.side !== 'left') {
    throw new Error(`armPreview: buildArmPair left input has side '${left.spec.side}'`);
  }
  if (right.spec.side !== 'right') {
    throw new Error(`armPreview: buildArmPair right input has side '${right.spec.side}'`);
  }
  const pair = new THREE.Group();
  pair.name = 'arm-pair';
  pair.add(poseArmOnTorso(left, torsoAnchors, options));
  pair.add(poseArmOnTorso(right, torsoAnchors, options));
  return pair;
}

// ---------------------------------------------------------------------------
// 1080x1920 portrait scene setup
// ---------------------------------------------------------------------------

export function createPortraitCamera(
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
  options: ArmPreviewOptions = {},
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

export function createArmScene(
  spec: ArmSpec,
  outline: ArmOutlinePoint[],
  options: ArmPreviewOptions = {},
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
): ArmPortraitScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.background ?? '#20242c');

  const camera = createPortraitCamera(width, height, options);
  const arm = buildArm(spec, outline);
  faceCamera(arm, camera);
  scene.add(arm);

  return { scene, camera, arm, width, height };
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
