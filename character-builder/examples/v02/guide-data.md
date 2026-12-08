# DSL v0.2 Guide Data (P3 widths + P4 walk pacing)

All numbers in this file are **computed from the landed model**, not
estimated by eye:

- Widths: read directly from the golden assembly fixture
  (`tests/fixtures/assembly-golden.json`), whose expected values were
  themselves computed from the canonical part formulas.
- Walk pacing: computed from the canonical walk formula
  (`src/story/walk.ts`, SPEC-STORY) and the registry-default leg
  lengths (`src/parts/leg/registry.ts`, effective values).

Units are rig units throughout. Angles are degrees.

---

## (a) Character widths at REST (P3)

Source: `tests/fixtures/assembly-golden.json`, `expected.bbox` of each
fixture, at REST_POSE (arms shoulderAngle 10 / elbowBend 8, legs
hipAngle 8 / kneeBend 0, torso bend/lean 0). The bbox spans **all**
part outlines, so the width below is the full painted width of the
character — arms and hands included — not just the torso.

Formulas:

```
full width  = bbox.maxX − bbox.minX
half-width  = full width / 2
```

Both fixtured characters are x-symmetric at REST (minX = −maxX), so
the half-width is also the distance from the character's centre line
(its ground-point x) to either edge. Use the half-width when spacing
characters: two characters whose ground points are at least
`halfWidth(A) + halfWidth(B)` apart do not overlap at REST.

| Preset | bbox minX | bbox maxX | Full width | Half-width |
|---|---|---|---|---|
| `regular-adult` | −80.204432 | 80.204432 | **160.409** | **80.204** |
| `kid` | −60.000 | 60.000 | **120.000** | **60.000** |

Worked spacing example: an adult and a kid standing side by side at
REST need their ground points ≥ 80.204 + 60.000 = **140.204** units
apart to not touch; in the `first-meeting` scene they stand at
x = 340 and x = 700 (360 apart), comfortably clear.

### All six presets — measured in CI (Batch 22)

The remaining four presets' widths, and **all six presets'
heights**, were measured in CI in Batch 22 (PARITY-EPISODE §8):
the assembly dumpers (`scripts/dump_measurements.mjs` and
`rust/bin/dump_measurements.rs`) assemble every preset at REST,
scale 1, and read the assembled bbox — width = maxX − minX over
all part outlines, height = groundY − bbox minY (the full painted
height, ground point to top of head). TS and Rust agreed within
0.5 units on every preset (CI run 47995739625, EPISODE job), and
the two fixture-pinned widths above match the measured ones
exactly (160.409 / 120.000), cross-validating the method.

| Preset | Height | Full width | Half-width |
|---|---|---|---|
| `regular-adult` | 408.175 | 160.409 | 80.204 |
| `kid` | 304.749 | 120.000 | 60.000 |
| `elder` | 445.802 | 146.438 | 73.219 |
| `broad-worker` | 419.185 | 188.904 | 94.452 |
| `round-belly-dad` | 408.175 | 155.209 | 77.604 |
| `tall-slim` | 499.459 | 157.169 | 78.584 |
| `youngster` | 343.149 | 107.614 | 53.807 |

Batch 23 measured `youngster` the same way (CI run 47998190014,
EPISODE job; TS/Rust agreed to 0.000001): bbox minX −53.807103 /
maxX 53.807103 (x-symmetric at REST, like the fixtured two), height
343.149 — between kid (304.749) and regular-adult (408.175), as a
second, slightly older child should be.

Note the elder is the second-tallest preset (445.802) despite its
name — that is what the model measures (its head/torso dims), not
a typo. The other four presets' leg data also appears in the
pacing table below (legs come from the registry, not from a bbox
fixture).

---

## (b) Walk pacing (P4)

### The stride formula

`walkPose(phase)` (SPEC-STORY, `src/story/walk.ts`) swings each leg's
hipAngle between **+20°** and **−20°** over one cycle
(`hipAngle = ±20·sin(2πp)`), one full left+right stride pair per
cycle. Treating the leg as a straight pendulum of length
`L = thighLength + shinLength` pivoting at the hip, the foot's
horizontal travel from full-back to full-forward is:

```
stridePerCycle ≈ L · (sin(20°) − sin(−20°))
               = L · 2·sin(20°)
               = L · 0.684040
```

This is the horizontal distance one foot sweeps relative to the hip
in one cycle. (The knee term in `walkPose` bends only the trailing
leg's knee, which shortens that leg's *reach* slightly; the formula
above is the pinned guide approximation the DSL guide uses, stated
here so authors can reproduce it.)

### Per-preset leg table

Preset → leg type mapping is from `src/character/presets.ts`; leg
lengths are the registry's effective defaults
(`src/parts/leg/registry.ts`).

| Preset | Leg type | Thigh | Shin | Leg total L | Stride / cycle |
|---|---|---|---|---|---|
| `regular-adult` | regular | 85 | 82 | 167 | **114.235** |
| `kid` | kid | 56 | 52 | 108 | **73.876** |
| `elder` | elder-thin | 82.45 | 78.72 | 161.17 | **110.247** |
| `broad-worker` | muscular | 83.3 | 78.72 | 162.02 | **110.828** |
| `round-belly-dad` | regular | 85 | 82 | 167 | **114.235** |
| `tall-slim` | long | 98.6 | 96.76 | 195.36 | **133.634** |

For reference, the remaining leg type (not used by any preset):
slim = 85 + 82 = 167, stride 114.235 (same lengths as regular; only
thickness differs).

### Recommended cycles for a walk distance

In the DSL, `walk to <x>` sets the distance (fromX → toX); `cycles`
sets only the **cadence** — how many stride pairs the legs perform
while covering it. `cycles` must be a positive integer
(`generateWalkKeys` rejects anything else). If cycles are too few for
the distance, the character glides (feet skate); too many, it
marches in place. Match cycles to the stride:

```
ideal cycles = distance / stridePerCycle
recommended  = ideal rounded UP to the next whole cycle (ceil),
               minimum 1
```

| Preset | 100 units: ideal → use | 200 units: ideal → use | 400 units: ideal → use |
|---|---|---|---|
| `regular-adult` | 0.88 → **1** | 1.75 → **2** | 3.50 → **4** |
| `kid` | 1.35 → **2** | 2.71 → **3** | 5.41 → **6** |
| `elder` | 0.91 → **1** | 1.81 → **2** | 3.63 → **4** |
| `broad-worker` | 0.90 → **1** | 1.80 → **2** | 3.61 → **4** |
| `round-belly-dad` | 0.88 → **1** | 1.75 → **2** | 3.50 → **4** |
| `tall-slim` | 0.75 → **1** | 1.50 → **2** | 2.99 → **3** |

Rules of thumb that fall out of the table:

- **Regular-length legs (stride ≈ 114):** `cycles ≈ distance / 120`
  is a good starting rule (slightly under the exact divisor, then
  round up) — e.g. the kid's walk in `the-wave` covers 240 units;
  for an adult that rule gives 2 cycles.
- **Kid legs are short (stride ≈ 74):** a kid needs roughly **1.5×
  the cycles** of an adult for the same distance (240 units ≈
  3.25 → 4 cycles; `the-wave` authors 2 cycles over 3 s, a
  deliberately slower, smaller-stepped cadence).
- **Long legs (stride ≈ 134):** `cycles ≈ distance / 135`; long-leg
  characters cover ground fast — 400 units is only 3 cycles.

Cadence check: cycles also divide the walk's duration
(`generateWalkKeys` emits `4·cycles + 1` keys across the whole
duration), so cycles ÷ duration is the stride rate in cycles/second;
about 0.5–1.0 cycles/s reads as a natural walk for these rigs.

---

## Sources

- `tests/fixtures/assembly-golden.json` — REST bboxes for
  `regular-adult` (minX −80.204432, maxX 80.204432) and `kid`
  (minX −60, maxX 60).
- Batch 22 CI measurements (run 47995739625, EPISODE job,
  `episode-parity` artifact `measurements-output.txt`) — REST
  heights and widths for all six presets, TS and Rust dumpers
  agreeing within 0.5.
- `src/story/walk.ts` — `WALK_HIP_AMPLITUDE = 20` (degrees),
  `walkPose` / `generateWalkKeys` laws.
- `src/parts/leg/registry.ts` — effective registry defaults per leg
  type (thigh/shin above).
- `src/character/presets.ts` — preset → leg-type mapping.

Status: widths/pacing verified in CI since Batch 12; the all-six
width + height table measured in CI in Batch 22 (run 47995739625).
