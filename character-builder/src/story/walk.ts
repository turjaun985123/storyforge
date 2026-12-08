/**
 * storyforge / character-builder — story: canonical walk helper.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-STORY.md, "Walk helper (canonical formula)".
 * This module is the ONE walk cycle of the library: a pure pose
 * function of phase, plus a keyframe generator that lays that cycle
 * over a horizontal move. Both backends (TS here, Rust in
 * src/wgpu/story.rs) implement the formulas below literally — same
 * constants, same arithmetic order — so a sampled walk frame is
 * identical in preview and final render. Never "improve" a constant
 * here; a walk that differs between backends is a parity bug.
 *
 * THE CYCLE (walkPose): one cycle is a full left+right stride pair.
 * With p = phase mod 1 and s = sin(2πp):
 *
 *   legLeft   hipAngle =  20·s          kneeBend = 30·max(0, −s)
 *   legRight  hipAngle = −20·s          kneeBend = 30·max(0,  s)
 *   armLeft   shoulderAngle = 10 − 12·s elbowBend = 8
 *   armRight  shoulderAngle = 10 + 12·s elbowBend = 8
 *   torsoBend = 0.04, torsoLean = 0
 *
 * Reading it: at p = 0 both legs hang straight (s = 0). At p = 0.25
 * (s = 1) the left leg swings fully forward (+20°) with a straight
 * knee while the right leg trails back (−20°) with its knee bent
 * 30° — the trailing leg is the one recovering, and the knee term
 * max(0, ±s) bends ONLY the trailing leg's knee, never the planted
 * swinging leg's. The arms counter-swing against their same-side
 * legs (left arm back when the left leg is forward) around the
 * resting hang of shoulderAngle 10 / elbowBend 8 (the REST values).
 * SPEC-STORY also names c = sin(2π(p + 0.5)); c = −s identically, so
 * legRight's hip is written −20·s — the bullet formulas in the spec
 * are the normative form and are what is implemented here.
 *
 * All angles are in DEGREES and in each limb's own local space (see
 * character/poses.ts for the sign conventions). The pose is a plain
 * CharacterPose: it is placed into keys verbatim and the sampling
 * law (SPEC-STORY) lerps between adjacent keys' poses numerically.
 *
 * THE GENERATOR (generateWalkKeys): returns bare Keyframe[] — it
 * does NOT take or embed a memberId; the caller wraps the result in
 * a MemberTrack { memberId, keys } for whichever cast member walks.
 *
 *   - Keys sit at every QUARTER-cycle boundary: phases
 *     0, 0.25, 0.5, 0.75, 1 of each cycle. Adjacent cycles share
 *     their boundary key (phase 1 of cycle k IS phase 0 of cycle
 *     k+1) and that key is emitted ONCE, so the key count is
 *         keys.length = 4·cycles + 1
 *     (cycles = 1 -> 5 keys; cycles = 2 -> 9 keys). Quarter-cycle
 *     spacing puts a key exactly on every pose extreme and every
 *     zero crossing of s, so plain linear pose lerp between keys
 *     reproduces the cycle faithfully.
 *   - Key i (i = 0 .. 4·cycles) has fraction f = i / (4·cycles)
 *     computed FIRST, then:
 *         t    = startT + duration · f
 *         x    = fromX + (toX − fromX) · f
 *         pose = walkPose(i / 4)        (phase in cycles)
 *     x is therefore lerped across the WHOLE walk (constant walking
 *     speed), never per-cycle. The arithmetic order above is part of
 *     the contract — the Rust mirror performs it identically.
 *   - Every key carries ease: 'linear'. On the final key the ease is
 *     inert within the walk itself (no segment starts there), but it
 *     governs the segment from the walk's end to any key a caller
 *     appends after it (e.g. a settle-to-rest key), so it is set
 *     deliberately, not by accident.
 *   - The final key's pose equals the first key's pose (phase =
 *     cycles, p = 0): the cycle closes, so a following rest key
 *     starts from a neutral stance.
 *   - FACING: keys carry NO facing unless options.facing is given.
 *     When it is given, it is set on EVERY key (INTEGRATION-STORY
 *     ruling 3: the generated keys are authored data, pinned exactly
 *     by the story fixture's walkGeneration.expandedKeys — a key
 *     that omits facing and relies on carry-forward happens to
 *     sample the same in a story whose earlier keys carry the
 *     facing, but the keys as authored must state it, so a track
 *     reused without such a key cannot silently lose it). When it
 *     is not given, no key carries facing and sampling falls back
 *     to the scene member's authored facing. There is NO default
 *     facing in this helper.
 *   - Keys span [startT, startT + duration] verbatim. Whether a
 *     track needs an additional key at t = 0 (SPEC-STORY requires a
 *     track's first key at t = 0) when startT > 0 is the caller's /
 *     validator's concern; this helper neither adds nor moves keys.
 *
 * Validation: generateWalkKeys throws RangeError on non-finite
 * numeric options, duration <= 0, or cycles that is not a positive
 * integer (quarter-cycle boundaries are only defined for whole
 * cycles). walkPose accepts any real phase, including negatives:
 * p = phase mod 1 is taken in [0, 1).
 */

import type { CharacterPose } from '../character/types';
import type { Facing } from '../scene/types';
import type { Keyframe } from './types';

/** Left/right leg swing amplitude, degrees (SPEC-STORY walk formula). */
export const WALK_HIP_AMPLITUDE = 20;
/** Trailing-leg knee bend amplitude, degrees (SPEC-STORY walk formula). */
export const WALK_KNEE_AMPLITUDE = 30;
/** Arm counter-swing amplitude around the rest hang, degrees. */
export const WALK_ARM_AMPLITUDE = 12;
/** Arm rest hang the swing oscillates around (REST_POSE values). */
export const WALK_ARM_BASE_ANGLE = 10;
export const WALK_ARM_ELBOW_BEND = 8;
/** Constant slight forward bend while walking (TorsoSpec.bend ratio). */
export const WALK_TORSO_BEND = 0.04;

/**
 * The walk pose at `phase`, in cycles (any real number; only
 * p = phase mod 1 matters, taken in [0, 1) so negative phases wrap
 * the same way in both backends). Pure: the same phase always yields
 * the same pose, and every call returns a fresh object.
 *
 * Implements the SPEC-STORY canonical formula literally:
 *   s = sin(2πp)
 *   legLeft  = { hipAngle: 20·s,  kneeBend: 30·max(0, −s) }
 *   legRight = { hipAngle: −20·s, kneeBend: 30·max(0,  s) }
 *   armLeft  = { shoulderAngle: 10 − 12·s, elbowBend: 8 }
 *   armRight = { shoulderAngle: 10 + 12·s, elbowBend: 8 }
 *   torsoBend 0.04, torsoLean 0
 */
export function walkPose(phase: number): CharacterPose {
  const p = ((phase % 1) + 1) % 1;
  const s = Math.sin(2 * Math.PI * p);
  return {
    armLeft: {
      shoulderAngle: WALK_ARM_BASE_ANGLE - WALK_ARM_AMPLITUDE * s,
      elbowBend: WALK_ARM_ELBOW_BEND,
    },
    armRight: {
      shoulderAngle: WALK_ARM_BASE_ANGLE + WALK_ARM_AMPLITUDE * s,
      elbowBend: WALK_ARM_ELBOW_BEND,
    },
    legLeft: {
      hipAngle: WALK_HIP_AMPLITUDE * s,
      kneeBend: WALK_KNEE_AMPLITUDE * Math.max(0, -s),
    },
    legRight: {
      hipAngle: -WALK_HIP_AMPLITUDE * s,
      kneeBend: WALK_KNEE_AMPLITUDE * Math.max(0, s),
    },
    torsoBend: WALK_TORSO_BEND,
    torsoLean: 0,
  };
}

/** Options for generateWalkKeys. See the module header for the laws. */
export interface WalkKeyOptions {
  /** Stage-space x the walk starts at (the member's ground-point x). */
  fromX: number;
  /** Stage-space x the walk ends at; may be less than fromX (walking left). */
  toX: number;
  /** Time (seconds) of the first key. Keys span [startT, startT + duration]. */
  startT: number;
  /** Total walk duration in seconds; must be > 0. */
  duration: number;
  /** Whole walk cycles to perform; must be a positive integer. */
  cycles: number;
  /**
   * Optional facing for the walk. When given, it is set on EVERY
   * key (ruling 3 — the keys are pinned authored data). When
   * omitted, no key carries facing and the scene member's authored
   * facing applies.
   */
  facing?: Facing;
}

/**
 * Build the keyframes of a walk: `4·cycles + 1` keys at quarter-cycle
 * boundaries, each with pose = walkPose(phase), x lerped across the
 * whole walk, and ease 'linear'. Returns bare keys — wrap them in a
 * MemberTrack with the walking member's id. See the module header
 * for the exact placement, counting, and facing laws.
 */
export function generateWalkKeys(options: WalkKeyOptions): Keyframe[] {
  const { fromX, toX, startT, duration, cycles, facing } = options;
  for (const [name, value] of [
    ['fromX', fromX],
    ['toX', toX],
    ['startT', startT],
    ['duration', duration],
  ] as const) {
    if (!Number.isFinite(value)) {
      throw new RangeError(`generateWalkKeys: ${name} must be finite, got ${value}`);
    }
  }
  if (duration <= 0) {
    throw new RangeError(`generateWalkKeys: duration must be > 0, got ${duration}`);
  }
  if (!Number.isInteger(cycles) || cycles < 1) {
    throw new RangeError(
      `generateWalkKeys: cycles must be a positive integer, got ${cycles}`,
    );
  }

  const steps = 4 * cycles;
  const keys: Keyframe[] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const key: Keyframe = {
      t: startT + duration * f,
      pose: walkPose(i / 4),
      x: fromX + (toX - fromX) * f,
      ease: 'linear',
    };
    if (facing !== undefined) {
      key.facing = facing;
    }
    keys.push(key);
  }
  return keys;
}
