story hide-and-seek duration 12
scene first-meeting

# The kid starts where the scene put them (x 700) but facing left,
# so turn them around first: they walk toward the right edge facing right.
at 0: kid face right
at 0.5: kid walk to 950 over 3 cycles 2
# The kid arrives at 3.5 and settles to rest while waiting.
at 4.5: kid pose rest

# The adult starts at rest (with no key the scene pose would wave forever),
# pauses to think while the kid walks off, then walks after them,
# ending beside the kid on the right side.
at 0: adult pose rest
at 1.5: adult pose think
at 4: adult pose rest
at 4.5: adult walk to 880 over 3.5 cycles 3
at 9: adult pose rest
