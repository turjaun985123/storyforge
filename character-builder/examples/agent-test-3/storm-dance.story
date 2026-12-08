story storm-dance duration 40
scene new storm-park
ground 1500
sky #7E93A8
groundcolor #5E8C4F
weather rain
prop tree as tree1 at 880 1500 scale 1.4
prop bush as bush1 at 150 1500
cast regular-adult as adult at 320
cast kid as kid at 580 facing left
scene new clearing
ground 1450
sky #BFE7FF
groundcolor #8ED081
sun 880 260 90 #FFD93D
prop tree as tree2 at 900 1450 scale 1.3
prop flower as flower1 at 180 1450
cast regular-adult as adult at 300
cast kid as kid at 520

# Scene 1: the storm catches them in the park.
at 0: adult pose rest
at 0: kid pose rest
at 1: kid face worried
at 1.5: adult say "Oh no, the storm is here!" for 3
at 2: camera move to 450 1100 zoom 1.5 over 2 smooth
at 5: kid say "I am getting soaked!" for 2.5
at 6: adult face worried
at 8: adult say "Quick, under the big tree!" for 2.5
at 8.5: kid walk to 760 over 3 cycles 3
at 8.5: adult walk to 520 over 3 cycles 2
at 9: camera move to 540 960 zoom 1 over 1.5 smooth

# The storm passes offstage; the cut itself fades through black.
at 14: cut to clearing fade 1.6

# Scene 2: sunshine in the clearing, and a celebration dance.
# Tracked x carries across the cut: adult stands at 520, kid at 760,
# not at this block's cast positions (300 / 520).
at 14.5: adult say "We made it - the sun is out!" for 3
at 15: kid face happy
at 15: adult face happy
at 18: kid say "Let's dance in the sunshine!" for 2.5
at 20: camera move to 600 1050 zoom 1.6 over 2 smooth
at 21: kid pose dance-a
at 21: adult pose clap
at 22: kid pose dance-b
at 23: kid pose dance-a
at 23: adult pose clap
at 24: kid pose dance-b
at 25: kid pose dance-a
at 25: adult pose clap
at 26: kid pose dance-b
at 27: kid pose dance-a
at 27: adult pose clap
at 28: kid pose dance-b
at 29: kid face joyful
at 29.5: kid say "Best storm ever!" for 2.5
at 30: kid pose bow
at 32: adult say "Time to head home." for 2.5
at 34: adult pose wave-right
at 36: adult pose rest
at 36: kid pose rest
