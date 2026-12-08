# the-birthday — showcase author notes (Agent 6/10, AGENT-TEST-3)

Written from DSL.md only, per the honesty protocol. No builds run;
everything below is guide-reading plus hand-checking against the
guide's own laws (walk pacing §7.4, clamp §3.10, step tracks
§3.11/§3.14, key-time pose checks §10).

## Beat list

Single built room scene `party-room` (ground 1560, `wall #F3D9C8`,
floor `#C89B6D` via `groundcolor`, window raised at (540, 1150)
scale 1.6, door at the left, a chair, a `front` rug at centre).
Cast: `adult` (regular-adult, x 300), `kid` (x 620, facing left),
`youngster` (x 850, facing left).

1. **0–3.5 — The greeting.** The adult starts holding the gift
   (`at 0: adult hold book`), says "Happy birthday!" [1, 3.5);
   the kid's face cuts to `surprised` at t = 2.
2. **4–7 — The approach and the zoom.** The adult walks 300 → 480
   (180 units ÷ adult stride 114.235 → round up to 2 cycles, over
   2). The camera glides from t = 5.5 to centre (480, 1160) at
   zoom 1.8, arriving exactly at the gift moment; the centre was
   checked against the §3.10 clamp box for zoom 1.8
   (x ∈ [300, 780], y ∈ [533.3, 1386.7]). The kid turns `happy`
   at 6.5.
3. **7 — THE GIFT.** `adult hold none` + `kid hold book` at the
   same t (the §3.14 give pattern). The kid cuts to `joyful` at
   7.5 and says "A book! Thank you!" [8, 10.5); the adult turns
   `happy` at 9.
4. **10.5–13 — Reset.** The adult walks back to 300 (the walk
   auto-turns it left, §5.2); the camera moves back to the full
   stage (540, 960, zoom 1) over [11, 13].
5. **14–20 — The celebration.** The kid dances `dance-a`/`dance-b`
   on alternating seconds **still holding the book**; the
   youngster dances in opposite phase; the adult `clap`s at 14,
   16, 18 (repeated key = sustained applause, §7.2). The
   youngster turns `joyful` at 15 and shouts "Best party ever!"
   [16.5, 18.5). At t = 16 all three sit on exact pose keys
   (kid `dance-a`, youngster `dance-b`, adult `clap`) — that is
   the dance-beat frame below. Everyone rests at 20.
6. **21–28 — The wish.** The kid hops (`pose jump` + `jump for 1
   height 90`, peak yOff −90 at 21.5), the adult says "Make a
   wish!" [24, 26), and at 26 the kid takes `pose think` **and**
   `face thinking` together (the §3.11 naming trap, used
   deliberately), then settles back to rest + `happy` at 28.
7. **30–45 — Final zoom and close.** The camera moves to the kid
   (620, 1160) at zoom 2 over [30, 32] and holds there to the
   end. The adult waves right and the youngster waves left at
   33 (both rest at 35, off-frame or at frame edge under the
   zoom — the zoom is the kid's). The kid says "Best birthday
   ever!" [38, 41), turns `joyful` at 40, waves with the free
   left hand at 42 (`wave-left`, because the right hand holds
   the book — the exact use §7.2 names for the pose) while the
   adult `bow`s; both rest at 44, story ends at 45.

## Frames pinned for adoption

- **Gift moment — t = 7.5:** the kid holds the book, face already
  `joyful`, the adult's hand empty, camera at the zoomed framing
  (480, 1160, zoom 1.8) it arrived at on t = 7.
- **Dance beat — t = 16:** all three members on exact pose keys —
  kid `dance-a`, youngster `dance-b`, adult `clap` — full stage,
  no caption active (the youngster's line starts at 16.5).
- **Final zoom — t = 43:** camera holding (620, 1160, zoom 2);
  the kid mid wave-left with the book in its right hand, `joyful`
  face, caption gone (the line ended at 41).

## Assert file

43 checks (brief asked ≥ 30): scene, x (incl. the mid-walk
x = 390 at t = 5, exact because walk x lerps at constant speed),
ground (incl. t = 22, just after the jump lands — deliberately
NOT at the 21.5 peak), pose at exact key times only, say/nosay,
camera (t = 0 default, t = 7 zoom arrival, t = 13 reset,
t = 40 final zoom), face as style ids, yoff at the jump peak,
hold (book with the adult before 7, with the kid from 7.5
through the dance to t = 44, `none` on the other side of the
hand-over).

## Guide friction found while authoring

1. **`happy` vs `joyful` cannot be distinguished by story_check.**
   §3.11's table shows they share all three style ids
   (happy-arc / grin / raised) and differ only in the mouth
   openness scalar; §10's `face` check asserts style ids only.
   So my asserts at t = 10/17/40 pass identically whether the
   script says `happy` or `joyful` — the celebration's headline
   expression is unverifiable by the checker. A scalar-aware
   face check (or an expression-id check kind) would close this.
2. **No facing check kind exists.** §10's table has no way to
   assert a member's facing, so the adult's auto-turn on the
   walk back (§5.2's turn law) — a behaviour the guide spends a
   full subsection on — cannot be pinned in an assert file.
3. **§1's prop count is stale.** §1 says "Props come only from
   the 15-kind registry (§6.3)", but §6.3's table and §12 list
   18 kinds since Batch 27 (`window`/`door`/`rug`). The §1
   hard-limits paragraph was not updated; a reader trusting §1
   would think the indoor kinds don't exist.
4. **No rule of thumb for a static camera centre's y.** §3.10
   gives the clamp law precisely, and the *follow* law supplies
   a `groundY − 400` target — but for a plain `set`/`move` on a
   standing member the guide never says how to pick y. I
   borrowed the follow law's −400 (→ 1160 in this room) and it
   works, but a static-framing worked example ("frame a standing
   member at zoom z") would save every author the derivation.
5. **Per-preset default faces are easy to get wrong in asserts.**
   §10's minimal example asserts the registry default
   (dot/smile/neutral) at t = 0 — correct for `kid`, wrong for
   `youngster`, whose own default (happy-arc/smile/raised) is
   only stated in §11's exporting prose, far from §10. A
   per-preset default-face line in §7.1's table would put the
   fact where an assert author looks.
6. **"Frames pinned for adoption" is not an author-facing
   concept.** The brief asked for three pinned frames; the
   guide's §11 documents frame *export* on an fps grid but
   never mentions adoption pinning, so I chose the three times
   above by beat logic (exact pose keys / camera arrivals) and
   recorded them here rather than in any file the guide defines.
7. **Short in-room walks have no worked example.** §7.4's rule
   (cycles ≈ distance / stride, round up) is clear, but every
   worked walk in the guide is a long cross-stage one; a 180-unit
   room crossing rounding 1.58 → 2 cycles felt fast on paper
   (2 cycles in 2 s = one cycle per second, the brisk end of
   "calm"). It compiles per the law; whether it *reads* calm is
   a preview judgement the guide can't settle.

What was NOT friction: the §3.14 give pattern (two statements,
one t) mapped 1:1 onto the gift beat; the room block (wall,
indoor floor default, raised window) worked exactly as §6.3's
Interiors paragraph describes; and the dance poses' "repeat the
key / alternate every ~1 s" guidance in §7.2 was enough to
choreograph the whole celebration without inventing anything.
