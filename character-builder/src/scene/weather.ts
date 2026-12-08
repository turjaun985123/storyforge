/**
 * storyforge / character-builder — scene: the deterministic weather
 * element fields (SPEC-WEATHER §1).
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-WEATHER.md §1, "Weather (scene-level,
 * deterministic)", and SPEC-REFINEMENTS.md §1 (intensity). A scene
 * may carry `weather: 'rain' | 'snow'` (SceneSpec.weather) and an
 * optional `weatherIntensity: 'light' | 'heavy'` (absent =
 * normal); the ELEMENTS drawn for it are a pure function of
 * (kind, intensity, t) — no RNG state, no accumulated state — so
 * TS, the Rust mirror and every player compute the identical field
 * for the same instant, and the parity gate can dump the list at
 * pinned times and compare it exactly.
 *
 * The field lives in SCREEN space (the 1080 x 1920 stage): weather
 * covers the camera view, so renderers draw it AFTER the world
 * group and BEFORE the caption group (and before the fade
 * overlay). The ACTIVE scene's weather governs — a scene cut
 * changes the weather with the scene.
 *
 * Element shape: a flat discriminated list in field order
 * (i ascending). Rain elements are line segments; snow elements
 * are circles. Styling is fixed by kind and lives here as
 * constants so every surface paints the same field the same way:
 *
 *   rain: stroke #FFFFFF, opacity 0.35, stroke width 3
 *   snow: fill   #FFFFFF, opacity 0.85
 *
 * Formulas (SPEC-WEATHER §1, verbatim; `mod` is the mathematical
 * modulo — every operand is non-negative for t >= 0, where it
 * coincides with the % operator):
 *
 *   rain, 90 streaks, i in 0..89:
 *     x    = (i*173 + 41) mod 1080
 *     baseY = (i*389 + 97) mod 1920
 *     y    = (baseY + floor(t*900)) mod 1920
 *     segment from (x, y) to (x - 12, y + 54)   [endpoint NOT wrapped]
 *   snow, 70 flakes, i in 0..69:
 *     x = (i*149 + 23) mod 1080 + round(30 * sin(t*0.9 + i))
 *     y = (i*271 + 53 + floor(t*140)) mod 1920
 *     r = 3 + (i mod 4)
 *
 * Intensity (SPEC-REFINEMENTS §1) changes ONLY the element count
 * N and the fall speed in the formulas above — every other term,
 * the snow drift included, is untouched — so the normal field is
 * byte-identical to the Batch-25 field:
 *
 *   rain: light N=45 speed 600 · normal N=90 speed 900 ·
 *         heavy N=140 speed 1200
 *         (y = (baseY + floor(t*speed)) mod 1920)
 *   snow: light N=40 fall 90 · normal N=70 fall 140 ·
 *         heavy N=110 fall 200
 *         (cy = (i*271 + 53 + floor(t*fall)) mod 1920)
 */

import type { WeatherIntensity, WeatherKind } from './types';

export type { WeatherIntensity, WeatherKind } from './types';

/**
 * One weather element in screen space (stage coordinates, +y
 * down). Rain streaks are 'line' segments (x1, y1) -> (x2, y2);
 * snow flakes are 'circle' centres with radius r. All values are
 * integers by construction (the only non-integer input, the snow
 * drift sin, passes through round()).
 */
export type WeatherElement =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'circle'; cx: number; cy: number; r: number };

/** Number of rain streaks in the field (SPEC-WEATHER §1). */
export const RAIN_STREAK_COUNT = 90;
/** Number of snow flakes in the field (SPEC-WEATHER §1). */
export const SNOW_FLAKE_COUNT = 70;

/**
 * Rain streak count + fall speed per intensity level
 * (SPEC-REFINEMENTS §1). 'normal' IS the Batch-25 field
 * (RAIN_STREAK_COUNT streaks, speed 900).
 */
export const RAIN_INTENSITY: Record<
  WeatherIntensity | 'normal',
  { count: number; speed: number }
> = {
  light: { count: 45, speed: 600 },
  normal: { count: RAIN_STREAK_COUNT, speed: 900 },
  heavy: { count: 140, speed: 1200 },
};

/**
 * Snow flake count + fall speed per intensity level
 * (SPEC-REFINEMENTS §1). 'normal' IS the Batch-25 field
 * (SNOW_FLAKE_COUNT flakes, fall 140); the drift term never
 * changes with intensity.
 */
export const SNOW_INTENSITY: Record<
  WeatherIntensity | 'normal',
  { count: number; fall: number }
> = {
  light: { count: 40, fall: 90 },
  normal: { count: SNOW_FLAKE_COUNT, fall: 140 },
  heavy: { count: 110, fall: 200 },
};

/** Rain paint (SPEC-WEATHER §1): white lines, opacity 0.35, width 3. */
export const RAIN_STROKE = '#FFFFFF';
export const RAIN_OPACITY = 0.35;
export const RAIN_STROKE_WIDTH = 3;
/** Snow paint (SPEC-WEATHER §1): white circles, opacity 0.85. */
export const SNOW_FILL = '#FFFFFF';
export const SNOW_OPACITY = 0.85;

/** Screen-space field size the formulas are pinned to (stage 1080 x 1920). */
const FIELD_WIDTH = 1080;
const FIELD_HEIGHT = 1920;

/** Mathematical modulo (non-negative result for m > 0). */
function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/**
 * The weather elements for `weather` at time `t`, in field order
 * (i ascending). Absent weather (undefined) yields []. The
 * optional `intensity` (SPEC-REFINEMENTS §1) selects the element
 * count and fall speed; absent = normal, which yields exactly the
 * Batch-25 list. Pure: the same (weather, intensity, t) always
 * yields the same list, in TS and in the Rust mirror.
 */
export function weatherElements(
  weather: WeatherKind | undefined,
  t: number,
  intensity?: WeatherIntensity,
): WeatherElement[] {
  if (weather === undefined) {
    return [];
  }
  const elements: WeatherElement[] = [];
  if (weather === 'rain') {
    const field = RAIN_INTENSITY[intensity ?? 'normal'];
    const fall = Math.floor(t * field.speed);
    for (let i = 0; i < field.count; i++) {
      const x = mod(i * 173 + 41, FIELD_WIDTH);
      const baseY = mod(i * 389 + 97, FIELD_HEIGHT);
      const y = mod(baseY + fall, FIELD_HEIGHT);
      elements.push({ kind: 'line', x1: x, y1: y, x2: x - 12, y2: y + 54 });
    }
    return elements;
  }
  // weather === 'snow'
  const field = SNOW_INTENSITY[intensity ?? 'normal'];
  const fall = Math.floor(t * field.fall);
  for (let i = 0; i < field.count; i++) {
    const cx = mod(i * 149 + 23, FIELD_WIDTH) + Math.round(30 * Math.sin(t * 0.9 + i));
    const cy = mod(i * 271 + 53 + fall, FIELD_HEIGHT);
    const r = 3 + mod(i, 4);
    elements.push({ kind: 'circle', cx, cy, r });
  }
  return elements;
}
