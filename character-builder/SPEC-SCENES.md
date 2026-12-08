# Character Builder — Batch 20: MULTI-SCENE STORIES (scene cuts)

Every story so far lives in one scene. Real episodes cut between places.
This batch adds multiple scenes per story with hard cuts.

## Model (TS canonical, Rust mirrors)
- `StorySpec.scenes?: SceneCut[]` where `SceneCut { t: number, scene:
  SceneSpec }`. Present only when a story has 2+ scenes; the list is
  sorted by t, starts at t=0, and its first entry's scene EQUALS
  `StorySpec.scene` (the opening scene stays in the legacy field for
  back-compat — single-scene stories keep `scenes` absent and every byte
  identical).
- Sampling: the active scene at time t is the last cut with cut.t ≤ t.
  Members are sampled within the active scene only. Member tracks are
  GLOBAL and absolute-time: a member's pose/x/face/facing/yOff at time t
  comes from their track at t regardless of cuts — state carries across
  a cut naturally. A member absent from the active scene is not drawn
  (their track still resolves if they return later).
- Dialogue and camera remain global (unchanged). The active scene's name
  surfaces in the sampled frame (frame.sceneName or equivalent — follow
  how the sampler exposes scene data; the checker needs it).
- Scene identity: every scene has a name — custom scenes use their
  authored name; example scenes use the example id.

## DSL
- Multiple scene blocks before the statements: each block is either
  `scene <example-id>` or the `scene new <name>` block form (ground /
  sky / groundcolor / horizon / sun / prop / cast lines as in v0.3).
  Block names must be unique (duplicate = error). The FIRST block is the
  opening scene.
- `at <t>: cut to <scene-name>` — a story-level statement (no member).
  t must be > 0 (a cut at 0 is an error: the first block already opens).
  Unknown name = error listing the defined scenes. Two cuts at the same
  t = conflict error. Cutting to the currently-active scene is legal
  (a re-cut; it re-enters the scene — members use their global tracks).
- Track statements may reference any member defined in ANY scene;
  unknown-in-all-scenes members keep the existing unknown-member error.
- Canonical JSON: `scenes` emitted after `scene` when present, cuts in
  time order, each `{t, scene}` with the scene in canonical scene form.

## Example + gates
- `examples/v06/the-outing.story`, duration 12:
  - Scene `home` (custom): ground 1500, house prop back, cast adult at
    400, kid at 620.
  - Scene `park` (custom): ground 1450, sky/groundcolor greens, tree +
    bush props, cast adult at 300, kid at 480.
  - at 1: adult say "Let's go to the park!" for 2; at 3: kid face happy;
    at 6: cut to park; at 7: kid walk to 700 facing right; at 10: adult
    say "Lovely day!" for 1.5.
- Samples pinned at t = 0, 5.9, 6, 8, 11: active scene name (home, home,
  park, park, park), member presence, kid x at 8 (mid-walk in park),
  kid face happy at 8 (carried across the cut — the state-carry pin).
- story_check gains a `scene` check kind {t, field:'scene', value}.
- One new SVG golden frame: the-outing t=8 (park scene, kid mid-walk) —
  adoption protocol.
- Regression: every single-scene story compiles/samples byte-identically
  (scenes absent).
