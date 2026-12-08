#!/usr/bin/env python3
"""StoryForge HANDS parity comparator (CI gate).

UNVERIFIED — CI pending

Implements the numeric + centre/tip anchor gate from tests/PARITY-HANDS.md
(section 3):
  * fixture integrity — points48 has exactly 48 points, first8/last match
    points48[0..7]/[47], sampledBoundingBox matches points48, expected
    centre == (0, size*0.72), expected anchors tip/top == points48[12]/[36];
  * TS dump vs golden, Rust dump vs golden — exactly 48 points each, no
    NaN/Inf, per-point Euclidean distance <= tolerance (0.5 rig units);
  * TS vs Rust directly, same rule (points, centre, tip);
  * anchor gate — each backend's reported centre and tip vs the fixture's
    expected.anchors (tip = outline point 12, NOT the anchors.ts arm-space
    tip, per INTEGRATION-HANDS open item 1), same tolerance;
  * cross-checks per backend (PARITY-HANDS.md section 3.5): reported tip
    == its own outline point 12; point 12 has x == 0 and is the max-y
    point; reported centre == midpoint(points 12, 36); point 36 y < 0 and
    point 12 y > 0 (overlap law); wrist (0,0) strictly inside the outline
    polygon (ray casting).
Prints a per-fixture report (max outline distance, worst point index +
region, centre/tip distances) and exits non-zero on any failure.

Usage:
  compare_hands.py --fixtures tests/fixtures/hand-golden.json \
      --ts ts-hand-outlines.json --rust rust-hand-outlines.json
Dump JSON shape: [{"type": "round",
                   "centre": {"x":..,"y":..}, "tip": {"x":..,"y":..},
                   "points": [{"x":..,"y":..} x48]}]
(points may also be [x, y] pairs, as the Rust dumper emits).
"""

import argparse
import json
import math
import sys


def region_of(index):
    # Point i sits at angle i * 7.5 degrees, 0 deg = +x, +y down.
    deg = index * 7.5 % 360.0
    if deg < 45.0 or deg >= 315.0:
        return "right"
    if deg < 135.0:
        return "tip"
    if deg < 225.0:
        return "left"
    return "top"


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


def point_in_polygon(pt, poly):
    # Ray casting to +x; strictly-inside test (boundary counts as outside
    # for this gate — the wrist must be strictly inside per PARITY-HANDS).
    x, y = pt
    inside = False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if (y1 > y) != (y2 > y):
            x_hit = x1 + (y - y1) * (x2 - x1) / (y2 - y1)
            if x_hit > x:
                inside = not inside
    return inside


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


def check_anchor(label, name, produced, expected, tol, failures):
    if produced is None:
        failures.append(f"{label}: anchor '{name}' missing")
        return None
    if not (math.isfinite(produced[0]) and math.isfinite(produced[1])):
        failures.append(f"{label}: anchor '{name}' is NaN/Inf")
        return None
    d = dist(produced, expected)
    if d > tol:
        failures.append(
            f"{label}: anchor '{name}' distance {d:.6f} > tolerance {tol}"
        )
    return d


def load_dump(path):
    with open(path) as f:
        entries = json.load(f)
    out = {}
    for e in entries:
        out[e["type"]] = {
            "points": normalise(e["points"]),
            "centre": as_point(e["centre"]) if e.get("centre") is not None else None,
            "tip": as_point(e["tip"]) if e.get("tip") is not None else None,
        }
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fixtures", required=True)
    ap.add_argument("--ts", required=True)
    ap.add_argument("--rust", required=True)
    args = ap.parse_args()

    with open(args.fixtures) as f:
        golden = json.load(f)
    tol = float(golden["toleranceRigUnits"])

    ts_dump = load_dump(args.ts)
    rust_dump = load_dump(args.rust)

    failures = []
    print(f"HANDS parity report (tolerance {tol} rig units)")
    for fixture in golden["fixtures"]:
        label = fixture["type"]
        inp = fixture["input"]
        expected = normalise(fixture["expected"]["points48"])
        exp_centre = as_point(fixture["expected"]["centre"])
        exp_anchors = {
            name: as_point(p) for name, p in fixture["expected"]["anchors"].items()
        }

        # Fixture integrity: counts, first8/last, bounding box, centre/anchor law.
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
        want_centre = (0.0, float(inp["size"]) * 0.72)
        if dist(exp_centre, want_centre) > tol:
            failures.append(f"{label} fixture: centre {exp_centre} != (0, size*0.72) {want_centre}")
        if dist(exp_anchors["centre"], exp_centre) > tol:
            failures.append(f"{label} fixture: anchors.centre != expected.centre")
        if dist(exp_anchors["tip"], expected[12]) > tol:
            failures.append(f"{label} fixture: anchors.tip != points48[12]")
        if dist(exp_anchors["top"], expected[36]) > tol:
            failures.append(f"{label} fixture: anchors.top != points48[36]")

        for name, dump in (("TS", ts_dump), ("Rust", rust_dump)):
            if label not in dump:
                failures.append(f"{label}: missing from {name} dump")
                continue
            entry = dump[label]
            d, w = check_points(f"{label} {name}-vs-golden", entry["points"], expected, tol, failures)
            if d is not None:
                print(f"  {label}: {name}-vs-golden max {d:.6f} (worst point {w}, {region_of(w)})")
            dc = check_anchor(f"{label} {name}-anchors-vs-expected", "centre", entry["centre"], exp_centre, tol, failures)
            dt = check_anchor(f"{label} {name}-anchors-vs-expected", "tip", entry["tip"], exp_anchors["tip"], tol, failures)
            if dc is not None and dt is not None:
                print(f"  {label}: {name} centre distance {dc:.6f}, tip distance {dt:.6f}")
            # Cross-checks: the backend's own outline vs its own anchors.
            pts = entry["points"]
            if len(pts) == 48 and entry["tip"] is not None and entry["centre"] is not None:
                d = dist(entry["tip"], pts[12])
                if d > tol:
                    failures.append(f"{label} {name}: cross-check reported tip != its point 12, distance {d:.6f} > tolerance {tol}")
                if abs(pts[12][0]) > tol:
                    failures.append(f"{label} {name}: cross-check point 12 x {pts[12][0]} != 0")
                max_y = max(p[1] for p in pts)
                if abs(pts[12][1] - max_y) > tol:
                    failures.append(f"{label} {name}: cross-check point 12 is not the max-y point")
                mid = ((pts[12][0] + pts[36][0]) / 2.0, (pts[12][1] + pts[36][1]) / 2.0)
                d = dist(entry["centre"], mid)
                if d > tol:
                    failures.append(f"{label} {name}: cross-check centre != midpoint(points 12, 36), distance {d:.6f} > tolerance {tol}")
                if not pts[36][1] < 0.0:
                    failures.append(f"{label} {name}: cross-check point 36 y {pts[36][1]} !< 0 (overlap law)")
                if not pts[12][1] > 0.0:
                    failures.append(f"{label} {name}: cross-check point 12 y {pts[12][1]} !> 0")
                if not point_in_polygon((0.0, 0.0), pts):
                    failures.append(f"{label} {name}: cross-check wrist (0,0) not strictly inside outline")

        if label in ts_dump and label in rust_dump:
            d, w = check_points(
                f"{label} TS-vs-Rust", ts_dump[label]["points"], rust_dump[label]["points"], tol, failures
            )
            if d is not None:
                print(f"  {label}: TS-vs-Rust max {d:.6f} (worst point {w}, {region_of(w)})")
            for aname in ("centre", "tip"):
                a, b = ts_dump[label][aname], rust_dump[label][aname]
                if a is not None and b is not None:
                    d = dist(a, b)
                    if d > tol:
                        failures.append(f"{label} TS-vs-Rust: anchor '{aname}' distance {d:.6f} > tolerance {tol}")

    if failures:
        print("\nPARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print("\nPARITY OK: all fixtures + centre/tip anchors within tolerance.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
