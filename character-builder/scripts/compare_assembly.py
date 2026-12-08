#!/usr/bin/env python3
"""StoryForge ASSEMBLY parity comparator (CI gate).

UNVERIFIED — CI pending

Implements the numeric gate from tests/PARITY-ASSEMBLY.md (section 3):
  * joints — each backend's 17 body-space joints + headCentre vs the
    fixture's expected values, Euclidean distance <= tolerance
    (0.5 rig units), no NaN/Inf; worst joint named per backend;
  * cross-checks per backend — |handAnchor - wrist| == 6 and
    |footAnchor - ankle| == 6 per side (the stub lengths, checked as
    distances because the body-space direction is the mirrored local
    one). Shoulder/hip-vs-torso-anchors is subsumed: the fixture's
    expected shoulder/hip values ARE the computeTorsoAnchors outputs;
  * derived numbers — groundY and height vs expected <= tol per
    backend AND cross-backend <= tol; bbox all four edges likewise;
  * outlines (shape) — per-part point counts EXACTLY equal to
    expected.outlinePointCounts (key sets must match too), outline
    point 0 within <= tol of expected.firstPoints;
  * draw order — the produced array must equal expected.drawOrder
    EXACTLY, element by element.
Prints a per-fixture report (worst joint, derived-number diffs,
count/first-point results, draw-order verdict) and exits non-zero on
any failure.

Usage:
  compare_assembly.py --fixtures tests/fixtures/assembly-golden.json \
      --ts ts-assembly.json --rust rust-assembly.json
Dump JSON shape (both backends): [{"preset": "regular-adult",
  "joints": {name: {"x":..,"y":..} x17}, "headCentre": {"x":..,"y":..},
  "groundY": f, "height": f,
  "bbox": {"minX":..,"minY":..,"maxX":..,"maxY":..},
  "outlinePointCounts": {part: n}, "firstPoints": {part: {"x":..,"y":..}},
  "drawOrder": [part, ...]}]
"""

import argparse
import json
import math
import sys

JOINT_NAMES = [
    "neck", "shoulderL", "shoulderR", "elbowL", "elbowR", "wristL",
    "wristR", "handAnchorL", "handAnchorR", "hipL", "hipR", "kneeL",
    "kneeR", "ankleL", "ankleR", "footAnchorL", "footAnchorR",
]

STUB_CHECKS = [
    ("handAnchorL", "wristL"),
    ("handAnchorR", "wristR"),
    ("footAnchorL", "ankleL"),
    ("footAnchorR", "ankleR"),
]

BBOX_EDGES = ["minX", "minY", "maxX", "maxY"]


def as_point(p):
    if isinstance(p, dict):
        return (float(p["x"]), float(p["y"]))
    return (float(p[0]), float(p[1]))


def dist(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def finite(p):
    return math.isfinite(p[0]) and math.isfinite(p[1])


def load_dump(path):
    with open(path) as f:
        entries = json.load(f)
    return {e["preset"]: e for e in entries}


def check_backend(label, entry, expected, tol, failures):
    """Check one backend's dump entry against the fixture. Returns a
    report dict with the worst distances seen."""
    report = {"worst_joint": (None, 0.0), "worst_first": (None, 0.0)}

    # Joints + headCentre.
    joints = entry.get("joints") or {}
    for name in JOINT_NAMES:
        if name not in joints:
            failures.append(f"{label}: joint '{name}' missing")
            continue
        p = as_point(joints[name])
        if not finite(p):
            failures.append(f"{label}: joint '{name}' is NaN/Inf")
            continue
        d = dist(p, as_point(expected["joints"][name]))
        if d > report["worst_joint"][1]:
            report["worst_joint"] = (name, d)
        if d > tol:
            failures.append(
                f"{label}: joint '{name}' distance {d:.6f} > tolerance {tol}"
            )
    if "headCentre" not in entry:
        failures.append(f"{label}: headCentre missing")
    else:
        p = as_point(entry["headCentre"])
        if not finite(p):
            failures.append(f"{label}: headCentre is NaN/Inf")
        else:
            d = dist(p, as_point(expected["headCentre"]))
            report["head_centre"] = d
            if d > tol:
                failures.append(
                    f"{label}: headCentre distance {d:.6f} > tolerance {tol}"
                )

    # Stub-length cross-checks (distances, per side).
    for anchor, base in STUB_CHECKS:
        if anchor in joints and base in joints:
            d = abs(dist(as_point(joints[anchor]), as_point(joints[base])) - 6.0)
            if d > tol:
                failures.append(
                    f"{label}: stub check |{anchor}-{base}| off by {d:.6f} > tolerance {tol}"
                )

    # Derived numbers.
    for field in ("groundY", "height"):
        if field not in entry:
            failures.append(f"{label}: '{field}' missing")
            continue
        got = float(entry[field])
        if not math.isfinite(got):
            failures.append(f"{label}: '{field}' is NaN/Inf")
            continue
        d = abs(got - float(expected[field]))
        report[field] = d
        if d > tol:
            failures.append(
                f"{label}: {field} diff {d:.6f} > tolerance {tol} (got {got}, want {expected[field]})"
            )

    # BBox edges.
    bbox = entry.get("bbox") or {}
    worst_edge = 0.0
    for edge in BBOX_EDGES:
        if edge not in bbox:
            failures.append(f"{label}: bbox edge '{edge}' missing")
            continue
        d = abs(float(bbox[edge]) - float(expected["bbox"][edge]))
        worst_edge = max(worst_edge, d)
        if d > tol:
            failures.append(
                f"{label}: bbox {edge} diff {d:.6f} > tolerance {tol}"
            )
    report["bbox_worst"] = worst_edge

    # Outline point counts — EXACT, key sets included.
    counts = entry.get("outlinePointCounts") or {}
    want_counts = expected["outlinePointCounts"]
    if set(counts) != set(want_counts):
        failures.append(
            f"{label}: outlinePointCounts parts {sorted(counts)} != expected {sorted(want_counts)}"
        )
    for part, want in want_counts.items():
        if part in counts and int(counts[part]) != int(want):
            failures.append(
                f"{label}: point count for '{part}' is {counts[part]}, expected exactly {want}"
            )
    report["counts_ok"] = counts == want_counts

    # First points.
    firsts = entry.get("firstPoints") or {}
    want_firsts = expected["firstPoints"]
    if set(firsts) != set(want_firsts):
        failures.append(
            f"{label}: firstPoints parts {sorted(firsts)} != expected {sorted(want_firsts)}"
        )
    for part, want in want_firsts.items():
        if part not in firsts:
            continue
        p = as_point(firsts[part])
        if not finite(p):
            failures.append(f"{label}: firstPoint '{part}' is NaN/Inf")
            continue
        d = dist(p, as_point(want))
        if d > report["worst_first"][1]:
            report["worst_first"] = (part, d)
        if d > tol:
            failures.append(
                f"{label}: firstPoint '{part}' distance {d:.6f} > tolerance {tol}"
            )

    # Draw order — EXACT array equality.
    got_order = entry.get("drawOrder")
    report["draw_order_ok"] = got_order == expected["drawOrder"]
    if not report["draw_order_ok"]:
        failures.append(
            f"{label}: drawOrder {got_order} != expected {expected['drawOrder']}"
        )
    return report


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
    print(f"ASSEMBLY parity report (tolerance {tol} rig units)")
    for fixture in golden["fixtures"]:
        preset = fixture["preset"]
        expected = fixture["expected"]
        print(f"  fixture {preset}:")
        reports = {}
        for name, dump in (("TS", ts_dump), ("Rust", rust_dump)):
            if preset not in dump:
                failures.append(f"{preset}: missing from {name} dump")
                continue
            r = check_backend(f"{preset} {name}", dump[preset], expected, tol, failures)
            reports[name] = r
            wj, wd = r["worst_joint"]
            wf, fd = r["worst_first"]
            print(
                f"    {name}: worst joint {wj} {wd:.6f}; headCentre "
                f"{r.get('head_centre', float('nan')):.6f}; groundY diff "
                f"{r.get('groundY', float('nan')):.6f}; height diff "
                f"{r.get('height', float('nan')):.6f}; bbox worst edge "
                f"{r.get('bbox_worst', float('nan')):.6f}; counts exact "
                f"{r['counts_ok']}; worst first-point {wf} {fd:.6f}; "
                f"drawOrder exact {r['draw_order_ok']}"
            )

        # Cross-backend agreement on the derived numbers + joints.
        if preset in ts_dump and preset in rust_dump:
            tj, rj = ts_dump[preset]["joints"], rust_dump[preset]["joints"]
            worst = 0.0
            for name_ in JOINT_NAMES:
                if name_ in tj and name_ in rj:
                    worst = max(worst, dist(as_point(tj[name_]), as_point(rj[name_])))
            print(f"    cross-backend: worst joint TS-vs-Rust {worst:.6f}")
            if worst > tol:
                failures.append(
                    f"{preset}: cross-backend worst joint distance {worst:.6f} > tolerance {tol}"
                )
            for field in ("groundY", "height"):
                d = abs(float(ts_dump[preset][field]) - float(rust_dump[preset][field]))
                print(f"    cross-backend: {field} TS-vs-Rust diff {d:.6f}")
                if d > tol:
                    failures.append(
                        f"{preset}: cross-backend {field} diff {d:.6f} > tolerance {tol}"
                    )
            for edge in BBOX_EDGES:
                d = abs(
                    float(ts_dump[preset]["bbox"][edge])
                    - float(rust_dump[preset]["bbox"][edge])
                )
                if d > tol:
                    failures.append(
                        f"{preset}: cross-backend bbox {edge} diff {d:.6f} > tolerance {tol}"
                    )

    if failures:
        print("\nPARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print("\nPARITY OK: all fixtures + joints + derived numbers within tolerance.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
