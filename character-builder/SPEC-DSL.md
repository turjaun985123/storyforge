# Character Builder — Shared Contract v0.1 (DSL batch, Batch 10)

Project: storyforge / character-builder (parts → ASSEMBLY → SCENE → STORY all CI-green)
Purpose: a tiny human/agent-writable TEXT language that compiles to StorySpec.
The agent writes scripts, not JSON. Compiler exists in TS and Rust with
byte-identical output (canonical JSON comparison).

## Rules
- Scope: DSL v0.1 ONLY (statements below). No dialogue, no camera, no new verbs.
- Assigned files only, `UNVERIFIED — CI pending`, no local builds/tests.
- Errors are diagnostics with line numbers, never stack traces: compilation
  collects ALL errors (not fail-fast) and returns them; no partial StorySpec.

## Grammar (line-based; `#` starts a comment; blank lines ignored;
## indentation insignificant; tokens separated by whitespace)

```
story <name> duration <seconds>          # exactly one, first statement
scene <example-scene-id>                 # exactly one (v0.1: example scenes only)

at <t>: <member> pose <pose-id> [smooth]            # pose key at t; smooth = ease on the key this statement creates
at <t>: <member> move to <x> over <dur> [smooth]    # x keys at t (current x) and t+dur
at <t>: <member> walk to <x> over <dur> cycles <n>  # walk keys via generateWalkKeys
at <t>: <member> face left|right                    # facing key at t
at <t>: <member> scale <s>                          # scale key at t
```

## Compilation law (canonical)
- Ease semantics (fixture rule — INTEGRATION-STORY ruling 1, compiler R1):
  `smooth` writes `ease:'smooth'` onto the key the statement ITSELF creates.
  Since a key's ease governs the segment STARTING at that key (SPEC-STORY),
  `smooth` describes the motion that begins with the statement's own key:
  `at 0: adult pose rest smooth` puts the ease on the t=0 key (the 0→1.5
  rise is smooth), and `at 4.5: adult pose wave-right smooth` puts it on
  the t=4.5 key (the 4.5→6 settle is smooth). For `move`: the ease is
  written on the move's START key (the key the statement creates first),
  so the move's own segment is the smooth one. (An earlier draft of this
  paragraph put the ease on the previous key; the golden fixture —
  story-golden.json via INTEGRATION-STORY ruling 1 — overruled it.)
- The compiler maintains per-member key lists. After all statements:
  - Sort each member's keys by t (statements may be out of order; equal t for
    the same member = error unless the keys set disjoint fields, in which case
    they MERGE into one key).
  - Ensure a key at t=0: if none, insert a hold key {t:0} (resolution fills it
    from scene state); if the member's earliest key is a walk start, the hold
    key carries the walk's fromX (= the member's scene x unless the walk is
    the first statement and... ) — v0.1 rule: hold key is plain {t:0} plus
    facing/x ONLY when a walk statement's start is the member's first key:
    then hold = {t:0, x: walkFromX? } — walk's fromX defaults to the member's
    current x at that point in compilation (tracked), and the hold key takes
    that same x and the walk's facing if any. (The Wave's kid: scene x is 700
    but the script authors `cast` x via scene — see the example: the kid's
    scene x in first-meeting is 700; the script's walk starts at 940 because
    the script ALSO has `at 0: kid move...`? NO — see example below.)
- `walk` compiles via generateWalkKeys(fromX = member's current tracked x,
  toX, startT = t, duration, cycles, facing = member's current tracked facing).
  Tracked x/facing update as statements compile in FILE order (not time order)
  for the purpose of walk fromX/facing defaults; authored `at` statements give
  explicit values otherwise.
- Output StorySpec is validated with validateStory; validation errors become
  diagnostics (with the statement line when known).

## The canonical example (examples/the-wave.story) — compiles EXACTLY to
## the story-golden.json story (the-wave):

```
story the-wave duration 6
scene first-meeting

at 0: kid place 940 facing left        # 'place' = instant x+facing key (add this verb)
at 0: adult pose rest smooth
at 1.5: adult pose wave-right
at 4.5: adult pose wave-right smooth
at 6: adult pose rest
at 0.5: kid walk to 700 over 3 cycles 2
at 6: kid pose rest facing left        # pose statement may also carry 'facing <dir>'
```

Add the `place` verb and allow `pose ... facing <dir>` suffix. With these, the
compiled adult keys = {0 rest ease smooth} {1.5 wave} {4.5 wave ease smooth}
{6 rest} and kid keys = {0 place: x940 facing left} + 9 walk keys + {6 rest
facing left} — exactly the fixture story. (Kid scene pose is rest, so the hold
key needs no pose field; resolution fills it — the fixture's hold key carries
pose 'rest' explicitly... the compiler writes pose from the member's scene pose
into hold keys when the member has a track whose first key is not at t=0 OR
when a place/walk precedes any pose. Pin: hold/place keys carry the member's
scene pose id when it is a plain id.)
