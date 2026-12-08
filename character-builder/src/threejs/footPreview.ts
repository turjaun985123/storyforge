// storyforge / character-builder — Three.js preview backend: FOOT
// UNVERIFIED — CI pending
//
// Builds a camera-facing 2D foot for the browser preview from a SAMPLED
// outline (see SPEC-FEET.md: `sampleFootOutline(spec, segments)` is the
// parity contract — this file never invents its own outline, it renders
// the points it is given, so the preview shows exactly what the wgpu
// backend will draw).
//
// Coordinate law (SPEC-FEET.md): foot LOCAL space, origin = ankle attach
// point (the leg's footAnchor lands here), +x = FORWARD (toe direction),
// +y DOWN, units = rig units. The ankle point sits ANKLE_DROP (4) rig
// units above the sole line inside the shoe, so the sole in local space
// is at soleY = height - 4, and a foot placed at a leg's footAnchor puts
// its sole at footAnchor.y + (height - 4) in leg space — the standing
// ground line for that leg. Three.js is +y UP, so every rig point is
// converted exactly once, at the boundary, by `toThree()` (y negated).
// The foot stays a flat 2D silhouette in the XY plane facing +Z — a
// simple shoe/foot blob with a flat clamped sole, never 3D-modelled, no
// toes, no laces (charter).
//
// Characters are FOOTLESS BY DEFAULT (standing user law): a leg with no
// foot attached is the normal case, and this file is only used when a
// character spec explicitly opts into feet.
//
// GROUND-ALIGNED FRAME (the key difference from the hand attach): a hand
// rotates with the forearm, a foot must NOT rotate with the shin — a
// standing foot's sole stays flat on the ground whatever the shin angle
// is. `poseFootOnLeg` therefore places the foot at the footAnchor with
// NO rotation: the foot's local axes stay aligned with the leg/body
// axes (+x forward/outward, +y down toward the ground), and only its
// position follows the FK footAnchor.
//
// MIRROR: foot local +x is the toe direction. In LEG space the leg's +x
// is always OUTWARD, so a foot posed in leg space points outward for
// both sides with no mirror of its own — when the leg is posed/mirrored
// onto a torso (see legPreview.poseLegOnTorso), the foot rides along as
// a child and mirrors with the leg, exactly like the hand on an arm.
// Callers posing a foot DIRECTLY in body space (no leg group in
// between) pass `mirror: true` for a left foot, which flips the toe
// direction with scale.x = -1.

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Shared data model — imported from the shared model modules. Foot types
// come from ../parts/foot/types (SPEC-FEET.md shared data model); the
// point type comes from ../parts/head/types, leg types from
// ../parts/leg/types.
// ---------------------------------------------------------------------------

import type { RigPoint } from '../parts/head/types';

export type { HeadAnchors, HeadSpec, HeadTypeId } from '../parts/head/types';

import type { FootSpec } from '../parts/foot/types';

export type { FootSpec, FootTypeId } from '../parts/foot/types';

import type { LegJoints, LegSpec } from '../parts/leg/types';

export type { LegJoints, LegSpec, LegSide, LegTypeId } from '../parts/leg/types';

/** A sampled outline point, in rig units relative to the ankle point. */
export type FootOutlinePoint = RigPoint;

/** One foot ready to render: its spec plus the sampled outline for it. */
export interface FootRenderInput {
  spec: FootSpec;
  outline: FootOutlinePoint[];
}

/** The ankle point sits this far above the sole line (SPEC-FEET.md). */
export const ANKLE_DROP = 4;

/** Sole line in foot local space: soleY = height - ANKLE_DROP. */
export function soleYFor(spec: Pick<FootSpec, 'height'>): number {
  return spec.height - ANKLE_DROP;
}

/**
 * Standing ground line for a foot on a leg, in LEG space: the foot's
 * origin lands on the footAnchor, so the sole (and the ground) sits at
 * footAnchor.y + soleY. Both feet of a standing character share this y
 * when their legs reach the same footAnchor depth.
 */
export function groundLineYFor(
  spec: Pick<FootSpec, 'height'>,
  joints: Pick<LegJoints, 'footAnchor'>,
): number {
  return joints.footAnchor.y + soleYFor(spec);
}

// ---------------------------------------------------------------------------
// Options / scene bundle
// ---------------------------------------------------------------------------

export interface FootPreviewOptions {
  /** Rig units visible vertically in the portrait frame. Default 420. */
  viewHeight?: number;
  /** Background colour of the preview scene. Default '#20242c'. */
  background?: string;
  /** Z distance of the camera from the foot plane. Default 100. */
  cameraZ?: number;
}

export interface FootPortraitScene {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  foot: THREE.Group;
  width: number;
  height: number;
}

export const PREVIEW_WIDTH = 1080;
export const PREVIEW_HEIGHT = 1920;

// ---------------------------------------------------------------------------
// Coordinate conversion — the ONLY place rig space becomes Three.js space.
// ---------------------------------------------------------------------------

function toThree(p: FootOutlinePoint, z = 0): THREE.Vector3 {
  return new THREE.Vector3(p.x, -p.y, z);
}

/** Rig-space (x, y-down) -> local group position (y-up). */
function rigPos(x: number, yDown: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, -yDown, z);
}

// ---------------------------------------------------------------------------
// Fill: THREE.Shape from the sampled outline points -> flat filled mesh.
// The outline's flat sole clamp (SPEC-FEET.md) is already in the sampled
// points, so the fill's bottom edge is the sole line.
// ---------------------------------------------------------------------------

export function buildFootFill(
  spec: FootSpec,
  outline: FootOutlinePoint[],
): THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial> {
  if (outline.length < 3) {
    throw new Error(
      `footPreview: outline for '${spec.type}' needs >= 3 points, got ${outline.length}`,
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
  mesh.name = `foot-fill:${spec.type}`;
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

export function buildFootOutline(
  spec: FootSpec,
  outline: FootOutlinePoint[],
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
  loop.name = `foot-outline:${spec.type}`;
  loop.userData.outlineWidth = spec.outlineWidth;
  return loop;
}

// ---------------------------------------------------------------------------
// Ground line (preview-only review aid): a horizontal line through the
// sole, in FOOT local space, spanning `halfExtent` either side of the
// ankle point. It exists so a reviewer can see the flat-sole / ground
// law on the contact sheet; it is NOT part of the character painting.
// ---------------------------------------------------------------------------

const GROUND_Z = 0.4;

export function buildGroundLine(
  spec: FootSpec,
  halfExtent = 60,
  colour = '#8be08b',
): THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial> {
  const y = soleYFor(spec);
  const geometry = new THREE.BufferGeometry().setFromPoints([
    rigPos(-halfExtent, y, GROUND_Z),
    rigPos(halfExtent, y, GROUND_Z),
  ]);
  const line = new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({ color: new THREE.Color(colour) }),
  );
  line.name = `ground-line:${spec.type}`;
  line.userData.soleY = y;
  return line;
}

/** Small marker at the ankle attach point (origin), review/debug only. */
export function buildAnkleMarker(colour = '#5cc8ff'): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(3, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(colour), side: THREE.DoubleSide }),
  );
  mesh.position.copy(rigPos(0, 0, GROUND_Z));
  mesh.name = 'joint:ankleAttach';
  return mesh;
}

// ---------------------------------------------------------------------------
// Whole foot + camera-facing law
// ---------------------------------------------------------------------------

export interface BuildFootOptions {
  /** Also draw the ground line through the sole (review only). Default false. */
  showGroundLine?: boolean;
  /** Also draw the ankle attach marker (review/debug only). Default false. */
  showAnkle?: boolean;
}

export function buildFoot(
  spec: FootSpec,
  outline: FootOutlinePoint[],
  options: BuildFootOptions = {},
): THREE.Group {
  const foot = new THREE.Group();
  foot.name = `foot:${spec.type}`;
  foot.add(buildFootFill(spec, outline));
  foot.add(buildFootOutline(spec, outline));
  if (options.showGroundLine) {
    foot.add(buildGroundLine(spec));
  }
  if (options.showAnkle) {
    foot.add(buildAnkleMarker());
  }
  // The foot's local origin IS its ankle attach point (SPEC-FEET.md
  // coordinate law); stash the sole offset so pose helpers / callers
  // never have to recompute the ground line.
  foot.userData.ankleAnchor = { x: 0, y: 0 } satisfies RigPoint;
  foot.userData.soleY = soleYFor(spec);
  foot.userData.spec = spec;
  return foot;
}

/**
 * Camera-facing law: the painted foot always turns to face the camera.
 * Call once per frame (or after any camera move) in the preview loop.
 * (Do NOT call this on a foot already posed on a leg — the leg owns the
 * facing, and the foot must keep its ground-aligned frame.)
 */
export function faceCamera(part: THREE.Object3D, camera: THREE.Camera): void {
  part.quaternion.copy(camera.quaternion);
}

// ---------------------------------------------------------------------------
// Pose helper: place ONE foot on a leg, in LEG space.
//
// - The foot group is positioned (through rigPos, the single y-flip
//   boundary) so its local origin — the ankle attach point — lands
//   exactly on the leg's computed footAnchor (joints.footAnchor, the
//   stub 6 rig units past the ankle, SPEC-LEGS.md FK).
// - GROUND-ALIGNED FRAME: the foot is NOT rotated to the shin angle.
//   Its rotation stays 0 in leg space, so its sole (local y = soleY)
//   is horizontal and the standing ground line in leg space is the
//   single value groundLineYFor(spec, joints). A bent or angled shin
//   moves WHERE the foot hangs, never how it tilts.
// - MIRROR: none in leg space (leg local +x is outward for both sides,
//   and foot local +x — the toe — follows it). Pass `mirror: true` ONLY
//   when posing directly in body space for a LEFT foot, where outward
//   is -x: the group is flipped with scale.x = -1 so the toe points
//   outward there too. The fill is DoubleSide and the outline a
//   LineLoop, so the mirrored painting renders identically; the sampled
//   points themselves are untouched.
// - The foot is drawn slightly in front of the leg (z = FOOT_Z in leg
//   space) so its fill never z-fights the leg's ankle cap.
// ---------------------------------------------------------------------------

const FOOT_Z = 0.3;

export interface PoseFootOptions extends BuildFootOptions {
  /**
   * Flip the toe direction (scale.x = -1). Only for posing directly in
   * body space for a left foot — see the mirror note above. Default false.
   */
  mirror?: boolean;
}

export function poseFootOnLeg(
  input: FootRenderInput,
  legSpec: LegSpec,
  joints: LegJoints,
  options: PoseFootOptions = {},
): THREE.Group {
  const { spec, outline } = input;
  const foot = buildFoot(spec, outline, options);

  foot.position.copy(rigPos(joints.footAnchor.x, joints.footAnchor.y, FOOT_Z));
  // Ground-aligned frame: rotation deliberately left at 0 — see header.
  foot.rotation.z = 0;
  if (options.mirror) {
    foot.scale.x = -1; // body-space left foot: toe -> -x (outward)
  }
  foot.name = `foot-posed:${spec.type}:${legSpec.side}`;
  foot.userData.footAnchorInLegSpace = joints.footAnchor;
  foot.userData.groundLineY = groundLineYFor(spec, joints);
  foot.userData.groundAligned = true;
  foot.userData.mirrored = options.mirror ?? false;
  foot.userData.legSpace = !(options.mirror ?? false);
  return foot;
}

// ---------------------------------------------------------------------------
// Attach helper: add a foot to a leg group, like handPreview's
// buildArmWithHand. `legGroup` is a group in LEG LOCAL space (e.g.
// legPreview.buildLeg's output, origin = hip, joints in the same
// space). The foot is posed with poseFootOnLeg (ground-aligned, no
// mirror of its own) and ADDED to the leg group; the leg group is
// returned, so leg + foot can be posed / mirrored onto a torso as one
// unit — a left leg's mirror flips the foot's toe direction with it,
// which is the correct stickman behaviour.
// ---------------------------------------------------------------------------

export function buildLegWithFoot(
  legGroup: THREE.Group,
  footGroup: THREE.Group,
  legSpec: LegSpec,
  joints: LegJoints,
): THREE.Group {
  footGroup.position.copy(rigPos(joints.footAnchor.x, joints.footAnchor.y, FOOT_Z));
  footGroup.rotation.z = 0; // ground-aligned frame — never the shin angle
  footGroup.name = `foot-on-leg:${footGroup.name}`;
  footGroup.userData.footAnchor = joints.footAnchor;
  footGroup.userData.groundLineY = joints.footAnchor.y + soleYFor(
    (footGroup.userData.spec as FootSpec) ?? { height: ANKLE_DROP },
  );
  footGroup.userData.legSpace = true;
  legGroup.add(footGroup);
  legGroup.userData.hasFoot = true;
  legGroup.userData.footSide = legSpec.side;
  return legGroup;
}

/** Convenience: build a foot from a render input and attach it in one call. */
export function attachFoot(
  legGroup: THREE.Group,
  input: FootRenderInput,
  legSpec: LegSpec,
  joints: LegJoints,
  options: BuildFootOptions = {},
): THREE.Group {
  return buildLegWithFoot(
    legGroup,
    buildFoot(input.spec, input.outline, options),
    legSpec,
    joints,
  );
}

// ---------------------------------------------------------------------------
// 1080x1920 portrait scene setup
// ---------------------------------------------------------------------------

export function createPortraitCamera(
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
  options: FootPreviewOptions = {},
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

export function createFootScene(
  spec: FootSpec,
  outline: FootOutlinePoint[],
  options: FootPreviewOptions = {},
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
): FootPortraitScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.background ?? '#20242c');

  const camera = createPortraitCamera(width, height, options);
  const foot = buildFoot(spec, outline);
  faceCamera(foot, camera);
  scene.add(foot);

  return { scene, camera, foot, width, height };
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
