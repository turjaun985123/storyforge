#!/usr/bin/env python3
"""StoryForge LEGS parity comparator (CI gate).

UNVERIFIED — CI pending

Implements the numeric + joint gate from tests/PARITY-LEGS.md (section 3):
  * fixture integrity — points66 has exactly 66 points, first8/last match
    points66[0..7]/[65], sampledBoundingBox matches points66;
  * TS dump vs golden, Rust dump vs golden — exactly 66 points each, no
    NaN/Inf, per-point Euclidean distance <= tolerance (0.5 rig units);
  * TS vs Rust directly, same rule;
  * joint gate — each backend's computeLegJoints output vs the fixture's
    expected joints (hip/knee/ankle/footAnchor), same tolerance;
  * cross-checks per backend (PARITY-LEGS.md section 3.5): outline
    point 32 == ankle + dirShin * (thickness * 0.60); point 65 ==
    hip - dirThigh * thickness; midpoint(points 0, 64) == hip;
    midpoint(points 31, 33) == ankle;
  * ground-line gate (PARITY-LEGS.md section 3.6): each backend's
    pose-A ankle.y (its derived standing height) vs the fixture's
    pose-A ankle.y, and TS vs Rust pose-A ankle.y directly, <= tol.
Prints a per-fixture report (max outline distance, worst point index +
segment, per-joint distances) and exits non-zero on any failure.

Usage:
  compare_legs.py --fixtures tests/fixtures/leg-golden.json \
      --ts ts-leg-outlines.json --rust rust-leg-outlines.json
Dump JSON shape: [{"type": "slim", "pose": "A",
                   "joints": {"hip": {"x":..,"y":..}, ...},
                   "points": [{"x":..,"y":..} x66]}]
(points may also be [x, y] pairs, as the Rust dumper emits).
"""

import argparse
import json
import math
import sys

JOINT_NAMES = ["hip", "knee", "ankle", "footAnchor"]


def segment_of(index):
    if index <= 31:
        return "left"
    if index == 32:
        return "ankle-cap"
    if index <= 64:
        return "right"
    return "hip-cap"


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


def check_joints(label, produced, expected, tol, failures):
    max_d = 0.0
    for name in JOINT_NAMES:
        if name not in produced:
            failures.append(f"{label}: joint '{name}' missing")
            continue
        p = produced[name]
        if not (math.isfinite(p[0]) and math.isfinite(p[1])):
            failures.append(f"{label}: joint '{name}' is NaN/Inf")
            continue
        d = dist(p, expected[name])
        max_d = max(max_d, d)
        if d > tol:
            failures.append(
                f"{label}: joint '{name}' distance {d:.6f} > tolerance {tol}"
            )
    return max_d


def load_dump(path):
    with open(path) as f:
        entries = json.load(f)
    out = {}
    for e in entries:
        joints = {name: as_point(p) for name, p in (e.get("joints") or {}).items()}
        out[(e["type"], e["pose"])] = {
            "points": normalise(e["points"]),
            "joints": joints,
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
    print(f"LEGS parity report (tolerance {tol} rig units)")
    for fixture in golden["fixtures"]:
        key = (fixture["type"], fixture["pose"])
        label = f"{key[0]}/{key[1]}"
        inp = fixture["input"]
        expected = normalise(fixture["expected"]["points66"])
        expected_joints = {
            name: as_point(p) for name, p in fixture["expected"]["joints"].items()
        }

        # Fixture integrity: counts, first8/last, bounding box.
        if len(expected) != 66:
            failures.append(f"{label} fixture: points66 count {len(expected)} != 66")
            continue
        first8 = normalise(fixture["expected"]["first8"])
        if first8 != expected[:8]:
            failures.append(f"{label} fixture: first8 != points66[0..7]")
        if as_point(fixture["expected"]["last"]) != expected[65]:
            failures.append(f"{label} fixture: last != points66[65]")
        bb = fixture["expected"]["sampledBoundingBox"]
        xs = [p[0] for p in expected]
        ys = [p[1] for p in expected]
        for name, got, want in (
            ("minX", min(xs), bb["minX"]), ("maxX", max(xs), bb["maxX"]),
            ("minY", min(ys), bb["minY"]), ("maxY", max(ys), bb["maxY"]),
        ):
            if abs(got - float(want)) > tol:
                failures.append(f"{label} fixture: bounding box {name} {got} != {want}")

        # FK directions from the fixture input, for the cross-checks.
        # SIGN LAW (SPEC-LEGS.md): shin angle = hipAngle - kneeBend.
        a_t = math.radians(float(inp["hipAngle"]))
        a_s = math.radians(float(inp["hipAngle"]) - float(inp["kneeBend"]))
        dir_thigh = (math.sin(a_t), math.cos(a_t))
        dir_shin = (math.sin(a_s), math.cos(a_s))
        thickness = float(inp["thickness"])

        for name, dump in (("TS", ts_dump), ("Rust", rust_dump)):
            if key not in dump:
                failures.append(f"{label}: missing from {name} dump")
                continue
            entry = dump[key]
            d, w = check_points(f"{label} {name}-vs-golden", entry["points"], expected, tol, failures)
            if d is not None:
                print(f"  {label}: {name}-vs-golden max {d:.6f} (worst point {w}, {segment_of(w)})")
            if not entry["joints"]:
                failures.append(f"{label}: {name} dump carries no joints")
                continue
            d = check_joints(
                f"{label} {name}-joints-vs-expected", entry["joints"], expected_joints, tol, failures
            )
            print(f"  {label}: {name}-joints max {d:.6f}")
            # Cross-checks: the backend's own outline vs its own joints.
            pts, j = entry["points"], entry["joints"]
            if len(pts) == 66:
                checks = [
                    ("point32 ankle-cap", pts[32],
                     (j["ankle"][0] + dir_shin[0] * thickness * 0.60,
                      j["ankle"][1] + dir_shin[1] * thickness * 0.60)),
                    ("point65 hip-cap", pts[65],
                     (j["hip"][0] - dir_thigh[0] * thickness,
                      j["hip"][1] - dir_thigh[1] * thickness)),
                    ("midpoint(0,64) hip",
                     ((pts[0][0] + pts[64][0]) / 2.0, (pts[0][1] + pts[64][1]) / 2.0),
                     j["hip"]),
                    ("midpoint(31,33) ankle",
                     ((pts[31][0] + pts[33][0]) / 2.0, (pts[31][1] + pts[33][1]) / 2.0),
                     j["ankle"]),
                ]
                for cname, got, want in checks:
                    d = dist(got, want)
                    if d > tol:
                        failures.append(
                            f"{label} {name}: cross-check {cname} distance {d:.6f} > tolerance {tol}"
                        )

        if key in ts_dump and key in rust_dump:
            d, w = check_points(
                f"{label} TS-vs-Rust", ts_dump[key]["points"], rust_dump[key]["points"], tol, failures
            )
            if d is not None:
                print(f"  {label}: TS-vs-Rust max {d:.6f} (worst point {w}, {segment_of(w)})")

        # Ground-line gate (PARITY-LEGS.md section 3.6): pose A only.
        # Each backend's derived standing height is its pose-A ankle.y.
        if fixture["pose"] == "A":
            want_ground = expected_joints["ankle"][1]
            ground = {}
            for name, dump in (("TS", ts_dump), ("Rust", rust_dump)):
                if key in dump and "ankle" in dump[key]["joints"]:
                    ground[name] = dump[key]["joints"]["ankle"][1]
                    d = abs(ground[name] - want_ground)
                    print(f"  {label}: {name} ground-line ankle.y {ground[name]:.6f} (fixture {want_ground:.6f}, diff {d:.6f})")
                    if d > tol:
                        failures.append(
                            f"{label} {name}: ground-line ankle.y diff {d:.6f} > tolerance {tol}"
                        )
                else:
                    failures.append(f"{label}: {name} dump missing pose-A ankle for ground-line gate")
            if "TS" in ground and "Rust" in ground:
                d = abs(ground["TS"] - ground["Rust"])
                print(f"  {label}: ground-line TS-vs-Rust diff {d:.6f}")
                if d > tol:
                    failures.append(
                        f"{label}: ground-line TS-vs-Rust diff {d:.6f} > tolerance {tol}"
                    )

    if failures:
        print("\nPARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print("\nPARITY OK: all fixtures + joints within tolerance.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
