# Character Builder — Shared Contract v0.1 (HANDS batch, Batch 4)

Project: storyforge / character-builder (HEAD, TORSO, ARMS batches CI-green)
Stack: Three.js (preview) + wgpu/Rust (final), ONE shared data model.
Charter: recognisable stickman. Hands are simple 2D shapes GROWN ALONG THE FOREARM —
connected geometry at the wrist, never separate floating sprites, never realistic
fingered hands. One thumb bump max (mitten); no individual fingers in this batch.

## Rules
- Scope: HANDS ONLY, attached at the arm's handAnchor. No legs, clothing, fingers batch,
  or edits to HEAD/TORSO/ARMS files.
- Same conventions: assigned files only, pure geometry, `UNVERIFIED — CI pending`, no local builds/tests.
- EFFECTIVE-VALUES LAW (from ARMS integration): spec fields are final values; type multipliers
  live only at creation time in the registry. Samplers consume spec fields directly.

## Shared data model

```ts
interface HandSpec {
  type: HandTypeId;   // 'round' | 'oval' | 'mitten' | 'soft-square' | 'kid-round' | 'long'
  size: number;       // hand radius, rig units, default 13, range 8..20
  squashX: number;    // default 1.0, 0.8..1.25
  squashY: number;    // default 1.0, 0.8..1.3
  fill: string; outline: string; outlineWidth: number;
}
```
Coordinate law: hand LOCAL space, origin = wrist attach point (the arm's handAnchor lands here),
+y = along the forearm direction pointing OUTWARD (hand grows +y from the wrist),
+x = perpendicular (perpLeft of forearm dir, as pinned in ARMS: perpLeft=(dy,-dx)).
Hand shape centre = (0, size * 0.72) in local space — the wrist overlaps the shape's top
by ~28% of size so the joint never gaps (same overlap idea as head/neck 0.12 law, bigger here
because the hand must read as grown from the arm).
Outline: `sampleHandOutline(spec, segments=48)` returns exactly `segments` points, closed implicitly,
angle sampled from the wrist: point i at angle θ = 2πi/segments around the centre, shaped per type.

## Types (intrinsic shape factors, applied via centre-relative formula per type file)
- round: circle, factors 1.0 / 1.0
- oval: ellipse 0.88 / 1.12
- mitten: ellipse 0.95 / 1.05 PLUS a thumb bump: an extra circle of radius 0.42*size centred at
  (+0.78*size, centre.y - 0.10*size) merged by taking, per sampled angle, the FARTHEST of the two
  shapes' boundary points from the hand centre — document the exact merge rule in the file;
  if that rule proves ill-defined at some angles, use max-radius-per-angle around the centre and say so.
- soft-square: superellipse n=3.2, factors 1.0 / 1.0
- kid-round: circle, registry default size 10 (smaller hand)
- long: ellipse 0.80 / 1.30
Parity: TS vs Rust within 0.5 rig units on golden fixtures, as before.
