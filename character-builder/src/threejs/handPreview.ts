// storyforge / character-builder — Three.js preview backend: HAND
// UNVERIFIED — CI pending
//
// Builds a camera-facing 2D hand for the browser preview from a SAMPLED
// outline (see SPEC-HANDS.md: `sampleHandOutline(spec, segments = 48)` is
// the parity contract — this file never invents its own outline, it renders
// the points it is given, so the preview shows exactly what the wgpu
// backend will draw).
//
// Coordinate law (SPEC-HANDS.md): hand LOCAL space, origin = wrist attach
// point (the arm's handAnchor lands here), +y = along the forearm
// direction pointing OUTWARD (the hand grows +y from the wrist), +x =
// perpLeft of the forearm direction, perpLeft = (dy, -dx) for dir (dx, dy)
// (pinned in the ARMS batch). The hand shape's centre is (0, size * 0.72)
// in local space: the wrist overlaps the shape's top by ~28% of size, so
// the hand reads as GROWN ALONG THE FOREARM — connected geometry at the
// wrist, never a separate floating sprite, never a realistic fingered
// hand (charter). One thumb bump max (the 'mitten' type); no fingers.
//
// Three.js is +y UP, so every rig point is converted exactly once, at the
// boundary, by `toThree()` (y is negated). The hand itself stays a flat
// 2D shape in the XY plane facing +Z.
//
// Attaching to an arm (`buildArmWithHand`): the hand group is made a
// child of the arm group (arm local space, origin = shoulder). Its
// position is the joints' handAnchor, and its rotation is the forearm
// rotation: in rig space the hand frame is (perpLeft(dirFore), dirFore)
// around the anchor, and — because the y-flip in `toThree` is applied to
// BOTH spaces — that frame is exactly a Three.js `rotation.z` of
// atan2(dirFore.x, dirFore.y) (the forearm's angle from straight-down)
// on the already-converted hand geometry. If the arm group is later
// posed / mirrored onto a torso (see armPreview.poseArmOnTorso), the
// hand rides along as a child and mirrors with it, which is the correct
// behaviour for the left side (thumb side flips with the arm).

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Shared data model — imported from the shared model modules. Hand types
// come from ../parts/hand/types (SPEC-HANDS.md shared data model); the
// point type and arm joints come from the head / arm model modules.
// ---------------------------------------------------------------------------

import type { RigPoint } from '../parts/head/types';

export type { HeadAnchors, HeadSpec, HeadTypeId } from '../parts/head/types';

import type { HandSpec } from '../parts/hand/types';

export type { HandSpec, HandTypeId } from '../parts/hand/types';

import type { ArmJoints } from '../parts/arm/types';

export type { ArmJoints, ArmSpec, ArmTypeId } from '../parts/arm/types';

/** A sampled outline point, in rig units relative to the wrist point. */
export type HandOutlinePoint = RigPoint;

/** One hand ready to render: its spec plus the sampled outline for it. */
export interface HandRenderInput {
  spec: HandSpec;
  outline: HandOutlinePoint[];
}

// ---------------------------------------------------------------------------
// Options / scene bundle
// ---------------------------------------------------------------------------

export interface HandPreviewOptions {
  /** Rig units visible vertically in the portrait frame. Default 420. */
  viewHeight?: number;
  /** Background colour of the preview scene. Default '#20242c'. */
  background?: string;
  /** Z distance of the camera from the hand plane. Default 100. */
  cameraZ?: number;
}

export interface HandPortraitScene {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  hand: THREE.Group;
  width: number;
  height: number;
}

export const PREVIEW_WIDTH = 1080;
export const PREVIEW_HEIGHT = 1920;

// ---------------------------------------------------------------------------
// Coordinate conversion — the ONLY place rig space becomes Three.js space.
// ---------------------------------------------------------------------------

function toThree(p: HandOutlinePoint, z = 0): THREE.Vector3 {
  return new THREE.Vector3(p.x, -p.y, z);
}

/** Rig-space (x, y-down) -> local group position (y-up). */
function rigPos(x: number, yDown: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, -yDown, z);
}

// ---------------------------------------------------------------------------
// Hand geometry helpers (SPEC-HANDS.md laws, shared with tooling)
// ---------------------------------------------------------------------------

/**
 * The hand shape's centre in hand local space: (0, size * 0.72). The
 * outline is sampled around this centre; the wrist (local origin) sits
 * inside the shape's top, overlapped by ~28% of size, so the joint
 * never gaps.
 */
export function handCentreLocal(spec: HandSpec): RigPoint {
  return { x: 0, y: spec.size * 0.72 };
}

/**
 * The forearm direction from computed arm joints: the hand-anchor stub
 * direction (handAnchor - wrist) IS dirFore by the ARMS FK law
 * (handAnchor = wrist + dirFore * 6); fall back to the forearm bone
 * (wrist - elbow) if the stub is degenerate. Returned normalised.
 */
export function forearmDirection(joints: ArmJoints): RigPoint {
  const stub = {
    x: joints.handAnchor.x - joints.wrist.x,
    y: joints.handAnchor.y - joints.wrist.y,
  };
  const stubLen = Math.hypot(stub.x, stub.y);
  if (stubLen > 1e-9) {
    return { x: stub.x / stubLen, y: stub.y / stubLen };
  }
  const bone = {
    x: joints.wrist.x - joints.elbow.x,
    y: joints.wrist.y - joints.elbow.y,
  };
  const boneLen = Math.hypot(bone.x, bone.y);
  if (boneLen <= 1e-9) {
    return { x: 0, y: 1 }; // straight down — the FK rest direction
  }
  return { x: bone.x / boneLen, y: bone.y / boneLen };
}

/** perpLeft of a direction, pinned in the ARMS batch: (dy, -dx). */
export function perpLeft(dir: RigPoint): RigPoint {
  return { x: dir.y, y: -dir.x };
}

/**
 * The forearm rotation: angle of dirFore from straight-down (+y in rig
 * space), i.e. atan2(dirFore.x, dirFore.y). This is also the arm spec's
 * shoulderAngle + elbowBend in degrees->radians. Applied as a Three.js
 * rotation.z it maps the hand's local frame onto the forearm frame (see
 * the header for why the y-flip cancels out).
 */
export function forearmRotation(joints: ArmJoints): number {
  const dir = forearmDirection(joints);
  return Math.atan2(dir.x, dir.y);
}

/**
 * Map a hand-local point into arm local space, given the arm's joints:
 * anchor + x * perpLeft(dirFore) + y * dirFore. Exported for tooling /
 * non-group assembly; `buildArmWithHand` achieves the same transform
 * with group position + rotation instead.
 */
export function handPointToArmSpace(p: RigPoint, joints: ArmJoints): RigPoint {
  const dir = forearmDirection(joints);
  const perp = perpLeft(dir);
  return {
    x: joints.handAnchor.x + p.x * perp.x + p.y * dir.x,
    y: joints.handAnchor.y + p.x * perp.y + p.y * dir.y,
  };
}

// ---------------------------------------------------------------------------
// Fill: THREE.Shape from the sampled outline points -> flat filled mesh.
// ---------------------------------------------------------------------------

export function buildHandFill(
  spec: HandSpec,
  outline: HandOutlinePoint[],
): THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial> {
  if (outline.length < 3) {
    throw new Error(
      `handPreview: outline for '${spec.type}' needs >= 3 points, got ${outline.length}`,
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
  mesh.name = `hand-fill:${spec.type}`;
  return mesh;
}

// ---------------------------------------------------------------------------
// Outline: the same sampled points as a closed Line loop, slightly in
// front of the fill so it never z-fights. (THREE.LineBasicMaterial is
// 1px on most platforms; the width-true outline is the wgpu backend's
// job — parity is in the sampled POINTS, which are identical here.
// `spec.outlineWidth` is kept in userData so tooling can read the
// authored width from the preview too.)
// ---------------------------------------------------------------------------

export function buildHandOutline(
  spec: HandSpec,
  outline: HandOutlinePoint[],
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
  loop.name = `hand-outline:${spec.type}`;
  loop.userData.outlineWidth = spec.outlineWidth;
  return loop;
}

// ---------------------------------------------------------------------------
// Wrist marker (preview-only debug aid): a small disc at the wrist
// attach point (hand local origin) so a reviewer can see the overlap
// law — the wrist sits INSIDE the shape, ~28% of size above its centre.
// NOT part of the character painting. Off by default.
// ---------------------------------------------------------------------------

const WRIST_Z = 0.4;

export function buildWristMarker(colour = '#5cc8ff'): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(3, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(colour), side: THREE.DoubleSide }),
  );
  mesh.position.copy(rigPos(0, 0, WRIST_Z));
  mesh.name = 'joint:wrist';
  return mesh;
}

// ---------------------------------------------------------------------------
// Whole hand + camera-facing law
// ---------------------------------------------------------------------------

export interface BuildHandOptions {
  /** Also draw the wrist attach marker (review/debug only). Default false. */
  showWrist?: boolean;
}

export function buildHand(
  spec: HandSpec,
  outline: HandOutlinePoint[],
  options: BuildHandOptions = {},
): THREE.Group {
  const hand = new THREE.Group();
  hand.name = `hand:${spec.type}`;
  hand.add(buildHandFill(spec, outline));
  hand.add(buildHandOutline(spec, outline));
  if (options.showWrist) {
    hand.add(buildWristMarker());
  }
  // The hand's local origin IS its wrist attach point (SPEC-HANDS.md
  // coordinate law); stash it plus the shape centre so attach helpers /
  // callers never have to assume them.
  hand.userData.wristAnchor = { x: 0, y: 0 } satisfies RigPoint;
  hand.userData.centre = handCentreLocal(spec);
  hand.userData.spec = spec;
  return hand;
}

/**
 * Camera-facing law: the painted hand always turns to face the camera.
 * Call once per frame (or after any camera move) in the preview loop.
 * The hand is planar, so copying the camera quaternion keeps it parallel
 * to the image plane with no perspective skew of the painting. (Do NOT
 * call this on a hand already attached to an arm — the arm owns the
 * facing, and the hand must keep its forearm rotation.)
 */
export function faceCamera(part: THREE.Object3D, camera: THREE.Camera): void {
  part.quaternion.copy(camera.quaternion);
}

// ---------------------------------------------------------------------------
// Attach helper: put a hand on the end of an arm.
//
// - `armGroup` is a group in ARM LOCAL space (e.g. buildArm's output,
//   origin = shoulder, joints expressed in the same space).
// - `handGroup` is buildHand's output (origin = wrist, +y = outward
//   along the forearm once rotated).
// - The hand group is positioned so its wrist origin lands exactly on
//   joints.handAnchor and rotated by the forearm rotation, so the
//   hand's +y runs along dirFore and its +x along perpLeft(dirFore) —
//   the hand grows out of the wrist along the forearm, overlapping the
//   arm's wrist cap (the anchor is already 6 rig units past the wrist,
//   and the shape extends ~0.28 * size back over the wrist from its
//   centre law, so there is no gap at any elbow bend).
// - The hand is drawn slightly in front of the arm (z = 0.3 in arm
//   space) so its fill never z-fights the arm's wrist cap.
// - The hand group is ADDED to the arm group and the arm group is
//   returned, so the pair can be posed / mirrored as one unit (see
//   armPreview.poseArmOnTorso): a left arm's mirror flips the hand's
//   thumb side with it, which is the correct stickman behaviour.
// ---------------------------------------------------------------------------

const HAND_Z = 0.3;

export function buildArmWithHand(
  armGroup: THREE.Group,
  handGroup: THREE.Group,
  joints: ArmJoints,
): THREE.Group {
  const rotation = forearmRotation(joints);
  handGroup.position.copy(rigPos(joints.handAnchor.x, joints.handAnchor.y, HAND_Z));
  handGroup.rotation.z = rotation;
  handGroup.name = `hand-on-arm:${handGroup.name}`;
  handGroup.userData.handAnchor = joints.handAnchor;
  handGroup.userData.forearmRotation = rotation;
  handGroup.userData.armSpace = true;
  armGroup.add(handGroup);
  armGroup.userData.hasHand = true;
  return armGroup;
}

/**
 * Convenience: build a hand from a render input and attach it to an arm
 * group in one call.
 */
export function attachHand(
  armGroup: THREE.Group,
  input: HandRenderInput,
  joints: ArmJoints,
  options: BuildHandOptions = {},
): THREE.Group {
  return buildArmWithHand(
    armGroup,
    buildHand(input.spec, input.outline, options),
    joints,
  );
}

// ---------------------------------------------------------------------------
// 1080x1920 portrait scene setup
// ---------------------------------------------------------------------------

export function createPortraitCamera(
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
  options: HandPreviewOptions = {},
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

export function createHandScene(
  spec: HandSpec,
  outline: HandOutlinePoint[],
  options: HandPreviewOptions = {},
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
): HandPortraitScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.background ?? '#20242c');

  const camera = createPortraitCamera(width, height, options);
  const hand = buildHand(spec, outline);
  faceCamera(hand, camera);
  scene.add(hand);

  return { scene, camera, hand, width, height };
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
