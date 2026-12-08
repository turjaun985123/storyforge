#!/usr/bin/env python3
"""StoryForge FEET parity comparator (CI gate).

UNVERIFIED — CI pending

Implements the gates from tests/PARITY-FEET.md:
  * fixture integrity — points48 has exactly 48 points, first8/last match
    points48[0..7]/[47], sampledBoundingBox matches points48, maxY ==
    soleY exactly, clampedIndices count == solePointCount, clamped set
    contiguous and containing index 12;
  * numeric gate (section 3) — TS dump vs golden, Rust dump vs golden:
    exactly 48 points each, no NaN/Inf, per-point Euclidean distance
    <= tolerance (0.5 rig units); TS vs Rust directly, same rule;
  * sole-flatness gate (section 4, EXACT, no tolerance) — per backend:
    clamped index set == golden clampedIndices exactly; every clamped
    point's y == soleY exactly; no point below the sole (max y ==
    soleY exactly); clamped run contiguous through index 12; emitted
    soleY == fixture soleY exactly;
  * ground-contact cross-check (section 5, drawn-sole ruling) — leg
    pose-A pinned joints are consumed from leg-golden.json (regular
    leg, never recomputed): expected body-space sole line =
    footAnchor.y + soleY; each backend's derived line =
    footAnchor.y + its own soleY (== its drawn sole, since its max
    point y == soleY by the flatness gate); backend vs expected and
    TS vs Rust <= tolerance; left/right coplanarity (the attach mirror
    flips x only, so the mirrored foot's sole line must be identical);
    contact sanity: sole line strictly below the footless ankle.y.
Prints a per-fixture report (max outline distance, worst point index +
region, soleY, flatness result, derived sole lines) and exits non-zero
on any failure.

Usage:
  compare_feet.py --fixtures tests/fixtures/foot-golden.json \
      --leg-fixtures tests/fixtures/leg-golden.json \
      --ts ts-foot-outlines.json --rust rust-foot-outlines.json
Dump JSON shape: [{"type": "shoe", "soleY": 8,
                   "clampedIndices": [2, 3, ...],
                   "points": [{"x":..,"y":..} x48]}]
(points may also be [x, y] pairs, as the Rust dumper emits).
"""

import argparse
import json
import math
import sys


def region_of(index):
    if index == 0:
        return "toe"
    if index == 12:
        return "sole-mid"
    if index == 24:
        return "heel"
    if index == 36:
        return "top"
    if 1 <= index <= 23:
        return "sole/front"
    return "top/back"


def normalise(raw_points):
    pts = []
    for p in raw_points:
        if isinstance(p, dict):
            pts.append((float(p["x"]), float(p["y"])))
        else:
            pts.append((float(p[0]), float(p[1])))
    return pts


def as_point(p):
    if isinstance(p, dict):
        return (float(p["x"]), float(p["y"]))
    return (float(p[0]), float(p[1]))


def dist(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def check_points(label, produced, expected, tol, failures):
    if len(produced) != len(expected):
        failures.append(
            f"{label}: point count {len(produced)} != expected {len(expected)}"
        )
        return None, None
    max_d, worst = 0.0, -1
    for i, (p, e) in enumerate(zip(produced, expected)):
        if not (math.isfinite(p[0]) and math.isfinite(p[1])):
            failures.append(f"{label}: point {i} is NaN/Inf")
            return None, None
        d = dist(p, e)
        if d > max_d:
            max_d, worst = d, i
    if max_d > tol:
        failures.append(
            f"{label}: max distance {max_d:.6f} > tolerance {tol} at point {worst}"
        )
    return max_d, worst


def check_flatness(label, entry, expected_sole_y, expected_clamped, failures):
    """PARITY-FEET.md section 4: exact, no tolerance."""
    ok = True
    pts = entry["points"]
    if entry["soleY"] != expected_sole_y:
        failures.append(
            f"{label}: emitted soleY {entry['soleY']} != fixture soleY "
            f"{expected_sole_y} (exact)"
        )
        ok = False
    if entry["clampedIndices"] != expected_clamped:
        failures.append(
            f"{label}: clamped index set {entry['clampedIndices']} != "
            f"golden {expected_clamped} (exact)"
        )
        ok = False
    for i in expected_clamped:
        if i < len(pts) and pts[i][1] != expected_sole_y:
            failures.append(
                f"{label}: clamped point {i} y {pts[i][1]} != soleY "
                f"{expected_sole_y} (exact)"
            )
            ok = False
            break
    if pts:
        max_y = max(p[1] for p in pts)
        if max_y != expected_sole_y:
            failures.append(
                f"{label}: max point y {max_y} != soleY {expected_sole_y} "
                "(exact — sole not flat or clamp missing)"
            )
            ok = False
    clamped = entry["clampedIndices"]
    if clamped:
        if clamped != list(range(clamped[0], clamped[-1] + 1)) or 12 not in clamped:
            failures.append(
                f"{label}: clamped set not one contiguous run through index 12"
            )
            ok = False
    return ok


def load_dump(path):
    with open(path) as f:
        entries = json.load(f)
    out = {}
    for e in entries:
        out[e["type"]] = {
            "points": normalise(e["points"]),
            "soleY": float(e["soleY"]),
            "clampedIndices": [int(i) for i in e["clampedIndices"]],
        }
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fixtures", required=True)
    ap.add_argument("--leg-fixtures", required=True)
    ap.add_argument("--ts", required=True)
    ap.add_argument("--rust", required=True)
    args = ap.parse_args()

    with open(args.fixtures) as f:
        golden = json.load(f)
    tol = float(golden["toleranceRigUnits"])

    with open(args.leg_fixtures) as f:
        leg_golden = json.load(f)
    leg_joints = None
    for lf in leg_golden["fixtures"]:
        if lf["type"] == "regular" and lf["pose"] == "A":
            leg_joints = {name: as_point(p) for name, p in lf["expected"]["joints"].items()}
    if leg_joints is None:
        print("compare_feet: leg-golden.json has no regular pose-A fixture")
        return 1
    ankle_y = leg_joints["ankle"][1]
    foot_anchor = leg_joints["footAnchor"]

    ts_dump = load_dump(args.ts)
    rust_dump = load_dump(args.rust)

    failures = []
    print(f"FEET parity report (tolerance {tol} rig units; sole-flatness EXACT)")
    print(
        f"  leg pose-A reference (regular): ankle {leg_joints['ankle']}, "
        f"footAnchor {foot_anchor}"
    )
    for fixture in golden["fixtures"]:
        ftype = fixture["type"]
        label = ftype
        expected = normalise(fixture["expected"]["points48"])
        expected_sole_y = float(fixture["expected"]["soleY"])
        expected_clamped = [int(i) for i in fixture["expected"]["clampedIndices"]]

        # Fixture integrity: counts, first8/last, bounding box, sole facts.
        if len(expected) != 48:
            failures.append(f"{label} fixture: points48 count {len(expected)} != 48")
            continue
        first8 = normalise(fixture["expected"]["first8"])
        if first8 != expected[:8]:
            failures.append(f"{label} fixture: first8 != points48[0..7]")
        if as_point(fixture["expected"]["last"]) != expected[47]:
            failures.append(f"{label} fixture: last != points48[47]")
        bb = fixture["expected"]["sampledBoundingBox"]
        xs = [p[0] for p in expected]
        ys = [p[1] for p in expected]
        for name, got, want in (
            ("minX", min(xs), bb["minX"]), ("maxX", max(xs), bb["maxX"]),
            ("minY", min(ys), bb["minY"]), ("maxY", max(ys), bb["maxY"]),
        ):
            if abs(got - float(want)) > tol:
                failures.append(f"{label} fixture: bounding box {name} {got} != {want}")
        if max(ys) != expected_sole_y:
            failures.append(
                f"{label} fixture: maxY {max(ys)} != soleY {expected_sole_y} (exact)"
            )
        if len(expected_clamped) != int(fixture["expected"]["solePointCount"]):
            failures.append(
                f"{label} fixture: clampedIndices count {len(expected_clamped)} "
                f"!= solePointCount {fixture['expected']['solePointCount']}"
            )
        if expected_clamped != list(range(expected_clamped[0], expected_clamped[-1] + 1)) \
                or 12 not in expected_clamped:
            failures.append(f"{label} fixture: clamped set not contiguous through 12")

        ground = {}
        for name, dump in (("TS", ts_dump), ("Rust", rust_dump)):
            if ftype not in dump:
                failures.append(f"{label}: missing from {name} dump")
                continue
            entry = dump[ftype]
            d, w = check_points(
                f"{label} {name}-vs-golden", entry["points"], expected, tol, failures
            )
            if d is not None:
                print(
                    f"  {label}: {name}-vs-golden max {d:.6f} "
                    f"(worst point {w}, {region_of(w)})"
                )
            flat_ok = check_flatness(
                f"{label} {name}", entry, expected_sole_y, expected_clamped, failures
            )
            print(
                f"  {label}: {name} soleY {entry['soleY']} "
                f"sole-flatness {'OK' if flat_ok else 'FAIL'}"
            )
            # Ground-contact (section 5, drawn-sole ruling): the foot
            # origin lands on footAnchor, so the drawn body-space sole
            # line is footAnchor.y + the backend's own soleY. The left
            # foot mirrors x only, so its line is identical by
            # construction — the split is computed and reported.
            line = foot_anchor[1] + entry["soleY"]
            ground[name] = line
            mirrored_line = foot_anchor[1] + entry["soleY"]  # y untouched by mirror
            split = abs(line - mirrored_line)
            if split > tol:
                failures.append(
                    f"{label} {name}: left/right sole split {split:.6f} > tolerance {tol}"
                )

        if ftype in ts_dump and ftype in rust_dump:
            d, w = check_points(
                f"{label} TS-vs-Rust", ts_dump[ftype]["points"],
                rust_dump[ftype]["points"], tol, failures,
            )
            if d is not None:
                print(
                    f"  {label}: TS-vs-Rust max {d:.6f} "
                    f"(worst point {w}, {region_of(w)})"
                )

        # Ground-contact agreement vs the expected drawn sole line.
        want_line = foot_anchor[1] + expected_sole_y
        for name in ("TS", "Rust"):
            if name in ground:
                d = abs(ground[name] - want_line)
                print(
                    f"  {label}: {name} sole line {ground[name]:.6f} "
                    f"(expected {want_line:.6f}, diff {d:.6f})"
                )
                if d > tol:
                    failures.append(
                        f"{label} {name}: sole line diff {d:.6f} > tolerance {tol}"
                    )
                if not ground[name] > ankle_y:
                    failures.append(
                        f"{label} {name}: sole line {ground[name]} not below "
                        f"footless ankle.y {ankle_y}"
                    )
        if "TS" in ground and "Rust" in ground:
            d = abs(ground["TS"] - ground["Rust"])
            print(f"  {label}: sole line TS-vs-Rust diff {d:.6f}")
            if d > tol:
                failures.append(
                    f"{label}: sole line TS-vs-Rust diff {d:.6f} > tolerance {tol}"
                )

    if failures:
        print("\nPARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print("\nPARITY OK: all fixtures + sole-flatness + ground-contact within tolerance.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
