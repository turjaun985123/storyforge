# Character Builder — Shared Contract v0.1 (LEGS batch, Batch 5)

Project: storyforge / character-builder (HEAD, TORSO, ARMS, HANDS batches CI-green)
Stack: Three.js (preview) + wgpu/Rust (final), ONE shared data model.
Charter: recognisable stickman. Legs are 2D tapered shapes along the leg bones,
camera-facing, never 3D-modelled. Characters are FOOTLESS BY DEFAULT (standing user law) —
this batch ends at the ankle plus a foot anchor; feet/shoes are a later batch.

## Rules
- Scope: LEGS ONLY (hip -> knee -> ankle, both sides). No feet, clothing, or edits to earlier parts.
- Same conventions: assigned files only, pure geometry, `UNVERIFIED — CI pending`, no local builds/tests.
- EFFECTIVE-VALUES LAW: spec fields are final; type multipliers live only in the registry at creation.

## Shared data model

```ts
interface LegSpec {
  type: LegTypeId;          // 'slim' | 'regular' | 'long' | 'muscular' | 'kid' | 'elder-thin'
  side: 'left' | 'right';
  thighLength: number;      // default 85, range 50..115
  shinLength: number;       // default 82, range 48..110
  thickness: number;        // half-width at hip, default 10, range 6..17
  hipAngle: number;         // degrees, 0 = straight down, + = outward from body centre, -15..60 (poses beyond standing are animation, fixtures use small angles)
  kneeBend: number;         // degrees, 0 = straight, + = shin bends backward (heel toward body back — in screen space: inward, i.e. angle decreases), -10..120. Sign law: dirShin angle = hipAngle - kneeBend.
  fill: string; outline: string; outlineWidth: number;
}
interface LegJoints { hip:{x,y}; knee:{x,y}; ankle:{x,y}; footAnchor:{x,y} }
```
Coordinate law: leg local space, origin = hip point, +x outward (attach mirrors for left, as ARMS),
+y DOWN. FK canonical: dirThigh = (sin(hipAngle), cos(hipAngle)); knee = hip + dirThigh*thighLength;
dirShin at angle (hipAngle - kneeBend); ankle = knee + dirShin*shinLength;
footAnchor = ankle + dirShin * 6 (stub where the feet batch attaches).

## Types (multipliers, creation-time only)
- slim: thigh 1.0, shin 1.0, thickness 0.78
- regular: 1.0 / 1.0 / 1.0
- long: 1.16 / 1.18 / 0.92
- muscular: 0.98 / 0.96 / 1.42
- kid: pinned absolutes thigh 56, shin 52, thickness 8.5
- elder-thin: 0.97 / 0.96 / 0.68

## Outline (canonical, mirrors ARMS)
Taper along path (hip->knee->ankle): halfWidth(s) = thickness * taper(s), taper piecewise-linear
in arc length: 1.0 at s=0, 0.85 at knee, 0.60 at ankle.
`sampleLegOutline(spec, segments=64)` returns **segments + 2** points (ARMS amendment law):
n = segments/2 per side at s_i = i/(n-1), left = pathPoint + perpLeft*halfWidth
(perpLeft = (dy, -dx) as pinned), then ankle cap (ankle + dirShin*halfWidth(1)),
right points reversed, hip cap (hip - dirThigh*halfWidth(0)). Knee path point uses dirThigh.
Parity: TS vs Rust within 0.5 rig units on golden fixtures (poses: A hipAngle=8 kneeBend=0
standing stance, B hipAngle=18 kneeBend=25 stepping pose).
