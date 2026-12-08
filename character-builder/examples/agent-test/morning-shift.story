# morning-shift — a worker arrives, pauses to think, walks on.
# Scene worker-at-dawn starts the worker at x 540 in the frozen `step`
# pose, so: place him at the left in `rest`, walk him to mid-stage,
# settle, think (held with a duplicate key), then walk on to the right.
story morning-shift duration 12
scene worker-at-dawn

at 0: worker place 120 facing right
at 0: worker pose rest
at 0.5: worker walk to 540 over 4 cycles 3
at 5: worker pose rest smooth
at 6.5: worker pose think
at 8.25: worker pose think
at 8.5: worker walk to 950 over 3.5 cycles 3
