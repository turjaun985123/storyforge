# Character Builder — Shared Contract v0.1 (ARMS batch, Batch 3)

Project: storyforge / character-builder (HEAD + TORSO batches CI-green)
Stack: Three.js (preview) + wgpu/Rust (final), ONE shared data model.
Charter: recognisable stickman. Arms are 2D tapered shapes grown along the arm bones,
camera-facing, never 3D-modelled. Hands are a LATER batch — this batch ends at the wrist
plus a hand anchor.

## Rules
- Scope: ARMS ONLY (shoulder -> elbow -> wrist, both sides). No hands, legs, clothing, or edits to HEAD/TORSO files.
- Same conventions as before: assigned files only, pure geometry, `UNVERIFIED — CI pending` header, no local builds/tests.

## Shared data model

```ts
interface ArmSpec {
  type: ArmTypeId;          // 'slim' | 'regular' | 'long' | 'muscular' | 'kid' | 'elder-thin'
  side: 'left' | 'right';
  upperLength: number;      // default 78, range 45..110
  foreLength: number;       // default 70, range 40..100
  thickness: number;        // base half-width at shoulder, rig units, default 9, range 5..16
  shoulderAngle: number;    // degrees, 0 = hanging straight down, + = raised outward from body, -20..170
  elbowBend: number;        // degrees, 0 = straight, + = forearm bends forward/inward, 0..150
  fill: string; outline: string; outlineWidth: number;
}
interface ArmJoints { shoulder:{x,y}; elbow:{x,y}; wrist:{x,y}; handAnchor:{x,y} }
```
Coordinate law: arm local space, origin = shoulder point, +x = outward (away from body, so for
side='left' outward is -x in body space — local space always uses +x outward and the ATTACH step mirrors),
+y DOWN. Angles in degrees, converted with rad = deg * PI/180.

FK (canonical, fixtures pin this): upper direction angle from +y axis rotated toward +x by shoulderAngle:
dirUpper = (sin(shoulderAngle), cos(shoulderAngle)); elbow = shoulder + dirUpper * upperLength.
Forearm direction angle = shoulderAngle + elbowBend (same convention):
dirFore = (sin(shoulderAngle+elbowBend), cos(shoulderAngle+elbowBend)); wrist = elbow + dirFore * foreLength.
handAnchor = wrist + dirFore * 6 (small stub where the hand batch will attach).

## Types (length / thickness multipliers on the defaults)
- slim: upper 1.0, fore 1.0, thickness 0.75
- regular: 1.0 / 1.0 / 1.0
- long: 1.18 / 1.15 / 0.9
- muscular: 0.98 / 0.95 / 1.45
- kid: 0.68 / 0.65 / 0.85 (absolute defaults also shorter — registry pins upper 54, fore 46)
- elder-thin: 0.97 / 0.95 / 0.65

## Outline (canonical sampling)
Width profile along the whole arm path (shoulder->elbow->wrist, total path length Lt):
halfWidth(s) = thickness * taper(s), s in 0..1 over Lt; taper: 1.0 at s=0, 0.88 at elbow, 0.62 at wrist
(piecewise-linear in arc length). Outline sampling `sampleArmOutline(spec, segments=64)`:
n = segments/2 points per side; path point at arc-length fractions s_i = i/(n-1) mapped over the
two bones; left points = pathPoint + perpLeft * halfWidth, then wrist cap point
(wrist + dirFore * halfWidth(wrist)), right points reversed, shoulder cap point
(shoulder - dirUpper * halfWidth(0)). perpLeft = perpendicular of the local bone direction,
rotated -90 degrees in screen space: for dir (dx,dy), perpLeft = (dy, -dx)... document your choice
verbatim in the file header — the fixture agent pins numbers from THIS text where unambiguous,
and flags ambiguity instead of guessing silently.
Parity: TS vs Rust within 0.5 rig units on golden fixtures, as before.

## Amendment (fix round, 2026-12-08 — INTEGRATION-ARMS rulings 1–2)
- **Point count:** `sampleArmOutline(spec, segments=64)` returns **segments + 2** points
  (66 at the default): 32 left points + wrist cap + 32 right points (reversed) + shoulder cap.
  The sampling paragraph above describes the per-side points; the two cap points are extra.
- **Effective values:** the spec fields (`upperLength`, `foreLength`, `thickness`) ARE the
  effective, type-adjusted values. Type multipliers apply ONLY at creation time (registry
  `createDefaultArmSpec`, Rust `ArmSpec::new`); samplers must consume the fields directly
  and must NOT re-apply multipliers internally.
