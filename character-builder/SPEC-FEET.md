# Character Builder — Shared Contract v0.1 (FEET batch, Batch 6)

Project: storyforge / character-builder (HEAD, TORSO, ARMS, HANDS, LEGS batches CI-green)
Stack: Three.js (preview) + wgpu/Rust (final), ONE shared data model.
Charter: recognisable stickman. Feet are OPTIONAL (characters are footless by default —
standing user law); a foot is a simple 2D shoe/foot silhouette attached at the leg's
footAnchor, sole flat on the ground line. No toes, no laces geometry, no 3D modelling.

## Rules
- Scope: FEET ONLY. No clothing, assembly, or edits to earlier parts.
- Same conventions: assigned files only, pure geometry, `UNVERIFIED — CI pending`, no local builds/tests.
- EFFECTIVE-VALUES LAW: spec fields are final; type differences bake in at registry creation.

## Shared data model

```ts
interface FootSpec {
  type: FootTypeId;   // 'round-toe' | 'shoe' | 'sneaker' | 'boot' | 'kid-shoe' | 'sandal'
  length: number;     // heel->toe, rig units, default 27, range 16..40
  height: number;     // sole->top at ankle, default 12, range 7..20 (boot: 26, shaft included)
  fill: string; outline: string; outlineWidth: number;
}
```
Coordinate law: foot LOCAL space, origin = ankle attach point (leg footAnchor lands here),
+x = forward (toe direction; attach mirrors for the left foot so toes point outward-forward),
+y DOWN. Ground law: sole sits at y = +height - ankleDrop, where ankleDrop = 4 (the ankle point
is 4 units above the sole line inside the shoe) — soleY = height - 4 in local space, and the
standing ground line in body space = ankle.y + (height - 4) - footAnchorStub... the attach file
documents the exact ground computation; fixtures pin LOCAL geometry only.

## Outline (canonical)
Foot silhouette = superellipse blob CLAMPED at the sole:
centre C = (0.16 * length, soleY - height/2 + 4) — i.e. blob centre sits so its top is near the ankle;
radii rx = 0.60 * length, ry = height * typeRyFactor; sample θ = 2πi/segments (segments = 48):
p = C + (rx * sign(cosθ)*|cosθ|^(2/n), ry * sign(sinθ)*|sinθ|^(2/n)); then if p.y > soleY, p.y = soleY
(flat sole clamp). Exactly `segments` points, closed implicitly.
Types: round-toe n=2.4, ryFactor 0.52; shoe n=3.0, ryFactor 0.55; sneaker n=2.8, ryFactor 0.62
(chunkier); boot n=2.6, ryFactor 1.05 with height default 26 (shaft rises above the ankle —
for boot, centre law uses the same formula, the blob simply extends above origin);
kid-shoe n=2.6, ryFactor 0.55, registry length default 19; sandal n=3.4, ryFactor 0.34 (flat, thin).
Parity: TS vs Rust within 0.5 rig units on golden fixtures, as before.
