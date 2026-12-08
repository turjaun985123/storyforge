story the-birthday duration 45
scene new party-room
ground 1560
wall #F3D9C8
groundcolor #C89B6D
prop window as window1 at 540 1150 scale 1.6
prop door as door1 at 130 1560 scale 1.4
prop chair as chair1 at 990 1560
prop rug as rug1 at 540 1560 scale 2 front
cast regular-adult as adult at 300
cast kid as kid at 620 facing left
cast youngster as youngster at 850 facing left

# Opening: the adult holds the wrapped-up gift (a book) behind the greeting.
at 0: adult hold book
at 1: adult say "Happy birthday!" for 2.5
at 2: kid face surprised

# The adult walks over to the birthday kid (180 units; adult stride
# 114.235 -> round up to 2 cycles), while the camera glides in so the
# gift moment at t = 7 is framed close: centre (480, 1160) at zoom 1.8
# is inside the clamp range x [300, 780], y [533.3, 1386.7].
at 4: adult walk to 480 over 2 cycles 2
at 5.5: camera move to 480 1160 zoom 1.8 over 1.5 smooth
at 6.5: kid face happy

# THE GIFT MOMENT (t = 7): the hand-over is two statements at one t.
at 7: adult hold none
at 7: kid hold book
at 7.5: kid face joyful
at 8: kid say "A book! Thank you!" for 2.5
at 9: adult face happy

# The adult walks back to its spot; the camera settles back to the
# full stage for the celebration.
at 10.5: adult walk to 300 over 2 cycles 2
at 11: camera move to 540 960 zoom 1 over 2 smooth

# Celebration: the kid dances still holding the book, the youngster
# dances in opposite phase, the adult claps along (repeat the clap
# key to keep applauding). All three land on exact pose keys at
# t = 16: kid dance-a, youngster dance-b, adult clap.
at 14: kid pose dance-a
at 14: youngster pose dance-b
at 14: adult pose clap
at 15: kid pose dance-b
at 15: youngster pose dance-a
at 15: youngster face joyful
at 16: kid pose dance-a
at 16: youngster pose dance-b
at 16: adult pose clap
at 16.5: youngster say "Best party ever!" for 2
at 17: kid pose dance-b
at 17: youngster pose dance-a
at 18: kid pose dance-a
at 18: youngster pose dance-b
at 18: adult pose clap
at 19: kid pose dance-b
at 19: youngster pose dance-a
at 20: kid pose rest
at 20: youngster pose rest
at 20: adult pose rest

# A happy hop, then the wish: think pose + thinking face together.
at 21: kid pose jump
at 21: kid jump for 1 height 90
at 23: kid pose rest
at 24: adult say "Make a wish!" for 2
at 26: kid pose think
at 26: kid face thinking
at 28: kid pose rest
at 28: kid face happy

# Final zoom: the camera moves in on the kid and holds there.
at 30: camera move to 620 1160 zoom 2 over 2 smooth
at 33: adult pose wave-right
at 33: youngster pose wave-left
at 35: adult pose rest
at 35: youngster pose rest
at 38: kid say "Best birthday ever!" for 3
at 40: kid face joyful

# Closing beat inside the final zoom: the kid waves with the free
# (left) hand — the right still holds the book — and the adult bows.
at 42: kid pose wave-left
at 42: adult pose bow
at 44: kid pose rest
at 44: adult pose rest
