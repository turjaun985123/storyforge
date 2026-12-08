/**
 * storyforge / character-builder — character assembly: pose library.
 *
 * UNVERIFIED — CI pending.
 *
 * Named, reusable CharacterPose values (SPEC-ASSEMBLY.md, "Data model").
 * A pose is pure data: per-limb joint angles plus the torso bend/lean.
 * Pose application (copying these fields onto part specs) lives in the
 * assembly layer — specs are never mutated, and every pose exported here
 * is deep-frozen so a shared pose can never be edited by accident.
 *
 * SIGN CONVENTIONS (verified against SPEC-ARMS.md / SPEC-LEGS.md — read
 * this before touching any number below):
 *
 * ARMS — angles are authored in each arm's LOCAL space, where +x is
 * OUTWARD (away from the body) for BOTH sides; the attach step mirrors
 * the left arm into body space. The same numbers therefore mean the same
 * thing on both sides.
 *   shoulderAngle: 0 = upper arm hanging straight down. The upper-arm
 *     direction is (sin a, cos a) in (x, y-down) space, so POSITIVE
 *     angles rotate the arm from straight-down toward +x — outward,
 *     then up: +90 = pointing straight out to the side, +170 = nearly
 *     straight up, slightly outward. NEGATIVE angles rotate the arm
 *     inward, across the body, and (past -90) up on the inward side:
 *     -150 = raised up-inward, hand above the head near the midline.
 *     (SPEC-ARMS range for authored specs: -20..170; see WAVE_RIGHT.)
 *   elbowBend: the forearm direction angle is shoulderAngle + elbowBend
 *     (same rotation sense). Positive bend rotates the forearm further
 *     toward +x and up: a large bend with a hanging upper arm raises the
 *     hand up beside the body/head. (SPEC-ARMS authored range: 0..150.)
 *
 * LEGS — same local-space law (+x outward, attach mirrors the left leg).
 *   hipAngle: 0 = thigh straight down, positive rotates outward
 *     (dirThigh = (sin h, cos h)); SPEC-LEGS pose B (stepping) is
 *     hipAngle 18.
 *   kneeBend: SIGN LAW — the shin direction angle is hipAngle - kneeBend.
 *     Positive kneeBend rotates the shin BACK toward straight-down and
 *     beyond (heel kicks back/inward in screen space). So a seated leg
 *     is hipAngle ~80 (thigh near-horizontal) with kneeBend ~85, which
 *     puts the shin at -5 degrees: hanging straight down from the knee.
 *
 * TORSO — torsoBend / torsoLean are NOT degrees. They are the torso
 * spec's own unitless ratios (bend -0.3..0.6, >0 = hunched forward;
 * lean -0.3..0.3, sideways) copied onto TorsoSpec.bend / .lean.
 *
 * All limb angles below are in DEGREES.
 */

import type { CharacterPose } from './types';

/** Deep-freeze a pose literal so the shared constant cannot be mutated. */
function frozen(pose: CharacterPose): CharacterPose {
  for (const limb of [pose.armLeft, pose.armRight, pose.legLeft, pose.legRight]) {
    Object.freeze(limb);
  }
  return Object.freeze(pose);
}

/**
 * REST — the canonical standing pose (SPEC-ASSEMBLY.md pins these exact
 * values; the assembly golden fixtures are built on it).
 * Arms hang with a slight natural outward drift (10) and a soft elbow
 * (8); legs stand at the SPEC-LEGS pose-A stance (8 / 0); torso upright.
 */
export const REST_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: 10, elbowBend: 8 },
  armRight: { shoulderAngle: 10, elbowBend: 8 },
  legLeft: { hipAngle: 8, kneeBend: 0 },
  legRight: { hipAngle: 8, kneeBend: 0 },
  torsoBend: 0,
  torsoLean: 0,
});

/**
 * WAVE_RIGHT — right arm raised high, waving; everything else at rest.
 *
 * The tasked values are shoulderAngle -150 / elbowBend -15 for the right
 * arm, and the sign law above is why they read as a wave: -150 rotates
 * the upper arm up on the INWARD side, so the hand ends above the head
 * near the body's midline; the forearm angle is then -150 + -15 = -165,
 * i.e. (sin, cos) = (-0.26, -0.97) — still pointing up, tipped slightly
 * further inward at the wrist, the classic wave silhouette.
 *
 * INTEGRATOR NOTE: both values sit outside the authored ArmSpec ranges
 * in SPEC-ARMS (shoulderAngle -20..170, elbowBend 0..150). That is
 * deliberate — a pose is allowed to exceed the single-part authoring
 * ranges, but the arm validator will flag these fields if a waved spec
 * is validated as an authored ArmSpec. Do not "fix" the numbers to fit
 * the range; the geometry (FK) handles them exactly.
 */
export const WAVE_RIGHT_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: 10, elbowBend: 8 },
  armRight: { shoulderAngle: -150, elbowBend: -15 },
  legLeft: { hipAngle: 8, kneeBend: 0 },
  legRight: { hipAngle: 8, kneeBend: 0 },
  torsoBend: 0,
  torsoLean: 0,
});

/**
 * STEP — mid-stride: left leg in the SPEC-LEGS pose-B step (18 / 25,
 * shin swung back to -7 degrees by the sign law), right leg trailing
 * (-6 / 10: thigh slightly inward, shin at -16, toe-off behind).
 * Arms counter-swing against the legs, as in real walking: the RIGHT
 * arm swings with the left leg — shoulderAngle 26 (out/forward) with a
 * soft elbow 14 — while the left arm stays back at 2 / 6.
 * Torso leans a touch into the stride (bend 0.04, a ratio, not degrees).
 */
export const STEP_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: 2, elbowBend: 6 },
  armRight: { shoulderAngle: 26, elbowBend: 14 },
  legLeft: { hipAngle: 18, kneeBend: 25 },
  legRight: { hipAngle: -6, kneeBend: 10 },
  torsoBend: 0.04,
  torsoLean: 0,
});

/**
 * SIT_PREP — the moment of sitting down / perched on a seat edge: both
 * thighs near-horizontal (hipAngle 80) with shins hanging straight down
 * off the knees (kneeBend 85 -> shin angle 80 - 85 = -5 by the sign
 * law). Arms reach slightly forward-down toward the knees (18 / 12) for
 * balance, torso tips forward into the sit (bend 0.1 ratio).
 * NOTE: assembly does not lift the body — whoever stages the scene
 * positions the character so the (derived) ground/seat line matches.
 */
export const SIT_PREP_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: 18, elbowBend: 12 },
  armRight: { shoulderAngle: 18, elbowBend: 12 },
  legLeft: { hipAngle: 80, kneeBend: 85 },
  legRight: { hipAngle: 80, kneeBend: 85 },
  torsoBend: 0.1,
  torsoLean: 0,
});

/**
 * THINK — head-scratching thinker: right elbowBend 105 (tasked) with
 * shoulderAngle 40, so the forearm direction is 40 + 105 = 145 degrees,
 * (sin, cos) = (0.57, -0.82): the hand rises up beside the head.
 * Honest limitation of this rig: elbow bend rotates the forearm toward
 * local +x (outward/up) only, so the hand lands BESIDE the head, not on
 * the chin — a true chin-rest would need a negative elbowBend, which
 * the arm FK/range does not offer. Left arm hangs loose with a soft
 * bend (12 / 30, near-akimbo), torso tips very slightly forward
 * (bend 0.05 ratio), legs at rest.
 */
export const THINK_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: 12, elbowBend: 30 },
  armRight: { shoulderAngle: 40, elbowBend: 105 },
  legLeft: { hipAngle: 8, kneeBend: 0 },
  legRight: { hipAngle: 8, kneeBend: 0 },
  torsoBend: 0.05,
  torsoLean: 0,
});

/** Ids of every pose in the library. */
export type PoseId = 'rest' | 'wave-right' | 'step' | 'sit-prep' | 'think';

/** One library entry: the pose plus human-facing metadata. */
export interface PoseDescriptor {
  id: PoseId;
  /** Short display name. */
  label: string;
  /** What the pose reads as, and any staging caveat. */
  description: string;
  /** The frozen pose value. Never mutate; assembly copies its fields. */
  pose: CharacterPose;
}

/** The pose library, keyed by PoseId. */
export const POSE_LIBRARY: Readonly<Record<PoseId, PoseDescriptor>> = Object.freeze({
  rest: {
    id: 'rest',
    label: 'Rest',
    description:
      'Canonical standing pose (SPEC-ASSEMBLY): arms 10/8, legs 8/0, torso upright. The fixture pose.',
    pose: REST_POSE,
  },
  'wave-right': {
    id: 'wave-right',
    label: 'Wave (right)',
    description:
      'Right arm raised up-inward over the head (-150/-15), waving. Exceeds authored ArmSpec ranges by design.',
    pose: WAVE_RIGHT_POSE,
  },
  step: {
    id: 'step',
    label: 'Step',
    description:
      'Mid-stride: left leg stepping (18/25), right leg trailing (-6/10), arms counter-swung, torso tipped 0.04.',
    pose: STEP_POSE,
  },
  'sit-prep': {
    id: 'sit-prep',
    label: 'Sit prep',
    description:
      'Perched/sitting down: thighs at 80, shins hanging (kneeBend 85), torso tipped 0.1. Scene staging must supply the seat height.',
    pose: SIT_PREP_POSE,
  },
  think: {
    id: 'think',
    label: 'Think',
    description:
      'Right hand raised beside the head (40/105) — the closest chin-ward think this rig can express; left arm loose, torso tipped 0.05.',
    pose: THINK_POSE,
  },
});

/** All pose ids, in library order. */
export function listPoseIds(): PoseId[] {
  return Object.keys(POSE_LIBRARY) as PoseId[];
}

/** All pose descriptors, in library order. */
export function listPoses(): PoseDescriptor[] {
  return listPoseIds().map((id) => POSE_LIBRARY[id]);
}

/** True if `id` names a pose in the library. */
export function hasPose(id: string): id is PoseId {
  return Object.prototype.hasOwnProperty.call(POSE_LIBRARY, id);
}

/**
 * Look up a pose by id. Throws on an unknown id — a story that names a
 * pose which does not exist should fail loudly, never fall back silently.
 */
export function getPose(id: PoseId): CharacterPose {
  const entry = POSE_LIBRARY[id];
  if (!entry) {
    throw new Error(`unknown pose id: ${String(id)}`);
  }
  return entry.pose;
}
