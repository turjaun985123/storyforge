# the-rescue — author notes (DSL v0.2 showcase)

Read for this story: `SPEC-DSL-V02.md`, `DSL.md` (already the v0.2
guide), `SPEC-AGENT-TEST.md` (assertion format), and the P1/P2/P7
proposal entries in `AGENT-TEST-REPORT.md` for the v0.1 contrast.
Status: written, **UNVERIFIED — CI pending** (not compiled by me).

## The story in one line

The kid wanders right, the adult follows and catches up, the kid
turns at the sound, and the adult waves — the wave held a full
second so it reads as "I'm here, you're safe."

## How each v0.2 feature felt, against the v0.1 way

**Walk auto-facing (P7) — the biggest relief.** The kid's scene
facing is *left* and the whole first beat is the kid walking *right*
(700 → 880). In the agent-test batch this was the named moonwalk
trap: `hide-and-seek`'s author had to spot the trap from the guide's
warning and author a turn before the walk, and `the-farewell`'s
author flagged that the `face` statement has to precede the `walk`
*in file order* for the generated keys to carry it. Here I wrote no
facing statement at all before either walk — the kid's walk or the
adult's (340 → 760) — and both walkers simply face where they are
going. The one turn I *did* author (`at 8: kid face left`) is a
story beat — the kid turning toward the rescuer — not bookkeeping.
That is exactly the split you want: facing statements are now
acting, not plumbing.

**`pose … in <dur> smooth` (P1) — one line replaces a two-key
ritual.** The climax is `at 9: adult pose wave-right in 1 smooth`:
the adult arrives at the wave at t=9, easing through 8 → 9. In
v0.1, every agent-test author who wanted a smooth gesture arrival
hit the same wall — ease lives on the segment-*starting* key, and
the key before a post-walk pose is a generated (always-linear) walk
key, so `the-approach`, `the-farewell`, and `morning-shift` all had
to insert an intermediate pose key purely to carry the ease. The
`in` form says what I mean ("arrive at the wave, smoothly, over the
last second") and the compiler plants the ease-carrying key. This
was the single most repeated piece of friction in Batch 11 and it
is simply gone.

**`hold` (P2) — pauses are finally sayable.** Two uses, both
natural: `at 4: kid hold 1.5` (the kid waits at 880 while the adult
crosses the stage) and `at 9: adult hold 1` (the wave is held to
the end of the story). In v0.1 a hold was an unstated convention —
repeat the pose key near the end of the pause — which
`morning-shift`'s and `the-farewell`'s authors both had to infer
from the worked example, and `hide-and-seek`'s author noted the
leak it papers over (interpolation drifting across the gap). One
`hold` line each, and the assertion file can point at the hold
key's exact time (kid `rest` at 5.5, adult `wave-right` at 10) and
know the pose is pinned there.

## Friction that remains (honest)

- **The `in` collision rule still makes me do walk-key arithmetic.**
  The adult's walk ends at 7.5 and its generated keys sit at
  4.5/5.25/6/6.75/7.5, so `in 1` from t=9 (start key at 8) is safe —
  but `in 1.5` would have put the start key at 7.5, exactly on the
  final walk key, and v0.2 errors instead of merging. I had to
  enumerate the walk's key times by hand to pick the duration. A
  future version could let an `in` start key merge with a walk's
  *final* key (same instant the walk hands over to authored keys),
  which is the one collision that is almost always intended.
- **Beat timing is still absolute and manual** (P5, not in this
  batch): walk end = start + duration, hold end = t + dur, the
  arrival's start = t − dur — all computed by hand, as in v0.1.
- **`hold` repeats only the pose** (by design — x/facing carry
  forward). It read fine here, but an author who thinks of hold as
  "freeze everything" should know a same-time x/facing set by
  another statement still wins. The guide (§3.8) does say this;
  it just took a second read.

## Assertion coverage

8 checks: kid's arrival x=880 at the walk's end (3.5), kid grounded
mid-walk (t=2, a phase-0 walk key) and while waiting (5.5), kid's
held `rest` pose at the hold key (5.5), adult's arrival x=760 at
walk end (7.5), adult grounded mid-walk (t=6, phase-0 key), and
the adult's `wave-right` at both the arrival key (9) and the hold
key (10) — the last pair is what proves `in` and `hold` composed.
