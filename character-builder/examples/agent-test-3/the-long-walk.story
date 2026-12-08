story the-long-walk duration 40
scene new meadow
ground 1500
sun 880 260 90 #FFD93D
prop tree as tree1 at 950 1500
prop bush as bush1 at 80 1500
cast regular-adult as adult at 420 pose rest
cast kid as kid at 180 pose rest
scene new home
ground 1500
prop house as house1 at 280 1500 scale 2.2
prop lamp as lamp1 at 950 1500
cast regular-adult as adult at 420 pose rest
cast kid as kid at 900 pose rest

at 0: kid pose rest
at 1: adult say "Take this book to our new home." for 3
at 1: kid hold book
at 2: kid face happy
at 4: camera follow kid zoom 1.6
at 4: kid walk to 900 over 15 cycles 10
at 8: kid say "I will carry it all the way!" for 3
at 13: kid say "Almost there now." for 2.5
at 20: kid pose rest facing right
at 21: camera move to 540 960 zoom 1 over 2 smooth
at 23: cut to home
at 24: adult say "You made it! You are here!" for 2.5
at 25: kid walk to 700 over 3.5 cycles 3
at 29: kid pose rest facing left
at 31: kid hold none
at 31: adult hold book
at 31.5: adult face happy
at 32: kid face joyful
at 33: adult say "Thank you! You carried it all the way!" for 3
at 34: adult pose wave-left
at 36.5: kid say "It was a long walk, but I did it!" for 3
at 37: kid pose bow
at 39: adult pose rest
at 39: kid pose rest
