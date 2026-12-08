/**
 * storyforge / character-builder — scene: the deterministic weather
 * element fields (SPEC-WEATHER §1).
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-WEATHER.md §1, "Weather (scene-level,
 * deterministic)". A scene may carry `weather: 'rain' | 'snow'`
 * (SceneSpec.weather); the ELEMENTS drawn for it are a pure
 * function of (kind, t) — no RNG state, no accumulated state — so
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
 */

import type { WeatherKind } from './types';

export type { WeatherKind } from './types';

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
 * (i ascending). Absent weather (undefined) yields []. Pure: the
 * same (weather, t) always yields the same list, in TS and in the
 * Rust mirror.
 */
export function weatherElements(
  weather: WeatherKind | undefined,
  t: number,
): WeatherElement[] {
  if (weather === undefined) {
    return [];
  }
  const elements: WeatherElement[] = [];
  if (weather === 'rain') {
    const fall = Math.floor(t * 900);
    for (let i = 0; i < RAIN_STREAK_COUNT; i++) {
      const x = mod(i * 173 + 41, FIELD_WIDTH);
      const baseY = mod(i * 389 + 97, FIELD_HEIGHT);
      const y = mod(baseY + fall, FIELD_HEIGHT);
      elements.push({ kind: 'line', x1: x, y1: y, x2: x - 12, y2: y + 54 });
    }
    return elements;
  }
  // weather === 'snow'
  const fall = Math.floor(t * 140);
  for (let i = 0; i < SNOW_FLAKE_COUNT; i++) {
    const cx = mod(i * 149 + 23, FIELD_WIDTH) + Math.round(30 * Math.sin(t * 0.9 + i));
    const cy = mod(i * 271 + 53 + fall, FIELD_HEIGHT);
    const r = 3 + mod(i, 4);
    elements.push({ kind: 'circle', cx, cy, r });
  }
  return elements;
}
