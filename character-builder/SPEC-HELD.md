# Character Builder — Batch 26: HELD PROPS

Characters can now hold a prop in the right hand. The Batch 22/23
backlog's held-object gap, in its smallest honest form.

## Model
- `Keyframe.hold?: string` — a prop kind id, or the string `"none"`
  is NOT stored: the DSL `hold none` writes `hold: null`… canonical
  shape: `hold?: string | null` where a present string = holding that
  kind, `null` = explicitly empty-handed, absent = no change. Hold is
  a STEP track like facing/face: resolution carries the latest hold
  key's value forward; before any hold key, the member holds nothing.
  The sampled member gains `hold: string | null` (null when nothing
  held — always present on sampled output once the story has tracks?
  NO: sampled member carries `hold` only when a hold key is in effect
  OR a null was set… simpler and pinned: sampled `hold` is present
  iff at least one hold key exists at or before t, with its resolved
  value (string or null). Stories without hold keys sample exactly as
  before (regression).
- Validation: a hold value that is not a registry kind id is an error
  at DSL compile time (unknown prop kind error family) and in story
  validation where hold keys are checked.

## Render
The held prop draws as part of the member, immediately AFTER the
member's hand entries in the render list, as one entry
`held:<kind>` whose primitives are the kind's registry primitives
transformed: scale s = 0.55 × member scale; anchor = the member's
sampled RIGHT hand anchor point (handAnchorR, stage space); facing
mirror applies around the anchor (lx → facingSign · lx); stage point
= (anchorX + facingSign · lx · s, anchorY − ly · s) — the prop's
local bottom-centre sits at the hand. SVG renderer + all players
draw it identically (players already place props from primitives).

## DSL
- `at <t>: <member> hold <kind>` — writes {hold: kind} on the key at
  t (merges with other fields at the same t under the usual
  field-disjoint law; two different holds at one t = conflict).
- `at <t>: <member> hold none` — writes {hold: null}.
- A "give" is two statements at the same t (giver hold none, receiver
  hold <kind>) — the guide says so explicitly.

## Example — the-gift (pinned shape)
first-meeting stage, 10s: adult holds a book from t=0 (`at 0: adult
hold book`), walks to the kid (move), at 5 both statements exchange
the book, kid holds it, kid face happy at 5.5, kid says "Thank you!"
at 6 for 2, adult waves at 7. story_check ≥10 checks incl. hold
sampling via a NEW `hold` check kind in story_check (member + kind or
none at t). ONE adopted frame: t=6.5 (kid holding the book, caption
visible).
