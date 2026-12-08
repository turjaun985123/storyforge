story grandpas-garden duration 45

# Act 1 set: the garden in the morning — bare beds, a seed box, two gardeners.
scene new garden-morning
ground 1500
sky #BFE7FF
groundcolor #8ED081
sun 880 260 90 #FFD93D
prop house as house1 at 240 1500 scale 2.2
prop fence as fence1 at 900 1500
prop bush as bush1 at 770 1500 scale 0.8
prop box as seedbox at 505 1500 scale 0.5
cast elder as grandpa at 430
cast kid as kid at 580 facing left

# Act 2 set: the same garden, weeks later — a sprout, a young tree, greener grass.
scene new garden-growing
ground 1500
sky #CDEAC0
groundcolor #74C365
sun 880 300 80 #FFD93D
prop house as house1 at 240 1500 scale 2.2
prop fence as fence1 at 900 1500
prop bush as bush1 at 770 1500 scale 1.1
prop bush as bush2 at 170 1500 scale 0.7
prop tree as tree1 at 850 1500 scale 0.9
cast elder as grandpa at 430
cast kid as kid at 580 facing left

# Act 3 set: the garden grown — a tall tree, full bushes, warm afternoon light.
scene new garden-grown
ground 1500
sky #FFE3B3
groundcolor #74C365
sun 160 320 85 #FFB347
prop house as house1 at 240 1500 scale 2.2
prop fence as fence1 at 900 1500
prop tree as tree1 at 850 1500 scale 2.1
prop bush as bush1 at 770 1500 scale 1.4
prop bush as bush2 at 170 1500 scale 1
prop rock as rock1 at 960 1500 scale 0.8
cast elder as grandpa at 430
cast kid as kid at 580 facing left

# Act 1 — planting the seed.
at 1: grandpa say "Today we plant a tiny seed." for 3
at 4.5: kid say "It's so small!" for 2
at 8: grandpa pose kneel in 1.5 smooth
at 8: kid pose crouch in 1.5 smooth
at 9.5: grandpa say "In it goes, little one." for 2.5
at 12.5: kid face happy
at 13: kid say "Now we just wait?" for 1.5
at 14: grandpa pose rest in 1.5 smooth
at 14: kid pose rest in 1.5 smooth

# Act 2 — time passes; the garden is growing.
at 15: cut to garden-growing
at 16: kid face surprised
at 16.5: kid say "Look! A sprout!" for 2
at 19: grandpa say "Patience grows gardens." for 2.5
at 22: kid walk to 700 over 2 cycles 2
at 25: kid walk to 580 over 2 cycles 2
at 27: grandpa face thinking
at 29: grandpa face neutral

# Act 3 — the garden, grown.
at 30: cut to garden-grown
at 31: kid face joyful
at 31: kid pose jump
at 31: kid jump for 1 height 90
at 33: kid pose rest
at 33: kid say "It's a real garden now!" for 2.5
at 36: grandpa walk to 500 over 2 cycles 1
at 39: kid walk to 660 over 2 cycles 2
at 40: camera move to 580 1150 zoom 1.3 over 4 smooth
at 41: grandpa face happy
at 41.5: grandpa say "Small seeds, big shade — that's how gardens and grandchildren grow." for 3.5
