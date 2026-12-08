# Character Builder — Shared Contract v0.1 (TORSO batch, Batch 2)

Project: storyforge / character-builder (repo turjaun985123/storyforge, CI-green HEAD batch)
Stack: Three.js (preview) + wgpu/Rust (final), ONE shared data model.
Charter: recognisable stickman. Torso is a 2D vector shape, camera-facing, never 3D-modelled.
Standing order: do not stop — this batch follows the HEAD batch pattern exactly.

## Rules for ALL agents in this batch
- Scope is TORSO (neck-to-hip body segment) ONLY. No arms, legs, clothing batch, or new head work.
  Shoulders/hips are defined only as ANCHORS where later parts attach.
- Write ONLY your assigned file(s). Follow the HEAD batch conventions (file headers `UNVERIFIED — CI pending`, pure geometry, no Three.js import in geometry files, no local builds/tests).
- Existing HEAD code is canonical and CI-green: reuse its types/anchors; do not edit HEAD files
  (except Agent 8's preview example may import them).

## Shared data model

```ts
interface TorsoSpec {
  type: TorsoTypeId;        // 'slim' | 'regular' | 'broad' | 'round-belly' | 'athletic' | 'kid'
  length: number;           // neck->hip distance, rig units, default 130, range 80..180
  widthTop: number;         // shoulder width fraction of length, default 0.42, range 0.25..0.65
  widthBottom: number;      // hip width fraction, default 0.34, range 0.20..0.60
  bend: number;             // spine forward bend, -0.3..0.6 (0 straight, >0 hunched/elder), default 0
  lean: number;             // sideways lean, -0.3..0.3, default 0
  fill: string; outline: string; outlineWidth: number; // clothing/base colour of the torso shape
}
interface TorsoAnchors {
  neck: {x,y};              // top centre — attaches to head anchors.neck
  shoulderL: {x,y}; shoulderR: {x,y};
  hipL: {x,y}; hipR: {x,y}; hipCentre: {x,y};
  waistL: {x,y}; waistR: {x,y}; // at 55% length
  chest: {x,y};             // centre at 30% length (prop/badge attach)
}
```
Coordinate law: torso local space, origin = neck point, +x right, +y DOWN.
Spine is a quadratic curve from neck (0,0) to hipCentre (lean*length, length), control point pushed
forward by bend. Width profile is applied perpendicular-ish (screen-space x offset is acceptable v0.1,
document it) at sampled t = 0..1 along the spine.
Outline = left edge top->bottom + right edge bottom->top, sampled `sampleTorsoOutline(spec, segments=64)`
returning exactly `segments` points (split evenly between the two edges), closed implicitly.
Parity contract: TS and Rust agree within 0.5 rig units on golden fixtures, same as HEAD.

## Torso types (intrinsic width profile multipliers, canonical — fixtures will pin these)
- slim: top 0.85, waist 0.80, bottom 0.85
- regular: 1.00 / 0.92 / 0.95
- broad: 1.25 / 1.05 / 1.05
- round-belly: see the amended formula below (its 1.35 is the belly PEAK at t=0.62, not a waist knot)
- athletic: 1.20 / 0.78 (taper) / 0.90
- kid: length default 85, profile 0.95 / 0.95 / 0.95 (straighter, shorter)
Profile at t: interpolate top (t=0) -> waist (t=0.55) -> bottom (t=1). The fixture agent pins exact numbers from THESE rules.

AMENDMENT (2026-12-08, INTEGRATION-TORSO ruling 4 — the golden-fixture formula is canonical
and overrides the original round-belly line above): round-belly does NOT use the piecewise
waist interpolation. Its multiplier is
  m_base(t) = 0.95 + 0.05 * t                          (linear 0.95 -> 1.00, no waist knot)
  m(t)      = m_base(t) + 0.369 * exp( -((t - 0.62)^2) / (2 * 0.13^2) )
with amplitude A = 1.35 - m_base(0.62) = 0.369, so m(0.62) = 1.35 exactly. The gaussian tail
lifts the endpoints (m(0) = 0.953, m(1) = 1.016); endpoints are NOT re-normalised.

Also pinned by the same integration (rulings 1–3): spine control point
P1 = (bend * length + lean * length / 2, length / 2); full width
W(t) = length * lerp(widthTop, widthBottom, t) * m(t); sampling is 32 left-edge points at
t = k/31 (endpoints inclusive) + 32 right-edge points at t = 1 - j/31.
