// storyforge / character-builder — Three.js preview backend: SCENE
// UNVERIFIED — CI pending
//
// Renders a WHOLE scene (SPEC-SCENE.md) for the browser preview: the
// background shapes (flat rect / horizon sky + ground rects / sun
// circle) as flat meshes at the back, then every placed cast member
// in authored order (later members in front), on a 9:16 portrait
// stage. This file consumes the ASSEMBLED scene rig produced by
// src/scene/assembleScene.ts — stage-space background geometry and
// stage-space character outlines — and never recomputes placement:
// no assembleCharacter calls, no scale / mirror / ground-snap math
// live here, so the preview shows exactly the points the wgpu backend
// will draw from the same scene rig (the parity contract of every
// earlier preview).
//
// Coordinate law (SPEC-SCENE.md): STAGE space, origin TOP-LEFT,
// +x RIGHT, +y DOWN (screen space), units = rig units. Three.js is
// +y UP, so every stage point is converted exactly once, at the
// boundary, by `toThree()` / `rigPos()` below (y is negated) — the
// SAME law as characterPreview.ts. Character parts are rendered by
// characterPreview's own `buildCharacterGroup`, whose boundary applies
// the identical flip to the member's stage-space outlines; points are
// never flipped twice and never re-placed. Each character stays a flat
// 2D painted stickman in the XY plane facing +Z — grown from the
// shared part outlines, never a 3D-modelled character (charter).
//
// Ground law: the scene AUTHORES `groundLineY` and assembly snaps
// every member's own groundY onto it exactly. The preview can draw a
// single horizontal line at that height, spanning the stage, so a
// reviewer can see every character standing ON the same line — it is
// a review aid, not part of the scene painting.
//
// Types: this preview consumes the REAL scene model from
// src/scene/types.ts (INTEGRATION-SCENE.md ruling 2) — SceneRig,
// SceneShape, PlacedCharacter, StageSize. Each placed member carries
// its resolved CharacterSpec in `character`, which is the paint
// source for characterPreview's buildCharacterGroup, exactly as in
// the assembly batch (an AssembledCharacter deliberately carries no
// spec or colours). The legacy local view-type names are kept as
// aliases of the real types.

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Shared data model — imported from the shared model modules. The
// assembled-character types come from ../character/types
// (SPEC-ASSEMBLY.md); the point type comes from ../parts/head/types.
// Character rendering itself is delegated to ./characterPreview.
// ---------------------------------------------------------------------------

import type { RigPoint } from '../parts/head/types';

import type {
  AssembledCharacter,
  CharacterSpec,
  DrawOrder,
} from '../character/types';
import type {
  PlacedCharacter,
  SceneRig,
  SceneShape,
  StageSize,
} from '../scene/types';
import { buildCharacterGroup, createPortraitRenderer } from './characterPreview';

export type {
  AssembledCharacter,
  CharacterBBox,
  CharacterJoints,
  CharacterOutlines,
  CharacterPose,
  CharacterSpec,
} from '../character/types';
export { faceCamera } from './characterPreview';

// ---------------------------------------------------------------------------
// Scene-rig types — the REAL types from src/scene/types.ts (see the
// header note). The legacy view names are aliases so existing
// callers keep compiling. All geometry here is STAGE space.
// ---------------------------------------------------------------------------

/** Stage dimensions in rig units (default stage: 1080 x 1920, 9:16). */
export type SceneStageSize = StageSize;

/** One background shape in stage space, as emitted by scene assembly. */
export type SceneBackgroundShape = SceneShape;

/**
 * One placed cast member: outlines and joints ALREADY in stage space
 * (placement applied by scene assembly — ground snapped onto the
 * scene groundLineY, facing mirrored, scaled), `groundY` is the
 * scene groundLineY itself, and `character` is the resolved
 * CharacterSpec — the paint source for buildCharacterGroup.
 */
export type ScenePlacedMember = PlacedCharacter;

/** The assembled scene rig: background shapes + placed cast + order. */
export type SceneRigView = SceneRig;

/** A sampled outline point, in rig units in STAGE space. */
export type SceneOutlinePoint = RigPoint;

// ---------------------------------------------------------------------------
// Options / scene bundle
// ---------------------------------------------------------------------------

export interface ScenePreviewOptions {
  /** Backdrop colour behind the stage (letterbox). Default '#20242c'. */
  background?: string;
  /** Z distance of the camera from the stage plane. Default 100. */
  cameraZ?: number;
  /** Draw the authored ground line at `groundLineY`. Default true. */
  showGroundLine?: boolean;
  /** Ground line colour. Default '#3fbf6f'. */
  groundLineColor?: string;
  /** Draw the stage frame around the stage bounds. Default true. */
  showFrame?: boolean;
  /** Stage frame colour. Default '#e8e8e8'. */
  frameColor?: string;
  /** Also draw characters' joint markers (review/debug only). Default false. */
  showJoints?: boolean;
}

export interface ScenePortraitView {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  stage: THREE.Group;
  width: number;
  height: number;
}

export const PREVIEW_WIDTH = 1080;
export const PREVIEW_HEIGHT = 1920;

// ---------------------------------------------------------------------------
// Coordinate conversion — the ONLY place stage space becomes Three.js
// space in this file. (Same law as characterPreview.ts: stage +y is
// DOWN, Three.js +y is UP.) Character outlines go through
// characterPreview's own identical boundary inside buildCharacterGroup.
// ---------------------------------------------------------------------------

function toThree(p: SceneOutlinePoint, z = 0): THREE.Vector3 {
  return new THREE.Vector3(p.x, -p.y, z);
}

/** Stage-space (x, y-down) -> local group position (y-up). */
function rigPos(x: number, yDown: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, -yDown, z);
}

// ---------------------------------------------------------------------------
// Z layering (preview depth aid only — the ORDER is the scene rig's,
// never re-decided here): background shapes behind everything, each
// successive shape a hair in front of the previous; then the ground
// line; then cast members in authored order, each member stepped by
// MEMBER_Z_STEP so a whole character (whose parts internally step by
// characterPreview's PART_Z_STEP, at most ~3 units) stays in front of
// the previous member; the stage frame floats above all as a border.
// ---------------------------------------------------------------------------

/** Z of the first (rearmost) background shape. */
export const BACKGROUND_Z = -10;
/** Z step between successive background shapes. */
export const BACKGROUND_Z_STEP = 0.1;
/** Z step between successive cast members. */
export const MEMBER_Z_STEP = 4;
/** Z of the stage frame (a border, drawn over the painting). */
export const FRAME_Z = 50;

// ---------------------------------------------------------------------------
// Background shapes: stage-space rect -> PlaneGeometry, circle ->
// CircleGeometry, centred through the y-flip boundary. The shapes are
// used verbatim; only the boundary touches them. MeshBasicMaterial,
// DoubleSide — flat painted backdrop, exactly like the part fills.
// ---------------------------------------------------------------------------

export function buildBackgroundShape(
  shape: SceneBackgroundShape,
  index: number,
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color(shape.fill),
    side: THREE.DoubleSide,
  });
  let mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  if (shape.kind === 'rect') {
    if (shape.width <= 0 || shape.height <= 0) {
      throw new Error(
        `scenePreview: background rect ${index} needs positive width/height, got ${shape.width}x${shape.height}`,
      );
    }
    mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(shape.width, shape.height),
      material,
    );
    // PlaneGeometry is centred: place it on the rect's centre, which
    // in stage space is the top-left corner plus half extents.
    mesh.position.copy(
      rigPos(shape.x + shape.width / 2, shape.y + shape.height / 2, 0),
    );
    mesh.name = `scene-bg:rect:${index}`;
  } else {
    if (shape.r <= 0) {
      throw new Error(
        `scenePreview: background circle ${index} needs positive r, got ${shape.r}`,
      );
    }
    mesh = new THREE.Mesh(new THREE.CircleGeometry(shape.r, 48), material);
    mesh.position.copy(rigPos(shape.cx, shape.cy, 0));
    mesh.name = `scene-bg:circle:${index}`;
  }
  mesh.position.z = BACKGROUND_Z + index * BACKGROUND_Z_STEP;
  mesh.userData.shape = shape;
  return mesh;
}

/** All background shapes, in the rig's order, as one group. */
export function buildBackgroundGroup(rig: SceneRigView): THREE.Group {
  const group = new THREE.Group();
  group.name = 'scene-background';
  rig.background.forEach((shape, i) => {
    group.add(buildBackgroundShape(shape, i));
  });
  return group;
}

// ---------------------------------------------------------------------------
// Ground line (preview-only review aid): a horizontal line at the
// scene's authored `groundLineY`, spanning the full stage width, so a
// reviewer can verify every member's ground snapped onto it. NOT
// part of the scene painting.
// ---------------------------------------------------------------------------

export function buildSceneGroundLine(
  rig: SceneRigView,
  color = '#3fbf6f',
): THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial> {
  const y = rig.groundLineY;
  const from = toThree({ x: 0, y }, 0.1);
  const to = toThree({ x: rig.stage.width, y }, 0.1);
  const geometry = new THREE.BufferGeometry().setFromPoints([from, to]);
  const material = new THREE.LineBasicMaterial({
    color: new THREE.Color(color),
  });
  const line = new THREE.Line(geometry, material);
  line.name = 'scene-ground-line';
  line.userData.groundY = y;
  return line;
}

// ---------------------------------------------------------------------------
// Stage frame (preview-only review aid): the stage bounds as a closed
// rectangle, so a reviewer can see the 9:16 frame the episode renders
// into — anything painted outside it is cropped by the final render.
// NOT part of the scene painting.
// ---------------------------------------------------------------------------

export function buildStageFrame(
  stage: SceneStageSize,
  color = '#e8e8e8',
): THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial> {
  const corners: SceneOutlinePoint[] = [
    { x: 0, y: 0 },
    { x: stage.width, y: 0 },
    { x: stage.width, y: stage.height },
    { x: 0, y: stage.height },
  ];
  const positions = new Float32Array(corners.length * 3);
  corners.forEach((p, i) => {
    const v = toThree(p, FRAME_Z);
    positions[i * 3] = v.x;
    positions[i * 3 + 1] = v.y;
    positions[i * 3 + 2] = v.z;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({
    color: new THREE.Color(color),
  });
  const frame = new THREE.LineLoop(geometry, material);
  frame.name = 'scene-stage-frame';
  frame.userData.stage = stage;
  return frame;
}

// ---------------------------------------------------------------------------
// One cast member: the member's STAGE-space rig rendered by
// characterPreview's buildCharacterGroup — the identical part
// rendering (render list, paint, draw order, y-flip) as the character
// preview, fed an AssembledCharacter-shaped view of the member. No
// placement transform is applied: assembly already baked scale,
// mirror and ground-snap into these outlines (SPEC-SCENE.md), and
// re-applying them here would double the placement. The member's own
// ground line is suppressed (the scene draws ONE shared line).
// ---------------------------------------------------------------------------

/** Canonical part order, used only when a member omits its drawOrder. */
const DEFAULT_PART_ORDER: DrawOrder = [
  'legLeft',
  'legRight',
  'footLeft',
  'footRight',
  'torso',
  'armLeft',
  'armRight',
  'handLeft',
  'handRight',
  'head',
];

function memberAsAssembled(member: ScenePlacedMember): AssembledCharacter {
  // A PlacedCharacter does not carry a part drawOrder (placement is
  // order-preserving); the canonical part order filtered to the
  // parts present IS the member's order.
  const drawOrder = DEFAULT_PART_ORDER.filter(
    (partId) => member.outlines[partId],
  );
  return {
    name: member.id,
    outlines: member.outlines,
    joints: member.joints,
    groundY: member.groundY,
    height: member.bbox.maxY - member.bbox.minY,
    bbox: member.bbox,
    drawOrder,
  };
}

export function buildSceneMember(
  member: ScenePlacedMember,
  options: ScenePreviewOptions = {},
): THREE.Group {
  const assembled = memberAsAssembled(member);
  const character = buildCharacterGroup(assembled, member.character, {
    showGroundLine: false,
    showJoints: options.showJoints,
  });
  const group = new THREE.Group();
  group.name = `scene-cast:${member.id}`;
  group.add(character);
  group.userData.memberId = member.id;
  group.userData.groundY = member.groundY;
  group.userData.bbox = member.bbox;
  return group;
}

// ---------------------------------------------------------------------------
// Whole scene: background first, then cast in authored order (later
// members in front, stepped by MEMBER_Z_STEP), then the review aids.
// The group sits at the STAGE-space origin (top-left); scene helpers
// frame it from the stage size.
// ---------------------------------------------------------------------------

export function buildSceneGroup(
  rig: SceneRigView,
  options: ScenePreviewOptions = {},
): THREE.Group {
  const stageGroup = new THREE.Group();
  stageGroup.name = `scene:${rig.name}`;

  stageGroup.add(buildBackgroundGroup(rig));

  if (options.showGroundLine ?? true) {
    stageGroup.add(buildSceneGroundLine(rig, options.groundLineColor));
  }

  // Authored order IS the draw order (SPEC-SCENE.md); when the rig
  // also lists drawOrder ids, honour that listing instead — it must
  // name the same members, never a different set.
  let members = rig.cast;
  if (rig.drawOrder) {
    const byId = new Map(rig.cast.map((m) => [m.id, m] as const));
    const ordered: ScenePlacedMember[] = [];
    for (const id of rig.drawOrder) {
      if (id === 'background') continue;
      const member = byId.get(id);
      if (member) {
        ordered.push(member);
        byId.delete(id);
      }
    }
    for (const member of byId.values()) ordered.push(member);
    members = ordered;
  }

  members.forEach((member, i) => {
    const group = buildSceneMember(member, options);
    group.position.z = i * MEMBER_Z_STEP;
    stageGroup.add(group);
  });

  if (options.showFrame ?? true) {
    stageGroup.add(buildStageFrame(rig.stage, options.frameColor));
  }

  stageGroup.userData.name = rig.name;
  stageGroup.userData.stage = rig.stage;
  stageGroup.userData.groundLineY = rig.groundLineY;
  stageGroup.userData.drawOrder = rig.drawOrder;
  return stageGroup;
}

// ---------------------------------------------------------------------------
// Portrait camera fitted to the stage: the view is EXACTLY the stage
// (view height = stage height, view width = stage width), centred on
// the stage centre through the same rigPos y-flip boundary, so the
// stage fills the frame edge to edge — what the preview shows is what
// the 9:16 render contains.
// ---------------------------------------------------------------------------

export function createStageCamera(
  stage: SceneStageSize,
  options: ScenePreviewOptions = {},
): THREE.OrthographicCamera {
  const viewHeight = stage.height;
  const aspect = stage.width / stage.height;
  const viewWidth = viewHeight * aspect;
  const camera = new THREE.OrthographicCamera(
    -viewWidth / 2,
    viewWidth / 2,
    viewHeight / 2,
    -viewHeight / 2,
    0.1,
    2000,
  );
  const centre = rigPos(stage.width / 2, stage.height / 2, options.cameraZ ?? 100);
  camera.position.copy(centre);
  camera.lookAt(centre.x, centre.y, 0);
  return camera;
}

/**
 * Portrait scene for a whole scene rig: stage-fitted camera, the
 * scene group built by buildSceneGroup, and the renderer size left
 * to createSceneRenderer (or characterPreview's
 * createPortraitRenderer) at the stage's own dimensions.
 */
export function createSceneView(
  rig: SceneRigView,
  options: ScenePreviewOptions = {},
): ScenePortraitView {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.background ?? '#20242c');

  const camera = createStageCamera(rig.stage, options);
  const stageGroup = buildSceneGroup(rig, options);
  scene.add(stageGroup);

  return {
    scene,
    camera,
    stage: stageGroup,
    width: rig.stage.width,
    height: rig.stage.height,
  };
}

/** Renderer sized for the scene's own stage (1080x1920 by default). */
export function createSceneRenderer(
  canvas: HTMLCanvasElement,
  stage: SceneStageSize = { width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT },
): THREE.WebGLRenderer {
  return createPortraitRenderer(canvas, stage.width, stage.height);
}
