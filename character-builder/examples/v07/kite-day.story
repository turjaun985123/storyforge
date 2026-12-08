# kite-day — Batch 23 (PROPS+) example. UNVERIFIED — CI pending.
# A park scene with the new kite prop ON STAGE, the new youngster
# preset beside the kid, and the new bored expression opening the
# story: two bored children, a kite spotted on the grass, a walk
# over to it, and a celebration jump. ~20 seconds, one scene.

story kite-day duration 20
scene new park
ground 1450
groundcolor #74C365
sun 880 260 90 #FFD93D
prop tree as tree1 at 170 1450
prop kite as kite1 at 840 1450 scale 1.2
prop bush as bush1 at 990 1450
cast kid as kid at 420
cast youngster as youngster at 620

# Beat 1 — bored. Nothing is happening in the park.
at 1: kid face bored
at 1: kid say "Nothing ever happens here." for 2.5
at 1.5: youngster face bored

# Beat 2 — the youngster spots the kite resting on the grass.
at 4: youngster pose point-right
at 4: youngster face surprised
at 4.5: youngster say "Look! A kite!" for 2
at 5: kid face happy
at 9: youngster pose point-right

# Beat 3 — the kid walks over to the kite (280 units, 4 cycles).
at 6: kid walk to 700 over 3 cycles 4

# Beat 4 — arrival: joy, and the youngster jumps for it.
at 9.5: kid pose rest
at 9.5: kid face joyful
at 9.5: youngster face happy
at 10: youngster pose jump
at 10: youngster jump for 1 height 90

# Beat 5 — together at the end.
at 11.5: youngster pose rest
at 12: kid say "Let's fly it together!" for 2.5
at 13: kid pose wave-right in 1 smooth
at 15.5: kid pose rest
at 16: youngster face joyful
