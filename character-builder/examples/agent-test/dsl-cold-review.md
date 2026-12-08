# DSL.md — Cold Review (AGENT-TEST Batch 11, Agent 6)

Method: read `DSL.md` only, start to finish, as a new agent who has never
seen the repo. Every finding below is a place where I had to guess, where
two readings were possible, or where a question I would need answered to
write a story is simply not addressed. Each finding names the DSL.md
section and suggests a one-line clarification. No story was written and
no other file was read.

Severity key: **S** = could make me produce a wrong or uncompilable
story, or blocks me entirely · **A** = ambiguity I could guess at, but
might guess wrong · **M** = minor / cosmetic.

---

## A. Getting started at all

1. **[S] §10 step 2 — No compile command exists in the guide.**
   "Compile with either compiler (TypeScript or Rust…)" — but no command,
   binary name, script name, or invocation is given anywhere, and §1/§10
   never say where the output goes (stdout? a `.json` file? a return
   value?). A new agent literally cannot run step 2 from this guide.
   *Clarification: add the exact command(s), e.g. "`node …/compile.js
   <file.story>` prints the StorySpec JSON to stdout".*

2. **[A] §1 / §10 — Output format and filename relationship unstated.**
   Is the compiled output JSON on disk, and must the `.story` filename
   match the `story <name>` inside it?
   *Clarification: "The compiler emits StorySpec JSON; the file name need
   not match the story name." (Or state the real rule.)*

3. **[A] §2 / §3.1 — Must `duration` be > 0? Can it be fractional?**
   `duration 0`, `duration -5`, and `duration 2.5` are never ruled on.
   *Clarification: "duration is a positive decimal number of seconds."*

## B. Lexical rules

4. **[A] §2 — Case sensitivity never stated.**
   Are `Pose`, `REST`, `Left`, `AT` errors, or accepted? Pose/member ids
   are shown lowercase-hyphenated, but the guide never says matching is
   case-sensitive.
   *Clarification: "All keywords and ids are lowercase and case-sensitive;
   `Rest` is an unknown pose."*

5. **[M] §2 — Number syntax edge cases.**
   Are `.5`, `1.`, `-3`, `1e3` legal numbers? Negative `at` times are
   presumably out of range, but the lexical form is never pinned.
   *Clarification: "Numbers are digits with one optional decimal point;
   no sign, no exponent." (Adjust to the real lexer.)*

6. **[M] §2 — "First statement" vs leading comments/blank lines.**
   §3.1 says `story` must be the first statement; §2 says comments and
   blank lines are ignored. A file starting with a `#` comment is
   probably fine, but a cold reader has to infer that "statement"
   excludes comment lines.
   *Clarification: "Comments and blank lines may precede the `story`
   header; `story` must be the first non-comment line."*

7. **[M] §2 — Colon attachment.**
   The examples glue the colon to the time (`at 1.5:`). Since "tokens are
   separated by whitespace", is `at 1.5 : adult …` legal? Never shown.
   *Clarification: "The colon is its own token; whitespace around it is
   insignificant." (Or: "the colon must touch the time.")*

8. **[A] §2 — Out-of-stage x values are never ruled on.**
   §2 defines x on a 1080-wide stage, but no section says whether
   `place -50`, `move to 1200`, or `walk to 2000` are errors, warnings,
   or legal (character partly/fully off-stage). §9's error table has no
   x-range row. Several natural stories (walk off and exit) hinge on this.
   *Clarification: "x may be any number; members may stand partly or
   fully off-stage." (Or give the enforced range.)*

## C. Verb-by-verb gaps

9. **[A] §3.2 — `pose` suffix order.**
   The grammar pins `[smooth] [facing …]`. Is
   `pose rest facing left smooth` a compile error or also accepted?
   *Clarification: "Suffixes must appear in the order shown: `smooth`,
   then `facing`." (Or "in either order".)*

10. **[M] §3.2 / §4 — `smooth` on a member's last key is silently inert.**
    Ease shapes the segment *starting* at its key; a `smooth` on the
    final key shapes nothing. The guide never says this is a no-op
    rather than an error, so an author may think it smooths the arrival.
    *Clarification: "`smooth` on a member's last key has no effect and is
    not an error."*

11. **[A] §3.2 — No `linear` keyword.**
    The grammar offers only `[smooth]`. Writing `pose rest linear`
    (a natural guess, since §4 names the default `linear`) is presumably
    an unknown-token error, but this is never stated.
    *Clarification: "There is no `linear` suffix; omitting `smooth` means
    linear."*

12. **[S] §3.3 — `move`'s start key: "current x" in which order?**
    §3.3 says the start key carries "the member's current x" without
    saying current *when*. §5.2 pins file-order tracking for `walk`, but
    §3.3 never imports that rule: if statements are out of time order
    (§5.1 explicitly allows this), does the move start from the x of the
    preceding statement in the file, or the member's x at time `t`?
    These differ exactly in the out-of-order case the guide blesses.
    *Clarification: "A move's start x is the member's tracked x in file
    order, exactly as for `walk` (§5.2)."*

13. **[A] §3.3 — After a `move`, is tracked x the destination?**
    §5.2 lists `move` among the statements that establish tracked x for
    a later `walk`, but never says the tracked value is the move's *end*
    x rather than its start x.
    *Clarification: "After a `move`, the member's tracked x is the
    move's destination x."*

14. **[A] §3.3 / §9 — Is `over 0` legal for `move`?**
    The > 0 rule is stated for `walk` (§5.2, §9 "Bad walk parameters")
    but never for `move`. An instant move would duplicate `place`, so
    the answer matters for diagnostics.
    *Clarification: "`move` also requires `over` > 0; use `place` for an
    instant jump." (Or state that 0 is legal.)*

15. **[A] §3.4 — `walk` has no `facing` suffix, and the workaround's
    ordering is fragile.**
    To change facing for a walk I must author `place`/`face` *before the
    walk line in the file* (§5.2 file-order tracking). A `face` at the
    same `t` as the walk but written after it in the file presumably
    does **not** affect the walk keys — the guide never warns about
    this file-order trap for `face` the way it does for `place`.
    *Clarification: "A `face` only affects a `walk` if the `face` line
    appears earlier in the file than the `walk` line."*

16. **[A] §3.5 — The `face` explanation invites a misreading.**
    "Keeps its old facing up to `t` and the new facing from `t` on" is
    immediately followed by the segment law ("each segment takes the
    facing of the key that starts it"). Read strictly together they
    agree, but a cold reader can easily take the parenthetical to mean
    the facing flips at the *previous* key. One worked micro-example
    (keys at 1 and 3, `face` at 3, what is shown at t = 2?) would kill
    the ambiguity.
    *Clarification: add "Example: keys at t = 1 (right) and a `face left`
    at t = 3 — the member faces right on [1, 3) and left from 3 on."*

17. **[A] §3.6 / §9 — Is out-of-range `scale` fatal?**
    §3.6 says the range is "enforced at validation"; §9's intro says any
    error means no output; the §9 table calls the scale finding a
    "validation diagnostic" — a different word from every other row's
    "error". Whether a bad scale blocks compilation or merely warns is
    genuinely unclear (see also finding 24).
    *Clarification: "Scale outside 0.3..3 is a compile error; no story
    is produced." (Or "…is a warning; the story still compiles.")*

18. **[M] §3.7 — What `place` does *not* reset is unstated.**
    A `place` key carries x, optional facing, and the scene pose. Does
    it leave scale untouched (carry-forward), and if `facing` is
    omitted, does the key carry the tracked facing or no facing at all?
    §5.1's general carry-forward probably covers it, but `place` reads
    like a reset verb, so the doubt is real.
    *Clarification: "`place` changes only x (and facing, if given); scale
    and all other fields carry forward as usual."*

## D. Key algebra: merging, generated keys, overlaps

19. **[S] §5.1 — Do compiler-generated keys participate in merging and
    conflict detection?**
    `move` generates keys at `t` and `t + dur`; `walk` generates
    `4n + 1` keys. If an authored statement lands exactly on a generated
    key's time — e.g. `at 3.5: kid pose step` where 3.5 is a walk key
    carrying a pose — do they merge (disjoint fields), conflict (both
    set `pose`), or does the authored key silently win/lose? The merge
    rule in §5.1 is phrased only over "two statements". Authoring
    anything that touches a walk/move at a boundary requires guessing.
    *Clarification: "Generated keys merge with authored keys at the
    same t under the same disjoint-field rule; a field clash with a
    generated key is an error at the authored statement's line." (Or
    state the real rule.)*

20. **[A] §5.1 — Identical duplicate statements: error or merge?**
    §9's conflict row is two *different* poses at one t. Two identical
    statements (`at 2: kid pose rest` twice) set the same field to the
    same value — error, or harmless? Unstated.
    *Clarification: "Repeating the same field with the same value at the
    same t is also an error." (Or "…merges silently.")*

21. **[A] §5.1 — Ease in merging.**
    If a `pose … smooth` and a `face` merge at one t, the merged key
    carries the ease — fine. But if two statements at one t both imply
    an ease (e.g. a `move … smooth` start key and a `pose … smooth` at
    the same t), is that a conflict on the `ease` field? §5.1 lists
    ease as a key field, so presumably yes, but no example covers it.
    *Clarification: add ease to the §9 conflict row's wording: "both set
    `pose` (or `x`, `facing`, `scale`, `ease`) at t = 2".*

22. **[A] §5.2 — A `face` (or `pose`) in the middle of a walk's time
    span.**
    Walk keys carry the walk's facing on *every* generated key. If I
    author `face right` at a t inside the walk span, the step law gives
    me that facing only until the next walk key, which reimposes the
    walk's facing. The guide never says mid-walk statements are
    overridden this way, nor whether overlapping a `move`/`walk` with
    another `move`/`walk` for the same member is an error or just
    interleaved keys.
    *Clarification: "Statements inside a walk's span still create keys,
    but later walk keys reassert the walk's pose/facing; overlapping
    walks are not an error." (Adjust to the real semantics.)*

23. **[M] §5.1 — Hold-key insertion vs a first key that is a `move`
    start.**
    If a member's earliest statement is `at 2: … move …`, the move
    already creates a key at t = 2, and §5.1 inserts `{t: 0}`. Fine —
    but does the inserted hold key's x (scene x) then become the move's
    start x, or does the move's own start key (tracked x) govern?
    Interacts with finding 12.
    *Clarification: covered by answering finding 12 in §3.3; one
    sentence there suffices.*

## E. Diagnostics and validation

24. **[S] §9 / §10 — Do warnings exist?**
    §9 says compilation "collects all errors" and §10 says "treat any
    diagnostic as fatal", yet §9 also says "the exact wording comes
    from the compiler" and §3.6 introduces "validation" as a separate
    stage. A cold reader cannot tell whether the diagnostic stream has
    severities (warning vs error) and whether a warning-only compile
    produces a story. This decides how an author agent reacts to
    output.
    *Clarification: "v0.1 has only errors: any diagnostic means no
    output." (Or define the severities and which ones block.)*

25. **[A] §9 — Diagnostics for things the table doesn't cover.**
    The table is good, but silent on: missing `scene` header entirely
    (vs duplicate), an `at` statement before the `scene` header, a
    second `story` header after statements, and an empty file. A cold
    reader must guess whether these are diagnosed or crash/misbehave.
    *Clarification: add rows: "Missing `scene` header", "`at` before
    `scene`", "Empty file — line 1: expected `story …`".*

26. **[M] §9 — The example diagnostic's "(known: …)" list.**
    The sample message lists known poses. Do unknown-member and
    unknown-scene diagnostics also list the known ids? The table's
    right column implies yes for members ("cast ids are `adult`,
    `kid`") but the format is only exemplified for poses.
    *Clarification: "Unknown-id diagnostics always list the legal ids
    for that slot."*

## F. Scenes, poses, and expectations

27. **[A] §6 — "Waves forever" misdescribes a static pose.**
    The §6 note says an `adult` with no statements "waves forever".
    But §7.2 defines poses as frozen whole-body configurations and
    §5.1 says the member "holds its scene state" — so the adult stands
    with a raised arm, motionless; nothing oscillates. An author
    expecting an animated wave will write the wrong story.
    *Clarification: "…holds the frozen `wave-right` pose (arm raised,
    not animated) for the whole story".*

28. **[A] §7.2 — `wave-right` on a left-facing member.**
    Turning mirrors the whole character (§3.5). So is the raised arm
    the character's anatomical right (viewer's left after mirroring),
    or the viewer's right? The pose name invites the question and the
    guide never answers it.
    *Clarification: "Pose names are in character space: on a left-facing
    member, `wave-right` raises the arm on the viewer's left." (Or the
    real rule.)*

29. **[A] §7.2 — `sit-prep` is documented against a prop that doesn't
    exist.**
    "The scene must supply a seat at the right height" — but §1 says
    v0.1 has no props, and neither §6 scene mentions a seat. So
    `sit-prep` in either built-in scene leaves the member perched on
    air at ground level. The guide should say so plainly, or authors
    will use it expecting a chair.
    *Clarification: "Neither built-in scene contains a seat; `sit-prep`
    reads as a crouch/perch in mid-air — use with care."*

30. **[M] §7.2 — `step` vs walking in place.**
    §7.2 warns `step` is a frozen stride, not a walk. It doesn't say
    what `step` + `move` looks like (gliding mid-stride, legs frozen) —
    a combination a cold author will plausibly try for "walking".
    *Clarification: "`step` under a `move` glides with frozen legs; for
    stepping legs you must use `walk`."*

31. **[M] §6 — Scene x is where on the character?**
    Cast x values (340, 700, 540) are "scene x", and §5.4 says members
    are ground-snapped, but the guide never says x is the member's
    ground point / centre — §3.6's "scaling is about the member's
    ground point" is the only hint. An author placing two members "100
    units apart" can't tell what the 100 measures between.
    *Clarification: "A member's x is its ground point (the point between
    its feet); distances between members are ground-point distances."*

32. **[M] §6 / §7.1 — Elder, round-belly-dad, tall-slim presets are
    unreachable.**
    §7.1 documents six presets, but the two scenes cast only
    regular-adult, kid, and broad-worker. A cold reader may waste time
    trying to cast `elder` before re-reading §7.1's caveat. The caveat
    exists; it deserves bolding or a "not castable in v0.1" column.
    *Clarification: mark the three uncast presets "not used by any
    v0.1 scene".*

## G. Small leftovers

33. **[M] §5.1 — Story with no `at` statements at all.**
    §5.1 covers a *member* with no statements; the whole-file case (a
    static scene for the full duration) is presumably legal but never
    said.
    *Clarification: "A story with no `at` statements is legal and renders
    the scene, static, for `duration` seconds."*

34. **[M] §2 — Story-name character set vs member/pose ids.**
    The name charset (letters, digits, `-`, `_`) is given for the story
    name only. Whether member ids in statements could ever contain
    other characters is moot (they're fixed by the scene), but the
    guide could say ids are matched literally as shown in §6/§7.
    *Clarification: "Member and pose ids are matched literally; use the
    exact spellings in §6 and §7.2."*

35. **[M] §4 — Can `move`'s ease be overridden by a later key at its
    start time?**
    A `pose … smooth` authored at the move's start t merges with the
    move's start key; if the move was not `smooth` and the pose was
    (or vice versa), which ease survives? Same gap as finding 21, from
    the author's side.
    *Clarification: covered by finding 21's sentence.*

---

## The three most serious

1. **Finding 1 (§10) — there is no compile command.** The workflow
   section tells me to compile but never how: no command, no output
   location. Everything else in the guide is moot until this exists.
2. **Finding 19 (§5.1) — generated-key merging is undefined.** Any
   story that touches a `walk`/`move` at a boundary time (a very
   natural thing to write: pose exactly when the walk ends) depends on
   rules the guide doesn't state.
3. **Finding 24 (§9/§10) — diagnostic severity is undefined.** I cannot
   tell whether a "validation diagnostic" (e.g. scale, finding 17)
   blocks output or not, which decides whether my compile succeeded.

Runner-up: finding 12 (§3.3) — `move`'s "current x" is undefined for
the out-of-order statements §5.1 explicitly permits.
