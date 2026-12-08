# The Agent-Test Pack

This folder is the acceptance test for the StoryForge story DSL — not for the
renderer, and not for the compilers (those have their own parity gates). It
tests the one claim everything else rests on:

> **An agent that has never seen this repository can write a working story
> using nothing but `DSL.md`.**

## How the test works

Each story in this pack was written by a **fresh author agent** under a strict
protocol:

- The author read **only** [`../../DSL.md`](../../DSL.md) — no SPEC files, no
  source code, no fixtures, no other stories.
- The author received only a short creative brief (below) and wrote three
  files:
  - `<name>.story` — the story script itself.
  - `<name>.assert.json` — at least three machine-checkable assertions about
    the story's main beats (see "Assertions" below).
  - `<name>.notes.md` — **friction notes**: everything in `DSL.md` that was
    confusing, missing, or forced a workaround.

The friction notes are a deliverable, not an embarrassment. They are collected
into the batch's `AGENT-TEST-REPORT.md` and form the DSL v0.2 roadmap. A story
that compiles proves the language works; a note that says "I guessed here"
proves exactly where it doesn't — yet.

## The four stories

| Story | Scene | Brief |
|---|---|---|
| `morning-shift` | `worker-at-dawn` | The worker walks in from the left edge, stops mid-stage, thinks, then walks on to the right (optionally scaling down slightly, as if leaving). Beats: walk in → pause + think → walk out. |
| `the-approach` | `first-meeting` | The adult walks toward the kid and stops; the kid steps closer (walk or move); the adult waves (smooth); the kid waves back. |
| `hide-and-seek` | `first-meeting` | The kid walks off to the right edge; the adult looks (think), then walks after the kid; both end at rest together on the right side. |
| `the-farewell` | `first-meeting` | Both start together; the adult walks away to the left, turns (`face`) back, and waves; the kid waves back and stays. |

## Assertions

Each `<name>.assert.json` has the shape:

```json
{ "story": "<name>", "checks": [ ... ] }
```

A check is one of:

- `{ "t": <seconds>, "member": "<cast id>", "field": "x", "value": <number>, "tol": 1 }`
  — the member's sampled stage x at time `t` is within `tol` of `value`.
- `{ "t": <seconds>, "member": "<cast id>", "field": "pose", "poseId": "<pose id>" }`
  — the member's sampled pose at `t` equals the named library pose. Only
  meaningful at exact key times or during holds.
- `{ "t": <seconds>, "member": "<cast id>", "field": "ground" }`
  — the member stands exactly on the scene's ground line at `t`.

## Running the checker

The pack's checker is `scripts/story_check.mjs` (wired by the AGENT-TEST
batch; it follows the same build-output pattern as the other `scripts/*.mjs`
tools, so run it from the `character-builder/` directory after the project's
normal build step):

```sh
# Check every story in this pack (the default):
node scripts/story_check.mjs

# Check one story:
node scripts/story_check.mjs examples/agent-test/the-approach.story
```

For each story the checker:

1. Compiles the `.story` with the TypeScript compiler and requires **zero
   error diagnostics**.
2. Compiles it with the Rust compiler and requires the canonical JSON output
   to be **byte-identical** to the TypeScript output.
3. Samples the compiled story at every assertion time in the matching
   `.assert.json` and requires **every check to pass** — position and pose
   checks within their tolerance, ground checks exact.

Any failure is reported with the story name, the failing check, and the
expected vs. actual values. A story is not "in the pack" until the checker
passes it end to end; CI enforces the same gate (see `PARITY-AGENT-TEST.md`
at the project root).

To inspect a compiled story by hand, use the single-story compiler CLI:

```sh
node scripts/compile_story.mjs examples/agent-test/the-approach.story
```

## Watching the stories

Open `examples/agent-stories.html` in a browser (the viewer page wired by
the AGENT-TEST batch). It plays all four stories from this pack — pick a
story from the selector, use play/pause and the timeline scrubber, and
compare what you see against the brief table above and the story's own
assertions. When something on screen disagrees with the script, the script
is the source of truth: per the `DSL.md` authoring workflow (§10), you
iterate on the `.story` file only, never on compiled output.

For authoring or debugging a single script interactively, the DSL
playground (`examples/dsl-playground.html`) compiles and plays a pasted
script in the browser and shows line-numbered diagnostics.

## Adding a fifth story

Follow the same protocol the original four authors used — that discipline is
what keeps the pack meaningful as a test:

1. **Read only `DSL.md`.** Not this README's neighbours, not the SPEC files,
   not the source. If the guide alone doesn't tell you how to express a
   beat, that is a finding, not a licence to go reading code.
2. **Pick a brief and a scene** (`first-meeting` or `worker-at-dawn`), and
   write `<name>.story` in this folder, starting from a working script
   (e.g. the worked example in `DSL.md` §8) and modifying it.
3. **Write `<name>.assert.json`** with at least three checks covering the
   story's main beats — at minimum, verify where each moving member ends up
   (`x`), and add a `ground` check at a moment when a member must be
   standing still.
4. **Write `<name>.notes.md`** recording every point where `DSL.md` was
   unclear, incomplete, or wrong, and every workaround you used. Be
   specific: quote the section, say what you expected, say what you did
   instead. Honest friction is a success of this test, not a failure.
5. **Run the checker** (above) until the story passes with zero error
   diagnostics, byte-identical output from both compilers, and all of your
   own assertions green.
6. **Watch it** in `examples/agent-stories.html` and confirm the beats you
   asserted are the beats you see.
