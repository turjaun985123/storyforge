#!/usr/bin/env python3
"""StoryForge STORY parity comparator (CI gate).

UNVERIFIED — CI pending

Implements the gates from tests/PARITY-STORY.md:
  * section 3 (numeric) — per sample time, per member, per backend:
    every sampled pose field within poseToleranceDeg (0.01) of the
    fixture, x within xTolerance (0.001), scale within
    scaleTolerance (0.001), facing EXACTLY equal, no NaN/Inf; the
    fixtured placed joint (adult handAnchorR, kid ankleL) within
    toleranceRigUnits (0.5); rigGroundY within 0.5. Cross-backend:
    the two backends' sampled states and joints must agree with
    each other within the same bounds.
  * section 3.4 (ground, EXACT within groundContactTolerance =
    1e-6, read from geometry) — per sample, per member, per
    backend: placedGroundY == the scene groundLineY (1500) and the
    support contact max(ankleL.y, ankleR.y) == 1500. At t=1.5 the
    kid's support is ankleR; the swung ankleL is compared as a
    JOINT (0.5 gate), never as a ground failure.
  * section 3.6 (segment identity) — per sample, per member, per
    backend: reported fromKeyT / toKeyT / ease EXACTLY equal to
    the fixture's segment; u and easedU within 0.001. This is the
    ease gate: the fixtured smooth samples sit at u=0.5, where the
    curves coincide in value, so the ease a sampler applied is
    compared as data. A missing segment block is a failure.
  * section 4 (walk expansion, EXACT beyond the fixture's 6-decimal
    rounding) — per backend: generateWalkKeys output has exactly 9
    keys and matches walkGeneration.expandedKeys field by field
    (t, pose, x within 1e-6; facing and ease exactly; the fixture's
    `phase` annotation is checked against the key's quarter-cycle
    index, as it is fixture metadata, not a Keyframe field), and
    the walkPose spot pins (0, 0.25, 0.5 == 0, 1.25 == 0.25) hold
    within 1e-6.
Prints a per-sample report (section 3.5: worst pose field, joint
distance, segment, ground verdict) and exits non-zero on failure.

Usage:
  compare_story.py --fixtures tests/fixtures/story-golden.json \
      --ts ts-story.json --rust rust-story.json
Dump JSON shape (both backends):
  {"samples": [{"t", "members": {"adult": {...}, "kid": {...}}}] ,
   "walkKeys": [...], "walkPosePins": {"0": pose, "0.25": pose,
   "0.5": pose, "1.25": pose}}
"""

import argparse
import json
import math
import sys

POSE_LIMBS = [
    ("armLeft", ["shoulderAngle", "elbowBend"]),
    ("armRight", ["shoulderAngle", "elbowBend"]),
    ("legLeft", ["hipAngle", "kneeBend"]),
    ("legRight", ["hipAngle", "kneeBend"]),
]
POSE_SCALARS = ["torsoBend", "torsoLean"]
SEG_TOL = 0.001
WALK_TOL = 1e-6


def pose_fields(pose):
    """Flatten a pose to {dotted-field: value}."""
    out = {}
    for limb, fields in POSE_LIMBS:
        for f in fields:
            out[f"{limb}.{f}"] = float(pose[limb][f])
    for f in POSE_SCALARS:
        out[f] = float(pose[f])
    return out


def as_point(p):
    if isinstance(p, dict):
        return (float(p["x"]), float(p["y"]))
    return (float(p[0]), float(p[1]))


def dist(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def finite(*vals):
    return all(math.isfinite(v) for v in vals)


def check_state(label, entry, expected, fx, failures):
    """Section 3 sampled-state + joint + ground for one member of
    one backend at one sample. Returns a report dict."""
    pose_tol = fx["poseToleranceDeg"]
    x_tol = fx["xTolerance"]
    scale_tol = fx["scaleTolerance"]
    joint_tol = fx["toleranceRigUnits"]
    ground_tol = fx["groundContactTolerance"]
    ground_line = fx["story"]["scene"]["groundLineY"]

    report = {"worst_pose": (None, 0.0), "joint_dist": 0.0, "ground_ok": True}

    # --- sampled pose (0.01) -------------------------------------
    got_pose = pose_fields(entry["pose"])
    exp_pose = pose_fields(expected["pose"])
    for field, exp in exp_pose.items():
        got = got_pose.get(field)
        if got is None or not finite(got):
            failures.append(f"{label}: pose field '{field}' missing/non-finite")
            continue
        d = abs(got - exp)
        if d > report["worst_pose"][1]:
            report["worst_pose"] = (field, d)
        if d > pose_tol:
            failures.append(
                f"{label}: pose '{field}' {got} vs expected {exp} (diff {d} > {pose_tol})"
            )

    # --- x / scale / facing --------------------------------------
    if not finite(entry["x"]) or abs(entry["x"] - expected["x"]) > x_tol:
        failures.append(
            f"{label}: x {entry['x']} vs expected {expected['x']} (tol {x_tol})"
        )
    if not finite(entry["scale"]) or abs(entry["scale"] - expected["scale"]) > scale_tol:
        failures.append(
            f"{label}: scale {entry['scale']} vs expected {expected['scale']} (tol {scale_tol})"
        )
    if entry["facing"] != expected["facing"]:
        failures.append(
            f"{label}: facing '{entry['facing']}' !== expected '{expected['facing']}' (exact)"
        )

    # --- fixtured placed joint (0.5) ------------------------------
    for name, exp_p in expected["joints"].items():
        got_p = as_point(entry["joints"][name])
        if not finite(*got_p):
            failures.append(f"{label}: joint '{name}' non-finite")
            continue
        d = dist(got_p, as_point(exp_p))
        report["joint_dist"] = max(report["joint_dist"], d)
        if d > joint_tol:
            failures.append(
                f"{label}: joint '{name}' {got_p} vs expected {as_point(exp_p)} (dist {d} > {joint_tol})"
            )

    # --- rigGroundY (the sampled rig's own ground line) -----------
    if not finite(entry["rigGroundY"]) or abs(entry["rigGroundY"] - expected["rigGroundY"]) > joint_tol:
        failures.append(
            f"{label}: rigGroundY {entry['rigGroundY']} vs expected {expected['rigGroundY']} (tol {joint_tol})"
        )

    # --- ground contact (EXACT, from geometry) --------------------
    if abs(entry["placedGroundY"] - ground_line) > ground_tol:
        report["ground_ok"] = False
        failures.append(
            f"{label}: placedGroundY {entry['placedGroundY']} != ground line {ground_line} (tol {ground_tol})"
        )
    if abs(entry["supportAnkleY"] - ground_line) > ground_tol:
        report["ground_ok"] = False
        failures.append(
            f"{label}: support ankle max(ankleL.y, ankleR.y) = {entry['supportAnkleY']} != ground line {ground_line} (tol {ground_tol})"
        )

    # --- segment identity (EXACT / near-exact) ---------------------
    seg = entry.get("segment")
    exp_seg = expected["segment"]
    if seg is None:
        failures.append(f"{label}: segment block missing (section 3.6: a missing block is a fail)")
    else:
        for f in ("fromKeyT", "toKeyT"):
            if seg[f] != exp_seg[f]:
                failures.append(
                    f"{label}: segment {f} {seg[f]} !== expected {exp_seg[f]} (exact)"
                )
        if seg["ease"] != exp_seg["ease"]:
            failures.append(
                f"{label}: segment ease '{seg['ease']}' !== expected '{exp_seg['ease']}' (exact — the ease gate)"
            )
        for f in ("u", "easedU"):
            if abs(seg[f] - exp_seg[f]) > SEG_TOL:
                failures.append(
                    f"{label}: segment {f} {seg[f]} vs expected {exp_seg[f]} (tol {SEG_TOL})"
                )
    return report


def check_cross(label, a, b, fx, failures):
    """Cross-backend agreement within the section 3 bounds."""
    pose_tol = fx["poseToleranceDeg"]
    pa, pb = pose_fields(a["pose"]), pose_fields(b["pose"])
    for field in pa:
        d = abs(pa[field] - pb[field])
        if d > pose_tol:
            failures.append(f"{label}: cross-backend pose '{field}' diff {d} > {pose_tol}")
    if abs(a["x"] - b["x"]) > fx["xTolerance"]:
        failures.append(f"{label}: cross-backend x diff {abs(a['x'] - b['x'])}")
    if abs(a["scale"] - b["scale"]) > fx["scaleTolerance"]:
        failures.append(f"{label}: cross-backend scale diff {abs(a['scale'] - b['scale'])}")
    if a["facing"] != b["facing"]:
        failures.append(f"{label}: cross-backend facing '{a['facing']}' vs '{b['facing']}'")
    for name in a["joints"]:
        d = dist(as_point(a["joints"][name]), as_point(b["joints"][name]))
        if d > fx["toleranceRigUnits"]:
            failures.append(f"{label}: cross-backend joint '{name}' dist {d} > {fx['toleranceRigUnits']}")


def check_walk(label, dump, fx, failures):
    """Section 4 walk-expansion gate for one backend."""
    expected_keys = fx["walkGeneration"]["expandedKeys"]
    keys = dump.get("walkKeys")
    if keys is None:
        failures.append(f"{label}: walkKeys missing")
        return
    if len(keys) != len(expected_keys):
        failures.append(
            f"{label}: generateWalkKeys produced {len(keys)} keys, expected {len(expected_keys)}"
        )
        return
    for i, (got, exp) in enumerate(zip(keys, expected_keys)):
        if abs(got["t"] - exp["t"]) > WALK_TOL:
            failures.append(f"{label}: walk key {i} t {got['t']} vs expected {exp['t']}")
        if abs(got["x"] - exp["x"]) > WALK_TOL:
            failures.append(f"{label}: walk key {i} x {got['x']} vs expected {exp['x']}")
        if got.get("facing") != exp["facing"]:
            failures.append(
                f"{label}: walk key {i} facing {got.get('facing')!r} !== expected {exp['facing']!r} (exact, every key)"
            )
        if got.get("ease") != exp["ease"]:
            failures.append(
                f"{label}: walk key {i} ease {got.get('ease')!r} !== expected {exp['ease']!r} (exact)"
            )
        gp, ep = pose_fields(got["pose"]), pose_fields(exp["pose"])
        for field, ev in ep.items():
            if abs(gp[field] - ev) > WALK_TOL:
                failures.append(
                    f"{label}: walk key {i} pose '{field}' {gp[field]} vs expected {ev}"
                )
        # The fixture's `phase` is annotation metadata: it must
        # agree with the key's quarter-cycle position.
        if abs(exp["phase"] - i / 4.0) > WALK_TOL:
            failures.append(f"{label}: fixture walk key {i} phase annotation {exp['phase']} inconsistent")

    pins = dump.get("walkPosePins") or {}
    for phase in ("0", "0.25", "0.5", "1.25"):
        if phase not in pins:
            failures.append(f"{label}: walkPose pin {phase} missing")
    if all(p in pins for p in ("0", "0.25", "0.5", "1.25")):
        p0, p25 = pose_fields(pins["0"]), pose_fields(pins["0.25"])
        # Spot pins from section 4.3, as full poses.
        expected0 = {
            "armLeft.shoulderAngle": 10.0, "armLeft.elbowBend": 8.0,
            "armRight.shoulderAngle": 10.0, "armRight.elbowBend": 8.0,
            "legLeft.hipAngle": 0.0, "legLeft.kneeBend": 0.0,
            "legRight.hipAngle": 0.0, "legRight.kneeBend": 0.0,
            "torsoBend": 0.04, "torsoLean": 0.0,
        }
        expected25 = {
            "armLeft.shoulderAngle": -2.0, "armLeft.elbowBend": 8.0,
            "armRight.shoulderAngle": 22.0, "armRight.elbowBend": 8.0,
            "legLeft.hipAngle": 20.0, "legLeft.kneeBend": 0.0,
            "legRight.hipAngle": -20.0, "legRight.kneeBend": 30.0,
            "torsoBend": 0.04, "torsoLean": 0.0,
        }
        for field, ev in expected0.items():
            if abs(p0[field] - ev) > WALK_TOL:
                failures.append(f"{label}: walkPose(0) '{field}' {p0[field]} vs pin {ev}")
        for field, ev in expected25.items():
            if abs(p25[field] - ev) > WALK_TOL:
                failures.append(f"{label}: walkPose(0.25) '{field}' {p25[field]} vs pin {ev}")
        for name, a, b in (("0.5 vs 0", pins["0.5"], pins["0"]), ("1.25 vs 0.25", pins["1.25"], pins["0.25"])):
            fa, fb = pose_fields(a), pose_fields(b)
            for field in fa:
                if abs(fa[field] - fb[field]) > WALK_TOL:
                    failures.append(f"{label}: walkPose {name}: '{field}' {fa[field]} vs {fb[field]}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fixtures", required=True)
    ap.add_argument("--ts", required=True)
    ap.add_argument("--rust", required=True)
    args = ap.parse_args()

    fx = json.load(open(args.fixtures))
    dumps = {
        "TS": json.load(open(args.ts)),
        "Rust": json.load(open(args.rust)),
    }
    failures = []

    print("STORY parity gate (PARITY-STORY.md sections 3-4)")
    for sample in fx["samples"]:
        t = sample["t"]
        for backend, dump in dumps.items():
            entry_sample = next((s for s in dump["samples"] if s["t"] == t), None)
            if entry_sample is None:
                failures.append(f"{backend} t={t}: sample missing from dump")
                continue
            for member_id, expected in sample["members"].items():
                entry = entry_sample["members"].get(member_id)
                if entry is None:
                    failures.append(f"{backend} t={t} '{member_id}': member missing from dump")
                    continue
                label = f"{backend} t={t} '{member_id}'"
                rep = check_state(label, entry, expected, fx, failures)
                seg = entry.get("segment") or {}
                print(
                    f"  {label}: segment {seg.get('fromKeyT')}->{seg.get('toKeyT')} "
                    f"u={seg.get('u')} ease={seg.get('ease')}, worst pose "
                    f"{rep['worst_pose'][0]} diff {rep['worst_pose'][1]:.6f}, "
                    f"joint dist {rep['joint_dist']:.6f}, ground "
                    f"{'OK' if rep['ground_ok'] else 'FAIL'}"
                )
        # Cross-backend.
        ts_s = next((s for s in dumps["TS"]["samples"] if s["t"] == t), None)
        rs_s = next((s for s in dumps["Rust"]["samples"] if s["t"] == t), None)
        if ts_s and rs_s:
            for member_id in sample["members"]:
                if member_id in ts_s["members"] and member_id in rs_s["members"]:
                    check_cross(
                        f"cross-backend t={t} '{member_id}'",
                        ts_s["members"][member_id],
                        rs_s["members"][member_id],
                        fx,
                        failures,
                    )

    for backend, dump in dumps.items():
        check_walk(backend, dump, fx, failures)
    print("  walk-expansion gate: 9 keys + walkPose pins checked for both backends")

    if failures:
        print("\nPARITY FAILURES:")
        for f in failures:
            print(f"  - {f}")
        sys.exit(1)
    print("\nPARITY OK: all samples, segments, ground contacts and walk keys match.")


if __name__ == "__main__":
    main()
