#!/usr/bin/env python3
"""StoryForge TORSO parity comparator (CI gate).

UNVERIFIED — CI pending

Implements the numeric gate from tests/PARITY-TORSO.md (sections 2-3):
  * fixture integrity — every fixture's points64 and keyPoints are
    recomputed from the canonical closed-form formulas stated in
    torso-golden.json (fixture formula params) and must match within
    tolerance (fixtures are ground truth, never captured);
  * TS dump vs golden, Rust dump vs golden — exactly 64 points each, no
    NaN/Inf, per-point Euclidean distance <= tolerance (0.5 rig units);
  * TS vs Rust directly, same rule;
  * anchor gate — each backend's computeTorsoAnchors output vs the
    fixture's 9 expected keyPoints, same tolerance; plus the cross-check
    that each backend's shoulderL/hipL/hipR/shoulderR anchors equal its
    own outline points 0/31/32/63.
Prints a per-fixture report (max distance, worst point index) and exits
non-zero on any failure.

Usage:
  compare_torso.py --fixtures tests/fixtures/torso-golden.json \
      --ts ts-torso-outlines.json --rust rust-torso-outlines.json
Dump JSON shape: [{"type": "slim", "points": [{"x":..,"y":..} x64],
                   "anchors": {"neck": {"x":..,"y":..}, ...}}]
(points may also be [x, y] pairs, as the Rust dumper emits).
"""

import argparse
import json
import math
import sys

ANCHOR_NAMES = [
    "neck", "shoulderL", "shoulderR", "waistL", "waistR",
    "hipL", "hipR", "hipCentre", "chest",
]
# Anchor -> outline point index cross-check (PARITY-TORSO.md section 3.5).
ANCHOR_OUTLINE_INDEX = {"shoulderL": 0, "hipL": 31, "hipR": 32, "shoulderR": 63}


def multiplier(params, t):
    """Canonical profile multiplier m(t) from a fixture's formula params."""
    top = params["profileTop"]
    bottom = params["profileBottom"]
    if "bulgeSigma" in params:  # round-belly: linear base + additive gaussian
        base = top + (bottom - top) * t
        d = t - params["bulgeCentre"]
        return base + params["bulgeAmplitude"] * math.exp(
            -(d * d) / (2.0 * params["bulgeSigma"] ** 2)
        )
    waist = params["profileWaist"]
    waist_t = params["waistT"]
    if t <= waist_t:
        return top + (waist - top) * (t / waist_t)
    return waist + (bottom - waist) * ((t - waist_t) / (1.0 - waist_t))


def canonical_points_and_anchors(formula, inp):
    """Recompute the 64 canonical outline points + 9 anchors from a formula.

    All fixtures use bend = lean = 0, so the spine is S(t) = (0, length*t).
    """
    params = formula["params"]
    length = float(inp["length"])
    if float(inp["bend"]) != 0.0 or float(inp["lean"]) != 0.0:
        raise ValueError("canonical recompute assumes bend = lean = 0 fixtures")

    def half(t):
        w_base = float(inp["widthTop"]) + (float(inp["widthBottom"]) - float(inp["widthTop"])) * t
        return length * w_base * multiplier(params, t) / 2.0

    points = []
    for k in range(32):
        t = k / 31.0
        points.append((-half(t), length * t))
    for j in range(32):
        t = 1.0 - j / 31.0
        points.append((half(t), length * t))

    def pair(t):
        return (-half(t), length * t), (half(t), length * t)

    shoulder_l, shoulder_r = pair(0.0)
    waist_l, waist_r = pair(0.55)
    hip_l, hip_r = pair(1.0)
    anchors = {
        "neck": (0.0, 0.0),
        "shoulderL": shoulder_l,
        "shoulderR": shoulder_r,
        "waistL": waist_l,
        "waistR": waist_r,
        "hipL": hip_l,
        "hipR": hip_r,
        "hipCentre": (0.0, length),
        "chest": (0.0, 0.30 * length),
    }
    return points, anchors


def normalise(raw_points):
    pts = []
    for p in raw_points:
        if isinstance(p, dict):
            pts.append((float(p["x"]), float(p["y"])))
        else:
            pts.append((float(p[0]), float(p[1])))
    return pts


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


def check_anchors(label, produced, expected, tol, failures):
    """produced/expected: {name: (x, y)}. Returns max distance."""
    max_d = 0.0
    for name in ANCHOR_NAMES:
        if name not in produced:
            failures.append(f"{label}: anchor '{name}' missing")
            continue
        p = produced[name]
        if not (math.isfinite(p[0]) and math.isfinite(p[1])):
            failures.append(f"{label}: anchor '{name}' is NaN/Inf")
            continue
        d = dist(p, expected[name])
        max_d = max(max_d, d)
        if d > tol:
            failures.append(
                f"{label}: anchor '{name}' distance {d:.6f} > tolerance {tol}"
            )
    return max_d


def load_dump(path):
    with open(path) as f:
        entries = json.load(f)
    out = {}
    for e in entries:
        anchors = {}
        for name, p in (e.get("anchors") or {}).items():
            anchors[name] = (float(p["x"]), float(p["y"])) if isinstance(p, dict) else (
                float(p[0]), float(p[1])
            )
        out[e["type"]] = {"points": normalise(e["points"]), "anchors": anchors}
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
    print(f"TORSO parity report (tolerance {tol} rig units)")
    for fixture in golden["fixtures"]:
        typ = fixture["type"]
        expected = normalise(fixture["expected"]["points64"])
        expected_anchors = {
            name: (float(p["x"]), float(p["y"]))
            for name, p in fixture["expected"]["keyPoints"].items()
        }

        # Fixture integrity: points64 + keyPoints must follow the stated formula.
        formula_pts, formula_anchors = canonical_points_and_anchors(
            fixture["formula"], fixture["input"]
        )
        d, w = check_points(f"{typ} fixture-vs-formula", formula_pts, expected, tol, failures)
        if d is not None:
            print(f"  {typ}: fixture-vs-formula max {d:.6f} (worst point {w})")
        d = check_anchors(f"{typ} fixture-anchors-vs-formula", formula_anchors, expected_anchors, tol, failures)
        print(f"  {typ}: fixture-anchors-vs-formula max {d:.6f}")

        for name, dump in (("TS", ts_dump), ("Rust", rust_dump)):
            if typ not in dump:
                failures.append(f"{typ}: missing from {name} dump")
                continue
            entry = dump[typ]
            d, w = check_points(f"{typ} {name}-vs-golden", entry["points"], expected, tol, failures)
            if d is not None:
                print(f"  {typ}: {name}-vs-golden max {d:.6f} (worst point {w})")
            if not entry["anchors"]:
                failures.append(f"{typ}: {name} dump carries no anchors")
            else:
                d = check_anchors(
                    f"{typ} {name}-anchors-vs-keyPoints", entry["anchors"], expected_anchors, tol, failures
                )
                print(f"  {typ}: {name}-anchors max {d:.6f}")
                # Cross-check: anchors must equal the backend's own outline corners.
                for anchor_name, idx in ANCHOR_OUTLINE_INDEX.items():
                    if anchor_name in entry["anchors"] and len(entry["points"]) == 64:
                        d = dist(entry["anchors"][anchor_name], entry["points"][idx])
                        if d > tol:
                            failures.append(
                                f"{typ} {name}: anchor '{anchor_name}' vs own outline "
                                f"point {idx} distance {d:.6f} > tolerance {tol}"
                            )

        if typ in ts_dump and typ in rust_dump:
            d, w = check_points(
                f"{typ} TS-vs-Rust", ts_dump[typ]["points"], rust_dump[typ]["points"], tol, failures
            )
            if d is not None:
                print(f"  {typ}: TS-vs-Rust max {d:.6f} (worst point {w})")

    if failures:
        print("\nPARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print("\nPARITY OK: all fixtures + anchors within tolerance.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
