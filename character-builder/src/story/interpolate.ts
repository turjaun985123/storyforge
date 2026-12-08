/**
 * storyforge / character-builder — story: keyframe track interpolation.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-STORY.md, "Sampling law"; shared shapes from
 * story/types.ts (Keyframe, MemberTrack, ResolvedKey, FullMemberState,
 * Ease). This module is the pure heart of the timeline: it turns one
 * member's authored keyframes into that member's full state at any
 * time t. No assembly, no scene mutation, no rendering — the story
 * sampler resolves and samples every track through here, then applies
 * the states over the base scene. TS and Rust must sample identically,
 * so every rule below is pinned arithmetic, never a judgement call.
 *
 * Resolution law (SPEC-STORY): a keyframe authors only the fields it
 * cares about; a missing field means "the member's resolved value at
 * that key". resolveTrack therefore expands a track to ResolvedKeys
 * first, carrying values forward key by key:
 *
 *   pose    missing -> previous key's pose; for the first key, the
 *           scene member's pose (resolved exactly as scene assembly
 *           resolves it — pose id via the pose library, inline used
 *           as-is, absent = REST).
 *   x       missing -> previous key's x; first key: the member's
 *           authored x.
 *   scale   missing -> previous key's scale; first key: the member's
 *           authored scale, default 1.
 *   facing  missing -> previous key's facing; first key: the member's
 *           authored facing, default 'right'.
 *   hold    missing -> previous key's hold (SPEC-HELD) — but there
 *           is no scene seed: until the first key that authors hold
 *           (a prop kind id, or null for explicitly empty-handed)
 *           the ResolvedKey carries NO hold field at all, and from
 *           that key on every ResolvedKey carries the latest value.
 *           Presence is the law: "no hold key yet" and "authored
 *           empty hands" are different states (absent vs null).
 *   holdFlip missing -> previous key's flip state (SPEC-
 *           REFINEMENTS), resolved BESIDE hold under the same
 *           presence law: the ResolvedKey carries holdFlip exactly
 *           when it carries hold. A key that authors hold sets the
 *           flip state with it — its own holdFlip when it carries
 *           one, false when it does not (a plain hold is an
 *           unflipped hold), and false unconditionally when the
 *           hold is null (`hold none` clears both). A key that
 *           authors holdFlip WITHOUT hold updates the flip state
 *           alone; it surfaces on the ResolvedKey only once hold
 *           itself is present (a later hold statement overwrites
 *           it by the rule above).
 *   yOff    NOT carried (SPEC-POSES-PLUS): a key without yOff
 *           contributes 0 — "Absent = 0". yOff is a transient offset,
 *           not a state: an airborne member returns to the ground at
 *           its next key unless that key authors its own offset.
 *   ease    NOT carried: ease belongs to its own key and governs the
 *           segment STARTING at that key; absent = 'linear'.
 *
 * Sampling law (SPEC-STORY): for time t, find the segment
 * [k_i, k_{i+1}] containing t (before the first key and after the
 * last key, the end state holds). Progress
 * u = (t - k_i.t) / (k_{i+1}.t - k_i.t), eased by the STARTING key's
 * ease: 'linear' -> u, 'smooth' -> u*u*(3-2u). Pose fields and the
 * numeric fields x / scale / yOff lerp with the SAME eased u'; facing
 * is a STEP function — the starting key's facing holds for the whole
 * segment. Hold (SPEC-HELD) steps the same way: the starting key's
 * resolved hold — field included or excluded by the presence law —
 * is the sampled hold for the whole segment, and holdFlip
 * (SPEC-REFINEMENTS) steps with it, present exactly when the
 * sampled hold is. Pose angles lerp plainly, in degrees, with NO
 * shortest-path wrapping (poses are authored within sane ranges).
 *
 * Purity law: nothing here mutates its inputs. Resolved keys hold
 * CLONES of poses, and every sampled state is a fresh object, so a
 * caller can never reach back into an authored story (or the frozen
 * pose library) through a returned value.
 */

import { resolvePose } from '../scene/assembleScene';
import type { CharacterPose } from '../character/types';
import type { CastMember } from '../scene/types';
import type { Ease, FullMemberState, Keyframe, MemberTrack, ResolvedKey } from './types';

export type { Ease, FullMemberState, ResolvedKey } from './types';

/** The easing of one segment, as authored on its starting keyframe. */
export type KeyframeEase = Ease;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Plain linear interpolation: a at u = 0, b at u = 1. */
function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

/** Deep-copy a pose (poses are small, fixed-shape, and often frozen). */
function clonePose(pose: CharacterPose): CharacterPose {
  return {
    armLeft: { shoulderAngle: pose.armLeft.shoulderAngle, elbowBend: pose.armLeft.elbowBend },
    armRight: { shoulderAngle: pose.armRight.shoulderAngle, elbowBend: pose.armRight.elbowBend },
    legLeft: { hipAngle: pose.legLeft.hipAngle, kneeBend: pose.legLeft.kneeBend },
    legRight: { hipAngle: pose.legRight.hipAngle, kneeBend: pose.legRight.kneeBend },
    torsoBend: pose.torsoBend,
    torsoLean: pose.torsoLean,
  };
}

/**
 * Resolve one keyframe's pose reference through the scene assembler's
 * own resolvePose (by way of a copy of the member carrying the key's
 * pose), so a pose id in a key means exactly what the same id means
 * on a cast member: kebab-case library ids, SPEC prose spellings
 * accepted as aliases, unknown id throws — never a silent fallback.
 */
function resolveKeyPose(key: Keyframe, sceneMember: CastMember): CharacterPose {
  return resolvePose({ ...sceneMember, pose: key.pose });
}

// ---------------------------------------------------------------------------
// Easing
// ---------------------------------------------------------------------------

/**
 * Apply a segment ease to raw progress u. 'linear' is the identity;
 * 'smooth' is the classic smoothstep u*u*(3-2u) — zero slope at both
 * ends, exactly 0 at u = 0 and exactly 1 at u = 1, so eased segments
 * still land precisely on their keys. An absent ease is 'linear'
 * (SPEC-STORY default). u is used as given (segment progress is in
 * [0, 1] by construction); it is NOT clamped here.
 */
export function applyEase(ease: Ease | undefined, u: number): number {
  if (ease === 'smooth') {
    return u * u * (3 - 2 * u);
  }
  return u;
}

// ---------------------------------------------------------------------------
// Pose interpolation
// ---------------------------------------------------------------------------

/**
 * Interpolate two full poses field by field with progress u: every
 * limb angle (shoulder / elbow / hip / knee, both sides) and the
 * torso bend / lean lerps with the SAME u — the caller eases u once
 * for the whole segment, so the body moves as one gesture. Angles
 * are degrees and lerp PLAINLY: no shortest-path wrapping
 * (SPEC-STORY). Returns a fresh pose; inputs are never mutated.
 */
export function lerpPose(a: CharacterPose, b: CharacterPose, u: number): CharacterPose {
  return {
    armLeft: {
      shoulderAngle: lerp(a.armLeft.shoulderAngle, b.armLeft.shoulderAngle, u),
      elbowBend: lerp(a.armLeft.elbowBend, b.armLeft.elbowBend, u),
    },
    armRight: {
      shoulderAngle: lerp(a.armRight.shoulderAngle, b.armRight.shoulderAngle, u),
      elbowBend: lerp(a.armRight.elbowBend, b.armRight.elbowBend, u),
    },
    legLeft: {
      hipAngle: lerp(a.legLeft.hipAngle, b.legLeft.hipAngle, u),
      kneeBend: lerp(a.legLeft.kneeBend, b.legLeft.kneeBend, u),
    },
    legRight: {
      hipAngle: lerp(a.legRight.hipAngle, b.legRight.hipAngle, u),
      kneeBend: lerp(a.legRight.kneeBend, b.legRight.kneeBend, u),
    },
    torsoBend: lerp(a.torsoBend, b.torsoBend, u),
    torsoLean: lerp(a.torsoLean, b.torsoLean, u),
  };
}

// ---------------------------------------------------------------------------
// Track resolution (carry-forward)
// ---------------------------------------------------------------------------

/**
 * Expand a member's authored track into ResolvedKeys, one per key,
 * by the carry-forward resolution law in the header: the scene
 * member supplies the seed values (its own resolved pose / x /
 * scale / facing), and each key overrides only the fields it
 * authors. Keys are consumed in authored order (the data model
 * requires them sorted by t, first key at t = 0). Ease is per-key
 * and never carried. A track with no keys resolves to a single
 * ResolvedKey at t = 0 equal to the member's scene state — the
 * member simply holds. Inputs are never mutated; resolved poses
 * are clones.
 */
export function resolveTrack(track: MemberTrack, sceneMember: CastMember): ResolvedKey[] {
  let pose: CharacterPose = resolvePose(sceneMember);
  let x = sceneMember.x;
  let scale = sceneMember.scale ?? 1;
  let facing = sceneMember.facing ?? 'right';
  // Hold (SPEC-HELD) carries forward like facing once authored, but
  // starts UNSET — not null: the field stays off the ResolvedKey
  // until the first key that authors one (see the header law).
  let hold: string | null | undefined;
  // HoldFlip (SPEC-REFINEMENTS) is hold's companion state: it is
  // (re)set by every key that authors hold, and may also be
  // updated by a key authoring holdFlip alone. It is only ever
  // EMITTED beside a present hold (the shared presence law), by
  // which point a hold key has always set it — so the undefined
  // case never reaches a ResolvedKey.
  let holdFlip: boolean | undefined;

  if (track.keys.length === 0) {
    return [{ t: 0, pose: clonePose(pose), x, yOff: 0, scale, facing, ease: 'linear' }];
  }

  const resolved: ResolvedKey[] = [];
  for (const key of track.keys) {
    if (key.pose !== undefined) {
      pose = resolveKeyPose(key, sceneMember);
    }
    if (key.x !== undefined) {
      x = key.x;
    }
    if (key.scale !== undefined) {
      scale = key.scale;
    }
    if (key.facing !== undefined) {
      facing = key.facing;
    }
    if (key.hold !== undefined) {
      hold = key.hold;
      // A hold statement sets the flip with the hold (SPEC-
      // REFINEMENTS): its own holdFlip when authored, false when
      // not — and `hold none` (hold: null) clears the flip
      // unconditionally, whatever the key claims beside it.
      holdFlip = key.hold === null ? false : (key.holdFlip ?? false);
    } else if (key.holdFlip !== undefined) {
      // A flip-only key updates the flip state alone; it takes
      // effect on the currently held prop (and is overwritten by
      // the next hold statement, per the rule above).
      holdFlip = key.holdFlip;
    }
    resolved.push({
      t: key.t,
      pose: clonePose(pose),
      x,
      // yOff is per-key, never carried: absent authors 0
      // (SPEC-POSES-PLUS "Absent = 0").
      yOff: key.yOff ?? 0,
      scale,
      facing,
      // Hold is present only once some key up to here authored it
      // (SPEC-HELD presence law); an authored null is a real value
      // (explicitly empty-handed) and is carried like any other.
      // HoldFlip rides beside it under the same law (SPEC-
      // REFINEMENTS) — present exactly when hold is, and always
      // definite then (a hold key set it above; `?? false` is the
      // belt-and-braces for that invariant, never a live path).
      ...(hold !== undefined ? { hold, holdFlip: holdFlip ?? false } : {}),
      ease: key.ease ?? 'linear',
    });
  }
  return resolved;
}

// ---------------------------------------------------------------------------
// Track sampling
// ---------------------------------------------------------------------------

/**
 * Sample a resolved track at time t (seconds) into the member's
 * FullMemberState. Before the first key the first state holds;
 * after the last key the last state holds; inside a segment, pose /
 * x / scale lerp with the starting key's eased progress and facing
 * steps from the starting key (see the header law). The returned
 * state is a fresh object (pose cloned or freshly lerped).
 *
 * `memberId` is stamped onto the state (FullMemberState carries it);
 * pass the track's memberId — it defaults to '' only so the two-
 * argument call shape stays available for pure numeric use.
 *
 * Throws on an empty resolved array (resolveTrack never produces
 * one — an empty array here is a caller bug, and it must fail loud).
 */
export function sampleTrack(
  resolvedKeys: ResolvedKey[],
  t: number,
  memberId = '',
): FullMemberState {
  if (resolvedKeys.length === 0) {
    throw new Error('interpolate: sampleTrack called with no resolved keys');
  }

  const first = resolvedKeys[0];
  const last = resolvedKeys[resolvedKeys.length - 1];
  if (t <= first.t) {
    return {
      memberId,
      pose: clonePose(first.pose),
      x: first.x,
      yOff: first.yOff,
      scale: first.scale,
      facing: first.facing,
      ...(first.hold !== undefined
        ? { hold: first.hold, holdFlip: first.holdFlip ?? false }
        : {}),
    };
  }
  if (t >= last.t) {
    return {
      memberId,
      pose: clonePose(last.pose),
      x: last.x,
      yOff: last.yOff,
      scale: last.scale,
      facing: last.facing,
      ...(last.hold !== undefined
        ? { hold: last.hold, holdFlip: last.holdFlip ?? false }
        : {}),
    };
  }

  // Find the segment [a, b] with a.t <= t < b.t: the last key at or
  // before t starts it. The segment always exists here
  // (first.t < t < last.t) and always has positive length —
  // b.t > t >= a.t — so the division is safe even if a track
  // authors duplicate key times (story validation rejects those,
  // but sampling never divides by zero on their account).
  let i = 0;
  while (resolvedKeys[i + 1].t <= t) {
    i += 1;
  }
  const a = resolvedKeys[i];
  const b = resolvedKeys[i + 1];

  const u = (t - a.t) / (b.t - a.t);
  const eased = applyEase(a.ease, u);
  return {
    memberId,
    pose: lerpPose(a.pose, b.pose, eased),
    x: lerp(a.x, b.x, eased),
    yOff: lerp(a.yOff, b.yOff, eased),
    scale: lerp(a.scale, b.scale, eased),
    facing: a.facing,
    // Hold steps from the STARTING key, exactly like facing, and
    // keeps the starting key's presence (SPEC-HELD): a hold key
    // sitting at b changes the sampled hold only from b.t on.
    // HoldFlip steps with it (SPEC-REFINEMENTS), present exactly
    // when the sampled hold is.
    ...(a.hold !== undefined ? { hold: a.hold, holdFlip: a.holdFlip ?? false } : {}),
  };
}
