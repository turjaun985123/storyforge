# gran-in-the-garden — Agent Test Round 3, Author D
# Three scenes: kitchen (room) -> garden (outdoors) -> parlour (evening room).
# Gran (elder), kid and young (youngster) start in the kitchen; the garden
# casts only gran and kid; the parlour brings all three back together.
# The kid holds the watering-can outdoors, kneels to water the flowers,
# and gran's line at t=13 is still running when the story cuts at t=14.

story gran-in-the-garden duration 45

scene new kitchen
ground 1500
wall #F3E5CF
groundcolor #B08968
prop door as door1 at 120 1500
prop chair as chair1 at 400 1500
prop table as table1 at 540 1500
prop window as window1 at 760 1180 scale 1.6
prop rug as rug1 at 640 1500 front
cast elder as gran at 420
cast kid as kid at 640
cast youngster as young at 830 facing left

scene new garden
ground 1450
sky #CDEAC0
groundcolor #74C365
sun 900 240 80 #FFD93D
prop bush as bush1 at 150 1450
prop fence as fence1 at 300 1450 scale 1.5
prop flower as flower1 at 720 1450
prop flower as flower2 at 790 1450
prop flower as flower3 at 850 1450 scale 0.8
prop tree as tree1 at 950 1450 scale 1.8
cast elder as gran at 300
cast kid as kid at 480

scene new parlour
ground 1500
wall #CDB4DB
groundcolor #8A5A2B
prop chair as chair2 at 400 1500
prop rug as rug2 at 580 1500 front
prop window as window2 at 820 1180 scale 1.6
prop lamp as lamp1 at 950 1500 scale 1.4
cast elder as gran at 380
cast kid as kid at 560
cast youngster as young at 800 facing left

# --- Kitchen: breakfast, then plans -------------------------------------
at 1: gran pose sit in 1 smooth
at 1.5: gran say "Breakfast first, then the garden." for 3
at 5: kid say "Can I water the flowers?" for 2.5
at 6: kid face happy
at 8: gran say "You may. The can is by the door." for 3
at 9: young pose wave-left
at 11: gran pose rest in 1 smooth
# This line runs [13, 16) — it is still on the caption bar when the
# story cuts to the garden at t=14 (dialogue is global, section 6.4).
at 13: gran say "Come along, the roses are thirsty." for 3

# --- Garden: watering the flowers ---------------------------------------
at 14: cut to garden
at 15: kid hold watering-can
at 16: kid walk to 760 over 3 cycles 2
at 20: kid pose kneel in 0.5 smooth
at 21: gran say "Gently, love. Not too much." for 3
at 24: kid pose rest in 1 smooth
at 25: gran pose point-right
at 25.5: gran say "Look, a butterfly!" for 2.5
at 26: kid face surprised
at 27: kid pose jump
at 27: kid jump for 1 height 60
at 28: gran pose rest in 1 smooth
at 29: kid pose rest
at 29: kid hold none

# --- Parlour: the evening story ------------------------------------------
at 30: cut to parlour
at 31: young pose wave-right
at 31.5: young say "Did the roses drink?" for 2.5
at 34.5: kid say "Every drop!" for 2
at 35: gran pose sit in 1.5 smooth
at 37: kid pose sit in 1 smooth
at 38: gran face happy
at 38: gran say "Then I shall tell you a story." for 3
at 39: kid face sleepy
at 40: young face sleepy
at 42: camera move to 540 1100 zoom 1.4 over 3 smooth
