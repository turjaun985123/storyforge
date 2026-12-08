story the-lost-kite duration 45
scene new park
ground 1450
sky #BFE7FF
groundcolor #8ED081
sun 880 260 90 #FFD93D
prop tree as tree1 at 900 1450
prop bush as bush1 at 150 1450
cast regular-adult as adult at 320
cast kid as kid at 560
cast elder as gran at 800 facing left
scene new home-yard
ground 1500
prop house as house1 at 240 1500 scale 2.2
prop lamp as lamp1 at 880 1500 front
cast regular-adult as adult at 400
cast kid as kid at 620
scene new park-evening
ground 1450
sky #FFD9A0
groundcolor #7CB668
sun 180 340 70 #FF9E4D
prop tree as tree2 at 920 1450
prop lamp as lamp2 at 120 1450 front
cast regular-adult as adult at 350
cast kid as kid at 600
cast elder as gran at 820 facing left

# Act 1 - the park: the kite flies, then the gust takes it
at 1: adult say "Hold it tight, the wind is picking up!" for 3
at 2: kid face happy
at 3: kid walk to 700 over 3 cycles 2
at 5: gran pose wave-right
at 7: adult walk to 420 over 2 cycles 1
at 8: gran pose rest
at 9: kid say "Look how high it flies!" for 2.5
at 10: camera move to 620 1000 zoom 1.3 over 2 smooth
at 11.5: kid face surprised
at 12: kid pose jump
at 12: kid jump for 1 height 110
at 12: adult face surprised
at 13: adult say "The string slipped!" for 2
at 14: kid face sad
at 14: kid pose rest
at 15: kid say "My kite is gone..." for 2.5

# Act 2 - home: a sad kid, and the adult has an idea
at 16: cut to home-yard
at 16: camera reset
at 17: adult walk to 520 over 2 cycles 1
at 18: kid walk to 780 over 2 cycles 1
at 19: adult face thinking
at 20.5: kid pose sit
at 22: adult say "Wait here. I have an idea." for 2.5
at 23.5: kid pose sit
at 25: kid pose rest
at 25: adult walk to 300 over 2 cycles 2
at 26: kid face worried
at 27.5: adult walk to 480 over 1.5 cycles 2

# Act 3 - the park at evening: the kite flies again
at 29: cut to park-evening
at 30: kid walk to 640 over 3 cycles 2
at 31: adult say "Look what I fixed!" for 2.5
at 33.5: kid face happy
at 34: adult face happy
at 34.5: gran face happy
at 34.5: gran pose wave-right
at 35: kid walk to 720 over 2 cycles 1
at 36: gran say "Fly it high, little one!" for 2.5
at 38: kid say "It flies again! Thank you!" for 3
at 39: camera move to 660 1050 zoom 2 over 3 smooth
at 42.5: kid pose wave-right
at 44: kid pose wave-right
