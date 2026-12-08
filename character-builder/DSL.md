# StoryForge `.story` DSL — Agent Authoring Guide

Status: v0.3, plus dialogue (Batch 13), camera (Batch 14), props +
custom scenes (Batch 15), expressions (Batch 18), poses +
vertical motion (Batch 19), multi-scene stories (Batch 20),
props + / casting + (Batch 23: six new prop kinds, the
`youngster` preset, the `bored` expression), camera follow
(Batch 24: the `camera follow` verb), weather + fade cuts
(Batch 25: the `weather` scene-block line and the `fade`
suffix on `cut`), held props (Batch 26: the
`hold <kind>` / `hold none` statements) and interiors
(Batch 27: the `wall` scene-block line, room backgrounds,
and the `window` / `door` / `rug` prop kinds), poses + 2
(Batch 28: six more poses, §7.2), transitions
(Batch 30: face blends, the `dance` verb and the
`camera cut` form) and refinements (Batch 31:
weather intensity, the hold `flip` suffix and the
`facing` assert kind).
Normative
sources: `SPEC-DSL.md`
(v0.1 core), `SPEC-DSL-V02.md` (v0.2 additions), `SPEC-DIALOGUE.md`
(the `say` verb, §3.9), `SPEC-CAMERA.md` (the `camera` verbs, §3.10),
`SPEC-PROPS.md` (the scene block and props, §6.3),
`SPEC-RENDER.md` (rendering and exporting, §11),
`SPEC-EXPRESSIONS.md` (the expression `face` verb, §3.11) and
`SPEC-POSES-PLUS.md` (six new poses, §7.2, and the `jump` verb, §3.12),
`SPEC-SCENES.md` (multiple scenes and the `cut` statement,
§3.13 and §6.4), `SPEC-PROPS-PLUS.md` (the six new prop
kinds, the `youngster` preset and the `bored` expression,
Batch 23), `SPEC-CAMERA-FOLLOW.md` (the `camera follow`
verb, §3.10, Batch 24), `SPEC-WEATHER.md` (the `weather`
scene-block line, §6.3, and the `fade` suffix on `cut`,
§3.13, Batch 25), `SPEC-HELD.md` (the `hold <kind>` /
`hold none` statements, §3.14, Batch 26) and
`SPEC-INTERIORS.md` (the `wall` scene-block line and room
backgrounds, §6.3, and the `window` / `door` / `rug` prop
kinds, Batch 27) and
`SPEC-POSES2.md` (six more poses, §7.2, Batch 28) and
`SPEC-TRANSITIONS.md` (face blends, §3.11, the `dance`
verb, §3.2, and the `camera cut` form, §3.10, Batch 30)
and `SPEC-REFINEMENTS.md` (weather intensity, §6.3,
the hold `flip` suffix, §3.14, and the `facing` assert
kind, §10, Batch 31).
If this guide and a spec
disagree, the spec wins. The compiled output of the canonical example in §8
is pinned byte-for-byte by `tests/fixtures/story-golden.json`.

**Version note:** v0.2 is **additive over v0.1**. Every v0.1 script
compiles to exactly the same output as before. v0.2 adds three
things: a transition duration on `pose` (`pose <id> in <dur>`, §3.2),
a `hold` verb (§3.8), and automatic facing on `walk` with an optional
explicit `facing` suffix (§3.4). It also adds reference data (widths
§7.3, walk pacing §7.4) and the clarifications in §4, §5.1 and §9.

**Version note (v0.3):** v0.3 is **additive over v0.2**. Every
v0.1/v0.2 script compiles to exactly the same output as before.
v0.3 adds one thing: instead of naming a built-in scene, a script
may BUILD its scene with a scene block — `scene new` plus
`ground`/`sky`/`groundcolor`/`horizon`/`sun` lines, `prop` lines
that dress the stage from the prop registry (9 kinds in v0.3;
15 since Batch 23), and `cast`
lines that choose the members (§6.3). All `at` statements then work
on the custom cast exactly as they do on a built-in scene's cast.

**Version note (Batch 20):** multi-scene stories are **additive
over v0.3**. A script may now write several scene blocks — each
either a built-in scene or a built scene — and switch between
them with `cut` statements (§3.13, §6.4). Every single-scene
script compiles to exactly the same output as before: the
compiled story only gains a `scenes` list when it has two or
more scenes.

**Version note (Batch 22):** documentation only — **no language
change**. The second agent test round (four fresh authors, one
45-second three-scene showcase) found the language sufficient
and the guide incomplete; this round's edits close the guide
gaps the round recorded: the `story_check` assert format is now
documented in full (§10), the later-scene member seeding law is
stated plainly (§6.4), form-mixing across scene blocks is stated
as the error it is (§6.3), props are stated as fixed at block
time with no held objects (§6.3), the §7.4 walk-pacing rule is
reconciled with the exact per-preset stride table, the §5.2
walk-facing paragraph now states the opposition-only turn law
as gated, the `think` pose / `thinking` expression naming trap
is flagged (§3.11), and §7.3's width table is completed with
all six presets' widths **and** heights, measured in CI
(Batch 22) rather than derived. Every script that compiled
before compiles identically now.

**Version note (Batch 23):** **additive** — the prop registry
grows from 9 to 15 kinds (§6.3: `kite`, `ball`, `book`,
`flower`, `umbrella`, `watering-can`), the preset list grows
from six to seven with `youngster`, a second child (§7.1), and
the expression library grows from nine to ten with `bored`
(§3.11). The worked example is `examples/v07/kite-day.story`:
a park scene with a kite prop on stage, both children cast, a
`bored` beat before the fun. Every script that compiled before
compiles identically now.

**Version note (Batch 24):** **additive** — the `camera`
family gains a fourth form, `camera follow <member>`
(§3.10): the camera centre tracks a cast member instead of a
fixed point, gliding on and off the member at segment
boundaries. The worked example is
`examples/v08/the-follow.story`: the kid walks across
`first-meeting` under a following camera, which then glides
off to a static framing. Every script that compiled before
compiles identically now — scripts without `follow` sample
their camera exactly as before.

**Version note (Batch 25):** **additive** — built scenes gain
weather and cuts gain a transition. A scene block may carry
one `weather rain` or `weather snow` line (§6.3): the scene's
weather is a deterministic field of streaks or flakes,
computed from the time alone, drawn over the world in screen
space; the active scene's weather governs, so a cut changes
the weather with the scene. And `cut` gains an optional
`fade <dur>` suffix (§3.13): the cut happens through black —
the picture fades out, switches scene at the cut instant
under full black, and fades back in, over `dur` seconds in
total (0 < dur ≤ 4). The worked example is
`examples/v09/the-storm.story`: rain in a park, a dash for
cover, a faded cut home. Every script that compiled before
compiles identically now — a scene without a `weather` line
has no weather, and a cut without `fade` is the same hard cut
as always.

**Version note (Batch 26):** **additive** — a member can now
hold a prop. `at <t>: <member> hold <kind>` puts a registry
prop in the member's right hand and `hold none` empties it
(§3.14): hold is a step track like `face`, the prop is drawn
at the hand at 0.55 scale, and a hand-over is two statements
at one `t` (the giver's `hold none`, the receiver's
`hold <kind>`). Placed props (§6.3) are unchanged — still
fixed at block time; holding is a separate mechanism, and
the two never interact. Mind the name collision: `hold
<dur>` with a NUMBER is still the v0.2 duration hold
(§3.8); `hold` with a WORD is this batch's. The worked
example is `examples/v10/the-gift.story`: the adult carries
a book to the kid and hands it over. Every script that
compiled before compiles identically now — a story with no
`hold <kind>` statement has no hold state anywhere.

**Version note (Batch 27):** **additive** — a scene block
can now be a room. One `wall <#hex>` line (§6.3) switches
the block's background from the horizon to a room: a wall
band above the horizon line and a floor band below it,
and never a sun — a block carrying both `wall` and `sun`
is an error. The floor takes the block's `groundcolor`,
with an indoor default of `#C89B6D` when none is authored
(not the outdoor ground default). The prop registry grows
from 15 to 18 kinds with three indoor kinds (§6.3):
`window`, `door`, `rug`. The worked example is
`examples/v11/the-visit.story`: a room where the kid
carries a watering-can to a flower while the elder watches.
Every script that compiled before compiles identically
now — a block with no `wall` line is the same horizon
scene as always.

**Version note (Batch 28):** **additive** — the pose
library grows from eleven to seventeen (§7.2): `bow`,
`clap`, `shrug`, `wave-left`, and the dance pair
`dance-a` / `dance-b`. The list is append-only, as
always: the eleven existing poses keep their exact
values. (`wave-left` is a pose in its own right — the
mirror of `wave-right`, raising the character's own
left arm; it is not a facing rename.) The worked
example is `examples/v12/the-talent-show.story`: the
kid dances while the adult claps, then takes a bow.
Every script that compiled before compiles identically
now.

**Version note (Batch 29):** documentation only — **no language
change**. The third agent test round's cold review of this
guide (18 findings) plus the round's author notes are closed
by this fix round: the registry count is stated as eighteen
kinds (§1), the §9 worked diagnostic lists all seventeen
poses, the `clap` row now states the identical-keys hold law
(§7.2), the camera `follow` ease and across-a-cut behaviour
are stated (§3.10), weather in a room is stated as the plain
background-independent law (§6.3), the §9 diagnostics table
gains the prop-kind, hold-conflict, duplicate-scalar,
missing-`ground`, prop-scale and duplicate-id rows, the §10
assert table documents the new `weather`, `fade`, `present`
and `background` check kinds and the numeric face aspects
(and states plainly that there is no facing check), the
`youngster` cast-face exception and note are added (§3.11,
§7.1), the `hold` persistence, posed-anchor, all-kinds and
no-distance-check laws are stated (§3.14), the scalar-only
expression qualities are flagged (§3.11), block scalar order
is stated as free (§6.3), the interiors paragraph gains the
window, door-entrance, evening-room, sitting and indoor-scale
guidance (§6.3), the re-seat remedy and cast-omission warning
are stated (§6.4), the cast-facing / walk-keys clarification
is added (§5.2), the `in`-after-a-walk workaround is stated
(§3.2), and §7.2 gains a worked dance snippet and §3.10 a
framing-recipes note. Every script that compiled before
compiles identically now.

**Version note (Batch 30):** **additive** — three
smoothness upgrades. Faces can blend: the named `face`
form gains a `blend <dur>` suffix (§3.11) — inside the
blend window the face's numeric settings lerp from the
previous face to the new one while the style ids switch
at the window's midpoint; without `blend`, a face change
is the same step as always. Dancing is one verb:
`dance for <dur>` (§3.2) writes the alternating
`dance-a` / `dance-b` pose keys every 1.0s that authors
previously wrote out by hand. And the camera can cut:
`camera cut to <x> <y> zoom <z>` (§3.10) writes a key
whose incoming segment holds the previous framing instead
of gliding — the new framing applies exactly at the key's
time. The worked example is
`examples/v13/the-recital.story`: a dance, a sad face
blending into a happy one, and a camera cut. Every script
that compiled before compiles identically now.

**Version note (Batch 31):** **additive** — three
refinements, each closing a recorded gap. Weather gains
intensity: a scene block's `weather` line takes an
optional third token, `weather rain light` or
`weather snow heavy` (§6.3) — light falls thinner and
slower, heavy thicker and faster; without the token the
scene is exactly the Batch-25 field and compiles to
exactly the Batch-25 bytes. Held props can flip:
`hold <kind> flip` (§3.14) mirrors the prop in its own
local x before the facing mirror, so the watering-can's
spout — which sits at local −x in the registry — can
pour forward for a right-facing holder. And
`story_check` gains the `facing` assert kind (§10), the
last tracked state that had none, plus optional
`intensity` expectations on `weather` checks and
optional `flip` expectations on `hold` checks. The
worked example is `examples/v14/the-garden-shift.story`:
light rain, a flipped can, then a fade cut into heavy
rain. Every script that compiled before compiles
identically now.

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

Hard limits (unchanged in v0.2):

- Scenes: each scene in a story is either one of the two built-in
  example scenes (§6) or a scene you build yourself with a scene
  block (§6.3). A story may have several scenes with cuts between
  them (§6.4); a single scene *block* is always one form or the
  other, never a mix. Custom characters and inline poses are still not
  expressible: a scene block's `cast` lines name presets, exactly
  like the built-in scenes do.
- Props come only from the registry (§6.3), currently eighteen kinds: no custom prop
  shapes. A member can hold one registry prop in the right
  hand (`hold <kind>`, §3.14) — but what is drawn is the
  registry prop itself, rigid at the hand: a `kite` in a hand
  is the resting kite drawn at the hand, and a kite flying on
  a string is **not** modelled (no string, no swing, no
  two-hand holds). No verbs beyond §3, §6.3 and §12. Dialogue is the
  `say` verb only (§3.9): timed caption text — no lip sync, no
  volume, no styling. The camera is the `camera` verbs only
  (§3.10): a keyframed centre + zoom, plus `follow`, which
  tracks a cast member — no rotation, no shake. If a story
  needs something beyond that, it
  cannot be expressed — say so instead of improvising syntax.
  Invented syntax is a compile error, not a feature.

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
- A file opens with the `story` header, then **one or more scene
  blocks**, all before any `at` statement. The first block is the
  opening scene. A block is either a built-in scene line:

```
story <name> duration <seconds>
scene <scene-id>
```

  — or a **scene block** that builds a custom scene (§6.3):

```
story <name> duration <seconds>
scene new <scene-name>
ground <groundLineY>
... prop / cast lines ...
```

  Further blocks follow the same two forms, each with its own
  name (§6.4); the story enters them with `cut` statements
  (§3.13). All scene blocks — every block's lines — come before
  the first `at` statement; a `ground`/`prop`/`cast` line after
  an `at` statement is an error.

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

Exactly one `story`, and it must be the first statement in the
file. Then one or more scene blocks (§6, §6.3): the first block
is the opening scene; further blocks are named scenes the story
can `cut to` (§3.13, §6.4). A single-scene story — one block and
no cuts — is the common case and compiles exactly as before.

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
must be one of the seventeen library poses (§7.2). Write the suffixes in
the order shown — `smooth`, then `facing`. The optional `facing`
suffix sets facing on the same key:

```
at 6: kid pose rest facing left
```

#### Arriving over a duration: `pose <pose-id> in <dur>` (v0.2)

```
at <t>: <member> pose <pose-id> in <dur> [smooth] [facing left|right]
```

Example:

```
at 3: adult pose wave-right in 1.5 smooth
```

This reads the way you think about it: the member **arrives** at the
pose at time `t`, and the transition **starts** at `t − dur`. The
compiler writes two keys:

- a key at `t − dur` carrying the member's pose *before* this
  statement (its tracked pose, or its scene pose if it has none yet),
  with `ease: 'smooth'` if you wrote `smooth`;
- the pose key at `t` itself, with no ease.

So `in` is how you ask for a smooth **arrival**: the ease lands on
the segment the transition actually travels, without you having to
plant it on an earlier key by hand (§4 teaches both patterns).

Rules and failure cases:

- If a key already exists at `t − dur`, the new start key **merges**
  with it — but it must not carry a different pose; a different pose
  there is a conflict error. The existing key's ease is set (or
  overwritten) by this statement: an `in` statement owns the eased
  segment it creates.
- `t − dur < 0` is an error.
- If `t − dur` lands exactly on a key the compiler **generated** for
  a `move` or `walk`, that is an error naming the collision — v0.2
  does not rewrite generated keys. Move the statement or the
  transition so the start time is your own key. After a walk,
  the workaround is: either arrive with an `in` short enough
  that its start lands after the walk's final key, or use a
  plain `pose` statement for the first gesture.
- Without `in`, `pose` behaves exactly as in v0.1.

#### Dancing: `dance for <dur>` (Batch 30)

```
at <t>: <member> dance for <dur>
```

Example:

```
at 2: kid dance for 5
```

Sugar for the dance pair (§7.2), in the same family as
`jump` (§3.12): it writes ordinary pose keys — `dance-a` at
`t`, then alternating `dance-b` / `dance-a` every 1.0s, for
every key time strictly before `t + dur`. `dance for 5` at
t = 2 writes keys at 2, 3, 4, 5 and 6 (dance-a, dance-b,
dance-a, dance-b, dance-a); `dance for 3.5` at t = 2 writes
keys at 2, 3, 4 and 5. `dur` must be > 0; a non-positive
value is an error.

The keys are plain pose keys, not marked generated: they
merge and conflict under the same-time law (§5.1) exactly
as if you had written the `pose` statements by hand, the
pose lerps between them as usual, and the member's tracked
pose after the statement is the last key written. There is
no separate "stop dancing" — write a `pose` statement for
whatever comes next. (Before Batch 30, authors wrote this
alternation out key by key; §7.2's worked dance snippet is
exactly what this verb generates.)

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
at <t>: <member> walk to <x> over <dur> cycles <n> [facing left|right]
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

**Facing (v0.2):** a walk now turns the member to face its direction
of travel automatically — walking to a larger x faces `right`, to a
smaller x faces `left`, and walking to the same x leaves facing
unchanged. The generated keys carry that facing, and it becomes the
member's tracked facing for later statements. This removes the v0.1
moonwalk trap (walking one way while facing the other because the
scene or an earlier statement set the facing). To walk while facing
the *other* way on purpose — backing away, sidling off — add the
explicit suffix, which overrides the automatic facing:

```
at 2: adult walk to 200 over 3 cycles 2 facing right
```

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

### 3.8 `hold` — keep a member's state unchanged for a while (v0.2)

```
at <t>: <member> hold <dur>
```

Example:

```
at 2: adult hold 3
```

Guarantees the member's state at `t` stays unchanged until
`t + dur`. The compiler writes one key at `t + dur` carrying the
member's currently tracked pose (the pose id, when the tracked pose
is a plain library id; an inline tracked pose is written as-is).
That is all it writes: x and facing are *not* repeated on the key —
they carry forward naturally (§5.1), so the hold key can never fight
an x or facing another statement set at the same time.

Rules and failure cases:

- There must be a tracked state to hold: a member with no earlier
  statement (and so no state established in the track) makes `hold`
  an error — there is nothing to hold. (The member's scene state is
  what it holds by default anyway; see §5.1.)
- `t + dur` must not exceed the story `duration`.
- If a key already exists at `t + dur`, it must agree on pose: a
  different pose there is a conflict error. If it carries no pose,
  the hold adds its pose to it.
- `hold` is sugar for the two-identical-keys pattern in §5.1 — both
  compile to the same track. Prefer `hold` when the point is "stay
  as you are"; prefer writing the pose twice when the held pose is
  itself the point of the beat.

### 3.9 `say` — give a member a spoken line (Batch 13)

```
at <t>: <member> say "<text>" for <dur>
```

Example:

```
at 1.5: adult say "Hello!" for 2.5
```

The member "speaks" the text from `t` for `dur` seconds. Speech is
**not a keyframe**: `say` creates no key, changes no pose, x, facing
or scale, and does not touch the member's track or tracked state —
a member can speak while walking, waving, or holding still, and the
motion compiles exactly as if the `say` line were absent. What the
compiler produces is a separate list on the story, `dialogue`, of
`{memberId, text, start, duration}` entries.

The text:

- Is a double-quoted string on the same line. No newlines inside.
- The only escapes are `\"` (a literal quote) and `\\` (a literal
  backslash). An apostrophe needs no escape: `say "Let's play!"`.
- Must be non-empty after trimming — `say ""` and `say " "` are
  errors. An unterminated quote is a parse error on that line.

Timing rules:

- The line is **active** on the half-open interval
  `[t, t + dur)`: it appears exactly at `t` and is gone at `t + dur`.
  A following line for the same member may start at exactly
  `t + dur` — touching is not overlapping.
- `t + dur` must not exceed the story `duration` (ending exactly at
  `duration` is fine). There is no clamping — past the end is an
  error.
- **Same member: lines may never overlap.** A second `say` whose
  interval intersects an existing line *of the same member* is a
  compile error naming both lines. Plan a member's speech as a
  sequence, not a stack.
- **Different members may overlap freely.** Both lines are active at
  once (see the caption rule below for what the audience reads).
- A line may span a cut — dialogue is global (§6.4).

You may write `say` statements in any file order; the compiled
`dialogue` list is always sorted by `(start, memberId)`. Write them
in story order anyway — the next reader is you.

**Captions — what the audience sees (player law).** Every player
draws the active speech as a caption bar at the bottom of the stage:
a rounded, semi-transparent black bar with white text, prefixed by
the speaker's id (`adult: ` in a muted colour). When two members'
lines are active at once, the bar shows the line with the **latest
start** (ties: the later line in the sorted list). When no line is
active, there is no bar. So overlapping another member's line does
not hide yours from the *model* — both stay active — but the newer
line takes the caption. If two characters must be read one after the
other, stagger their starts; if one must not be interrupted, do not
start the other member's line until the first has ended.

### 3.10 `camera` — frame and move the view (Batch 14)

```
at <t>: camera set <x> <y> zoom <z>
at <t>: camera move to <x> <y> zoom <z> over <dur> [smooth]
at <t>: camera reset
at <t>: camera follow <member> [zoom <z>] [smooth]
at <t>: camera cut to <x> <y> zoom <z>
```

Example:

```
at 0: camera set 340 1100 zoom 1.6
at 2: camera move to 700 1100 zoom 1.6 over 3 smooth
at 6: camera reset
```

Note there is no member id: `camera` is the one statement family
that is not about a cast member. Every story has one camera. Its
state is a **centre** — the stage point `(x, y)` that sits in the
middle of the screen — and a **zoom**. The visible frame is
`(1080 / zoom) × (1920 / zoom)` stage units centred on that point:
zoom 1 shows the whole stage, zoom 2 shows a 540×960 close-up,
zoom 0.5 shows an area twice the stage's size. With no camera
statements at all, the camera is static at `{540, 960, zoom 1}` —
the full stage, exactly as in every earlier batch.

The camera has its own keyframe track, and it samples like a
member track (§5.1): keys are sorted by `t`; before the first key
the first key's state already holds (a lone `set` at t = 2 frames
the *whole* story that way, not just the part after t = 2); after
the last key the state holds; between two keys, centre and zoom
**lerp**, shaped by the ease of the key that *starts* the segment
(§4). So two `set`s are not a cut — they are the endpoints of a
linear pan across the gap between them. Use `move` when the
travel time and its shaping are the point; use `cut to`
(below) when you want an actual jump-cut.

The five forms:

- **`set`** writes one key at `t` carrying centre `(x, y)` and
  `zoom`. It carries no ease, so a segment starting at a `set`
  key travels linearly.
- **`move`** writes a key at `t` carrying the camera's
  **current** state — tracked in file order exactly like a
  member's tracked x (§5.2), starting from the static
  `{540, 960, 1}` if no camera statement came before — with
  `ease: 'smooth'` if you wrote `smooth`, plus the target key at
  `t + dur`. The travel happens over `[t, t + dur]`; an end past
  the story `duration` is an error, as with a member `move`.
- **`reset`** is exactly `set 540 960 zoom 1` — back to the full
  stage.
- **`follow`** (Batch 24) writes one key at `t` that *tracks a
  member* instead of naming a centre: from that key on, the
  camera centre follows the member (the target law below)
  until the next camera statement. `zoom <z>` sets the zoom
  the follow carries; omit it and the key carries the camera's
  tracked zoom at that point in the file (tracked in file
  order exactly like `move`'s current state). `smooth` works
  as on any starting key: it shapes the segment that *starts*
  at this key. That means `smooth` on a `follow` key shapes
  the segment STARTING at that key — the glide OFF the member,
  or whatever follows it — NOT the approach onto the member.
  To ease the glide ONTO the member, put `smooth` on the
  camera key before the follow, or reach the member with a
  `move … smooth` first. (This is the §4 destination-key
  trap applied to the camera.) Naming a member who is not in
  the cast is an unknown-member error, like any member statement. (A member
  named `camera` can never be followed — the id is reserved,
  §6.3.)
- **`cut to`** (Batch 30) writes one key at `t` carrying
  centre `(x, y)`, `zoom` and the `cut` flag — the camera
  counterpart of the scene `cut` (§3.13). **The hold law:**
  a segment whose *end* key carries `cut` does not glide at
  all — it holds the *starting* key's resolved centre and
  zoom for the whole segment, and the cut key's framing
  applies exactly at `t`. The flag lives on the key the cut
  lands on, so the destination decides: a plain `set` in
  the same place would glide in across the segment. If the
  starting key is a `follow`, the hold keeps tracking the
  member for the whole segment (the start key's centre is
  still its function of `t`) — the camera follows right up
  to the cut instant, then jumps. `cut` takes explicit
  numbers only: there is no `camera cut to <member>` form —
  to land on a member, `follow` it or compute the framing
  yourself. Segments *starting* at a cut key are untouched:
  they glide onward as usual. One seeding rule (Batch 30
  coordinator ruling): if a `cut` is your script's FIRST
  camera statement and its `t` is after 0, the compiler
  first writes the static full-stage key
  `{540, 960, zoom 1}` at `t = 0` — a cut never reaches
  backwards, so the view before a leading cut is the plain
  full stage, and the cut jumps at its `t` exactly as the
  hold law describes. (A cut at `t = 0`, or after any
  earlier camera statement, writes no seed.)

**What `follow` aims at — the target law.** While a follow key
is the camera's active key, the centre is not a fixed point
but a function of time:

```
target(t) = (memberX(t), groundY − 400)
```

where `memberX(t)` is the member's sampled x at `t` (§5) and
`groundY` is the ground line of the scene active at `t` — so
a follow that runs across a cut (§6.4) re-aims at the new
scene's ground line by itself. The `− 400` puts the member
below centre: the member stands on the ground line and the
centre sits 400 units above it, so the member appears in the
lower half of the frame with headroom above. The sample-time
clamp below still applies last, exactly as for static keys.
In the compiled story a follow key still carries `x`/`y`
fields — the member's tracked x and the ground-based target y
*at the key's own time* — but sampling ignores them while the
key's `follow` is in effect; they are bookkeeping, not a
second target.

**Follow across a cut.** A follow keeps tracking its member's
global-track x across a cut, re-aiming at the ACTIVE scene's
ground line, even into a scene that does not cast the member
(the member simply is not drawn there); a member in NO scene
at all falls back to the follow key's nominal centre. To end
a follow at a cut, write a camera statement at the cut time
(`move`/`reset`/`set`). Gliding off with a `move` that ends
exactly at the cut instant is a legal, intended pattern.

**Gliding on and off.** Segments between keys glide between
*functions*, not fixed points: the centre at time `t` in a
segment is the lerp — shaped by the starting key's ease — of
the two endpoint keys' centres, **each evaluated at `t`**. A
static key's centre is constant; a follow key's centre is the
moving target above. So a `follow` after a static key glides
the camera onto the member (the target keeps moving while the
glide runs), a `set`/`move`/`reset` after a follow glides off
the member to the new fixed framing, and a follow key with no
later camera key simply follows to the end of the story.
**Follow ends at the next camera statement** — any
`set`/`move`/`reset` writes a static key, and from that key
the camera is static-tracked again. Static→static segments
behave exactly as they always have: `follow` changes nothing
for scripts that do not use it.

**Worked framing note.** In `first-meeting` (ground line
1500) the follow target is `(kidX(t), 1100)`. With
`at 1: camera follow kid zoom 1.6` and the kid walking
300 → 820 over [1, 5] (the `the-follow` example,
`examples/v08/the-follow.story`): at t = 2 the kid is at
x 430 and the centre is exactly (430, 1100) — the 675×1200
frame at zoom 1.6 centred on the kid, who tracks dead centre
for most of the walk. Near the stage edges the clamp wins
over the target: at zoom 1.6 the centre's x cannot leave
[337.5, 742.5], so for the first steps (kid x < 337.5) and
the last stretch (kid x > 742.5, from about t = 4.4) the
camera holds at the clamp and the kid drifts off-centre
rather than the frame leaving the stage. Practical rule:
choose the zoom for the walk you are following — the wider
the zoom, the longer the member stays dead centre — and end
the follow with a `move … smooth` when you want a gentle
hand-off to a static framing (in `the-follow`, a
`camera move to 540 1000 zoom 1 over 2 smooth` at t = 6
glides off the kid and settles back to the full-stage view).

**Framing recipes.** For a static `set`/`move` framing of a
standing member, centre y ≈ the scene's ground line − 400
(the follow law's offset) is the proven starting point;
check the clamp box below for your zoom.

Keys at the same `t` merge and conflict under the same law as
member keys (§5.1): two camera statements at the same `t` setting
the same field to different values (two `set`s at t = 2 with
different x) are a conflict error. Camera statements touch
nothing else: no member state, no dialogue — and no member
statement ever touches the camera.

Zoom must lie in **[0.5, 4]**; outside that range is a
validation error. Centre coordinates may be any numbers — but
read the clamp rule before aiming at an edge.

**The edge clamp — what you ask vs what you get.** Keys store
exactly what you wrote, but at sampling time the centre is
clamped so the frame does not hang off the stage (on any axis
where the frame fits inside the stage). At zoom `z`, the centre
you actually get is:

- `x` clamped into `[540 / z, 1080 − 540 / z]`
- `y` clamped into `[960 / z, 1920 − 960 / z]`

At zoom 2 (frame 540×960) that means x ∈ [270, 810] and
y ∈ [480, 1440]: `camera set 100 100 zoom 2` compiles fine but
**shows** centre (270, 480) — the closest legal framing to the
corner you asked for. At zoom 1 the ranges collapse to the
single point (540, 960): any centre you write at zoom 1 shows
the full stage. Below zoom 1 the frame is larger than the
stage, so the centre is forced to the stage centre (540, 960)
and the view includes space beyond the stage edges. Practical
rule: choose the centre *for the zoom you are at*. To frame a
member standing at `(mx, my)` with zoom `z`, ask for the
clamped point, not the member's exact position, when the member
stands near an edge. Example: framing the `first-meeting` adult
(ground point x 340) at zoom 1.6 — frame 675×1200, x ∈
[337.5, 742.5], y ∈ [600, 1320] — centre (340, 1100) is just
inside the legal range, so you get exactly what you asked.

**Captions ignore the camera.** The camera transforms only the
world — background and cast. The caption bar (§3.9) and all
player UI are screen-space: a line's text, position and timing
on screen are the same at every zoom. Sampling is likewise
unaffected: members' positions, ground contact (§5.4) and
dialogue activity are all computed in stage space. The camera
is only the window the finished frame is viewed through — it
never changes what the story *is*, only what of it is on
screen.

### 3.11 `face` — set a member's expression (Batch 18)

```
at <t>: <member> face <expression-id>
at <t>: <member> face <expression-id> blend <dur>
at <t>: <member> face eyes <style> mouth <style> brows <style>
```

Example:

```
at 2: kid face surprised
at 4: kid face happy
```

Do not confuse this with §3.5's `face left|right`, which turns the
member's whole body. This `face` changes the member's **facial
expression** — the eyes, mouth and brows it wears from time `t`
on. (The argument decides which verb you wrote: `left`/`right`
turns; an expression id or an aspect list emotes.)

**Expressions are steps by default.** A face changes *exactly*
at its key time and then holds, unchanged, until the member's
next face key — the same step law as facing (§3.5), and the
opposite of poses, which lerp between keys. There is no
`smooth` and no `in <dur>` form — by default a change of
expression is a cut. The one exception is the `blend <dur>`
suffix on the named form (Batch 30, the blend law below),
which spreads that one change over `<dur>` seconds. Before
a member's first face key it wears the face its scene character was cast with (in the
built-in scenes, the registry default face: dot eyes, smile
mouth, neutral brows — except `youngster`, whose cast face
is its own happy-arc / smile / raised; see §7.1). A face key
touches nothing else — pose,
x, facing and scale are all untouched — and a member can change
expression mid-walk or mid-wave.

**The named form** picks a complete expression from the library
table. It sets all three aspects at once; it does not merge
with or build on the member's current face:

| Expression | Eyes | Mouth | Brows | Reads as |
|---|---|---|---|---|
| `neutral` | dot | smile | neutral | the default face — calm, at rest |
| `happy` | happy-arc | grin | raised | pleased, smiling broadly |
| `joyful` | happy-arc | grin, wide open | raised | delighted — `happy` with the grin fully open |
| `sad` | dot | sad | worried | unhappy, downcast |
| `surprised` | surprised-o | open-o | raised | startled |
| `angry` | dot | flat | angry | annoyed, cross |
| `worried` | dot | flat | worried | anxious |
| `sleepy` | closed | flat | neutral | drowsy |
| `bored` | tired-half | flat | neutral, lowered (browRaise −0.2) | uninterested, waiting for something better (Batch 23) |
| `thinking` | dot, gaze shifted | flat | neutral | pondering, looking aside |

Each expression also pins the scalar settings its styles use —
eye openness and gaze, mouth openness, brow raise — so
`sleepy`'s closed eyes and `thinking`'s sideways gaze come from
the expression, not from you. Face *placement* (eye spacing,
mouth width, feature heights) belongs to the character's head,
never to an expression: the same expression sits correctly on
every head shape.

**Naming trap — `think` is a pose, `thinking` is an
expression.** The pose library (§7.2) has a `think` pose (a
body posture: head tilted, one hand raised). The expression
registry has `thinking` (a face: dot eyes with the gaze shifted
sideways, flat mouth). They are different verbs and different
ids: `at 3: kid pose think` moves the body and leaves the face
alone; `at 3: kid face thinking` changes only the face;
`face think` is an unknown-expression error. For a character
visibly pondering, you usually want both statements at the
same `t` — they merge freely (different fields, §5.1).

**The granular form** overrides individual aspects:

```
at 3: kid face eyes tired-half brows worried
```

Write any non-empty subset of the three aspects, **in the fixed
order** `eyes`, `mouth`, `brows`. Unlike the named form, the
granular form **merges onto the member's tracked face** — the
face established by its earlier face statements, starting from
its scene face. Aspects you do not name keep their tracked
styles, so the granular form is how you adjust an expression
already in play: `face mouth smile` after `face sad` leaves the
worried brows over a smiling mouth — a brave face. The granular
form sets styles only; the scalar settings stay whatever the
tracked face carries. Some expression qualities are
scalar-only and reachable ONLY via the named form —
`bored`'s browRaise −0.2 and `joyful`'s fully-open grin
(mouth openness 1) cannot be produced by the granular form,
which sets styles only and leaves the tracked face's scalars
in place.

**Blending: `face <expression-id> blend <dur>` (Batch 30).**

```
at 4: adult face happy blend 2
```

Written on the named form, `blend <dur>` (`dur` must be
> 0) turns that one step into a transition. The key stores
the plain target face plus the blend duration; sampling
does the rest. Inside the window `[t, t + dur)` the
sampled face is a blend from the face in effect just
before this key — the previous face key's face, or the
member's scene face when this is its first face key — to
the key's face:

- every **numeric** setting the face carries (eye
  openness, mouth openness, brow raise, gaze) lerps
  linearly, with `u = (time − t) / dur`;
- the **style ids** — which eye, mouth and brow style is
  drawn — stay the source face's while `u < 0.5` and
  switch to the target's at `u = 0.5`. At the window's
  midpoint the face already wears the new styles, with
  the intensities exactly halfway between the two faces.

At `t + dur` the face is exactly the key's face and the
ordinary step law resumes. A later face key inside a
blend window takes over as usual: the latest face key at
or before the sample time governs, and its own window is
measured from its own `t`. Blending is a sampling law
only — the compiled keys carry the plain face and the
blend seconds, nothing else changes, and a script with
no `blend` compiles and samples exactly as before.

Valid styles — eyes: `dot`, `round-open`, `happy-arc`,
`tired-half`, `surprised-o`, `closed`; mouth: `smile`, `flat`,
`open-o`, `grin`, `sad`, `smirk`; brows: `none`, `neutral`,
`raised`, `worried`, `angry`. (`brows none` removes the brows.)

**Merging and conflicts at the same t.** Face statements follow
the same-time law (§5.1), with the face law's own strictness:
two granular statements for one member at the same `t` merge
when they touch **different** aspects; setting the **same
aspect twice** at the same `t` is a conflict error. A named
expression touches all three aspects, so it cannot merge with
another face statement at the same `t` — pair it with a `pose`,
`say` or other non-face statement at that time instead (different
fields merge freely, as §5.1 describes).

**Errors.** An unknown expression id is an error listing the
known ids; an unknown style is an error listing the valid styles
for that aspect; a bare `face` with nothing after it — no
expression, no aspect — is an error. Scripts without face
statements compile exactly as before: compiled keyframes gain a
`face` field only where a face statement wrote one.

**Worked beat** — the Batch 18 example,
`examples/v04/the-news.story`, on `first-meeting`: the kid
stands at rest wearing the default face; at t = 2 the adult
says "We won a prize!" and the kid's face cuts to surprised; at
t = 4 the kid is happy and waving; at t = 4.5 the adult turns
happy too:

```
at 2: kid face surprised
at 4: kid face happy
at 4: kid pose wave-right
at 4.5: adult face happy
```

### 3.12 `jump` — leave the ground (Batch 19)

```
at <t>: <member> jump for <dur> [height <n>]
```

Example:

```
at 2: kid jump for 1 height 90
```

Every other verb keeps a member on the ground line (§5.4). `jump`
is the one exception: it lifts the member into the air and lands
it again. `jump` is sugar — it writes three ordinary keys on the
member's track, each carrying only a **vertical offset** (`yOff`,
in stage pixels; negative is up, because stage y grows downward):

- a **launch** key at `t` carrying `yOff 0` and `ease: 'smooth'`;
- a **peak** key at `t + dur/2` carrying `yOff −height` and
  `ease: 'smooth'`;
- a **landing** key at `t + dur` carrying `yOff 0` and no ease.

`height` defaults to 90. Both `dur` and `height` must be > 0; a
non-positive value is an error naming the value you wrote.

**How `yOff` samples.** Between keys, `yOff` interpolates exactly
like `x`: a plain lerp shaped by the ease of the key that *starts*
the segment (§4). A key that carries no `yOff` contributes 0, so
outside a jump every member's `yOff` is 0. Placement then puts the
member's ground point at `(x, groundLineY + yOff)` instead of on
the ground line — at the peak of the example above, the kid's
ground point rides 90 pixels *above* the line. The two `smooth`
eases (launch and peak) make the arc rise and fall symmetrically:
fast in the middle of each half, soft at the top and at touchdown.
Facing, scale and pose are untouched by `yOff`.

**The keys are ordinary keys.** They merge and conflict under the
same-time law (§5.1) on the `yOff` field: a `pose` or `place`
statement at the launch, peak or landing time merges freely
(different field), while another statement setting `yOff` to a
different value at one of those times conflicts. In particular,
pairing the airborne pose with the jump is two statements at the
same `t`:

```
at 2: kid pose jump
at 2: kid jump for 1
```

`pose jump` (§7.2) is just a pose — tucked legs, arms thrown up —
and carries **no** `yOff`: written alone, the member strikes the
leap pose standing on the ground. The `jump` verb alone, with no
pose statement, jumps in whatever pose the member already wears.

> **Airborne warning — ground contact is the author's business.**
> The ground law (§5.4) holds only while `yOff` is 0. While a
> member's `yOff` is non-zero it is off the ground by exactly
> `−yOff` pixels, and nothing lands it for you except the keys on
> its own track. The sugar's landing key restores `yOff 0` at
> `t + dur` — but if you overwrite or outlast it (a later key that
> carries a non-zero `yOff`, a story that ends mid-jump), the
> member stays airborne, and that is your doing, not a bug. Do
> not use `jump` to fake standing on furniture or a raised
> platform: it always comes back down at `t + dur` unless you
> write more `yOff` keys by hand — and there is no hand-written
> `yOff` syntax; `jump` is the only way to author one.

The Batch 19 example, `examples/v05/the-jump.story`, on
`first-meeting` (duration 6): the adult points, the kid leaps:

```
at 1: adult pose point-right
at 2: kid pose jump
at 2: kid jump for 1
at 3.5: kid pose rest
at 4: adult pose rest
```

At t = 2.5 the kid is exactly at the peak (`yOff −90`, jump
pose); by t = 3 it has landed, still in the jump pose until the
`pose rest` at 3.5.

### 3.13 `cut` — switch to another scene (Batch 20)

```
at <t>: cut to <scene-name> [fade <dur>]
```

Example:

```
at 6: cut to park
at 6: cut to home fade 1.2
```

Note there is no member id: like `camera` (§3.10), `cut` is a
story-level statement. It switches the story's **active scene**
to the named scene block (§6.4) at time `t`. Without the
`fade` suffix the switch is a hard cut — instant, at exactly
`t`, with no transition or travel: before `t` the previous
scene is on stage, from `t` the new one is. Everything about
*which* scene is active, and what state the cast carries
across the switch, is §6.4; this section is the statement's
own rules:

- **The `fade` suffix (Batch 25) makes it a fade-through-
  black.** `at 6: cut to home fade 1.2` fades the picture to
  black over the first half of the duration, switches the
  scene at exactly `t = 6` under full black, and fades back
  in over the second half — the overlay is a triangle peaking
  at the cut instant, black for one instant only, clear again
  0.6s either side. The scene still switches at exactly `t`
  (never at the fade's end), member state carries exactly as
  for a hard cut, and the fade draws over the world and the
  weather but under the caption bar, so a line spoken across
  the cut stays readable. `dur` must satisfy **0 < dur ≤ 4**;
  an out-of-range value is an error naming the value written
  — it is never clamped, and `fade 0` is an error, not a hard
  cut (omit the suffix for a hard cut). With several faded
  cuts, overlapping fades take the strongest overlay, never a
  sum — the picture can never go "blacker than black".

- **`t` must be > 0.** A cut at `t = 0` is an error: the first
  scene block already opens the story, so there is nothing to
  cut *from*.
- **The name must be one of the story's scene blocks** — a built
  scene's name is its `scene new <name>`; a built-in block's name
  is its scene id. Cutting to an undefined name is an error
  listing the scenes the story defines.
- **Two cuts at the same `t` are a conflict error** — at most one
  scene can become active at an instant.
- **Cutting to the currently active scene is legal.** It is a
  re-cut: the scene is re-entered at `t`. Members still resolve
  from their global tracks (§6.4), so a re-cut changes nothing
  unless a member's presence differs — it is occasionally useful
  as a deliberate "meanwhile, back at…" beat, but it is never
  needed to "refresh" a scene.

A `cut` writes no member key and touches no track, dialogue or
camera state. In the compiled story, a multi-scene story carries
its opening scene in the usual `scene` field plus a `scenes`
list of `{t, scene}` cuts in time order (the first entry is
`t = 0`, the opening scene); a story with no cuts has no
`scenes` list at all and compiles exactly as before Batch 20.

### 3.14 `hold` — hold a prop in the right hand (Batch 26)

```
at <t>: <member> hold <prop-kind>
at <t>: <member> hold <prop-kind> flip
at <t>: <member> hold none
```

Example (the whole of `examples/v10/the-gift.story`'s prop
action):

```
at 0: adult hold book
at 5: adult hold none
at 5: kid hold book
```

`hold <kind>` puts one of the eighteen registry props (§6.3)
in the member's **right hand**; `hold none` empties the hand.
The rules:

- **Not the §3.8 `hold`.** The verb name is shared with the
  v0.2 duration hold, and the argument tells them apart:
  `hold <dur>` takes a NUMBER (`at 2: kid hold 3` — keep the
  state for 3 seconds), `hold <kind>` / `hold none` take a
  WORD. A number is never read as a kind and a word is never
  read as a duration.
- **Hold is a step track**, like facing (§3.5) and expression
  (§3.11): the value written at `t` is in effect from exactly
  `t` until the member's next `hold` statement. It never
  lerps or eases. Before a member's first `hold` statement
  the hand is empty. In the compiled story the statement
  writes a `hold` field on the key at `t`: the kind id, or
  `null` for `hold none` — a present `null` and an absent
  field are different bytes (explicitly emptied vs never
  mentioned), though both sample as an empty hand until a
  kind is written.
- **The kind must be a registry kind.** Anything else is an
  unknown-prop-kind error and the story is withheld. There
  is no custom held shape, no left-hand form, and no way to
  hold two props at once — a second `hold <kind>` replaces
  the first.
- **Same-`t` law.** A `hold` field merges onto the key at
  its `t` like any other field (§5.1): it may share the key
  with a pose, face or x written at the same `t` by another
  statement. Two DIFFERENT hold values for the same member
  at the same `t` are a conflict error; the same value twice
  is fine.
- **Giving is two statements.** There is no transfer verb.
  To hand a prop over, write the giver's `hold none` and the
  receiver's `hold <kind>` at the **same `t`** (as in the
  example above): the steps switch at the same instant, so
  there is no moment when both hold it or neither does. The
  two statements are on different members, so they never
  conflict. A `t` gap between them is also legal — the prop
  is simply nowhere (put down, in a pocket, off-stage)
  during the gap; write the gap only if you mean it.
- **Flipping a held prop (Batch 31).** `hold <kind> flip`
  draws the prop mirrored in its **own local x** — applied
  BEFORE the facing mirror, so the two compose (flip +
  facing left returns the prop to its unflipped
  orientation; its position still follows the facing law).
  This exists for asymmetric kinds: the watering-can's
  spout and rose sit at local −x, so an unflipped can in a
  right-facing hand pours BACKWARD (that is the can in
  `the-visit`); `hold watering-can flip` turns the spout
  to +x and it pours forward. The statement writes a
  companion field on the same key: plain `hold <kind>`
  writes `holdFlip: false` alongside the kind,
  `hold <kind> flip` writes `holdFlip: true`, and
  `hold none` clears both (the hand is empty and the flip
  is false). Flip is a step like hold itself — it changes
  only at a `hold` statement, and it is part of the hold
  VALUE for the same-`t` law: `hold book` and
  `hold book flip` at one `t` for one member are two
  different values and conflict, exactly like two
  different kinds. A `flip` on `hold none` is meaningless
  (an empty hand has nothing to flip) and is an error.
  Symmetric kinds (book, ball) look the same flipped —
  flip matters only where the registry shape is
  asymmetric.
- **How it is drawn.** The held prop is the registry prop's
  own shapes, drawn as part of the member, immediately after
  the member's hand entries: its local bottom-centre sits at
  the member's right-hand anchor, scaled by **0.55 × the
  member's scale**, mirrored with the member's facing. It is
  rigid at the hand — no swing, no string, no rotation — so
  a held `kite` reads as the resting kite carried in the
  hand, not a kite in flight. A held prop is not a placed
  prop: it needs no `prop` line, exists in every scene the
  member is in, and hold state is a global track, so it
  carries across cuts (§6.4) like face and facing.
- **Persistence.** Nothing but a later `hold` statement
  changes the hand: walking, moving, posing, jumping,
  scaling and cuts all leave the held prop in it. A hold
  statement may also be written for a member before the
  first scene that casts them — tracks are global (§6.4).
- **It rides the pose.** The prop is drawn at the member's
  POSED right-hand anchor, so it rides every pose: a held
  book goes overhead in `wave-right`, into the air in a
  jump, and tips with a `kneel`.
- **Every kind is holdable.** Every one of the eighteen
  kinds is holdable, even the large ones (`house`, `door`,
  `tree`) — the drawing is the registry shape at hand scale,
  plausible or not; plausibility is the author's call.
- **No distance check for a give.** The library does NOT
  check distance for a give — stage the two members near
  each other yourself (§7.3's half-widths help).
- **Asserting it.** `story_check` has a `hold` check kind
  (§10): `{"t", "member", "field": "hold", "kind": "<kind>"}`
  asserts the resolved hold at `t`, and `"kind": "none"`
  asserts the hand is empty. A hold check may also name
  `"flip": true` or `"flip": false` (Batch 31) to assert
  the flip state; without it the check does not care
  about flip.

## 4. The ease rule (`smooth`) — two patterns

There are two ways to shape a transition, and they suit different
moments. Both rest on one fact about sampling: the segment between
two keys is shaped by the `ease` field of the key that **starts**
the segment. `linear` (the default) interpolates at constant rate.
`smooth` applies the smoothstep curve `u·u·(3 − 2u)` — slow at both
ends, fast in the middle.

### Pattern A — ease-on-start (the raw key rule, v0.1)

In plain words: **`smooth` describes the motion that begins at the
key it ends up on.**

Where the compiler puts the ease, per verb:

| Statement | Where `ease: 'smooth'` lands | What it shapes |
|---|---|---|
| `pose ... smooth` at `t` | on the key created at `t` | the segment from `t` to the member's next key |
| `move ... smooth` at `t` | on the move's start key (at `t`) | the move itself, `t` to `t + dur` |
| `walk` | never — walk keys are always `linear` | — |
| `face`, `scale`, `place`, `hold` | these verbs take no `smooth` | — |

There is no `linear` suffix: omitting `smooth` means linear, and
writing `linear` is an unknown-token error. A `smooth` on a member's
last key shapes nothing (there is no segment after it) and is not an
error.

Consequence you must internalise for raw keys: to make a pose change
arrive smoothly this way, write `smooth` on the statement that
creates the **earlier** key — the key the motion starts from — not
on the destination key. Writing `smooth` on the destination key
smooths whatever happens *after* that key instead. §8 shows both
halves of this: the wave's rise is smoothed by `smooth` on the
`t = 0` key, and the settle back to rest is smoothed by `smooth` on
the `t = 4.5` key.

### Pattern B — `in` for arrivals (v0.2, usually what you want)

When you are thinking "the member should *arrive* at this pose,
smoothly, at time `t`", do not hand-place the ease on an earlier
key. Use the transition form of `pose` (§3.2):

```
at 3: adult pose wave-right in 1.5 smooth
```

You name the arrival time and how long the transition takes; the
compiler plants the pre-transition pose at `t − dur` and puts the
ease on that start key for you. Pattern A is still what is happening
underneath — `in` is sugar over it — but authoring in arrivals
avoids the destination-key trap entirely. Use Pattern A directly
only when the key you are writing genuinely *starts* a motion you
want shaped (a `move`, or the first key of a story-long gesture).

### The walk case

Walk keys are always `linear`, so the first gesture after a walk
cannot inherit a smooth from the walk itself. Two ways to smooth it:

- **With `in` (preferred):** write the gesture as an arrival —
  `at <t>: <member> pose wave-right in 1 smooth`. One caution: if
  `t − dur` lands exactly on a generated walk key, that is a
  collision error (§3.2) — start the transition after the walk's
  final key instead.
- **By hand (v0.1 style):** insert a `pose` key carrying `smooth` at
  the moment the gesture should start easing — e.g. end the walk,
  then write `at <t>: <member> pose rest smooth` and the gesture key
  after it. The inserted key is the ease carrier for the segment
  that follows it; without it, the first post-walk gesture arrives
  linearly.

## 5. Semantics that matter when authoring

### 5.1 Keys, carry-forward, and merging

- Each member gets one keyframe track. A key only carries the fields
  its statement set (pose, x, scale, facing, ease). At sampling time,
  a field missing from a key **carries forward** from the member's
  earlier keys; the first key falls back to the member's scene state
  (its scene pose, x, scale 1, scene facing). Omitting a field never
  resets it.
- Pose and x and scale **lerp** between keys. Facing **steps** (the
  starting key's facing holds for the whole segment). A key's `yOff`
  (written only by `jump`, §3.12) **lerps** like x; a key without
  one contributes 0.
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
- **Generated-key collisions from `in` are stricter.** The merging
  above applies to keys *you* author. A `pose … in <dur>` statement
  also creates a key — at `t − dur` — and if that start time lands
  exactly on a key the compiler generated for a `move` or `walk`,
  the compiler does **not** merge into it: it reports a collision
  error naming the time and the generated key. v0.2 never rewrites
  generated keys. (Merging with an existing *authored* key at
  `t − dur` works as usual, subject to the pose-agreement rule in
  §3.2.)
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
  keys is a true hold. There is no `wait` verb — a pause is a gap
  between keys, shaped by this rule. Since v0.2 the `hold` verb
  (§3.8) writes the second of those keys for you:
  `at t1: <member> hold <t2 − t1>` after the pose key at `t1`.
- If a member has statements but none at `t = 0`, the compiler
  inserts a plain hold key `{t: 0}`; resolution fills it from the
  member's scene state, so the member starts exactly as the scene
  placed it (unless a `place`/walk rule below says otherwise).
- A member with no statements holds its scene state for the whole
  story. That is legal.
- Member tracks are **global across scene cuts** (§6.4): one track
  per member id for the whole story, in absolute time. A cut
  changes which scene is active, never what a member's track
  says — pose, x, face, facing and `yOff` established before a
  cut are still in force after it, in whichever scene is active.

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
- **Facing (v0.2):** a walk's keys carry a facing in exactly two
  situations. **(1) The turn:** if the direction of travel
  *opposes* the member's tracked facing — tracked `left` but the
  destination is to the right, or the reverse — the member is
  turned to face the direction of travel before the keys are
  generated, and **every** generated key carries that new facing
  (which also becomes the tracked facing). This is the moonwalk
  fix: a member cast `facing left` who walks right turns first.
  **(2) An earlier authored facing:** if a `place`, `face` or
  pose-facing statement earlier in the file set the member's
  facing, the keys carry that tracked facing. When neither
  applies — the walk travels the way the member already faces
  and no statement authored a facing — the keys carry **no**
  facing at all, and the member simply keeps facing as it did.
  A zero-distance walk never turns anyone. An explicit `facing`
  suffix on the `walk` statement (§3.4) overrides all of this,
  for backing away or other deliberate mismatches; that suffix
  value is carried on every key and becomes the tracked facing.
  A cast line's `facing` seeds the member's facing (what they
  wear until a statement changes it) but does NOT by itself
  make generated walk keys carry a facing field; walk keys
  carry facing only when a statement authored one earlier
  (`place` / `face` / pose-facing) or when the walk turns the
  member against its tracked facing (the opposition rule
  above). The sampled motion is identical either way.
- **Key count:** `4·cycles + 1` keys (cycles = 2 → 9 keys), at
  quarter-cycle phases 0, 0.25, 0.5, 0.75, 1, … The final key's pose
  equals the first key's (the cycle closes on a neutral stance), so a
  following `pose rest` key starts from a clean position.
- **After the walk:** x stays at the destination (carry-forward). The
  pose lerps from the final walk pose toward the member's next key,
  or holds if there is none.
- **Statements inside a walk's span** still create keys, but the
  walk's own keys come later in the track and reassert the walk
  pose and facing — a mid-walk `pose`, or a mid-walk `face
  left|right` (the *facing* verb), shows only until the next
  walk key. An **expression** (§3.11's `face <expression>`) is a
  different track entirely: walk keys never carry a face, so a
  mid-walk expression change holds until the member's next face
  key, exactly as §3.11 promises. Overlapping a `move`/`walk`
  with another `move`/`walk` for the same member is not an
  error; the keys interleave and tracked x follows file order —
  but the result rarely reads as intended, so don't.
- `cycles` must be a positive integer and `over` must be > 0. There
  is no `smooth` on walk; its keys are `linear` by construction.

### 5.3 `move` vs `walk` vs `place`

| Verb | Travel | Legs | Use it for |
|---|---|---|---|
| `place` | none (instant) | unchanged | starting positions, cuts, pops |
| `move` | glides over `over` seconds | unchanged (pose carries forward) | slides, drifts, magical motion |
| `walk` | walks over `over` seconds | full walk cycle; faces the direction of travel unless a `facing` suffix says otherwise | a character actually walking somewhere |

### 5.4 Ground

You never manage the ground. Every character is ground-snapped onto
the scene's ground line at every instant, whatever its pose, scale, or
footwear. Do not try to raise or lower a member — the DSL has no y verb.
The one exception is `jump` (§3.12): while a jump's `yOff` is non-zero
the member is airborne by design, its ground point riding at
`groundLineY + yOff`, and landing is the jump sugar's — and the
author's — business (see the airborne warning in §3.12).
A member's `x` is its **ground point** — the point between its feet —
so a distance between two members is the distance between their
ground points, and scaling is about that same point.

## 6. The two built-in scenes

`scene <id>` selects one of these. The member ids you use in `at`
statements are the **cast ids** in the right column — not preset ids.
A story with several scenes (§6.4) may use both built-ins, one
block each; a built-in block's scene name, for `cut` purposes, is
its id.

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

### 6.3 Building your own scene — the scene block (v0.3)

When neither built-in scene fits, build the scene in the script.
Replace the `scene <scene-id>` line with a block:

```
story homecoming duration 7
scene new home-yard
ground 1500
prop house as home at 300 1500 scale 2.2
prop tree as tree1 at 820 1500
prop lamp as lamp1 at 620 1500 front
cast regular-adult as adult at 500
cast kid as kid at 700 facing left

at 1: kid walk to 620 over 2 cycles 1
at 3.5: adult say "Welcome home!" for 2
```

One block is **either** `scene <id>` **or** a built scene — never
a mix inside a single block. **All the blocks of one story must
use the same form**: either every block is a `scene <id>`
built-in line, or every block is a built `scene new` block.
Mixing the two forms in one story — a built-in block beside a
built block — is an **error**, not a style choice. (A story that
needs a built-in scene's cast somewhere new must rebuild that
scene with `scene new` lines; a story that needs a custom room
must build every scene.) The stage is always
1080×1920. Block lines must all come before the first `at`
statement.

**The block lines, in the order they are usually written:**

| Line | Meaning | Default / required |
|---|---|---|
| `scene new <name>` | Opens the block and names the scene. | Required to open a block. |
| `ground <y>` | The ground line: every cast member stands exactly on this y. | **REQUIRED** — a block without it is an error. |
| `sky <#hex>` | Sky colour (above the horizon) (ignored in a `wall` block). | `#BFE7FF` |
| `groundcolor <#hex>` | Ground colour (below the horizon). In a `wall` block this becomes the room's FLOOR colour instead. | `#8ED081` (outdoors); `#C89B6D` (in a `wall` block) |
| `wall <#hex>` | Makes the block a ROOM (Batch 27, see below): the background becomes a wall band of this colour above the horizon and a floor band below it, and the scene can have no sun. | None; at most one. Without it the block is an outdoor horizon scene. |
| `horizon <y>` | Where sky meets ground in the backdrop (in a room: where wall meets floor). Independent of `ground` — the horizon is where the colour changes, the ground line is where feet rest. | The ground line. |
| `sun <x> <y> <r> <#hex>` | A sun disc in the sky. | None; at most one. |
| `weather rain\|snow [light\|heavy]` | Weather over the scene (Batch 25, see below; the optional intensity word is Batch 31). | None; at most one. No intensity word = the normal field. |
| `prop <kind> as <id> at <x> <y> [scale <s>] [front]` | Places one prop (see below). | Scale 1; layer back. |
| `cast <preset> as <member> at <x> [pose <id>] [facing left\|right]` | Adds one cast member from a preset (§7.1). | Pose `rest`; facing right. |

Block scalar order is FREE: lines may come in any order
within a block; only the at-most-one and required rules bind.

A custom scene's background is the horizon kind (sky band +
ground band + optional sun) — or, with a `wall` line, the room
kind (wall band + floor band, never a sun; see Interiors
below). There is no flat-background line.

**Weather (Batch 25).** One `weather rain` or `weather snow`
line gives the scene weather. The weather is a **deterministic
field**, not an effect you choreograph: rain is 90 white
streaks slanting down the screen, snow is 70 flakes drifting
down, and the field at any instant is computed from the time
alone — the same in every player and every frame export, with
nothing to seed or tune (there are no wind or gust settings).
An optional **intensity** word (Batch 31) — `weather rain
light`, `weather snow heavy` — changes only how much falls
and how fast: rain is 45 streaks falling slower when `light`,
90 at the normal rate with no word, and 140 falling faster
when `heavy`; snow is 40 / 70 / 110 flakes the same way. The
compiled scene carries the word as a `weatherIntensity`
field; **no word, no field** — a scene whose weather line
has no intensity compiles to exactly the Batch-25 bytes, so
intensity is something you opt into per scene (a story can
open in light rain and cut to the same garden in heavy rain,
as `the-garden-shift` does). An intensity word that is
neither `light` nor `heavy` is an error, like an unknown
kind. It draws **in screen space, over the world** (and
under the caption bar and any fade overlay): it covers the
camera's view, so it does not move or scale with the camera,
and it belongs to the scene — the **active** scene's weather
is what falls, so cutting from a rainy park to a dry room
stops the rain at the cut. Weather exists only in scene
blocks; the two built-in scenes have none. An unknown kind
(`weather hail`) is an error naming the kind, reported at the
block's `scene new` line. To have characters react to weather,
use the ordinary beats: a `worried` face, a `run` pose dash, a
`say` line about the storm — the weather itself never touches
a member.

**Interiors (Batch 27).** One `wall <#hex>` line makes the
block a room. The background is then two bands exactly like
the horizon's — a **wall** band of the authored colour above
the horizon line and a **floor** band below it — with three
differences that matter. First, the floor colour is the
block's `groundcolor`, and its default indoors is `#C89B6D`
(a wooden floor), NOT the outdoor ground default `#8ED081`.
(The wall colour itself has no default to fall back on —
the `wall` line IS the colour.) Second, a `sky` line in a wall block is simply
unused — a room has no sky. Third, **a room never has a
sun**: a block carrying both `wall` and `sun` is an error
(`dsl.sunIndoors`, reported at the block's `scene new`
line) and the story is withheld — if you want sunlight in
a room, hang a `window` prop on the wall. `wall` is a block
scalar like `ground`: at most one per block. Everything
else about the block is unchanged — `ground` is still
required, `horizon` still defaults to the ground line,
weather is background-independent — a `weather` line in a
wall block compiles, and the weather falls indoors exactly
as outdoors (it is a screen-space overlay drawn over any
scene). Dress a room with the indoor kinds below: a `window`
placed RAISED (its `at` y is the bottom of its local box,
so `prop window as window at 280 1200 scale 1.6` hangs the
frame on the wall band, well above the floor), a `door`
standing on the ground line, a `rug` laid at the ground
line — usually `front`, so it draws over the floor in
front of the cast's feet.

More interior laws:

- **Window placement.** The wall band runs from the top of
  the stage to the horizon line; a window hangs wholly on
  the wall when its y + 100·scale does not pass the horizon
  line.
- **Door entrances.** The door does not open and there is
  no enter verb: bring a member in by casting or `place`-ing
  them at the door's x (e.g. at a cut).
- **Evening rooms.** An evening room is the same room with
  darker wall/floor colours and a lamp prop; there is no
  separate dusk vocabulary.
- **Sitting indoors.** A flat `front` rug does not change
  `sit` (the member still sits at the ground line, on the
  rug); the chair caveat below stays as is.
- **Indoor scale arithmetic.** Every prop is a 100-unit
  box times its scale: a door at scale 3 is ~300 units tall
  (kid-height), at scale 4 ~400; judge indoor kinds against
  the §7.3 character heights.

**Props.** A prop is a flat shape from the registry, placed by its
ground contact point: `at <x> <y>` is where the prop's bottom-centre
touches the stage — normally the ground line, so props sit on the
ground. Every kind is drawn in the same 100-unit local box, so
`scale` is what makes a house bigger than a lamp: scale is the
prop's on-stage height in hundreds of units (a house at scale 2.2
stands 220 units tall; scale range 0.25–4). `front` draws the prop
AFTER (in front of) the cast; without it the prop draws behind the
cast. Draw order overall: background → back props in authored
order → cast → front props. Prop ids must be unique among props;
they are a separate namespace from member ids (a prop and a member
may share an id).

| Kind | Shape | Typical use |
|---|---|---|
| `tree` | Trunk with a two-circle leafy canopy | Gardens, streets |
| `house` | Walled body, gable roof, front door | Home exteriors |
| `rock` | One low boulder | Paths, wild ground |
| `bush` | Low three-circle shrub | Gardens, house fronts |
| `table` | Slab top on two legs | Rooms, markets, tea stalls |
| `chair` | Side-view chair with backrest | Rooms, verandas |
| `lamp` | Pole lamp with a glowing head | Streets, evening scenes |
| `box` | Lidded cardboard box | Deliveries, moving day |
| `fence` | Three posts and two rails | Yards, boundaries |
| `kite` | Red diamond with darker tail triangles hanging below it | Parks, celebrations — it rests or is displayed at its anchor; it does not fly (Batch 23) |
| `ball` | Two-tone circle with a stripe across it | Play, sports, a toy left on the ground |
| `book` | Standing book: cover with a lighter pages inset | Reading corners, schools, gifts |
| `flower` | Thin stem topped by a centre circle ringed with five petals | Gardens, pots, gifts |
| `umbrella` | Arc canopy on a shaft with a hooked handle | Rain, shade, market stalls |
| `watering-can` | Rectangular body with a spout and a handle | Gardens, planting scenes |
| `window` | Brown frame, two light panes, cross muntin bars | Room walls (place it raised, §6.3 Interiors), house fronts |
| `door` | Panelled slab with a brass knob | Rooms, house fronts — scenery: it does not open |
| `rug` | Flat two-tone oval, 16-point polygons | Room floors, usually `front` |

**Props are fixed at block time.** A prop exists exactly as its
`prop` line placed it — position, scale and layer — for the
whole time its scene is active. There are no prop verbs: a
placed prop cannot move, appear, disappear or change inside a
scene. (Holding is a different mechanism, not a prop verb: a
member can hold a registry prop in the right hand with the
`hold` statement, §3.14 — the held copy is drawn at the hand
and has nothing to do with any placed prop of the same kind.)
A story object that is
none of the eighteen kinds (a letter, a bicycle, a phone) cannot be
drawn as a prop at all; carry it with dialogue and body beats
(a `jump`, a `point-right`, a reach in the pose) instead. The
`kite` kind (Batch 23) is the sharp edge of this law: the placed
prop is a kite resting or displayed at its ground anchor, and a
held kite (§3.14) is that same resting kite drawn at the hand —
there is no string and no flying kite either way, so a beat
where a character *flies* a kite is still carried by dialogue
and body, with the kite marking the spot. Two
further consequences worth knowing before you plan a beat
around a prop: a prop's drawn size is its 100-unit local box
times its `scale`, the same box for every kind, so judge sizes
by the scale table in the block-lines list above (a house at
scale 2.2 stands 220 units tall), not by the kind's real-world
size; and a `chair` is scenery — the `sit` pose (§7.2) seats a
member on the ground line, it does not raise the member onto a
chair, so a member "sitting on" a chair drawn at the ground line
will read as sitting at floor level in front of it.

**Cast lines.** `cast` works exactly like a built-in scene's cast
table (§6): the member id is what your `at` statements address, the
pose is the member's starting state (the §6 warning applies — a
member with no statements holds its cast pose, frozen, all story),
and `facing left` mirrors the member. The member id `camera` is
forbidden (it is the camera subject, §3.10). Member ids must be
unique **within a block** — and the same id in a later block is
the same member there (§6.4), which is how one character appears
in several scenes.

Everything else is unchanged: `at` statements, `say`, and `camera`
lines refer to the custom cast by member id, ground snapping is
exact on YOUR ground line, and walk pacing (§7.4) and widths
(§7.3) are the same presets' numbers.

### 6.4 Several scenes in one story — blocks and cuts (Batch 20)

A story is not limited to one place. Write **several scene
blocks** — each a built-in `scene <id>` line or a built scene
(§6.3) — one after another, all before the first `at` statement,
and switch between them with `cut` (§3.13):

```
story the-outing duration 12
scene new home
ground 1500
prop house as home1 at 300 1500
cast regular-adult as adult at 400
cast kid as kid at 620
scene new park
ground 1450
sky #CDEAC0
groundcolor #74C365
prop tree as tree1 at 850 1450
prop bush as bush1 at 180 1450
cast regular-adult as adult at 300
cast kid as kid at 480

at 1: adult say "Let's go to the park!" for 2
at 3: kid face happy
at 6: cut to park
at 7: kid walk to 700 over 2 cycles 1 facing right
at 10: adult say "Lovely day!" for 1.5
```

**Naming.** Every block has a name, and `cut` addresses blocks by
name. A built scene's name is the `<name>` in its `scene new`
line (`home`, `park` above); a built-in block's name is its
scene id (`first-meeting`, `worker-at-dawn`). Names must be
**unique** across the story's blocks — two blocks with the same
name are an error. The **first block is the opening scene**: it
is active from t = 0, and no statement is needed (or allowed —
§3.13) to "cut" to it at 0. To return to it later, cut to its
name like any other scene.

**Which scene is active.** At any time `t`, the active scene is
the one named by the latest `cut` at or before `t` — or the
opening scene before the first cut. Only the active scene is on
stage: its background, its props, its ground line, and its cast.
A member who is not in the active scene's cast is **not drawn**,
even mid-gesture. A member missing from a block's cast is not
drawn for that whole scene — forgetting a cast line silently
removes the character. If a later cut brings a scene back, the member
reappears exactly where its track says it should be at that
moment (see the state law below).

**State carries across cuts — tracks are global.** There is one
keyframe track per member id for the *whole story*, in absolute
story time, spanning every scene. A cut never resets, pauses or
copies a track: pose, x, face, facing, scale and `yOff` resolve
from the member's keys at time `t` exactly as if no cut existed
(§5.1). In the example, the kid's `face happy` at t = 3 — set
while `home` is active — is still its face at t = 8 in the park;
nothing about the cut at t = 6 touches it. Tracked state seeds
from the *opening* scene's cast line, and a member's first key
is completed with the tracked values at its creation (§5.1) —
so the kid's `face` key at t = 3 already carries x = 620, its
home position. At the cut the kid therefore stands at **620**
in the park, not at the park cast's 480, and the walk at t = 7
starts from 620. The active scene's cast line seats only
members whose track has not set the field: the adult, who has
no track at all, is re-seated by the cut — 400 at home, 300 in
the park. Cast the "same" character in two scenes
by using the **same member id** in both blocks (as above): the
two cast lines are one member in two places. Different ids are
different members, even for the same preset.

**Re-seating a tracked member.** A tracked member keeps its
tracked x across every cut and later cast lines never re-seat
it (its first key is completed with the FIRST-appearance cast
x); to re-seat a tracked member at a cut, `place` them at
the cut time.

**Member ids are story-wide.** An `at` statement may address any
member cast by *any* of the story's blocks — including members
who are off-stage at that moment (their keys still land on their
global track and take effect when their scene is active). Only a
member cast by **no** block is an unknown-member error.

**A member who first appears in a later scene seeds from that
scene's cast line.** The seeding rule above ("tracked state
seeds from the opening scene's cast line") applies to members
of the opening scene. A member whose first cast line is in a
later block — a friend who exists only at school, say — seeds
its tracked state (x, pose, facing, face, and the `{t: 0}` hold
key) from **that block's cast line**: its first key is completed
with the x of the first block that casts it, in block order,
not with anything from the opening scene. Its statements may
still be written at times before its scene is ever active (the
track is global); the member is simply not drawn until a scene
casting it is active, and from that moment its track state is
exactly what its keys say. At sampling time, resolution seeds
from the *active* scene's cast line for that member, as §5.1
states — so if a member is cast in two scenes with different
positions and has no keys at all, it stands at each scene's own
cast position while that scene is active.

**Dialogue and camera are global too.** Neither has per-scene
state. The `dialogue` list is one list for the whole story: a
`say` line may span a cut — the caption keeps showing over the
new scene until the line ends (§3.9's caption law is unchanged).
The camera track likewise runs straight through cuts: a cut does
**not** reset the camera, so a zoomed-in camera stays zoomed
into the new scene. If the new scene wants a new framing, write
a `camera` statement at the cut time (§3.10).

**Worked example — `the-outing`** (`examples/v06/the-outing.story`,
duration 12; the script above). Two built scenes: `home` (ground
1500, a house behind the cast, adult at 400, kid at 620) and
`park` (ground 1450, green sky and ground, a tree and a bush,
adult at 300, kid at 480). Beat by beat:

1. t = 1–3: at home, the adult says "Let's go to the park!"
   (active on [1, 3)).
2. t = 3: the kid's face cuts to `happy` — at home.
3. t = 6: `cut to park`. The stage switches instantly: park
   background and props, ground line 1450. The untracked adult
   is re-seated to its park cast position (300); the tracked
   kid keeps its track position (620).
4. t = 7–9: the kid walks 620 → 700 in the park, facing right.
   At t = 8 it is exactly mid-walk (x = 660, the walk's middle
   key) — and still wearing the `happy` face from t = 3: the
   state-carry law in action.
5. t = 10–11.5: the adult says "Lovely day!" in the park.

Sampling checkpoints: the active scene is `home` at t = 0 and
t = 5.9, and `park` from t = 6 on (t = 8, t = 11 included) —
the cut lands exactly at its key time, like every step in this
language.

## 7. Reference: presets and poses

### 7.1 The seven character presets

In v0.1 you cannot cast characters directly — you choose them by
choosing a scene (§6). These are the characters the scenes cast, and
the ids other layers of the library use.

| Preset id | Character |
|---|---|
| `regular-adult` | All regular/round defaults; the neutral reference adult. |
| `kid` | Child proportions: kid torso, arms and legs, small round hands, round head. |
| `youngster` | The second child (Batch 23): kid torso, arms and legs, footless, but an oval-tall head — and a different default face carried in its head spec (happy-arc eyes, smile mouth, raised brows), so the two children are distinguishable at rest. Its cast face is its own happy-arc / smile / raised face. *(Not cast by any v0.1 scene.)* |
| `elder` | Frail elder: elder-thin arms and legs, slim torso, oval-tall head; footless. *(Not cast by any v0.1 scene.)* |
| `broad-worker` | Heavy worker: broad torso, muscular arms and legs; the one preset wearing shoes. |
| `round-belly-dad` | Round-belly torso with regular limbs and a round head. *(Not cast by any v0.1 scene.)* |
| `tall-slim` | Lanky figure: slim torso, long arms, legs, hands and a long head. *(Not cast by any v0.1 scene.)* |

A preset is an identity: the same preset always builds the same
character. Never expect two different characters from one preset id.

### 7.2 The seventeen poses

These are the only legal `<pose-id>` values. The first five are
the original library (v0.1); Batch 19 appended six more and
Batch 28 six more again — the list is append-only, and the
earlier poses' values never move.

| Pose id | What it reads as | Use it for |
|---|---|---|
| `rest` | Canonical standing pose: arms hanging slightly out (10°/8°), legs in the standing stance (8°/0°), torso upright. | Standing, listening, waiting — the neutral default between actions. |
| `wave-right` | Right arm raised up-inward over the head, waving; everything else at rest. | Greetings, farewells, catching someone's attention. |
| `step` | Mid-stride: left leg stepping, right leg trailing, arms counter-swung, torso tipped slightly forward. A single frozen stride, not a walk — use `walk` for locomotion. Under a `move`, `step` glides with legs frozen; for stepping legs you must use `walk`. | A frozen moment mid-stride; a dramatic entrance frame. |
| `sit-prep` | Perched / sitting down: thighs near-horizontal, shins hanging down, torso tipped forward. The scene must supply a seat at the right height; the pose does not lift the body. Neither built-in scene contains a seat — in v0.1 this pose reads as a perch/crouch at ground level. Use with care. | The moment of sitting down, or perching on a low edge. |
| `think` | Right hand raised beside the head (the closest chin-ward think this rig can express); left arm loose, torso tipped slightly. | Pondering, deciding, remembering. |
| `sit` | Settled sitting: thighs near-horizontal (85°), shins hanging straight down (90°), arms resting low (20°/15°), torso nearly upright. More relaxed than `sit-prep`'s forward perch. The scene must still supply a seat at the right height; the pose does not lift the body. | Sitting on a chair, bench or step for a conversation. |
| `kneel` | Kneeling on both knees: thighs near-vertical, shins folded back along the ground (ankle level with knee, so the ground law still holds), arms hanging, torso tipped very slightly forward. | Praying, pleading, proposing, tending something low. |
| `crouch` | A low crouch: legs folded (55°/75°), torso tipped well forward (0.18), arms reaching down-forward. | Hiding, sneaking, examining something on the ground, coiling to spring. |
| `point-right` | Right arm horizontal at shoulder height (−90°), pointing straight forward; left arm and legs at rest. | Showing someone something, accusing, giving directions. |
| `run` | A frozen running stride: legs split fore and aft (35°/10° and −30°/60°), arms counter-pumped, torso leaning in (0.12). Like `step`, a single frozen stride — it does not travel by itself. | Running in place, or under a fast `move` for a chase; use `walk` for walking. |
| `jump` | Airborne tuck: legs tucked (−15°/35° and −5°/50°), both arms thrown up (−140°), torso tipped very slightly back. Carries **no** vertical offset by itself — pair it with the `jump` verb (§3.12) to actually leave the ground. | The peak of a leap, a startled hop, celebrating mid-air. |
| `bow` | A deep forward bow: legs in the standing stance (8°/0°), arms hanging slightly forward (15°/10°), torso bent well forward (0.35). | Thanking an audience, a formal greeting, taking a bow after a performance. |
| `clap` | Both arms raised and bent in front (−65°/55°), hands meeting ahead of the chest; legs at rest, torso nearly upright. A single frozen clap — repeating the identical key HOLDS the pose (§5.1 identical-keys law); to read as applause, alternate `clap` with `rest` (or another pose) on each beat — the lerp does the motion, as with the dance pair. | Applause, cheering someone on, keeping time to music. |
| `shrug` | Both arms out with elbows bent hard (38°/118°), so the forearms point up beside the body; legs and torso at rest. | "I don't know", helplessness, indifference, a playful who-knows. |
| `wave-left` | The mirror of `wave-right`: left arm raised up-inward over the head (−150°/−15°), right arm and legs at rest. | Greeting with the left hand — or when the right hand is busy (say, holding something, §3.14). |
| `dance-a` | One half of a dance step: left leg forward (20°/10°), right leg back and bent (−15°/40°), left arm thrown up (−160°/−20°), right arm swung across (−30°/30°), torso tipped slightly (0.06). | Dancing — alternate with `dance-b` every beat (a key every ~1 s reads as a dance; the lerp between keys does the bounce). |
| `dance-b` | The other half: the exact mirror of `dance-a` — right leg forward, left leg back, right arm thrown up, left arm swung across. | Dancing, paired with `dance-a`. |

Worked dance — alternate the pair on each beat:

```
at 1: kid pose dance-a
at 2: kid pose dance-b
at 3: kid pose dance-a
at 4: kid pose dance-b
```

Poses are whole-body: a `pose` key replaces **all** joint angles at
once. There is no per-limb authoring in v0.1.

Pose ids are named in the character's own frame, not the viewer's:
`wave-right` raises the arm on the character's right side, whichever
way the member faces. A left-facing member waving with `wave-right`
raises the arm on its own right — which appears on the viewer's left
— and the facing mirror is applied by the sampler, never by renaming
the pose. `wave-left` (Batch 28) is the separate mirror pose: it
raises the arm on the character's own **left** side. It is a
different pose, not a facing rename — pick the id for the arm you
want raised, and let the sampler's mirror handle the facing.

### 7.3 Character widths and spacing

A member's `x` is its ground point (§5.4), so spacing two members is
choosing the distance between ground points — and whether they
visually overlap depends on how wide each character is. Use this
table when picking x positions: two members read as standing side by
side, not overlapping, when their ground points are at least the sum
of their half-widths apart.

Character widths and heights per preset (at REST, scale 1).
`regular-adult` and `kid` widths come from the fixture-pinned
assembly bounding boxes in `tests/fixtures/assembly-golden.json`;
**all six original presets' widths and heights were measured in CI in
Batch 22** (the assembly dumpers in TS and Rust, agreeing within
0.5 units; the two fixture widths match the measured ones
exactly). Full table and method: `examples/v02/guide-data.md`.
`youngster`'s row was measured the same way in Batch 23 CI
(run 47998190014; TS/Rust agreed to 0.000001) and is in
`examples/v02/guide-data.md` with that batch.

| Preset id | Full width | Half-width | Height |
|---|---|---|---|
| `regular-adult` | 160.409 | 80.204 | 408.175 |
| `kid` | 120.000 | 60.000 | 304.749 |
| `elder` | 146.438 | 73.219 | 445.802 |
| `broad-worker` | 188.904 | 94.452 | 419.185 |
| `round-belly-dad` | 155.209 | 77.604 | 408.175 |
| `tall-slim` | 157.169 | 78.584 | 499.459 |
| `youngster` | 107.614 | 53.807 | 343.149 |

Height is the full painted height at REST (ground point to the
top of the head) — use it when judging whether a member fits
under a prop or inside a frame. (A per-part width breakdown —
head, torso, arm span — is not measured for any preset.) Worked
example: an adult and a kid side by side need their ground
points at least 80.204 + 60.000 = **140.204** units apart to not
touch at REST; in `first-meeting` they stand 360 apart,
comfortably clear.

### 7.4 Walk pacing

A walk's speed is set by two numbers you choose independently:
distance (`to <x>` minus the start x) and `cycles`. The library's
walk cycle swings each leg ±20°, so one full cycle covers roughly
twice the leg's forward swing. How much ground that is depends on
the walker's legs — there is **one exact stride per preset** (the
table below), and a single rough figure, ≈120 units per cycle,
that averages across presets for a first guess only. When the
two disagree, the per-preset table is the truth: for a regular
adult the exact stride is 114.235, not 120. Practical rules:

- **Starting rule: `cycles ≈ distance / stride`**, with the
  walker's stride from the table below (or ≈120 for a rough
  cross-preset guess). Round UP to the next whole cycle
  (minimum 1 — rounding down makes the feet glide); then set
  `over` so the pace reads naturally
  (about 1–1.5 s per cycle is a calm walk; shorter is a hurry).
- More cycles over the same distance = shorter, quicker steps, not
  a faster arrival — arrival time is `over`, and only `over`.
- Fewer cycles than the rule suggests reads as gliding strides;
  many more reads as marching in place. Both compile fine.

Distance per cycle per preset (computed from the walk formula —
stride ≈ leg length × 2·sin(20°) ≈ L × 0.684 — and each preset's
registry leg lengths; full derivation in
`examples/v02/guide-data.md`):

| Preset (leg type) | Leg total L | Distance per cycle |
|---|---|---|
| `regular-adult` (regular) | 167 | **114.235** |
| `kid` (kid) | 108 | **73.876** |
| `youngster` (kid) | 108 | **73.876** |
| `elder` (elder-thin) | 161.17 | **110.247** |
| `broad-worker` (muscular) | 162.02 | **110.828** |
| `round-belly-dad` (regular) | 167 | **114.235** |
| `tall-slim` (long) | 195.36 | **133.634** |

So: a kid needs roughly **1.5× the cycles** of an adult for the
same distance, and long-legged `tall-slim` covers ground at
≈134 units per cycle.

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
line 4: unknown pose 'wav' for member 'adult' (known: rest, wave-right, step, sit-prep, think, sit, kneel, crouch, point-right, run, jump, bow, clap, shrug, wave-left, dance-a, dance-b)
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
| Duplicate header | two `story` lines | the second header's line: duplicate |
| Unknown scene id | `scene park` | the `scene` line: unknown scene (only `first-meeting`, `worker-at-dawn` exist) |
| Duplicate scene name | two blocks with the same name (a built-in block's name is its id) | the second block's line: duplicate scene name (§6.4) |
| Cut at t = 0 | `at 0: cut to park` | the statement's line: a cut must be after 0 — the first block already opens the story (§3.13) |
| Cut to an undefined scene | `at 6: cut to garden` with no `garden` block | the statement's line: unknown scene, listing the scenes the story defines (§3.13) |
| Two cuts at the same t | `at 6: cut to park` and `at 6: cut to home` | the second statement's line: two cuts at t = 6 (§3.13) |
| Fade out of range | `at 6: cut to home fade 5`, `fade 0` | the statement's line: fade duration must be more than 0 and at most 4 seconds, naming the value written (§3.13) |
| Unknown weather kind | `weather hail` in a scene block | the block's `scene new` line: unknown weather, listing the known kinds (`rain`, `snow`) (§6.3) |
| Sun indoors | a scene block with both `wall` and `sun` lines | the block's `scene new` line: the scene has both a 'wall' line and a 'sun' line — a room has no sun; remove one of them (§6.3) |
| Duplicate `wall` line | two `wall` lines in one scene block | the second `wall` line: duplicate 'wall' line in the scene block (at most one is allowed) (§6.3) |
| Unknown prop kind in a `prop` line | `prop castle as c1 at 300 1500` in a scene block | the `prop` line: unknown prop kind, listing the known kinds (§6.3) |
| Unknown prop kind in a `hold` statement | `at 1: kid hold castle` | the statement's line: unknown prop kind, listing the known kinds (§3.14) |
| Hold conflict | `at 2: kid hold book` and `at 2: kid hold ball` | the second statement's line: two different hold values for one member at t = 2 (§3.14) |
| Duplicate block scalar | two `sun` lines (likewise `sky`, `groundcolor`, `horizon` or `weather`) in one scene block | the second line: duplicate line in the scene block — each of `sun`, `sky`, `groundcolor`, `horizon` and `weather` is at most one per block, as `wall` is (§6.3) |
| Scene block with no `ground` line | a `scene new` block with no `ground` line | the block's `scene new` line: missing `ground` line — a block without it is an error (§6.3) |
| Prop scale out of range | `prop tree as t1 at 300 1500 scale 5` | the `prop` line: prop scale outside 0.25–4 (§6.3) |
| Duplicate prop id | two `prop` lines with the same id in one block | the second `prop` line: duplicate prop id in the scene block (§6.3) |
| Duplicate member id | two `cast` lines with the same member id in one block | the second `cast` line: duplicate member id in the scene block (§6.3) |
| Unknown member | `at 1: bob pose rest` in `first-meeting` | the statement's line: unknown member (cast ids are `adult`, `kid`) |
| Unknown pose | `pose wav` | the statement's line: unknown pose |
| Unknown verb | `at 1: adult dance` | the statement's line: unknown verb (verbs: `pose`, `move`, `walk`, `face`, `scale`, `place`, `hold`, `say`, `camera`, `jump`, `cut`) |
| Bad jump parameters | `jump for 0`, `jump for 1 height 0`, `jump for -1` | the statement's line: duration / height must be > 0, naming the value written (§3.12) |
| Jump runs past the end | `at 5.5: kid jump for 1` in a 6-second story | the statement's line: the landing key (t + dur) lies outside `[0, duration]` (§3.12) |
| Overlapping speech | two `say` lines for the same member whose intervals intersect | the second statement's line: dialogue overlap, naming both lines (§3.9) |
| Speech past the end | `at 5: adult say "Too late" for 2` in a 6-second story | the statement's line: the line ends after the story duration (§3.9) |
| Empty speech | `say ""` (or only spaces) | the statement's line: dialogue text is empty |
| Unterminated string | `say "Hello for 1` (no closing quote) | the statement's line: unterminated string |
| Malformed statement | `at 1 adult pose rest` (missing `:`), `move 300 over 2` (missing `to`) | the statement's line: expected form of the verb |
| Bad number | `at x: ...`, `duration six` | the statement's line: expected a number |
| Time out of range | `at 7: ...` in a 6-second story; a `move`/`walk` ending after `duration` | the statement's line: time outside `[0, duration]` |
| Bad walk parameters | `cycles 0`, `cycles 1.5`, `over 0` | the statement's line: cycles must be a positive integer / duration must be > 0 |
| Bad facing | `face up`, `facing north` | the statement's line: expected `left` or `right` |
| Conflicting keys | `at 2: kid pose rest` and `at 2: kid pose step` | the second statement's line: both set `pose` at t = 2 (disjoint fields at the same t would have merged) |
| `in` starts before the story | `at 1: adult pose rest in 2` | the statement's line: transition start (t − dur) is before 0 |
| `in` collides with a generated key | transition start lands on a `move`/`walk` key | the statement's line: collision with the generated key at that time (§3.2, §5.1) |
| `in` start key holds another pose | an authored key at `t − dur` carries a different pose | the statement's line: pose conflict at the transition start |
| `hold` with nothing to hold | `hold` as a member's first statement | the statement's line: no tracked state to hold (§3.8) |
| `hold` runs past the end | `at 5: adult hold 2` in a 6-second story | the statement's line: hold end (t + dur) outside `[0, duration]` |
| Scale out of range | `scale 5` | validation **error**: scale outside 0.3..3 — blocks output like any other error |
| Camera zoom out of range | `camera set 340 1100 zoom 5` | validation **error**: zoom outside 0.5..4 (§3.10) |
| Camera move past the end | `at 5: camera move to 700 1100 zoom 2 over 2` in a 6-second story | the statement's line: move end (t + dur) outside `[0, duration]` |
| Conflicting camera keys | `at 2: camera set 340 1100 zoom 2` and `at 2: camera set 500 1100 zoom 2` | the second statement's line: both set the camera's `x` at t = 2 (same value would have merged) |
| Follow target not in the cast | `at 1: camera follow bob` in `first-meeting` | the statement's line: unknown member (cast ids are `adult`, `kid`) (§3.10) |
| Unknown expression | `at 2: kid face ecstatic` | the statement's line: unknown expression, listing the known ids (§3.11) |
| Unknown face style | `at 2: kid face eyes dots` | the statement's line: unknown style for that aspect, listing its valid styles (§3.11) |
| Empty face statement | `at 2: kid face` | the statement's line: face names neither an expression nor an aspect (§3.11) |
| Conflicting face aspects | `at 2: kid face sad` and `at 2: kid face eyes closed` | the second statement's line: both set face aspects at t = 2 — a named expression touches all three (§3.11) |
| Member in no scene | using `worker` in a story whose blocks never cast it | unknown member — a member id must be cast by at least one of the story's scene blocks (§6.4) |

Two authoring traps that are **not** errors — the script compiles and
does something you probably did not intend:

- **`smooth` on the destination key.** `at 2: adult pose wave-right
  smooth` after a rest key at 0 makes the *segment after* t = 2
  smooth; the rise 0 → 2 stays linear. Put `smooth` on the key the
  motion starts from (§4, Pattern A) — or sidestep the trap with an
  arrival: `at 2: adult pose wave-right in 2 smooth` (§4, Pattern B).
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
   grounded (they always do, except mid-`jump` — if one appears to
   float outside a jump, the script's scale/pose is misleading
   your eye, not the ground law).
5. **Iterate on the script only.** Never hand-edit compiled output:
   the next compile would discard it, and the two compilers would no
   longer agree with your edit. The `.story` file is the source of
   truth for the story.
6. **Export** the finished story to files (§11): a single
   self-contained HTML player for sharing, or a folder of SVG
   frames for a video pipeline. Exporting starts from the `.story`
   file and compiles it first — a script with errors exports
   nothing.
7. **Check the story mechanically** with an assert file (below):
   a list of expectations about the sampled story that a checker
   verifies for you, so a beat you care about cannot silently
   drift when you edit the script.

### The assert file — `story_check` (Batch 22 documentation)

An **assert file** is a JSON file that sits beside the `.story`
file and states what must be true of the story when sampled.
Run it with:

```
node scripts/story_check.mjs path/to/your.story path/to/your.assert.json
```

The checker first compiles the script (a script with error
diagnostics fails the whole run — there is nothing to check),
then evaluates every check against the sampled story and exits
non-zero if any check fails. It samples with the TypeScript
sampler; cross-compiler equality is the compilers' own gates'
job, not the checker's.

**File shape.** The file is one JSON object with two keys:
`story` (the story's name — informational) and `checks` (the
list of checks). Each check is an object with a `t` (the sample
time, in seconds) and a `field` naming the kind of expectation;
the remaining keys depend on the kind:

| Check | Shape | Passes when |
|---|---|---|
| position | `{"t", "member", "field": "x", "value": <n>, "tol": <n>}` | the member's sampled x at `t` is within `tol` of `value` (`tol` defaults to 1). |
| pose | `{"t", "member", "field": "pose", "poseId": "<id>"}` | the member's sampled pose at `t` deep-equals the named library pose — only meaningful at exact key times or during holds, since poses lerp between keys (§5.1). |
| ground contact | `{"t", "member", "field": "ground"}` | the member's support point at `t` sits exactly on the active scene's ground line (within 1e-6) — the check that a character is not floating or sunk. Mid-`jump` this fails by design. |
| dialogue present | `{"t", "member", "field": "say", "text": "<line>"}` | a dialogue line is ACTIVE at `t` (on `[start, start + duration)`) whose speaker is `member` and whose text equals `text` exactly. |
| dialogue absent | `{"t", "member", "field": "nosay"}` | NO dialogue line is active at `t` for any member. (`member` must still name a real cast member; the verdict ignores it.) |
| camera | `{"t", "field": "camera", "x": <n>, "y": <n>, "zoom": <n>, "tol": <n>}` | the sampled camera at `t` — centre and zoom AFTER the sample-time clamp (§3.10) — matches on every component within `tol` (defaults to 0.001). Camera checks name **no member**. |
| face | `{"t", "member", "field": "face", "eyes": "<style>", "mouth": "<style>", "brows": "<style>"}` | the member's sampled face at `t` carries the given style id on every aspect the check names. Any non-empty subset of `eyes`/`mouth`/`brows` may be asserted; unnamed aspects are not checked. Style ids, not expression names: a `happy` face is asserted as `eyes: "happy-arc", mouth: "grin", brows: "raised"`. Face is a step track — the active face is the latest face key at or before `t`, or the character's own head face before any face key (§3.11). A face check may also name optional numeric aspects — `mouthOpenness`, `browRaise`, `eyesOpenness`, `gazeX`, `gazeY` (each a number, with optional `tol`) — asserted against the sampled face's scalars. Warning: style-only face checks CANNOT distinguish `happy` from `joyful` (identical style ids; they differ in mouth openness 0.5 vs 1 and brow raise 0.5 vs 0.8) or `bored`'s lowered brows from plain neutral styles — assert the numeric aspects when the distinction matters. The same machinery pins a blend (§3.11): sample inside the window — at its midpoint (u = 0.5) the style ids are already the target's while each numeric aspect sits exactly halfway between the source and target faces, so one face check at that `t` (styles plus numeric aspects) pins the blend's midpoint exactly. |
| vertical offset | `{"t", "member", "field": "yoff", "value": <n>, "tol": <n>}` | the member's sampled `yOff` at `t` is within `tol` of `value` (`tol` defaults to 1). Negative is up; a grounded member reads 0; at a jump's peak the value is exactly `-height` (§3.12). |
| active scene | `{"t", "field": "scene", "value": "<scene-name>"}` | the active scene at `t` (§6.4) has the given name. Scene checks name **no member**. |
| held prop | `{"t", "member", "field": "hold", "kind": "<kind-id>", "flip": true\|false}` or `"kind": "none"` | the member's resolved hold at `t` (Batch 26, §3.14) is the given registry kind — hold is a step track, so the value is the latest `hold` statement's at or before `t`. `"none"` asserts the hand is empty: it passes whether the sampled hold is an explicit `null` (a `hold none` is in effect) or absent entirely (no `hold` statement yet) — both are the same empty hand, and the checker does not distinguish them. The optional `"flip"` (Batch 31) additionally asserts the held prop's flip state at `t`; omit it and the check does not care about flip. |
| facing | `{"t", "member", "field": "facing", "kind": "left"\|"right"}` | the member's sampled facing at `t` is the given direction (Batch 31). Facing is a step track: the latest facing written at or before `t` wins — by a cast line, a `face left\|right` statement, a `place`, a pose suffix or a walk's auto-facing — and before any of them the ACTIVE scene's cast entry for the member governs, so the same member can read `left` in one scene and `right` after a cut with no facing statement anywhere (§6.4). |
| weather | `{"t", "field": "weather", "value": "rain"\|"snow"\|"none", "intensity": "light"\|"heavy"}` | the active scene's weather at `t` (§6.3) is the given value. The optional `"intensity"` (Batch 31) additionally asserts the scene's intensity: naming one fails a scene that authored the other — and fails a scene that authored NO intensity (the normal field), which is a different state from both. Weather checks name **no member**. |
| fade | `{"t", "field": "fade", "value": <alpha>, "tol": <n>}` | the fade overlay alpha at `t` (§3.13) is within `tol` of `value` — 1 exactly at a faded cut, 0 outside the window. Fade checks name **no member**. |
| present | `{"t", "member", "field": "present", "value": true\|false}` | whether the member is cast in the active scene at `t` (§6.4) matches `value`. |
| background | `{"t", "field": "background", "kind": "room"\|"horizon"\|"flat", "wall": "<colour>", "floor": "<colour>", "sky": "<colour>", "ground": "<colour>"}` | the active scene's background at `t` (§6.3) has the given kind and any named colours (`wall`/`floor` for a room, `sky`/`ground` for a horizon) match. Background checks name **no member**; unnamed colours are not checked. |

Facing CAN be asserted (the `facing` kind above, Batch 31 —
it was the last tracked state without a check kind).
And a pose check at an exact key time returns that key's pose
exactly (the lerp-endpoint rule).

A minimal example — the opening of a story whose kid starts at
x = 560 in a scene named `park`, grounded, wearing the default
face:

```json
{
  "story": "my-story",
  "checks": [
    {"t": 0, "field": "scene", "value": "park"},
    {"t": 0, "member": "kid", "field": "x", "value": 560},
    {"t": 0, "member": "kid", "field": "ground"},
    {"t": 0, "member": "kid", "field": "face",
     "eyes": "dot", "mouth": "smile", "brows": "neutral"}
  ]
}
```

Write checks for the beats you would otherwise verify by eye:
the scene after each cut, the face after each `face` statement,
`yoff` at a jump's peak and 0 after it lands, the camera state
at the end of a move, the exact text of each line at a time
inside its window, and `nosay` in the silences. The shipped
episodes carry their own assert files
(`examples/showcase/the-lost-kite.assert.json`,
`examples/agent-test-2/*.assert.json`) — working examples of
every kind above.

## 11. Exporting — stories as files (Batch 16)

Compiling gives you a `StorySpec`; exporting turns a story into
files you can hand to someone else. Both exporters take the
`.story` file (not compiled JSON), compile it first, and fail the
same way the compiler does: diagnostics on stderr, a non-zero exit
code, and no output file. Run them from the `character-builder`
directory.

### A self-contained HTML player

```
node scripts/export_html.mjs path/to/your.story out.html
```

Emits **one** HTML file that plays the story anywhere a browser
runs, with no other files and no server. What the file contains:

- the compiled story as embedded canonical JSON — byte-for-byte
  the output of §10 step 2's compile, so what plays is exactly
  what the compilers agreed on;
- a compact canvas player built into the file (a purpose-built
  renderer for the export, not the full playground engine) that
  draws the story from that data: part outlines, props, captions
  and the camera, with play/pause and a scrubber.

Send the file, not the folder: the `.story` source stays your
editable original, the HTML is the shareable artefact.

Faces render too (Batch 17): the HTML player, the browser
players and the SVG frames below all draw each character's
authored face — brows, eyes and mouth from the library's face
model — not a bare head outline. A character's base face is
chosen in the character spec (the head's `face` field); since
Batch 18 a script can also change a member's expression as the
story plays, with the `face` statements of §3.11 — the frames
and players draw whichever face is active at the sampled
instant. Absent any face statement, a script simply sees its
cast's preset faces. With one exception, the presets do not pin
different eye/mouth/brow styles per preset — they inherit the
head registry's default face (dot eyes, smile mouth, neutral
brows); what differs between them is the head shape that
face sits on (round for `regular-adult`, `kid`, `broad-worker`
and `round-belly-dad`; oval-tall for `elder` and `youngster`;
long for `tall-slim`) and the face-placement hints that come
with it. The exception is `youngster` (Batch 23), whose head
spec carries its own default face — happy-arc eyes, smile
mouth, raised brows — so it reads as a different child from
`kid` even before any `face` statement.

### SVG frames

```
node scripts/export_frames.mjs path/to/your.story outDir [fps]
```

Writes one SVG still per frame into `outDir`, plus a manifest:

- Frames are named `frame-0000.svg`, `frame-0001.svg`, … and
  rendered at `t = i / fps` for every grid time strictly before
  the story's `duration`, plus one final frame at exactly
  `t = duration` if the grid did not already land on it.
- `fps` defaults to 8; the allowed range is 1–30.
- `manifest.json` records `{story, duration, fps, frames}` where
  `frames` is a list of `{file, t}` entries in play order — a
  video pipeline reads the manifest, not the directory listing,
  to know each frame's exact time.

### The frame render is deterministic

Every frame is the library's SVG render of the story sampled at
that instant (`renderFrameSvg(story, t)` in the model layer): a
1080×1920 `viewBox`, the world (background, then back props,
cast, front props — the usual draw order) drawn under the sampled
camera transform, and the caption, when a line is active,
drawn in screen space outside the world group as
`memberId: text`. Numbers are written with the same canonical
formatting as the compiled JSON (6-decimal pinning, trailing
zeros stripped). The consequence that matters: **the same story
at the same `t` renders to the same bytes**, in the TypeScript
renderer and in the Rust renderer alike — a frame can be
regenerated and compared byte-for-byte instead of eyeballed.
(The `homecoming` frames at t = 0, 3 and 7 are pinned this way
in `tests/fixtures/render/`.) The frames exporter runs the
TypeScript renderer; the Rust renderer's parity is pinned at
those fixture times.

## 12. Quick reference

```
story <name> duration <seconds>
scene <first-meeting|worker-at-dawn>
— one or more scene blocks, all before the statements (§6.4); a
  block is the scene line above or a built scene (v0.3, §6.3):
scene new <scene-name>
ground <groundLineY>                                                    (required in a block)
sky <#hex>                          (default #BFE7FF)
groundcolor <#hex>                  (default #8ED081; in a wall block: the floor, default #C89B6D)
wall <#hex>                         (optional, at most one; Batch 27, §6.3: makes the block a room — no sun allowed)
horizon <y>                         (default: the ground line)
sun <x> <y> <r> <#hex>              (optional, at most one)
weather rain|snow [light|heavy]     (optional, at most one; Batch 25, §6.3; intensity word Batch 31 — no word = the normal field)
prop <kind> as <id> at <x> <y> [scale <s>] [front]
cast <preset> as <member> at <x> [pose <pose-id>] [facing left|right]

at <t>: <member> pose <pose-id> [smooth] [facing left|right]
at <t>: <member> pose <pose-id> in <dur> [smooth] [facing left|right]   (v0.2)
at <t>: <member> move to <x> over <dur> [smooth]
at <t>: <member> walk to <x> over <dur> cycles <n> [facing left|right]  (v0.2: facing optional; default = direction of travel)
at <t>: <member> face left|right
at <t>: <member> scale <s>
at <t>: <member> place <x> [facing left|right]
at <t>: <member> hold <dur>                                             (v0.2 — a NUMBER: keep state for <dur>s, §3.8)
at <t>: <member> hold <prop-kind>                                       (Batch 26 — a WORD: hold a registry prop in the right hand, §3.14)
at <t>: <member> hold <prop-kind> flip                                  (Batch 31: the same, with the prop mirrored in its own local x, §3.14)
at <t>: <member> hold none                                              (Batch 26: empty the hand, §3.14)
at <t>: <member> jump for <dur> [height <n>]                            (Batch 19: sugar for three yOff keys — launch/peak/landing, §3.12)
at <t>: <member> dance for <dur>                                        (Batch 30: sugar for alternating dance-a/dance-b pose keys every 1s, §3.2)
at <t>: <member> say "<text>" for <dur>                                 (dialogue)
at <t>: camera set <x> <y> zoom <z>                                     (camera)
at <t>: camera move to <x> <y> zoom <z> over <dur> [smooth]             (camera)
at <t>: camera reset                                                    (camera)
at <t>: camera follow <member> [zoom <z>] [smooth]                      (camera, Batch 24: centre tracks the member, §3.10)
at <t>: camera cut to <x> <y> zoom <z>                                  (camera, Batch 30: jump-cut — the incoming segment holds the old framing, no glide in, §3.10)
at <t>: cut to <scene-name>                                             (Batch 20: hard cut to another scene block, §3.13; t must be > 0)
at <t>: cut to <scene-name> fade <dur>                                  (Batch 25: fade through black over <dur>s, 0 < dur ≤ 4, §3.13)
at <t>: <member> face <expression-id>                                   (expressions, §3.11 — a step, unless blended)
at <t>: <member> face <expression-id> blend <dur>                       (Batch 30: numeric settings blend over <dur>s; style ids switch at the midpoint, §3.11)
at <t>: <member> face eyes <style> [mouth <style>] [brows <style>]     (granular: any non-empty subset, in this order)
```

Exporting (§11):

```
node scripts/export_html.mjs <story.story> <out.html>
node scripts/export_frames.mjs <story.story> <outDir> [fps]
```

Poses: `rest`, `wave-right`, `step`, `sit-prep`, `think`,
`sit`, `kneel`, `crouch`, `point-right`, `run`, `jump`,
`bow`, `clap`, `shrug`, `wave-left`, `dance-a`, `dance-b`.
Expressions: `neutral`, `happy`, `joyful`, `sad`, `surprised`,
`angry`, `worried`, `sleepy`, `bored`, `thinking`. Face styles —
eyes: `dot`, `round-open`, `happy-arc`, `tired-half`,
`surprised-o`, `closed`; mouth: `smile`, `flat`, `open-o`,
`grin`, `sad`, `smirk`; brows: `none`, `neutral`, `raised`,
`worried`, `angry`.
Scenes and members: `first-meeting` → `adult`, `kid`;
`worker-at-dawn` → `worker`. In a multi-scene story (§6.4) the
addressable members are the union of all its blocks' casts, and
`cut` targets are the blocks' names.
Prop kinds (scene blocks, and the `hold` statement §3.14):
`tree`, `house`, `rock`, `bush`,
`table`, `chair`, `lamp`, `box`, `fence`, `kite`, `ball`,
`book`, `flower`, `umbrella`, `watering-can`, `window`,
`door`, `rug`.
Presets: `regular-adult`, `kid`, `youngster`, `elder`,
`broad-worker`, `round-belly-dad`, `tall-slim`.
