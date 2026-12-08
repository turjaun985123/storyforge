// storyforge / character-builder — Three.js preview backend: STORY PLAYER
// UNVERIFIED — CI pending
//
// A VIEWER-SIDE player for a StorySpec (SPEC-STORY.md): it plays the
// story's timeline in the browser so a human can watch the animation
// the story agent authored, scrub through it, and loop it. The player
// is transport only — play / pause / seek / loop — and contains NO
// sampling math of its own: every frame's geometry comes from the
// model layer's `sampleStory(story, t)` (src/story/sample.ts), which
// resolves the keyframe tracks deterministically (the same values the
// wgpu/Rust backend samples), and the sampled SceneRig is rendered by
// scenePreview's `buildSceneGroup` — the identical background / cast
// rendering as the still scene preview. If a frame looks wrong here,
// it is wrong in the model, not in the player; the player never
// interpolates, eases, or clamps a pose itself (sampleStory owns the
// sampling law, including clamping t into [0, duration]; the player's
// own clamp below is only for its transport bookkeeping — what time()
// reports and where playback stops).
//
// PERF NOTE (v0.1, deliberate): each frame REBUILDS the whole scene
// group — sampleStory -> buildSceneGroup -> swap the group in the
// THREE scene, disposing the previous group's geometries/materials.
// That is simple and exactly correct (no stale-node bookkeeping, no
// diffing), and it is fast enough for previewing short 9:16 stories
// with a handful of flat 2D characters. It is NOT the final render
// path (wgpu renders sampled rigs natively), and if preview frame
// rates ever matter, the optimisation is to diff outlines into
// persistent geometries — do that here, never by caching sampled
// poses or skipping samples.
//
// Coordinate law: inherited from scenePreview — STAGE space, origin
// top-left, +y DOWN; the y-flip happens inside buildSceneGroup's
// boundary, never here. Characters stay flat 2D painted stickmen
// facing +Z (charter) — playback changes poses over time, never the
// nature of the characters.

import * as THREE from 'three';

import type { StorySpec } from '../story/types';
import { sampleStory } from '../story/sample';
import type { SceneRig } from '../scene/types';
import {
  buildSceneGroup,
  createSceneRenderer,
  createStageCamera,
  type ScenePreviewOptions,
} from './scenePreview';

export type { StorySpec } from '../story/types';
export type { SceneRig } from '../scene/types';

// ---------------------------------------------------------------------------
// Player surface
// ---------------------------------------------------------------------------

export interface StoryPlayerOptions {
  /**
   * Loop playback: when the playhead reaches `duration` it wraps to
   * 0 and keeps playing. Toggle later with setLoop(). Default true
   * (a preview viewer loops the story until told otherwise).
   */
  loop?: boolean;
  /** Start playing immediately on creation. Default false. */
  autoplay?: boolean;
  /** Backdrop / letterbox + review-aid options for the scene preview. */
  preview?: ScenePreviewOptions;
  /**
   * Called after every rendered frame with the player's current time
   * (seconds) — e.g. to drive a scrubber UI. Not called after dispose.
   */
  onTimeUpdate?: (time: number) => void;
}

export interface StoryPlayer {
  /** Start (or resume) playback from the current time. If the
   *  playhead sits at the end of a non-looping story, restarts at 0. */
  play(): void;
  /** Freeze playback at the current time (the frame stays up). */
  pause(): void;
  /** Jump to time `t` seconds (clamped to [0, duration]) and render
   *  that frame immediately, playing or paused. */
  seek(t: number): void;
  /** Current playhead time in seconds, in [0, duration]. */
  time(): number;
  /** The story's duration in seconds. */
  duration(): number;
  /** True while playback is running. */
  isPlaying(): boolean;
  /** Enable/disable looping (see StoryPlayerOptions.loop). */
  setLoop(loop: boolean): void;
  /** True if looping is currently enabled. */
  isLooping(): boolean;
  /** Stop playback, release the renderer and all GPU resources, and
   *  detach from the canvas. The player is unusable afterwards. */
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Disposal: a rebuilt-per-frame player must not leak GPU resources —
// every swapped-out group has its geometries and materials disposed.
// ---------------------------------------------------------------------------

function disposeGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = (mesh as THREE.Mesh).material as
      | THREE.Material
      | THREE.Material[]
      | undefined;
    if (Array.isArray(material)) {
      material.forEach((m) => m.dispose());
    } else if (material) {
      material.dispose();
    }
  });
}

// ---------------------------------------------------------------------------
// The player
// ---------------------------------------------------------------------------

export function createStoryPlayer(
  story: StorySpec,
  canvas: HTMLCanvasElement,
  options: StoryPlayerOptions = {},
): StoryPlayer {
  const duration = story.duration;
  const stage = story.scene.stage;

  const renderer = createSceneRenderer(canvas, stage);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.preview?.background ?? '#20242c');
  const camera = createStageCamera(stage, options.preview);

  let currentTime = 0;
  let playing = false;
  let looping = options.loop ?? true;
  let disposed = false;
  let rafId: number | null = null;
  let lastTimestamp: number | null = null;
  let frameGroup: THREE.Group | null = null;

  /** Sample the model at the current time and swap the frame in. */
  function renderFrame(): void {
    if (disposed) return;
    const rig: SceneRig = sampleStory(story, currentTime);
    const next = buildSceneGroup(rig, options.preview);
    if (frameGroup) {
      scene.remove(frameGroup);
      disposeGroup(frameGroup);
    }
    frameGroup = next;
    scene.add(frameGroup);
    renderer.render(scene, camera);
    options.onTimeUpdate?.(currentTime);
  }

  function stopRaf(): void {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastTimestamp = null;
  }

  function tick(timestamp: number): void {
    if (!playing || disposed) return;
    if (lastTimestamp === null) lastTimestamp = timestamp;
    const dt = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;

    let t = currentTime + dt;
    if (t >= duration) {
      if (looping && duration > 0) {
        t = t % duration;
      } else {
        // End of a non-looping story: land exactly on the last frame
        // and stop there (play() will restart from 0, see below).
        t = duration;
        currentTime = t;
        renderFrame();
        playing = false;
        stopRaf();
        return;
      }
    }
    currentTime = t;
    renderFrame();
    rafId = requestAnimationFrame(tick);
  }

  const player: StoryPlayer = {
    play(): void {
      if (disposed || playing) return;
      if (!looping && currentTime >= duration) currentTime = 0;
      playing = true;
      lastTimestamp = null;
      rafId = requestAnimationFrame(tick);
    },
    pause(): void {
      playing = false;
      stopRaf();
    },
    seek(t: number): void {
      if (disposed) return;
      currentTime = Math.min(Math.max(t, 0), duration);
      renderFrame();
    },
    time(): number {
      return currentTime;
    },
    duration(): number {
      return duration;
    },
    isPlaying(): boolean {
      return playing;
    },
    setLoop(loop: boolean): void {
      looping = loop;
    },
    isLooping(): boolean {
      return looping;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      playing = false;
      stopRaf();
      if (frameGroup) {
        scene.remove(frameGroup);
        disposeGroup(frameGroup);
        frameGroup = null;
      }
      renderer.dispose();
    },
  };

  // Show the first frame immediately, so the canvas is never blank
  // before the first play() press.
  renderFrame();
  if (options.autoplay) player.play();

  return player;
}
