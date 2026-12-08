# the-rescue — DSL v0.2 showcase story.
# Uses all three v0.2 features naturally:
#   1. walk auto-facing (P7): the kid's scene facing is LEFT, and no
#      facing statement is authored before either walk — both walks
#      turn their walker toward the direction of travel on their own.
#   2. pose ... in <dur> smooth (P1): the adult ARRIVES at wave-right
#      at t=9; the smooth transition travels 8 -> 9.
#   3. hold (P2): the kid's waiting pause and the adult's held wave
#      are each one line instead of the v0.1 duplicate-key pattern.
#
# Story: the kid wanders off to the right. The adult follows, the kid
# turns at the sound, and the adult waves — held a full second so the
# kid (and the audience) cannot miss it.

story the-rescue duration 10
scene first-meeting

# Pin the adult to rest: the scene authors the adult already waving,
# and this story needs the wave saved for the end.
at 0: adult pose rest

# The kid (scene x 700, scene facing left) walks RIGHT to 880.
# No facing statement anywhere before this line: in v0.1 this was
# the moonwalk trap; v0.2 auto-facing turns the kid right.
at 0.5: kid walk to 880 over 3 cycles 2

# The kid settles at 880, then waits there while the adult comes.
at 4: kid pose rest
at 4: kid hold 1.5

# The adult walks over to the kid (340 -> 760, stopping beside the
# kid at 880). Again no facing statement: auto-facing applies.
at 4.5: adult walk to 760 over 3 cycles 2

# The kid hears the adult arrive and turns to face them.
at 8: kid face left

# The rescue wave: the adult ARRIVES at wave-right at t=9, easing
# smoothly through the 8 -> 9 segment (v0.2 `in` sugar — no manual
# ease-carrying hold key needed before it).
at 9: adult pose wave-right in 1 smooth

# ...and the wave is held for a full second, to the end of the story.
at 9: adult hold 1
