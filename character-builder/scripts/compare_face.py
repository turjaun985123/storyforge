#!/usr/bin/env python3
"""StoryForge FACES parity comparator (CI gate).

UNVERIFIED — CI pending

Implements the face dump gate from tests/PARITY-FACES.md section 2:
for each of the 7 assembly presets at REST (Batch 23 added
`youngster`), the TS render list's
face entries (scripts/dump_face.mjs) and the Rust mirror's
(src/wgpu/face.rs via rust/bin/dump_face.rs) must agree:

  * preset set: exactly the 7 known presets on both sides;
  * Batch 23 (PARITY-PROPS-PLUS section 4): youngster's REST face
    must DIFFER from kid's in both dumps — youngster carries its
    own default face (happy-arc / smile / raised) where kid wears
    the registry default; identical dumps mean the carried face
    was not wired into the preset (finding B1 not closed);
  * entry NAMES exact, in the SPEC-FACES order (browLeft,
    browRight, eyeLeft, eyeRight, mouth), with the count law —
    5 entries per member, or 3 when that member's brow style is
    'none' (both sides must show the same count, and it must be
    3 or 5 — anything else is a law violation on its face);
  * FILLS exact (string equality);
  * POINTS point-for-point in order: TARGET exact after the
    canonical 6dp pinning (both dumpers already emit pinned
    values, so parsed numbers must be identical); HARD BOUND
    0.5 rig units Euclidean per point — beyond it the gate fails
    outright, and a non-exact point inside the bound also fails
    (PARITY-FACES section 2: exactness is the target, 0.5 is the
    tripwire; a residue passes only when the batch report records
    it as known and explained, which this comparator cannot know).

Dump shapes (normalised here, and only here):
  TS:   [{ "preset": id, "face": [{ "name", "fill",
          "outline": [{ "x", "y" }, ...] }, ...] }, ...]
  Rust: { "presets": [{ "preset": id, "face": [{ "name", "fill",
          "points": [[x, y], ...] }, ...] }, ...] }

Usage:
  compare_face.py --ts ts-face.json --rust rust-face.json
"""

import argparse
import json
import math
import sys

EXPECTED_PRESETS = [
    "regular-adult",
    "kid",
    "elder",
    "broad-worker",
    "round-belly-dad",
    "tall-slim",
    "youngster",
]
EXPECTED_ORDER = [
    "face.browLeft",
    "face.browRight",
    "face.eyeLeft",
    "face.eyeRight",
    "face.mouth",
]
HARD_BOUND = 0.5


def as_points(entry, key):
    raw = entry[key]
    out = []
    for p in raw:
        if isinstance(p, dict):
            out.append((float(p["x"]), float(p["y"])))
        else:
            out.append((float(p[0]), float(p[1])))
    return out


def normalise(data, point_key, label):
    """Return {preset_id: [(name, fill, [(x, y), ...]), ...]}."""
    if isinstance(data, dict):
        rows = data.get("presets")
        if rows is None:
            raise ValueError(f"{label}: object dump has no 'presets' list")
    else:
        rows = data
    out = {}
    for row in rows:
        entries = []
        for e in row["face"]:
            entries.append((e["name"], e["fill"], as_points(e, point_key)))
        out[row["preset"]] = entries
    return out


def main():
    ap = argparse.ArgumentParser(description="FACES dump parity comparator (PARITY-FACES section 2)")
    ap.add_argument("--ts", required=True, help="TS dump_face.mjs output JSON")
    ap.add_argument("--rust", required=True, help="Rust dump_face output JSON")
    args = ap.parse_args()

    with open(args.ts) as f:
        ts = normalise(json.load(f), "outline", "TS")
    with open(args.rust) as f:
        rust = normalise(json.load(f), "points", "Rust")

    failures = []

    for label, dump in (("TS", ts), ("Rust", rust)):
        missing = [p for p in EXPECTED_PRESETS if p not in dump]
        extra = [p for p in dump if p not in EXPECTED_PRESETS]
        if missing:
            failures.append(f"{label}: presets missing from dump: {missing}")
        if extra:
            failures.append(f"{label}: unknown presets in dump: {extra}")

    # Batch 23: youngster must be distinguishable from kid at rest
    # in EACH dump independently (its carried default face vs kid's
    # registry default face).
    for label, dump in (("TS", ts), ("Rust", rust)):
        if "kid" in dump and "youngster" in dump:
            if dump["kid"] == dump["youngster"]:
                failures.append(
                    f"{label}: youngster REST face dump is IDENTICAL to kid's — "
                    "the preset's carried default face (happy-arc / smile / "
                    "raised) was not wired in (PARITY-PROPS-PLUS section 4)"
                )

    worst = 0.0
    worst_where = None
    total_points = 0
    for preset in EXPECTED_PRESETS:
        if preset not in ts or preset not in rust:
            continue
        t_entries = ts[preset]
        r_entries = rust[preset]

        for label, entries in (("TS", t_entries), ("Rust", r_entries)):
            if len(entries) not in (3, 5):
                failures.append(
                    f"{preset}: {label} has {len(entries)} face entries — "
                    "the count law allows only 5 (or 3 under brow 'none')"
                )
            names = [n for n, _, _ in entries]
            expected = EXPECTED_ORDER if len(entries) == 5 else [
                n for n in EXPECTED_ORDER if "brow" not in n
            ]
            if names != expected:
                failures.append(
                    f"{preset}: {label} entry names/order {names} != law {expected}"
                )

        if len(t_entries) != len(r_entries):
            failures.append(
                f"{preset}: entry count TS {len(t_entries)} != Rust {len(r_entries)}"
            )
            continue

        preset_worst = 0.0
        for (t_name, t_fill, t_pts), (r_name, r_fill, r_pts) in zip(t_entries, r_entries):
            if t_name != r_name:
                continue  # already reported by the order checks above
            if t_fill != r_fill:
                failures.append(
                    f"{preset}/{t_name}: fill TS {t_fill!r} != Rust {r_fill!r}"
                )
            if len(t_pts) != len(r_pts):
                failures.append(
                    f"{preset}/{t_name}: point count TS {len(t_pts)} != Rust {len(r_pts)}"
                )
                continue
            for i, ((tx, ty), (rx, ry)) in enumerate(zip(t_pts, r_pts)):
                total_points += 1
                d = math.hypot(tx - rx, ty - ry)
                if d > preset_worst:
                    preset_worst = d
                if d > worst:
                    worst = d
                    worst_where = f"{preset}/{t_name} point {i}"
                if d > HARD_BOUND:
                    failures.append(
                        f"{preset}/{t_name} point {i}: distance {d:.6f} exceeds "
                        f"the 0.5 hard bound (TS ({tx}, {ty}) vs Rust ({rx}, {ry}))"
                    )
                elif d != 0.0:
                    failures.append(
                        f"{preset}/{t_name} point {i}: not exact after 6dp pinning — "
                        f"distance {d:.6f} (TS ({tx}, {ty}) vs Rust ({rx}, {ry})); "
                        "a residue inside 0.5 passes only as a recorded, explained "
                        "residue in the batch report (PARITY-FACES section 2)"
                    )
        print(
            f"faces: {preset}: {len(t_entries)} entries, worst point distance "
            f"{preset_worst:.6f}"
        )

    print(
        f"faces: compared {total_points} points across {len(EXPECTED_PRESETS)} presets; "
        f"worst distance {worst:.6f}"
        + (f" at {worst_where}" if worst_where else "")
    )

    if failures:
        print(f"\nFACES PARITY FAILURES ({len(failures)}):")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print("PARITY OK — FACES face dump parity: names + fills exact, points exact after 6dp pinning (PARITY-FACES section 2)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
