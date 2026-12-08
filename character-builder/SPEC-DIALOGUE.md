# Character Builder — Batch 13: DIALOGUE (say + captions)

Stories gain speech. One verb, one data model, captions in every player.

## Data model (story layer)
```ts
interface DialogueLine { memberId: string; text: string; start: number; duration: number }
interface StorySpec { ...; dialogue: DialogueLine[] }   // sorted by (start, memberId); [] when none
```
- `sampleStory` output gains `dialogue: DialogueLine[]` — the lines ACTIVE at t
  (start <= t < start + duration), in story order.
- Validation (validateStory): member exists; text non-empty after trim;
  duration > 0; start >= 0; start + duration <= story.duration + 1e-9;
  SAME-member lines never overlap (different members may overlap — the
  caption renderer stacks/shows the latest; see player law).
- Serialize round-trip includes dialogue exactly.

## DSL verb
```
at <t>: <member> say "<text>" for <dur>
```
- Text is a double-quoted string; escapes: `\"` and `\\` only; no newlines.
- Compilation: appends {memberId, text, start: t, duration: dur}; same-member
  overlap with an existing line → error diagnostic naming both lines;
  end beyond story duration → error. Dialogue does NOT touch member tracks
  or tracked state. Output sorted by (start, memberId) regardless of file
  order (canonical).
- v0.1/v0.2 scripts without `say` compile byte-identically (dialogue: []).

## Player law (all HTML players)
- Caption bar: bottom of the stage, above the ground area: a rounded dark
  bar (semi-transparent black), white text, the ACTIVE line's text; when two
  members' lines overlap, show the one with the LATEST start (tie: later in
  story order). Speaker name prefix: `<memberId>: ` in a muted colour span.
- No active line → no bar. Rendering only; sampling/geometry untouched.

## Fixture
dialogue-golden.json: (a) the-wave script + 3 say lines (script pinned) with
the full expected StorySpec (story-golden the-wave + dialogue array);
(b) sampling table: active lines at t = 0, 1, 2.75, 4, 6 for that story;
(c) error cases: same-member overlap, say past duration end, empty text,
unterminated string (parser).
