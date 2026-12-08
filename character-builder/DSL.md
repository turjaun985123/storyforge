# StoryForge `.story` DSL — Agent Authoring Guide

Status: v0.1. Normative source: `SPEC-DSL.md`. If this guide and the spec
disagree, the spec wins. The compiled output of the canonical example in §8
is pinned byte-for-byte by `tests/fixtures/story-golden.json`.

## 1. What this language is

A `.story` file is a plain-text script that compiles to a `StorySpec` —
the data model defined in `SPEC-STORY.md` (a scene plus per-member
keyframe tracks). You write lines of text; the compiler produces the
story. There are two compilers (TypeScript and Rust) and they produce
identical output for the same script.

You do **not** write JSON, geometry, or angles. You name a built-in
scene, then give timed instructions (`at <t>: ...`) for its cast
members: change pose, move, walk, turn, resize, teleport. Everything
else — keyframe interpolation, walk cycles, ground snapping, rendering —
is the library's job.

Hard limits of v0.1:

- Scenes: only the two built-in example scenes (§6). No custom scenes,
  no custom characters, no inline poses.
- No dialogue, no camera, no props, no new verbs. If a story needs one
  of those, it cannot be expressed in v0.1 — say so instead of
  improvising syntax. Invented syntax is a compile error, not a feature.

## 2. File structure

- Line-based. One statement per line.
- `#` starts a comment; the rest of the line is ignored.
- Blank lines are ignored. Indentation is insignificant.
- Tokens are separated by whitespace.
- Numbers are plain decimals (`0`, `1.5`, `940`). Times and durations
  are in seconds. Positions (`x`) are stage units: the stage is
  1080 wide, x = 0 is the left edge, x = 1080 is the right edge.
- Keywords and ids are **case-sensitive** and written lowercase
  exactly as shown: `Rest` is an unknown pose, `Left` is not a
  facing. Member and pose ids are matched literally — use the
  exact spellings in §6 and §7.2.
- A file has exactly two header statements, in this order, before any
  `at` statement:

```
story <name> duration <seconds>
scene <scene-id>
```

`<name>` is a single token (letters, digits, `-`, `_`). It becomes the
story's name. `duration` is the total length in seconds — a positive
number (fractions allowed); zero or negative is an error. Every `at`
time and every move/walk end time must lie within `[0, duration]`.

## 3. Grammar — every statement

### 3.1 Headers

```
story the-wave duration 6
scene first-meeting
```

Exactly one of each. `story` must be the first statement in the file.

### 3.2 `pose` — set a member's pose at a time

```
at <t>: <member> pose <pose-id> [smooth] [facing left|right]
```

Example:

```
at 1.5: adult pose wave-right
```

Creates a key at time `t` carrying that pose. Between this key and the
member's previous key, the pose is interpolated numerically (every
joint angle lerps); after the last key, the pose holds. `<pose-id>`
must be one of the five library poses (§7). Write the suffixes in
the order shown — `smooth`, then `facing`. The optional `facing`
suffix sets facing on the same key:

```
at 6: kid pose rest facing left
```

### 3.3 `move` — glide a member to a new x

```
at <t>: <member> move to <x> over <dur> [smooth]
```

Example:

```
at 2: worker move to 300 over 1.5
```

Creates two keys: a start key at `t` carrying the member's current x,
and an end key at `t + dur` carrying `<x>`. Between them, x lerps. The
pose is untouched (it carries forward from whatever keys surround the
move). A move is a glide — feet do not step. Use `walk` for locomotion.

"Current x" means the member's **tracked x in file order** — the same
tracking §5.2 defines for `walk` — not the member's x at time `t` in
story time. This matters exactly when statements are written out of
time order (§5.1 allows that). After a `move`, the tracked x is the
move's destination. `move` requires `over` > 0, like `walk`; use
`place` for an instant jump.

### 3.4 `walk` — walk a member to a new x

```
at <t>: <member> walk to <x> over <dur> cycles <n>
```

Example:

```
at 0.5: kid walk to 700 over 3 cycles 2
```

Expands, via the library's canonical `generateWalkKeys`, into
`4·n + 1` keys spanning `[t, t + dur]`, one at each quarter-cycle. The
pose on each key is the walk-cycle pose for that phase: legs swing
±20°, the trailing knee bends up to 30°, arms counter-swing ±12°
around the rest hang, torso tips slightly forward. x lerps across the
whole walk at constant speed. `<n>` must be a positive integer.
Semantics are detailed in §5.2.

### 3.5 `face` — turn a member

```
at <t>: <member> face left|right
```

Example:

```
at 3: kid face right
```

Creates a key at `t` carrying only the facing. Facing is a step, not a
blend: the member keeps its old facing up to `t` and the new facing
from `t` on (technically, each segment takes the facing of the key
that starts it). Example: keys at t = 1 (facing right) and a
`face left` at t = 3 — the member faces right on [1, 3) and left
from 3 on. Turning mirrors the whole character.

### 3.6 `scale` — resize a member

```
at <t>: <member> scale <s>
```

Example:

```
at 0: adult scale 1.2
```

Creates a key at `t` carrying scale `<s>`. Scale lerps between keys
like x does. Legal range is 0.3 to 3 (enforced at validation; see §9).
Scaling is about the member's ground point: the feet stay planted on
the ground line.

### 3.7 `place` — teleport a member (instant position + facing)

```
at <t>: <member> place <x> [facing left|right]
```

Example:

```
at 0: kid place 940 facing left
```

Creates one key at `t` carrying x (and facing, if given) — an instant
jump, no travel. The key also carries the member's scene pose id, so a
placed member starts from its scene pose. `place` is how you set a
starting position that differs from where the scene put the member —
most commonly at `t = 0`, before a `walk` (see §8).

The carried scene pose is a **default, not an authored field**: an
explicit `pose` statement at the same `t` overrides it instead of
conflicting with it. So `at 0: worker place 120 facing right`
followed by `at 0: worker pose rest` is legal and means "start at
x = 120, standing at rest" — you do not have to accept the scene pose
just because you placed the member.

`place` is not a reset: it changes only x (and facing, if given).
Scale carries forward untouched, and when the `facing` suffix is
omitted the key carries no facing field at all — the member's
tracked facing simply continues.

## 4. The ease rule (`smooth`)

In plain words: **`smooth` describes the motion that begins at the key
it ends up on.**

Sampling works like this: the segment between two keys is shaped by
the `ease` field of the key that **starts** the segment. `linear`
(the default) interpolates at constant rate. `smooth` applies the
smoothstep curve `u·u·(3 − 2u)` — slow at both ends, fast in the
middle.

Where the compiler puts the ease, per verb:

| Statement | Where `ease: 'smooth'` lands | What it shapes |
|---|---|---|
| `pose ... smooth` at `t` | on the key created at `t` | the segment from `t` to the member's next key |
| `move ... smooth` at `t` | on the move's start key (at `t`) | the move itself, `t` to `t + dur` |
| `walk` | never — walk keys are always `linear` | — |
| `face`, `scale`, `place` | these verbs take no `smooth` | — |

There is no `linear` suffix: omitting `smooth` means linear, and
writing `linear` is an unknown-token error. A `smooth` on a member's
last key shapes nothing (there is no segment after it) and is not an
error.

Consequence you must internalise: to make a pose change arrive
smoothly, write `smooth` on the statement that creates the **earlier**
key — the key the motion starts from — not on the destination key.
Writing `smooth` on the destination key smooths whatever happens
*after* that key instead. §8 shows both halves of this: the wave's
rise is smoothed by `smooth` on the `t = 0` key, and the settle back
to rest is smoothed by `smooth` on the `t = 4.5` key.

**The walk case.** Walk keys are always `linear`, so the first
gesture after a walk cannot inherit a smooth from the walk itself.
To smooth it, insert a `pose` key carrying `smooth` at the moment
the gesture should start easing — e.g. end the walk, then write
`at <t>: <member> pose rest smooth` and the gesture key after it.
The inserted key is the ease carrier for the segment that follows
it; without it, the first post-walk gesture arrives linearly.

## 5. Semantics that matter when authoring

### 5.1 Keys, carry-forward, and merging

- Each member gets one keyframe track. A key only carries the fields
  its statement set (pose, x, scale, facing, ease). At sampling time,
  a field missing from a key **carries forward** from the member's
  earlier keys; the first key falls back to the member's scene state
  (its scene pose, x, scale 1, scene facing). Omitting a field never
  resets it.
- Pose and x and scale **lerp** between keys. Facing **steps** (the
  starting key's facing holds for the whole segment).
- Statements may be written out of time order; the compiler sorts
  each member's keys by `t`.
- Two statements for the same member at the same `t` **merge** into
  one key if they set disjoint fields (e.g. a `pose` and a `face` at
  the same time). If they set the same field to **different**
  values, that is an error (§9); setting the same field to the
  *same* value twice merges silently. Ease merges like any other
  field: two statements implying different eases at the same `t`
  conflict. The same rule governs keys the compiler generates: a
  statement landing exactly on a `move`/`walk`-generated key's time
  merges with it field-by-field. One exception — fields the compiler
  *carries* rather than authors (a `place` key's scene pose, §3.7)
  are defaults: an explicit statement at the same `t` overrides
  them silently, in either order.
- An `x` may be any number: a member may stand partly or fully
  off-stage (x < 0 or x > 1080) and no diagnostic is raised for the
  x itself. Entrances and exits use this.
- A story with no `at` statements at all is legal: every member
  holds its scene state for the full duration.
- **Holding a pose takes two keys.** A single pose key does not
  freeze the member until the next statement — the pose *lerps*
  toward the next key across the whole gap. To hold a pose from
  `t1` to `t2`, write the same pose at both times (`at t1: … pose
  think` and `at t2: … pose think`); the segment between identical
  keys is a true hold. There is no `wait` verb in v0.1 — a pause
  is a gap between keys, shaped by this rule.
- If a member has statements but none at `t = 0`, the compiler
  inserts a plain hold key `{t: 0}`; resolution fills it from the
  member's scene state, so the member starts exactly as the scene
  placed it (unless a `place`/walk rule below says otherwise).
- A member with no statements holds its scene state for the whole
  story. That is legal.

### 5.2 `walk` in detail

`walk` is compiled by the same generator the library uses everywhere
(`generateWalkKeys` in `src/story/walk.ts`), so a scripted walk is
frame-identical to a programmatic one.

- **From where:** the walk starts at the member's *current tracked x*
  — the x established by the member's preceding statements **in file
  order** (a `place`, a `move`, or an earlier `walk`), or the member's
  scene x if there are none. This is why §8 places the kid at 940
  before walking: the scene puts the kid at 700, and without the
  `place` the walk would start at 700.
- **Facing:** the walk keys carry the member's current tracked facing
  (same file-order tracking), written on **every** generated key —
  but only when a statement (`place`, `face`, or `pose … facing`)
  authored one earlier in the file. If no statement set a facing,
  the generated keys carry no facing field at all; the member still
  *appears* with its scene facing when sampled (resolution seeds
  it), but the keys themselves stay silent — so a `face` written
  later is still the member's first authored facing. Walk direction
  and facing are independent: a member can walk to a smaller x while
  facing either way — set the facing you want with `place` or `face`
  before the `walk`.
- **Key count:** `4·cycles + 1` keys (cycles = 2 → 9 keys), at
  quarter-cycle phases 0, 0.25, 0.5, 0.75, 1, … The final key's pose
  equals the first key's (the cycle closes on a neutral stance), so a
  following `pose rest` key starts from a clean position.
- **After the walk:** x stays at the destination (carry-forward). The
  pose lerps from the final walk pose toward the member's next key,
  or holds if there is none.
- **Statements inside a walk's span** still create keys, but the
  walk's own keys come later in the track and reassert the walk
  pose and facing — a mid-walk `face` or `pose` shows only until
  the next walk key. Overlapping a `move`/`walk` with another
  `move`/`walk` for the same member is not an error; the keys
  interleave and tracked x follows file order — but the result
  rarely reads as intended, so don't.
- `cycles` must be a positive integer and `over` must be > 0. There
  is no `smooth` on walk; its keys are `linear` by construction.

### 5.3 `move` vs `walk` vs `place`

| Verb | Travel | Legs | Use it for |
|---|---|---|---|
| `place` | none (instant) | unchanged | starting positions, cuts, pops |
| `move` | glides over `over` seconds | unchanged (pose carries forward) | slides, drifts, magical motion |
| `walk` | walks over `over` seconds | full walk cycle | a character actually walking somewhere |

### 5.4 Ground

You never manage the ground. Every character is ground-snapped onto
the scene's ground line at every instant, whatever its pose, scale, or
footwear. Do not try to raise or lower a member — v0.1 has no y verb.
A member's `x` is its **ground point** — the point between its feet —
so a distance between two members is the distance between their
ground points, and scaling is about that same point.

## 6. The two built-in scenes

`scene <id>` selects one of these. The member ids you use in `at`
statements are the **cast ids** in the right column — not preset ids.

### `first-meeting`

Stage 1080×1920, ground line y = 1500. Horizon background: sky
`#BFE7FF`, ground `#8ED081`, sun at (880, 260) r 90 `#FFD93D`.

| Cast id | Preset | Scene x | Scene pose | Facing |
|---|---|---|---|---|
| `adult` | `regular-adult` | 340 | `wave-right` | right |
| `kid` | `kid` | 700 | `rest` | left |

### `worker-at-dawn`

Stage 1080×1920, ground line y = 1450. Horizon background: sky
`#FFE3B3`, ground `#B08968`, no sun.

| Cast id | Preset | Scene x | Scene pose | Facing |
|---|---|---|---|---|
| `worker` | `broad-worker` | 540 | `step` | right |

Note: a scene's authored pose is only the member's *starting* state.
Any track you write overrides it from the member's first key onward —
and if your first key is later than 0 with no pose, resolution starts
the member from the scene pose. In `first-meeting`, an `adult` with
no statements holds the frozen `wave-right` pose — arm raised,
motionless; poses are static configurations, nothing oscillates —
for the whole story; give the adult a `pose` key at `t = 0`
if you want it to start at rest. The same trap exists in
`worker-at-dawn`: the `worker` starts frozen mid-stride in the
`step` pose, and `place` carries that pose with it — write
`at 0: worker pose rest` if he should be standing before he walks.

## 7. Reference: presets and poses

### 7.1 The six character presets

In v0.1 you cannot cast characters directly — you choose them by
choosing a scene (§6). These are the characters the scenes cast, and
the ids other layers of the library use.

| Preset id | Character |
|---|---|
| `regular-adult` | All regular/round defaults; the neutral reference adult. |
| `kid` | Child proportions: kid torso, arms and legs, small round hands, round head. |
| `elder` | Frail elder: elder-thin arms and legs, slim torso, oval-tall head; footless. *(Not cast by any v0.1 scene.)* |
| `broad-worker` | Heavy worker: broad torso, muscular arms and legs; the one preset wearing shoes. |
| `round-belly-dad` | Round-belly torso with regular limbs and a round head. *(Not cast by any v0.1 scene.)* |
| `tall-slim` | Lanky figure: slim torso, long arms, legs, hands and a long head. *(Not cast by any v0.1 scene.)* |

A preset is an identity: the same preset always builds the same
character. Never expect two different characters from one preset id.

### 7.2 The five poses

These are the only legal `<pose-id>` values.

| Pose id | What it reads as |
|---|---|
| `rest` | Canonical standing pose: arms hanging slightly out (10°/8°), legs in the standing stance (8°/0°), torso upright. |
| `wave-right` | Right arm raised up-inward over the head, waving; everything else at rest. |
| `step` | Mid-stride: left leg stepping, right leg trailing, arms counter-swung, torso tipped slightly forward. A single frozen stride, not a walk — use `walk` for locomotion. Under a `move`, `step` glides with legs frozen; for stepping legs you must use `walk`. |
| `sit-prep` | Perched / sitting down: thighs near-horizontal, shins hanging down, torso tipped forward. The scene must supply a seat at the right height; the pose does not lift the body. Neither built-in scene contains a seat — in v0.1 this pose reads as a perch/crouch at ground level. Use with care. |
| `think` | Right hand raised beside the head (the closest chin-ward think this rig can express); left arm loose, torso tipped slightly. |

Poses are whole-body: a `pose` key replaces **all** joint angles at
once. There is no per-limb authoring in v0.1.

Pose ids are named in the character's own frame, not the viewer's:
`wave-right` raises the arm on the character's right side, whichever
way the member faces. A left-facing member waving with `wave-right`
raises the arm on its own right — which appears on the viewer's left
— and the facing mirror is applied by the sampler, never by renaming
the pose. There is no `wave-left`; use the same id for both facings.

## 8. Worked example: `the-wave.story`

The canonical example. It compiles to exactly the story in
`tests/fixtures/story-golden.json`.

```
story the-wave duration 6
scene first-meeting

at 0: kid place 940 facing left
at 0: adult pose rest smooth
at 1.5: adult pose wave-right
at 4.5: adult pose wave-right smooth
at 6: adult pose rest
at 0.5: kid walk to 700 over 3 cycles 2
at 6: kid pose rest facing left
```

Line by line:

1. `story the-wave duration 6` — header. The story is named
   `the-wave` and lasts 6 seconds. All times below must be ≤ 6.
2. `scene first-meeting` — the base scene (§6): `adult` at x 340,
   `kid` at x 700 facing left, ground line 1500.
3. `at 0: kid place 940 facing left` — teleport the kid to x 940 at
   time 0, facing left. Compiled key: `{t: 0, pose: 'rest', x: 940,
   facing: 'left'}` (the `place` key carries the kid's scene pose,
   `rest`). Without this line the walk in line 8 would start from
   the scene x, 700 — and go nowhere.
4. `at 0: adult pose rest smooth` — the adult starts at rest (this
   overrides the scene's authored `wave-right` pose from t = 0).
   Compiled key: `{t: 0, pose: 'rest', ease: 'smooth'}`. The `smooth`
   sits on this key, so it shapes the segment that starts here —
   the rise into the wave over 0 → 1.5.
5. `at 1.5: adult pose wave-right` — the adult reaches the full wave
   at 1.5 s. Between 0 and 1.5 the pose lerps rest → wave-right,
   smoothstepped by line 4's ease.
6. `at 4.5: adult pose wave-right smooth` — still fully waving at
   4.5 s (the 1.5 → 4.5 segment is a hold: same pose at both ends).
   The `smooth` on this key shapes the next segment, 4.5 → 6: the
   settle back down is smooth.
7. `at 6: adult pose rest` — the adult is back at rest exactly at
   the end of the story.
8. `at 0.5: kid walk to 700 over 3 cycles 2` — from 0.5 s, the kid
   walks to x 700 over 3 seconds, 2 full cycles. Because line 3 set
   the tracked x to 940 and the tracked facing to left, this expands
   to 9 keys (t = 0.5, 0.875, 1.25, …, 3.5) with x = 940, 910, 880,
   …, 700, walk-cycle poses, `facing: 'left'` on every key, and
   `ease: 'linear'`. Before 0.5 the kid stands at 940 (line 3's key
   carries forward).
9. `at 6: kid pose rest facing left` — final key: at 6 s the kid is
   at rest, facing left. From the walk's end (3.5) to 6, x holds at
   700 and the pose lerps from the walk cycle's closing stance to
   rest.

Compiled tracks, in full:

- `adult`: `{0, rest, ease smooth}` → `{1.5, wave-right}` →
  `{4.5, wave-right, ease smooth}` → `{6, rest}`
- `kid`: `{0, rest, x 940, facing left}` → 9 walk keys (0.5 → 3.5,
  x 940 → 700) → `{6, rest, facing left}`

## 9. Common errors and their diagnostics

Compilation **collects all errors** and reports them together, each
with its line number. If there is any error, there is no output —
never a partial story. Fix everything reported, then recompile; do
not assume the first error caused the rest.

Diagnostics have the form:

```
line 4: unknown pose 'wav' for member 'adult' (known: rest, wave-right, step, sit-prep, think)
```

(The exact wording comes from the compiler; the line number and the
offending token are always present. Diagnostics come in two
severities: an **error** is fatal for that compile — no output is
produced. A **warning** (marked as such, e.g. a validation note that
a cast member may overflow a stage edge) does not block output; the
compiled story is still returned. When in doubt, read the severity
the compiler prints, not the table below.)

| Mistake | Example | Diagnostic points at |
|---|---|---|
| Missing `story` header, or `story` not first | file starts with `scene ...` | line 1: expected `story <name> duration <seconds>` |
| Missing `scene` header | headers end after the `story` line | line 1: missing `scene` statement |
| `at` before `scene` | an `at` statement above the `scene` line | the statement's line: `at` before the `scene` declaration |
| Empty file | no statements at all | line 1: expected `story <name> duration <seconds>` |
| Duplicate header | two `story` or two `scene` lines | the second header's line: duplicate |
| Unknown scene id | `scene park` | the `scene` line: unknown scene (only `first-meeting`, `worker-at-dawn` exist) |
| Unknown member | `at 1: bob pose rest` in `first-meeting` | the statement's line: unknown member (cast ids are `adult`, `kid`) |
| Unknown pose | `pose wav` | the statement's line: unknown pose |
| Unknown verb | `at 1: adult jump` | the statement's line: unknown verb (v0.1 verbs: `pose`, `move`, `walk`, `face`, `scale`, `place`) |
| Malformed statement | `at 1 adult pose rest` (missing `:`), `move 300 over 2` (missing `to`) | the statement's line: expected form of the verb |
| Bad number | `at x: ...`, `duration six` | the statement's line: expected a number |
| Time out of range | `at 7: ...` in a 6-second story; a `move`/`walk` ending after `duration` | the statement's line: time outside `[0, duration]` |
| Bad walk parameters | `cycles 0`, `cycles 1.5`, `over 0` | the statement's line: cycles must be a positive integer / duration must be > 0 |
| Bad facing | `face up`, `facing north` | the statement's line: expected `left` or `right` |
| Conflicting keys | `at 2: kid pose rest` and `at 2: kid pose step` | the second statement's line: both set `pose` at t = 2 (disjoint fields at the same t would have merged) |
| Scale out of range | `scale 5` | validation **error**: scale outside 0.3..3 — blocks output like any other error |
| Member of the wrong scene | using `worker` in `first-meeting` | unknown member — member ids belong to the chosen scene only |

Two authoring traps that are **not** errors — the script compiles and
does something you probably did not intend:

- **`smooth` on the destination key.** `at 2: adult pose wave-right
  smooth` after a rest key at 0 makes the *segment after* t = 2
  smooth; the rise 0 → 2 stays linear. Put `smooth` on the key the
  motion starts from (§4).
- **Forgetting `place` before `walk`.** The walk starts from the
  member's tracked x. If the member is already where the scene put
  it, `walk to <same x>` walks in place. Set the start with `place`
  first (§5.2).

## 10. Authoring workflow

1. **Write** the `.story` file: headers first, then `at` statements.
   Start from a working script (e.g. §8) and modify it — do not write
   a large script from a blank page.
2. **Compile** with either compiler (TypeScript or Rust — outputs are
   identical; a difference between them is a bug, not a choice). From
   the `character-builder` directory, the TypeScript compiler's CLI
   is:

   ```
   node scripts/compile_story.mjs path/to/your.story
   ```

   It prints the compiled story as canonical JSON on stdout and any
   diagnostics on stderr; the exit code is non-zero when an error
   diagnostic exists. The `.story` file's name need not match the
   `story <name>` inside it. The compiler also runs story validation
   on its output, so a successful compile means a valid `StorySpec`.
3. **Fix diagnostics.** If compilation reports errors, there is no
   output to preview. Correct every reported line and recompile.
   Re-check member ids against the scene's cast table (§6) and pose
   ids against §7.2 before guessing.
4. **Preview** the compiled story in the story player/viewer. Check,
   in this order: (a) every member is present and is the character
   you cast; (b) positions and facings match the script; (c) timing —
   poses arrive when the script says; (d) walks start where you
   placed the member and end at the target x; (e) characters stay
   grounded (they always do — if one appears to float, the script's
   scale/pose is misleading your eye, not the ground law).
5. **Iterate on the script only.** Never hand-edit compiled output:
   the next compile would discard it, and the two compilers would no
   longer agree with your edit. The `.story` file is the source of
   truth for the story.

## 11. Quick reference

```
story <name> duration <seconds>
scene <first-meeting|worker-at-dawn>

at <t>: <member> pose <pose-id> [smooth] [facing left|right]
at <t>: <member> move to <x> over <dur> [smooth]
at <t>: <member> walk to <x> over <dur> cycles <n>
at <t>: <member> face left|right
at <t>: <member> scale <s>
at <t>: <member> place <x> [facing left|right]
```

Poses: `rest`, `wave-right`, `step`, `sit-prep`, `think`.
Scenes and members: `first-meeting` → `adult`, `kid`;
`worker-at-dawn` → `worker`.
