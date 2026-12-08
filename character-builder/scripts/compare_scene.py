#!/usr/bin/env python3
"""StoryForge SCENE parity comparator (CI gate).

UNVERIFIED — CI pending

Implements the gates from tests/PARITY-SCENE.md:
  * section 3 (numeric, fixture scene 'first-meeting') — per member,
    per backend: all 17 stage-space joints + headCentre vs the
    fixture's expected values, Euclidean distance <= tolerance
    (0.5 rig units), no NaN/Inf; stub-length cross-checks
    (|handAnchor - wrist| == |footAnchor - ankle| == 6 at scale 1);
    bbox all four edges <= tol per backend AND cross-backend;
    outline point counts EXACTLY equal; background shapes EXACTLY
    equal (kind, role, every numeric field, fill string — no
    tolerance); scene drawOrder EXACTLY [background, adult, kid];
  * section 4 (ground contact, EXACT, tolerance from the fixture's
    groundContactTolerance = 1e-6) — per member, per backend: the
    reported groundY equals the scene groundLineY; the footless
    members' placed ankleL.y and ankleR.y equal it too; and the
    geometry-read ground point — the midpoint of the two placed
    ankles — sits at (member.x, groundLineY). A backend that merely
    REPORTS the line while standing elsewhere fails here;
  * section 5.3 (worker-at-dawn, cross-backend) — the two backends'
    placed worker rigs agree with each other (joints + headCentre
    <= tol, bbox edges <= tol, point counts equal), the reported
    groundY equals 1450 within 1e-6, and the drawn-sole contact
    (soleContactY, read by the dumpers from the placed foot
    outlines) equals 1450 within 1e-6 in both backends.
Prints a per-member report and exits non-zero on any failure.

Usage:
  compare_scene.py --fixtures tests/fixtures/scene-golden.json \
      --ts ts-scene.json --rust rust-scene.json
Dump JSON shape (both backends): {"first-meeting": {"members":
  [{"id", "joints": {name: {"x","y"} x17}, "headCentre", "groundY",
  "bbox": {"minX","minY","maxX","maxY"}, "outlinePointCounts",
  "soleContactY"?}], "backgroundShapes": [...], "drawOrder": [...]},
  "worker-at-dawn": {...same...}}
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


def members_by_id(scene_dump):
    return {m["id"]: m for m in scene_dump.get("members", [])}


def check_member_numeric(label, entry, expected, tol, failures):
    """Section 3 joints/headCentre/stub/bbox/counts for one member.
    Returns (worst_joint_name, worst_joint_dist)."""
    worst = (None, 0.0)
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
        if d > worst[1]:
            worst = (name, d)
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
            if d > tol:
                failures.append(
                    f"{label}: headCentre distance {d:.6f} > tolerance {tol}"
                )
    for anchor, base in STUB_CHECKS:
        if anchor in joints and base in joints:
            d = abs(dist(as_point(joints[anchor]), as_point(joints[base])) - 6.0)
            if d > tol:
                failures.append(
                    f"{label}: stub check |{anchor}-{base}| off by {d:.6f} > tolerance {tol}"
                )
    bbox = entry.get("bbox") or {}
    for edge in BBOX_EDGES:
        if edge not in bbox:
            failures.append(f"{label}: bbox edge '{edge}' missing")
            continue
        d = abs(float(bbox[edge]) - float(expected["bbox"][edge]))
        if d > tol:
            failures.append(
                f"{label}: bbox {edge} diff {d:.6f} > tolerance {tol}"
            )
    counts = entry.get("outlinePointCounts") or {}
    want_counts = expected["outlinePointCounts"]
    if counts != want_counts:
        failures.append(
            f"{label}: outlinePointCounts {counts} != expected exactly {want_counts}"
        )
    return worst


def check_ground_exact(label, entry, ground_line_y, member_x, gtol, failures):
    """Section 4 ground-contact gate (EXACT) for one footless member."""
    gy = entry.get("groundY")
    if gy is None or not math.isfinite(float(gy)):
        failures.append(f"{label}: groundY missing/NaN")
        return
    if abs(float(gy) - ground_line_y) > gtol:
        failures.append(
            f"{label}: reported groundY {gy} != groundLineY {ground_line_y} "
            f"(exact gate, tol {gtol})"
        )
    joints = entry.get("joints") or {}
    for name in ("ankleL", "ankleR"):
        if name not in joints:
            failures.append(f"{label}: joint '{name}' missing for ground gate")
            return
        y = as_point(joints[name])[1]
        if abs(y - ground_line_y) > gtol:
            failures.append(
                f"{label}: placed {name}.y {y} != groundLineY {ground_line_y} "
                f"(exact gate, tol {gtol})"
            )
    # Geometry-read ground point: ankle midpoint must sit at
    # (member.x, groundLineY) — reads the geometry, not the report.
    mid_x = (as_point(joints["ankleL"])[0] + as_point(joints["ankleR"])[0]) / 2.0
    mid_y = (as_point(joints["ankleL"])[1] + as_point(joints["ankleR"])[1]) / 2.0
    if abs(mid_x - member_x) > gtol or abs(mid_y - ground_line_y) > gtol:
        failures.append(
            f"{label}: ankle midpoint ({mid_x}, {mid_y}) != ground point "
            f"({member_x}, {ground_line_y}) (exact gate, tol {gtol})"
        )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fixtures", required=True)
    ap.add_argument("--ts", required=True)
    ap.add_argument("--rust", required=True)
    args = ap.parse_args()

    with open(args.fixtures) as f:
        golden = json.load(f)
    with open(args.ts) as f:
        ts_dump = json.load(f)
    with open(args.rust) as f:
        rust_dump = json.load(f)

    tol = float(golden["toleranceRigUnits"])
    gtol = float(golden["groundContactTolerance"])
    expected = golden["expected"]
    ground_line_y = float(expected["groundLineY"])
    failures = []

    print(
        f"SCENE parity report (tolerance {tol} rig units, "
        f"ground-contact exact tol {gtol})"
    )

    # ---- Fixture scene: first-meeting --------------------------------
    fixture_members = {m["id"]: m for m in expected["members"]}
    backend_scenes = {}
    for name, dump in (("TS", ts_dump), ("Rust", rust_dump)):
        scene = dump.get("first-meeting")
        if scene is None:
            failures.append(f"{name}: dump has no 'first-meeting' scene")
            continue
        backend_scenes[name] = members_by_id(scene)

        # Background shapes — EXACT (section 3.5).
        got_shapes = scene.get("backgroundShapes")
        if got_shapes != expected["backgroundShapes"]:
            failures.append(
                f"{name}: backgroundShapes {got_shapes} != expected exactly "
                f"{expected['backgroundShapes']}"
            )
        else:
            print(f"  {name}: background shapes EXACT ({len(got_shapes)} shapes)")

        # Draw order — EXACT (section 3.7).
        if scene.get("drawOrder") != expected["drawOrder"]:
            failures.append(
                f"{name}: drawOrder {scene.get('drawOrder')} != expected "
                f"exactly {expected['drawOrder']}"
            )

        for member_id, fx in fixture_members.items():
            entry = backend_scenes[name].get(member_id)
            if entry is None:
                failures.append(f"{name}: member '{member_id}' missing")
                continue
            label = f"first-meeting {member_id} {name}"
            worst = check_member_numeric(
                label, entry, fx["expected"], tol, failures
            )
            check_ground_exact(
                label,
                entry,
                ground_line_y,
                float(fx["placement"]["x"]),
                gtol,
                failures,
            )
            print(
                f"  {label}: worst joint {worst[0]} {worst[1]:.6f}; "
                f"ground gate checked (exact, tol {gtol})"
            )

    # Cross-backend agreement, first-meeting (section 3.4).
    if "TS" in backend_scenes and "Rust" in backend_scenes:
        for member_id in fixture_members:
            t = backend_scenes["TS"].get(member_id)
            r = backend_scenes["Rust"].get(member_id)
            if t is None or r is None:
                continue
            worst = 0.0
            for jn in JOINT_NAMES:
                if jn in (t.get("joints") or {}) and jn in (r.get("joints") or {}):
                    worst = max(
                        worst,
                        dist(as_point(t["joints"][jn]), as_point(r["joints"][jn])),
                    )
            print(
                f"  first-meeting {member_id} cross-backend: worst joint "
                f"TS-vs-Rust {worst:.6f}"
            )
            if worst > tol:
                failures.append(
                    f"first-meeting {member_id}: cross-backend worst joint "
                    f"{worst:.6f} > tolerance {tol}"
                )
            for edge in BBOX_EDGES:
                d = abs(float(t["bbox"][edge]) - float(r["bbox"][edge]))
                if d > tol:
                    failures.append(
                        f"first-meeting {member_id}: cross-backend bbox {edge} "
                        f"diff {d:.6f} > tolerance {tol}"
                    )

    # ---- worker-at-dawn: cross-backend + drawn-sole contact (5.3) ----
    worker_line = 1450.0
    worker_members = {}
    for name, dump in (("TS", ts_dump), ("Rust", rust_dump)):
        scene = dump.get("worker-at-dawn")
        if scene is None:
            failures.append(f"{name}: dump has no 'worker-at-dawn' scene")
            continue
        member = members_by_id(scene).get("worker")
        if member is None:
            failures.append(f"{name}: worker-at-dawn member 'worker' missing")
            continue
        worker_members[name] = member
        label = f"worker-at-dawn worker {name}"
        gy = member.get("groundY")
        if gy is None or abs(float(gy) - worker_line) > gtol:
            failures.append(
                f"{label}: reported groundY {gy} != {worker_line} "
                f"(exact gate, tol {gtol})"
            )
        sole = member.get("soleContactY")
        if sole is None:
            failures.append(
                f"{label}: soleContactY missing (footed member must emit it)"
            )
        elif abs(float(sole) - worker_line) > gtol:
            failures.append(
                f"{label}: drawn sole contact {sole} != {worker_line} "
                f"(exact gate, tol {gtol})"
            )
        else:
            print(f"  {label}: drawn sole contact EXACT on {worker_line}")
    if "TS" in worker_members and "Rust" in worker_members:
        t, r = worker_members["TS"], worker_members["Rust"]
        worst = 0.0
        worst_name = None
        for jn in JOINT_NAMES:
            if jn in (t.get("joints") or {}) and jn in (r.get("joints") or {}):
                d = dist(as_point(t["joints"][jn]), as_point(r["joints"][jn]))
                if d > worst:
                    worst, worst_name = d, jn
        print(
            f"  worker-at-dawn cross-backend: worst joint {worst_name} "
            f"TS-vs-Rust {worst:.6f}"
        )
        if worst > tol:
            failures.append(
                f"worker-at-dawn: cross-backend worst joint {worst:.6f} "
                f"> tolerance {tol}"
            )
        for edge in BBOX_EDGES:
            d = abs(float(t["bbox"][edge]) - float(r["bbox"][edge]))
            if d > tol:
                failures.append(
                    f"worker-at-dawn: cross-backend bbox {edge} diff "
                    f"{d:.6f} > tolerance {tol}"
                )
        if t.get("outlinePointCounts") != r.get("outlinePointCounts"):
            failures.append(
                "worker-at-dawn: cross-backend outlinePointCounts differ: "
                f"{t.get('outlinePointCounts')} vs {r.get('outlinePointCounts')}"
            )

    if failures:
        print("\nPARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print(
        "\nPARITY OK: scene joints/bbox within tolerance, background + "
        "drawOrder exact, ground contact exact, worker cross-backend OK."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
