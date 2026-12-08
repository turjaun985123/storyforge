# the-approach — first-meeting: the adult walks over to the kid,
# the kid steps closer, the adult waves, and the kid waves back.
# Authored from DSL.md only (StoryForge DSL v0.1).

story the-approach duration 11
scene first-meeting

# The adult's scene pose is wave-right, so pin it to rest at t = 0 first.
at 0: adult pose rest

# Beat 1: the adult walks toward the kid (scene x 340 -> 520) and stops.
# The kid is at x 700, so the adult stops short of the kid's spot.
at 0.5: adult walk to 520 over 3 cycles 2

# Beat 2: the kid steps closer (700 -> 610), meeting the adult.
at 4: kid walk to 610 over 1.5 cycles 1

# Beat 3: the adult waves smoothly. The smooth sits on this rest key
# because ease shapes the segment that STARTS at the key carrying it:
# the rise into the wave is the 6 -> 7.5 segment.
at 6: adult pose rest smooth
at 7.5: adult pose wave-right

# Beat 4: the kid waves back, again with the smooth on the earlier key
# so the kid's rise (8 -> 9.5) is the smooth one.
at 8: kid pose rest smooth
at 9.5: kid pose wave-right

# The adult settles back to rest; the smooth on the 10s key shapes the
# settle segment 10 -> 11. The kid is still waving as the story ends.
at 10: adult pose wave-right smooth
at 11: adult pose rest
