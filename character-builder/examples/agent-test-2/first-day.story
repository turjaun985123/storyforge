# first-day — a kid's first morning at a new school.
# Scene 1: home, early morning. The kid is worried; Mum encourages him.
# Scene 2: the schoolyard (custom scene). He meets a new friend and
# the worried face turns happy. Duration 40s.

story first-day duration 40

scene new home
ground 1500
sky #FFE3B3
groundcolor #B08968
sun 150 300 60 #FFD93D
prop house as house1 at 240 1500 scale 2.4
prop fence as fence1 at 880 1500 scale 1.2
cast regular-adult as mum at 380
cast kid as kid at 560 facing left

scene new school
ground 1480
sky #BFE7FF
groundcolor #8ED081
sun 900 240 80 #FFD93D
prop house as schoolhouse at 200 1480 scale 3
prop tree as tree1 at 920 1480 scale 1.6
prop bush as bush1 at 620 1480
cast kid as kid at 120
cast tall-slim as pal at 700 facing left

# --- At home: worried kid, encouraging mum ---
at 0: kid face worried
at 0: pal scale 0.65
at 1: mum say "First day today. Ready?" for 3
at 4.5: kid say "What if nobody talks to me?" for 3.5
at 8.5: mum face happy
at 8.5: mum say "Just be yourself. You'll make a friend." for 4
at 12.5: kid say "Okay. Bye, Mum!" for 2

# --- The walk to school: out of the yard, then the cut ---
at 13: mum pose wave-right
at 13: kid walk to 1010 over 5 cycles 6
at 19: cut to school
at 19: kid place 90 facing right
at 20: kid walk to 480 over 5 cycles 5

# --- Meeting Pip: worried turns to happy ---
at 25.5: pal say "Hi! I'm new too. I'm Pip." for 3.5
at 29.5: kid face happy
at 29.5: kid say "Really? I'm Sam. Want to play?" for 3.5
at 33.5: pal face happy
at 33.5: pal say "Yes! This is going to be a great year." for 3

# --- Closing beat: a closer look, a joyful hop, the last line ---
at 34: camera move to 590 1180 zoom 1.4 over 2 smooth
at 36: kid pose jump
at 36: kid jump for 0.8 height 70
at 37: kid say "Best first day ever!" for 3
at 37.5: kid pose rest
