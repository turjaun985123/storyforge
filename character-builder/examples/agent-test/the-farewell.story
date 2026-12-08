# the-farewell — adult and kid start together in first-meeting.
# The adult turns, walks away to the left, turns back, and waves.
# The kid stays put and waves back.

story the-farewell duration 10
scene first-meeting

# Both start together: adult at rest facing the kid (scene facing: right).
at 0: adult pose rest

# The adult turns away and walks off to the left (x 340 -> 140).
at 0.5: adult face left
at 1: adult walk to 140 over 3 cycles 2

# Arrived: turn back toward the kid and start a smooth rise into the wave.
# (One key carries pose + facing; its smooth shapes the segment after it.)
at 4.5: adult pose rest smooth facing right
at 5.5: adult pose wave-right

# Hold the wave, then settle smoothly back to rest.
at 8: adult pose wave-right smooth
at 9.5: adult pose rest

# The kid never moves (stays at the scene x, 700) and waves back.
at 6: kid pose rest smooth
at 7: kid pose wave-right
at 9: kid pose wave-right smooth
at 10: kid pose rest
