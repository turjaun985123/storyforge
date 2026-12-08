// storyforge / character-builder — Three.js preview backend: HEAD
// UNVERIFIED — CI pending
//
// Builds a camera-facing 2D head for the browser preview from a SAMPLED
// outline (see SPEC-HEAD.md: `sampleOutline(spec, segments)` is the parity
// contract — this file never invents its own outline, it renders the points
// it is given, so the preview shows exactly what the wgpu backend will draw).
//
// Coordinate law (SPEC-HEAD.md): head centre = (0,0), +x right, +y DOWN
// (screen space), units = rig units. Three.js is +y UP, so every rig point
// is converted exactly once, at the boundary, by `toThree()` (y is negated).
// The head itself stays a flat 2D shape in the XY plane facing +Z — a
// painted vector head in 3D space, never a 3D-modelled head (charter).

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Shared data model — imported from the shared model module (fix round
// 2026-12-08; this file previously mirrored the types locally). The style
// ids are the canonical sets from types.ts:
//   eyes  dot | round-open | happy-arc | tired-half | surprised-o | closed
//   mouth smile | flat | open-o | grin | sad | smirk
//   brows none | neutral | raised | worried | angry
// Eye `spacing` is the CENTRE-TO-CENTRE distance between the eyes, in
// radius fractions: each eye centre sits at x = +/-(spacing / 2) * radius.
// ---------------------------------------------------------------------------

import type { RigPoint } from '../parts/head/types';

export type {
  BrowStyleId,
  EyeStyleId,
  FaceSpec,
  HeadAnchors,
  HeadSpec,
  HeadTypeId,
  MouthStyleId,
} from '../parts/head/types';

import type { HeadSpec } from '../parts/head/types';

/** A sampled outline point, in rig units relative to the head centre. */
export type OutlinePoint = RigPoint;

// ---------------------------------------------------------------------------
// Options / scene bundle
// ---------------------------------------------------------------------------

export interface HeadPreviewOptions {
  /** Rig units visible vertically in the portrait frame. Default 320. */
  viewHeight?: number;
  /** Background colour of the preview scene. Default '#20242c'. */
  background?: string;
  /** Z distance of the camera from the head plane. Default 100. */
  cameraZ?: number;
}

export interface PortraitScene {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  head: THREE.Group;
  width: number;
  height: number;
}

export const PREVIEW_WIDTH = 1080;
export const PREVIEW_HEIGHT = 1920;

// ---------------------------------------------------------------------------
// Coordinate conversion — the ONLY place rig space becomes Three.js space.
// ---------------------------------------------------------------------------

function toThree(p: OutlinePoint, z = 0): THREE.Vector3 {
  return new THREE.Vector3(p.x, -p.y, z);
}

/** Rig-space (x, y-down) -> local head-group position (y-up). */
function rigPos(x: number, yDown: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, -yDown, z);
}

// ---------------------------------------------------------------------------
// Fill: THREE.Shape from the sampled outline points -> flat filled mesh.
// ---------------------------------------------------------------------------

export function buildHeadFill(
  spec: HeadSpec,
  outline: OutlinePoint[],
): THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial> {
  if (outline.length < 3) {
    throw new Error(
      `headPreview: outline for '${spec.type}' needs >= 3 points, got ${outline.length}`,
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
  mesh.name = `head-fill:${spec.type}`;
  return mesh;
}

// ---------------------------------------------------------------------------
// Outline: the same sampled points as a closed Line loop, slightly in front
// of the fill so it never z-fights. (THREE.LineBasicMaterial is 1px on most
// platforms; the width-true outline is the wgpu backend's job — parity is in
// the sampled POINTS, which are identical here. `spec.outlineWidth` is kept
// in userData so tooling can read the authored width from the preview too.)
// ---------------------------------------------------------------------------

export function buildHeadOutline(
  spec: HeadSpec,
  outline: OutlinePoint[],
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
  loop.name = `head-outline:${spec.type}`;
  loop.userData.outlineWidth = spec.outlineWidth;
  return loop;
}

// ---------------------------------------------------------------------------
// Face primitives — simple meshes / lines, positioned RELATIVE to the head
// centre in radius fractions (SPEC-HEAD.md FaceSpec), converted via rigPos().
// ---------------------------------------------------------------------------

const FACE_Z = 0.4;

function filledEllipse(
  rx: number,
  ry: number,
  colour: string,
): THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial> {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(colour), side: THREE.DoubleSide }),
  );
  mesh.scale.set(Math.max(rx, 0.001), Math.max(ry, 0.001), 1);
  return mesh;
}

function lineFromRigPoints(
  points: OutlinePoint[],
  colour: string,
  z = FACE_Z,
): THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial> {
  const positions = new Float32Array(points.length * 3);
  points.forEach((p, i) => {
    const v = rigPos(p.x, p.y, z);
    positions[i * 3] = v.x;
    positions[i * 3 + 1] = v.y;
    positions[i * 3 + 2] = v.z;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({ color: new THREE.Color(colour) }),
  );
}

/** Arc of rig-space points, angles in degrees, 0 = +x, positive = clockwise (y-down). */
function arcPoints(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
  steps = 16,
): OutlinePoint[] {
  const pts: OutlinePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = ((startDeg + ((endDeg - startDeg) * i) / steps) * Math.PI) / 180;
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return pts;
}

function buildEye(spec: HeadSpec, side: -1 | 1): THREE.Group {
  const { eyes } = spec.face;
  const r = spec.radius;
  const eye = new THREE.Group();
  eye.name = side < 0 ? 'eye:left' : 'eye:right';

  // Centre-to-centre spacing: each eye centre is half the spacing out.
  const cx = (side * eyes.spacing * r) / 2;
  const cy = eyes.y * r;
  const eyeR = r * 0.11;
  const openness = THREE.MathUtils.clamp(eyes.openness, 0, 1);
  const colour = spec.outline;

  if (eyes.style === 'closed') {
    // A short horizontal stroke.
    eye.add(lineFromRigPoints([{ x: cx - eyeR, y: cy }, { x: cx + eyeR, y: cy }], colour));
    return eye;
  }
  if (eyes.style === 'happy-arc') {
    // Upward arc (∧ in y-down space: arc over the top half).
    eye.add(lineFromRigPoints(arcPoints(cx, cy + eyeR * 0.4, eyeR, 180, 360), colour));
    return eye;
  }
  if (eyes.style === 'tired-half') {
    // Half-lidded: a lid stroke above a small pupil peeking out.
    const pupil = filledEllipse(eyeR * 0.7, eyeR * 0.7 * Math.max(openness, 0.2), colour);
    pupil.position.copy(rigPos(cx, cy + eyeR * 0.25, FACE_Z));
    eye.add(pupil);
    eye.add(
      lineFromRigPoints(
        [{ x: cx - eyeR, y: cy - eyeR * 0.35 }, { x: cx + eyeR, y: cy - eyeR * 0.35 }],
        colour,
      ),
    );
    return eye;
  }
  if (eyes.style === 'surprised-o') {
    // A wide ring: larger disc, openness floored so it never collapses.
    const ring = filledEllipse(eyeR * 1.25, eyeR * 1.25 * Math.max(openness, 0.65), colour);
    ring.position.copy(rigPos(cx, cy, FACE_Z));
    eye.add(ring);
    return eye;
  }
  if (eyes.style === 'round-open') {
    // Open eye: pupil disc with the gaze shifting it inside the eye area.
    const pupil = filledEllipse(eyeR * 0.85, eyeR * 0.85 * Math.max(openness, 0.08), colour);
    const gazeShift = eyeR * 0.4;
    pupil.position.copy(
      rigPos(cx + eyes.gazeX * gazeShift, cy + eyes.gazeY * gazeShift, FACE_Z),
    );
    eye.add(pupil);
    return eye;
  }

  // 'dot' and any unknown style fall back to a readable filled eye:
  // white-free stickman law — the eye is a solid pupil disc, squashed by
  // openness, with the gaze shifting it inside the eye area.
  const pupil = filledEllipse(eyeR, eyeR * Math.max(openness, 0.08), colour);
  const gazeShift = eyeR * 0.45;
  pupil.position.copy(
    rigPos(cx + eyes.gazeX * gazeShift, cy + eyes.gazeY * gazeShift, FACE_Z),
  );
  eye.add(pupil);
  return eye;
}

function buildMouth(spec: HeadSpec): THREE.Group {
  const { mouth } = spec.face;
  const r = spec.radius;
  const mouthGroup = new THREE.Group();
  mouthGroup.name = `mouth:${mouth.style}`;

  const cy = mouth.y * r;
  const halfW = (mouth.width * r) / 2;
  const colour = spec.outline;
  const openness = THREE.MathUtils.clamp(mouth.openness, 0, 1);

  switch (mouth.style) {
    case 'flat':
      mouthGroup.add(
        lineFromRigPoints([{ x: -halfW, y: cy }, { x: halfW, y: cy }], colour),
      );
      break;
    case 'sad':
      // Arc over the top half in y-down space reads as a frown.
      mouthGroup.add(lineFromRigPoints(arcPoints(0, cy + halfW * 0.55, halfW, 180, 360), colour));
      break;
    case 'open-o': {
      const disc = filledEllipse(halfW * 0.45, halfW * 0.45 * Math.max(openness, 0.3), colour);
      disc.position.copy(rigPos(0, cy, FACE_Z));
      mouthGroup.add(disc);
      break;
    }
    case 'grin':
      // Smile arc closed by a chord on top, suggesting teeth.
      mouthGroup.add(lineFromRigPoints(arcPoints(0, cy - halfW * 0.35, halfW, 30, 150), colour));
      mouthGroup.add(
        lineFromRigPoints(
          [
            { x: -halfW * 0.87, y: cy + halfW * 0.15 },
            { x: halfW * 0.87, y: cy + halfW * 0.15 },
          ],
          colour,
        ),
      );
      break;
    case 'smirk':
      mouthGroup.add(
        lineFromRigPoints(
          arcPoints(halfW * 0.25, cy - halfW * 0.3, halfW * 0.75, 20, 130),
          colour,
        ),
      );
      break;
    case 'smile':
    default:
      // Arc through the bottom half in y-down space reads as a smile.
      mouthGroup.add(lineFromRigPoints(arcPoints(0, cy - halfW * 0.35, halfW, 30, 150), colour));
      break;
  }
  return mouthGroup;
}

function buildBrow(spec: HeadSpec, side: -1 | 1): THREE.Line {
  const { brows, eyes } = spec.face;
  const r = spec.radius;
  // Centre-to-centre spacing: the brow sits over its eye at +/- spacing/2.
  const cx = (side * eyes.spacing * r) / 2;
  const len = r * 0.3;
  const baseY = brows.y * r - brows.raise * r * 0.08;
  const colour = spec.outline;
  const slant = r * 0.06;
  // Inner end of the brow (toward the nose): left brow inner = +x end.
  const innerX = cx - side * (len / 2);
  const outerX = cx + side * (len / 2);

  switch (brows.style) {
    case 'raised':
      // Straight stroke lifted above the neutral line.
      return lineFromRigPoints(
        [
          { x: cx - len / 2, y: baseY - slant },
          { x: cx + len / 2, y: baseY - slant },
        ],
        colour,
      );
    case 'worried':
      // Inner end raised, outer end low.
      return lineFromRigPoints(
        [
          { x: innerX, y: baseY - slant },
          { x: outerX, y: baseY + slant * 0.5 },
        ],
        colour,
      );
    case 'angry':
      // Inner end dropped toward the nose.
      return lineFromRigPoints(
        [
          { x: innerX, y: baseY + slant },
          { x: outerX, y: baseY - slant * 0.4 },
        ],
        colour,
      );
    case 'neutral':
    default:
      // Straight stroke.
      return lineFromRigPoints(
        [{ x: cx - len / 2, y: baseY }, { x: cx + len / 2, y: baseY }],
        colour,
      );
  }
}

export function buildFace(spec: HeadSpec): THREE.Group {
  const face = new THREE.Group();
  face.name = 'face';
  if (spec.face.brows.style !== 'none') {
    face.add(buildBrow(spec, -1));
    face.add(buildBrow(spec, 1));
  }
  face.add(buildEye(spec, -1));
  face.add(buildEye(spec, 1));
  face.add(buildMouth(spec));
  return face;
}

// ---------------------------------------------------------------------------
// Whole head + camera-facing law
// ---------------------------------------------------------------------------

export function buildHead(spec: HeadSpec, outline: OutlinePoint[]): THREE.Group {
  const head = new THREE.Group();
  head.name = `head:${spec.type}`;
  head.add(buildHeadFill(spec, outline));
  head.add(buildHeadOutline(spec, outline));
  head.add(buildFace(spec));
  return head;
}

/**
 * Camera-facing law: the painted head always turns to face the camera.
 * Call once per frame (or after any camera move) in the preview loop.
 * The head is planar, so copying the camera quaternion keeps its face
 * parallel to the image plane with no perspective skew of the painting.
 */
export function faceCamera(head: THREE.Object3D, camera: THREE.Camera): void {
  head.quaternion.copy(camera.quaternion);
}

// ---------------------------------------------------------------------------
// 1080x1920 portrait scene setup
// ---------------------------------------------------------------------------

export function createPortraitCamera(
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
  options: HeadPreviewOptions = {},
): THREE.OrthographicCamera {
  const viewHeight = options.viewHeight ?? 320;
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

export function createHeadScene(
  spec: HeadSpec,
  outline: OutlinePoint[],
  options: HeadPreviewOptions = {},
  width = PREVIEW_WIDTH,
  height = PREVIEW_HEIGHT,
): PortraitScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.background ?? '#20242c');

  const camera = createPortraitCamera(width, height, options);
  const head = buildHead(spec, outline);
  faceCamera(head, camera);
  scene.add(head);

  return { scene, camera, head, width, height };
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
