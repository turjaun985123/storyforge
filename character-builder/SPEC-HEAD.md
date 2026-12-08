# Character Builder — Shared Contract v0.1 (HEAD batch)

Project: storyforge / character-builder
Stack: Three.js (preview backend) + wgpu/Rust (final backend), ONE shared data model.
Charter: every character stays a recognisable stickman. Heads are 2D vector shapes
painted in 3D space (camera-facing), never 3D-modelled heads.

## Rules for ALL agents in this batch
- Scope is HEAD ONLY. No torso, arms, legs, hair-as-separate-part in this batch —
  hair/hats are only *anchor points* defined on the head in this batch.
- Write ONLY your assigned file(s). Do not edit other agents' files or this spec.
- No local builds/tests. Code must be clean and self-contained; mark header `UNVERIFIED — CI pending`.
- Shared model is the source of truth; Three.js and Rust are two renderers of the SAME data.

## Shared data model (everyone must use exactly this)

```ts
interface HeadSpec {
  type: HeadTypeId;            // registry id, e.g. 'round'
  radius: number;              // base radius in rig units, default 60, range 40..80
  squashY: number;             // vertical scale, 0.65..1.10, default 1.0
  squashX: number;             // horizontal scale, 0.80..1.25, default 1.0
  fill: string;                // hex colour, e.g. '#FFFFFF'
  outline: string;             // hex colour
  outlineWidth: number;        // rig units, default 5
  face: FaceSpec;              // eyes + mouth + brows, positions RELATIVE to head centre, in radius fractions (-1..1)
  anchors: HeadAnchors;        // computed, not authored
}
interface FaceSpec {
  eyes: { style: EyeStyleId; openness: number /*0..1*/; gazeX: number /*-1..1*/; gazeY: number /*-1..1*/; spacing: number /*radius fraction*/; y: number };
  mouth: { style: MouthStyleId; openness: number; width: number; y: number };
  brows: { style: BrowStyleId; raise: number /*-1..1*/; y: number };
}
interface HeadAnchors { top:{x,y}; left:{x,y}; right:{x,y}; chin:{x,y}; neck:{x,y}; faceCentre:{x,y} }
```
Coordinate law: head centre = (0,0), +x right, +y DOWN (screen space), units = rig units.
Outline of any head type is a closed 2D path sampled to points: `sampleOutline(spec, segments=64): {x,y}[]`.
That sampled outline is THE parity contract: TS and Rust must produce points agreeing within 0.5 rig units on the golden fixtures.

## Head type registry (this batch)
`round`, `oval-tall`, `wide-flat`, `round-square`, `pear`, `long`
Each type = a pure function from (radius, squashX, squashY) to outline points + default face placement hints.
No type may break stickman readability: no realistic skulls, no ears/nose geometry in the outline.

## Deliverable shape
- TS files: plain TypeScript, no imports beyond relative project files, no Three.js import in pure geometry files.
- Rust files: plain Rust structs/functions mirroring the TS, no external crates beyond `serde` (declared, not vendored).
- Fixtures: JSON with input HeadSpec + expected outline sample points (first 8 + last point at least).
