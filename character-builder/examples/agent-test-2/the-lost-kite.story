# the-lost-kite — 45s, 3 scenes (park -> home -> yard)
# There is no kite prop in the registry, so the kite itself is never
# drawn: it lives in the dialogue, the kid's raised pointing arm,
# and the jump of surprise when the wind takes it. See notes file.

story the-lost-kite duration 45

scene new park
ground 1450
sun 900 240 80 #FFD93D
prop tree as tree1 at 950 1450
prop bush as bush1 at 140 1450
cast regular-adult as adult at 350
cast kid as kid at 560

scene new home
ground 1500
prop house as house1 at 250 1500 scale 2.2
prop table as table1 at 720 1500
prop chair as chair1 at 850 1500
cast regular-adult as adult at 400
cast kid as kid at 640 facing left

scene new yard
ground 1480
prop tree as tree2 at 960 1480
prop fence as fence1 at 130 1480
prop bush as bush2 at 1010 1480 front
cast regular-adult as adult at 380
cast kid as kid at 600 facing left

# --- Scene 1: the park. The kite is up. ---
at 0: kid pose point-right
at 0: kid face joyful
at 0: adult pose rest
at 1: kid say "Look! It's flying!" for 3
at 5: adult say "Hold the string tight!" for 3
at 6: adult pose wave-right
at 8: adult pose rest

# The gust: a startled hop, then the string is gone.
at 10: kid pose jump
at 10: kid jump for 1 height 70
at 10: kid face surprised
at 10.5: adult face surprised
at 10.5: adult say "Oh no! The wind!" for 2.5
at 12: kid pose rest
at 12: kid face sad
at 13: adult say "Don't worry. We'll fix it." for 3

# --- Scene 2: home. Sad kid, adult repairs the kite at the table. ---
at 16: cut to home
at 16: kid place 640
at 17: kid say "My kite is broken..." for 3
at 18: adult pose think
at 18: adult face thinking
at 20: adult say "I can repair it. Wait here." for 3
at 21: adult face happy
at 21: adult pose crouch
at 24: kid walk to 480 over 2.5 cycles 2
at 27: adult pose rest
at 27: adult say "All fixed! Let's fly it again!" for 3
at 28: kid face happy

# --- Scene 3: the yard. The repaired kite flies again. ---
at 31: cut to yard
at 31: kid place 600
at 32: kid pose point-right
at 32: kid face joyful
at 33: kid say "It's flying again!" for 3
at 36: adult pose wave-right
at 36: adult face joyful
at 36: adult say "Up, up it goes!" for 3
at 39: kid pose jump
at 39: kid jump for 1 height 50
at 40.5: kid pose point-right
at 41: camera move to 600 1150 zoom 1.8 over 3 smooth
at 44: kid say "Thank you!" for 1
