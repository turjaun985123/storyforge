# the-rainy-day — two characters stuck inside on a rainy day.
# Bored (sleepy / worried), one gets an idea (thinking -> happy),
# an indoor jumping game, and the sun comes out for the joyful end.
# Rain is told with colour only: grey sky, no sun, the lamp on.
# Scene 2 is the same room later — brighter sky, sun back.

story the-rainy-day duration 40

scene new room
ground 1500
sky #8FA6B8
groundcolor #A98A68
prop table as table1 at 520 1500
prop chair as chair1 at 290 1500
prop box as box1 at 130 1500 scale 0.8
prop lamp as lamp1 at 900 1500 front
cast regular-adult as adult at 380 facing right
cast kid as kid at 640 facing left

scene new room-later
ground 1500
sky #BFE7FF
groundcolor #A98A68
sun 880 260 90 #FFD93D
prop table as table1 at 520 1500
prop chair as chair1 at 290 1500
prop box as box1 at 130 1500 scale 0.8
prop lamp as lamp1 at 900 1500 front
prop bush as plant1 at 990 1500 scale 0.7
cast regular-adult as adult at 380 facing right
cast kid as kid at 640 facing left

# --- Beat 1: bored. Grey faces, grey room, nothing to do. ---
at 0: kid face worried
at 0: adult face sleepy
at 1: kid say "It's still raining..." for 3
at 5: adult say "Rain, rain, rain." for 2.5
at 8: kid face sleepy

# --- Beat 2: the idea. Camera leans in on the adult. ---
at 10: adult pose think
at 10: adult face thinking
at 10: camera move to 400 1100 zoom 1.6 over 2 smooth
at 12: adult say "Wait... I have an idea!" for 2.5
at 13: adult face happy
at 15: camera reset
at 15: adult say "Let's play the jumping game!" for 3
at 16: adult pose rest
at 16: kid face happy

# --- Beat 3: the game. Jumps in the living room. ---
at 17: kid pose jump
at 17: kid jump for 1 height 90
at 19: adult pose jump
at 19: adult jump for 1 height 110
at 20: kid pose rest
at 20.5: adult pose rest
at 21: kid walk to 800 over 2 cycles 2

# --- Beat 4: cut — the rain has stopped, the room is bright. ---
at 24: cut to room-later
at 25: kid face joyful
at 25: adult face joyful
at 26: kid pose jump
at 26: kid jump for 1 height 90
at 28: adult pose jump
at 28: adult jump for 1 height 120
at 29: kid face left
at 29: kid pose rest
at 29.5: adult pose rest
at 30: kid say "Best rainy day ever!" for 3

# --- Closing line over the bright room. ---
at 34: adult say "Rain can't stop us." for 3
at 37: kid pose wave-right
at 37: adult pose wave-right
