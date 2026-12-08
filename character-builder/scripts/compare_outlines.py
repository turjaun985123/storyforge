#!/usr/bin/env python3
"""StoryForge HEAD parity comparator (CI gate).

UNVERIFIED — CI pending

Implements the numeric gate from tests/PARITY-HEAD.md:
  * fixture integrity — every fixture's points64 are recomputed from the
    canonical closed-form formulas stated in head-golden.json and must
    match within tolerance (fixtures are ground truth, never captured);
  * TS dump vs golden, Rust dump vs golden — exactly 64 points each, no
    NaN/Inf, per-point Euclidean distance <= tolerance (0.5 rig units);
  * TS vs Rust directly, same rule.
Prints a per-fixture report (max distance, worst point index) and exits
non-zero on any failure.

Usage:
  compare_outlines.py --fixtures tests/fixtures/head-golden.json \
      --ts ts-outlines.json --rust rust-outlines.json
Dump JSON shape: [{"type": "round", "points": [{"x":..,"y":..} x64]}]
(points may also be [x, y] pairs, as the Rust dumper emits).
"""

import argparse
import json
import math
import sys


def canonical_points(formula, radius):
    """Recompute the 64 canonical outline points from a fixture formula."""
    kind = formula["kind"]
    params = formula.get("params", {})
    points = []
    for i in range(64):
        t = 2.0 * math.pi * i / 64.0
        c, s = math.cos(t), math.sin(t)
        if kind == "circle":
            x, y = radius * c, radius * s
        elif kind == "ellipse":
            x = params["rxFactor"] * radius * c
            y = params["ryFactor"] * radius * s
        elif kind == "superellipse":
            n = params["n"]
            e = 2.0 / n
            x = radius * math.copysign(abs(c) ** e, c)
            y = radius * math.copysign(abs(s) ** e, s)
        elif kind == "pear":
            x = params["rxFactor"] * radius * c * (1.0 + params["bulge"] * s)
            y = params["ryFactor"] * radius * s
        else:
            raise ValueError(f"unknown formula kind: {kind!r}")
        points.append((x, y))
    return points


def normalise(raw_points):
    pts = []
    for p in raw_points:
        if isinstance(p, dict):
            pts.append((float(p["x"]), float(p["y"])))
        else:
            pts.append((float(p[0]), float(p[1])))
    return pts


def check(label, produced, expected, tol, failures):
    """Compare two point lists; return (max_dist, worst_index)."""
    if len(produced) != len(expected):
        failures.append(
            f"{label}: point count {len(produced)} != expected {len(expected)}"
        )
        return None, None
    max_d, worst = 0.0, -1
    for i, ((x, y), (ex, ey)) in enumerate(zip(produced, expected)):
        if not (math.isfinite(x) and math.isfinite(y)):
            failures.append(f"{label}: point {i} is NaN/Inf")
            return None, None
        d = math.hypot(x - ex, y - ey)
        if d > max_d:
            max_d, worst = d, i
    if max_d > tol:
        failures.append(
            f"{label}: max distance {max_d:.6f} > tolerance {tol} at point {worst}"
        )
    return max_d, worst


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fixtures", required=True)
    ap.add_argument("--ts", required=True)
    ap.add_argument("--rust", required=True)
    args = ap.parse_args()

    with open(args.fixtures) as f:
        golden = json.load(f)
    tol = float(golden["toleranceRigUnits"])

    with open(args.ts) as f:
        ts_dump = {e["type"]: normalise(e["points"]) for e in json.load(f)}
    with open(args.rust) as f:
        rust_dump = {e["type"]: normalise(e["points"]) for e in json.load(f)}

    failures = []
    print(f"HEAD parity report (tolerance {tol} rig units)")
    for fixture in golden["fixtures"]:
        typ = fixture["type"]
        radius = float(fixture["input"]["radius"])
        expected = normalise(fixture["expected"]["points64"])

        # Fixture integrity: points64 must follow the stated formula.
        formula_pts = [
            (x * float(fixture["input"]["squashX"]), y * float(fixture["input"]["squashY"]))
            for (x, y) in canonical_points(fixture["formula"], radius)
        ]
        d, w = check(f"{typ} fixture-vs-formula", formula_pts, expected, tol, failures)
        if d is not None:
            print(f"  {typ}: fixture-vs-formula max {d:.6f} (worst point {w})")

        for name, dump in (("TS", ts_dump), ("Rust", rust_dump)):
            if typ not in dump:
                failures.append(f"{typ}: missing from {name} dump")
                continue
            d, w = check(f"{typ} {name}-vs-golden", dump[typ], expected, tol, failures)
            if d is not None:
                print(f"  {typ}: {name}-vs-golden max {d:.6f} (worst point {w})")

        if typ in ts_dump and typ in rust_dump:
            d, w = check(
                f"{typ} TS-vs-Rust", ts_dump[typ], rust_dump[typ], tol, failures
            )
            if d is not None:
                print(f"  {typ}: TS-vs-Rust max {d:.6f} (worst point {w})")

    if failures:
        print("\nPARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print("\nPARITY OK: all fixtures within tolerance.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
