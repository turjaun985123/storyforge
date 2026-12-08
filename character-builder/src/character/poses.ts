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

/**
 * SIT — fully seated (Batch 19, SPEC-POSES-PLUS): both thighs at 85
 * (near-horizontal, forward) with kneeBend 90, so by the sign law the
 * shins sit at 85 - 90 = -5 degrees — hanging straight down off the
 * knees, feet toward the floor. Deeper than SIT_PREP (80 / 85): this is
 * the settled sit, not the perch. Arms rest down-forward toward the
 * thighs (20 / 15), torso nearly upright (bend 0.02 ratio).
 * NOTE: like SIT_PREP, assembly does not lift the body — scene staging
 * positions the character so the seat meets the thighs.
 */
export const SIT_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: 20, elbowBend: 15 },
  armRight: { shoulderAngle: 20, elbowBend: 15 },
  legLeft: { hipAngle: 85, kneeBend: 90 },
  legRight: { hipAngle: 85, kneeBend: 90 },
  torsoBend: 0.02,
  torsoLean: 0,
});

/**
 * KNEEL — both knees down (Batch 19): thighs near-vertical (hipAngle
 * 10) with kneeBend 100, so the shin angle is 10 - 100 = -90 degrees:
 * the shins fold straight back along the ground, (sin, cos) = (-1, 0).
 * Because cos(-90) = 0, each ankle sits at exactly knee height — the
 * existing ground law (lowest ankle/sole) therefore still holds with
 * no special case. Arms hang quiet (10 / 8), torso tips a touch
 * forward in supplication/effort (bend 0.05 ratio).
 */
export const KNEEL_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: 10, elbowBend: 8 },
  armRight: { shoulderAngle: 10, elbowBend: 8 },
  legLeft: { hipAngle: 10, kneeBend: 100 },
  legRight: { hipAngle: 10, kneeBend: 100 },
  torsoBend: 0.05,
  torsoLean: 0,
});

/**
 * CROUCH — low squat (Batch 19): thighs swung forward (55) with deep
 * knee bend (75), putting the shins at 55 - 75 = -20 degrees — tucked
 * back under the body. Arms reach forward-down for balance (30 / 20),
 * torso hunched well forward (bend 0.18 ratio).
 */
export const CROUCH_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: 30, elbowBend: 20 },
  armRight: { shoulderAngle: 30, elbowBend: 20 },
  legLeft: { hipAngle: 55, kneeBend: 75 },
  legRight: { hipAngle: 55, kneeBend: 75 },
  torsoBend: 0.18,
  torsoLean: 0,
});

/**
 * POINT_RIGHT — right arm extended in a point (Batch 19): right
 * shoulderAngle -90 rotates the upper arm from straight-down to
 * horizontal on the inward side (dir (sin, cos) = (-1, 0) in arm-local
 * space), elbow straight (0) — the arm held out level, pointing across
 * the front of the body. Left arm at rest (10 / 8), legs at the rest
 * stance (8 / 0), torso upright.
 */
export const POINT_RIGHT_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: 10, elbowBend: 8 },
  armRight: { shoulderAngle: -90, elbowBend: 0 },
  legLeft: { hipAngle: 8, kneeBend: 0 },
  legRight: { hipAngle: 8, kneeBend: 0 },
  torsoBend: 0,
  torsoLean: 0,
});

/**
 * RUN — mid-stride at speed (Batch 19): left leg driving forward
 * (35 / 10, shin at 25), right leg trailing back with a kicked heel
 * (-30 / 60, shin at -90 — folded flat behind). Arms pump in
 * counter-swing, elbows well bent: left arm back (-25 / 40), right arm
 * forward (30 / 35). Torso leans into the run (bend 0.12 ratio).
 */
export const RUN_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: -25, elbowBend: 40 },
  armRight: { shoulderAngle: 30, elbowBend: 35 },
  legLeft: { hipAngle: 35, kneeBend: 10 },
  legRight: { hipAngle: -30, kneeBend: 60 },
  torsoBend: 0.12,
  torsoLean: 0,
});

/**
 * JUMP — airborne tuck (Batch 19): both legs tucked — thighs slightly
 * back (-15 / -5) with knees bent (35 / 50), shins at -50 / -55. Both
 * arms thrown up (-140 / -10): like WAVE_RIGHT these sit outside the
 * authored ArmSpec ranges on purpose — the FK handles them exactly;
 * do not "fix" the numbers to fit the range. Torso tips a hair back
 * (bend -0.02 ratio).
 * NOTE: the pose alone keeps the feet on the ground line — pair it
 * with the DSL `jump` verb (Keyframe.yOff) for actual air.
 */
export const JUMP_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: -140, elbowBend: -10 },
  armRight: { shoulderAngle: -140, elbowBend: -10 },
  legLeft: { hipAngle: -15, kneeBend: 35 },
  legRight: { hipAngle: -5, kneeBend: 50 },
  torsoBend: -0.02,
  torsoLean: 0,
});

/**
 * BOW — deep forward bow (Batch 28, SPEC-POSES2): legs at the rest
 * stance (8 / 0), arms hanging slightly out from the body (15 / 10) as
 * the torso hinges forward — torsoBend 0.35 (a ratio, not degrees) is
 * the deepest hunch in the library, well inside the -0.3..0.6 torso
 * range. The head follows the torso, so the face tips toward the
 * ground: the classic respectful bow silhouette.
 */
export const BOW_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: 15, elbowBend: 10 },
  armRight: { shoulderAngle: 15, elbowBend: 10 },
  legLeft: { hipAngle: 8, kneeBend: 0 },
  legRight: { hipAngle: 8, kneeBend: 0 },
  torsoBend: 0.35,
  torsoLean: 0,
});

/**
 * CLAP — hands coming together in front of the body (Batch 28): both
 * upper arms swing in across the front (shoulderAngle -65: direction
 * (sin, cos) = (-0.91, 0.42), inward and slightly down) and the elbows
 * bend 55, bringing the forearm direction to -65 + 55 = -10 degrees —
 * nearly straight down, tipped slightly inward — so the hands meet low
 * in front of the body, mid-clap. Legs at the rest stance, torso
 * tipped a hair forward (bend 0.03 ratio). A clap reads as a held
 * beat; alternate with REST for applause.
 */
export const CLAP_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: -65, elbowBend: 55 },
  armRight: { shoulderAngle: -65, elbowBend: 55 },
  legLeft: { hipAngle: 8, kneeBend: 0 },
  legRight: { hipAngle: 8, kneeBend: 0 },
  torsoBend: 0.03,
  torsoLean: 0,
});

/**
 * SHRUG — shoulders up, palms up, "I don't know" (Batch 28): upper
 * arms drift out (38) and the elbows bend hard (118), putting the
 * forearm direction at 38 + 118 = 156 degrees, (sin, cos) = (0.41,
 * -0.91) — forearms pointing up and out, hands raised beside the
 * shoulders. Legs at the rest stance, torso upright (bend 0).
 */
export const SHRUG_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: 38, elbowBend: 118 },
  armRight: { shoulderAngle: 38, elbowBend: 118 },
  legLeft: { hipAngle: 8, kneeBend: 0 },
  legRight: { hipAngle: 8, kneeBend: 0 },
  torsoBend: 0,
  torsoLean: 0,
});

/**
 * WAVE_LEFT — the exact mirror of WAVE_RIGHT (Batch 28): LEFT arm
 * raised high, waving (-150 / -15, up on the inward side, hand above
 * the head near the midline), right arm at rest (10 / 8), legs at the
 * rest stance, torso upright. Like WAVE_RIGHT, the waving arm's values
 * sit outside the authored ArmSpec ranges on purpose — the FK handles
 * them exactly; do not "fix" the numbers.
 */
export const WAVE_LEFT_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: -150, elbowBend: -15 },
  armRight: { shoulderAngle: 10, elbowBend: 8 },
  legLeft: { hipAngle: 8, kneeBend: 0 },
  legRight: { hipAngle: 8, kneeBend: 0 },
  torsoBend: 0,
  torsoLean: 0,
});

/**
 * DANCE_A — dance beat A (Batch 28): left leg stepping out (20 / 10),
 * right leg tucked back (-15 / 40, shin at -55 by the sign law); left
 * arm thrown up (-160 / -20: forearm at -180, straight up), right arm
 * swung across-down (-30 / 30, forearm at 0 — straight down). Torso
 * tipped 0.06 into the move. Alternate with DANCE_B for a dance loop.
 * The raised arm exceeds the authored ArmSpec ranges by design, like
 * WAVE_RIGHT / JUMP.
 */
export const DANCE_A_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: -160, elbowBend: -20 },
  armRight: { shoulderAngle: -30, elbowBend: 30 },
  legLeft: { hipAngle: 20, kneeBend: 10 },
  legRight: { hipAngle: -15, kneeBend: 40 },
  torsoBend: 0.06,
  torsoLean: 0,
});

/**
 * DANCE_B — dance beat B (Batch 28): the mirror of DANCE_A — right leg
 * stepping out (20 / 10), left leg tucked back (-15 / 40); right arm
 * thrown up (-160 / -20), left arm swung across-down (-30 / 30).
 * Torso tipped 0.06. Alternate with DANCE_A for a dance loop.
 */
export const DANCE_B_POSE: CharacterPose = frozen({
  armLeft: { shoulderAngle: -30, elbowBend: 30 },
  armRight: { shoulderAngle: -160, elbowBend: -20 },
  legLeft: { hipAngle: -15, kneeBend: 40 },
  legRight: { hipAngle: 20, kneeBend: 10 },
  torsoBend: 0.06,
  torsoLean: 0,
});

/** Ids of every pose in the library. */
export type PoseId =
  | 'rest'
  | 'wave-right'
  | 'step'
  | 'sit-prep'
  | 'think'
  | 'sit'
  | 'kneel'
  | 'crouch'
  | 'point-right'
  | 'run'
  | 'jump'
  | 'bow'
  | 'clap'
  | 'shrug'
  | 'wave-left'
  | 'dance-a'
  | 'dance-b';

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
  sit: {
    id: 'sit',
    label: 'Sit',
    description:
      'Fully seated (Batch 19): thighs at 85, shins hanging straight down (kneeBend 90), arms resting 20/15, torso tipped 0.02. Scene staging must supply the seat height.',
    pose: SIT_POSE,
  },
  kneel: {
    id: 'kneel',
    label: 'Kneel',
    description:
      'Both knees down (Batch 19): thighs at 10, shins folded back along the ground (kneeBend 100, ankle at knee height — ground law holds), torso tipped 0.05.',
    pose: KNEEL_POSE,
  },
  crouch: {
    id: 'crouch',
    label: 'Crouch',
    description:
      'Low squat (Batch 19): legs 55/75, arms reaching forward-down 30/20, torso hunched 0.18.',
    pose: CROUCH_POSE,
  },
  'point-right': {
    id: 'point-right',
    label: 'Point (right)',
    description:
      'Right arm held out level in a point (Batch 19): shoulder -90, elbow straight; left arm and legs at rest.',
    pose: POINT_RIGHT_POSE,
  },
  run: {
    id: 'run',
    label: 'Run',
    description:
      'Mid-stride at speed (Batch 19): left leg driving (35/10), right leg trailing with kicked heel (-30/60), arms pumping, torso leaning in 0.12.',
    pose: RUN_POSE,
  },
  jump: {
    id: 'jump',
    label: 'Jump',
    description:
      'Airborne tuck (Batch 19): legs tucked (-15/35, -5/50), both arms thrown up (-140/-10, exceeds authored ArmSpec ranges by design), torso -0.02. Pair with the DSL jump verb (yOff) for actual air.',
    pose: JUMP_POSE,
  },
  bow: {
    id: 'bow',
    label: 'Bow',
    description:
      'Deep forward bow (Batch 28): legs at rest (8/0), arms hanging 15/10, torso hinged forward at bend 0.35 — the deepest hunch in the library.',
    pose: BOW_POSE,
  },
  clap: {
    id: 'clap',
    label: 'Clap',
    description:
      'Hands meeting low in front of the body, mid-clap (Batch 28): both arms swung in across the front (-65/55), torso tipped 0.03. Alternate with rest for applause.',
    pose: CLAP_POSE,
  },
  shrug: {
    id: 'shrug',
    label: 'Shrug',
    description:
      'Palms-up shrug (Batch 28): arms out 38 with elbows bent 118, forearms pointing up-out, hands raised beside the shoulders; torso upright.',
    pose: SHRUG_POSE,
  },
  'wave-left': {
    id: 'wave-left',
    label: 'Wave (left)',
    description:
      'Mirror of wave-right (Batch 28): left arm raised up-inward over the head (-150/-15), waving; right arm at rest. Exceeds authored ArmSpec ranges by design.',
    pose: WAVE_LEFT_POSE,
  },
  'dance-a': {
    id: 'dance-a',
    label: 'Dance A',
    description:
      'Dance beat A (Batch 28): left leg out (20/10), right leg tucked (-15/40), left arm thrown up (-160/-20), right arm swung down (-30/30), torso 0.06. Alternate with dance-b.',
    pose: DANCE_A_POSE,
  },
  'dance-b': {
    id: 'dance-b',
    label: 'Dance B',
    description:
      'Dance beat B (Batch 28): mirror of dance-a — right leg out (20/10), left leg tucked (-15/40), right arm thrown up (-160/-20), left arm swung down (-30/30), torso 0.06. Alternate with dance-a.',
    pose: DANCE_B_POSE,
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
