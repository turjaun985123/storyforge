# Character Builder — Batch 22: FIRST EPISODES (agent test round 2 + showcase)

The library is feature-complete for stories. This batch proves it the
Batch-11 way: fresh agents who may read ONLY DSL.md write full episodes,
and one showcase episode is gated end-to-end.

## Author agents (4)
Each reads ONLY DSL.md (plus their brief) and delivers in
examples/agent-test-2/: a .story, a .assert.json (story_check format,
≥10 checks covering their key beats), and a .notes.md (friction +
what they wanted to express but couldn't). Honesty protocol from
Batch 11 applies: story edits after the fact only for author error or
brief violation, never to dodge a compiler bug; bugs found are reported,
not worked around silently.

Briefs (all 9:16 stories, stickman cast from the 6 presets):
- A "the-lost-kite" (45s, 3 scenes): kid flies a kite in the park with
  adult; wind takes it (jump + surprised); cut home, kid sad; adult
  returns with a repaired/new kite; happy ending, camera zoom on the
  final beat.
- B "first-day" (40s, 2 scenes): kid worried at home, walks to school
  (custom scene), meets a new friend (second kid-scale character via
  another preset), faces change worried → happy.
- C "the-rainy-day" (40s, 2 scenes): two characters stuck inside, bored
  (sleepy/worried faces), one has an idea (thinking → happy), indoor
  game with a jump; ends joyful.
- D "grandpas-garden" (45s, 3 scenes): elder + kid plant a seed
  (crouch/kneel poses), time passes (cut), garden grown (props), kid
  joyful; elder says the closing line.

## Showcase episode (gated)
"the-lost-kite" is ALSO the showcase: the coordinator-side showcase
version lives at examples/showcase/the-lost-kite.story (authored by a
dedicated agent with full spec access — it may differ from author A's
version; A's stays untouched as agent-test evidence). The showcase must
use: 3 scenes, ≥6 dialogue lines, ≥4 expression changes, a walk in each
scene, one jump, one camera move + one zoom, ≥3 characters… if the kite
needs a prop-like presence, use existing prop kinds creatively (kite ≈
box? no — a kite is not in the prop registry; the story must not invent
props. The kite can be carried by dialogue + a jump/reach beat. Record
this as a language gap in the report: no custom props / no kite prop.)
Gates: compile parity (TS/Rust/CLI + both inline pages), story_check
≥20 checks, samples at the act boundaries, and THREE adopted SVG frames
(the wind gust beat, the sad home beat, the final zoom beat — exact
times chosen by the showcase author and pinned in the fixture).

## Friction loop
All 4 notes files + a fresh cold review of DSL.md are classified into:
compiler bugs (fix in the batch's fix round), guide gaps (DSL.md edits),
language gaps (proposals for later batches — e.g. custom props). The
classification lands in AGENT-TEST-2-REPORT.md. The inline corpus in
compare_inline grows by the 4 agent stories + showcase (expected outputs
from this batch's fixture).
