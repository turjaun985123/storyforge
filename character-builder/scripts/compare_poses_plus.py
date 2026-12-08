#!/usr/bin/env python3
"""storyforge / character-builder — POSES+ parity comparator (CI gate).
UNVERIFIED — CI pending

Implements tests/PARITY-POSES-PLUS.md sections 2-6 and 8:

  * Input generation (--gen <dir>): writes the fixtured scripts
    to <dir> — canonical.story (the fixture's script.text),
    noheight.story (the same script with the jump's explicit
    `height 90` omitted — section 4's default-height pin: it must
    compile to the identical story), one err-<id>.story per error
    case, and times.txt (the fixture's sampling times,
    comma-separated, for the Rust sampling dumper).
  * Compare mode (--fixtures F --assembly-fixtures AF --ts-dsl T
    --rust-dsl R --cli-out O --ts-poses TP --rust-poses RP
    --ts-samples TS --rust-samples RS --assert-file A): T/R are
    the outputs of scripts/dump_dsl.mjs and rust/bin/dump_dsl.rs
    over the generated inputs; O is the CLI's happy-path stdout on
    the canonical script; TP/RP are the outputs of
    scripts/dump_pose.mjs and rust/bin/dump_pose.rs; TS/RS are the
    outputs of scripts/dump_poses_plus.mjs and
    rust/bin/dump_poses_plus.rs; A is the shipped
    examples/v05/the-jump.assert.json.
      - section 2 (registry): both backends' pose id lists are
        exactly the seventeen ids in append-only order (Batch 28
        appended six poses; this gate's list grew with the
        library — the Batch-19 fixture pins below are unchanged);
        the two libraries agree value-for-value on all seventeen;
        each Batch-19 pose's library value deep-equals the
        fixture's poseFixtures[].pose.
      - section 3 (assembled joints): for each new pose, both
        backends' assembled joints / headCentre / groundY /
        height (where pinned) match the fixture within 0.5 rig
        units per coordinate (the derivation is exact arithmetic;
        the worst distance is printed — anything near the bound
        is a smell, per the parity doc). kneel additionally pins
        ankle.y == knee.y to 6dp. The fixture's own cross-checks
        (kneel arms == assembly REST arms, point-right legs ==
        assembly REST legs, read from AF) must hold exactly, or
        the fixture — not the code — is indicted.
      - section 4 (compile): TS, Rust and CLI compilations of
        the canonical script deep-equal the fixture's
        expectedStory (canonical JSON byte-identical); the
        noheight variant compiles to the identical story in both
        backends (90 is the default height).
      - section 5 (sampling): at each pinned time, both
        samplers' per-member x / yOff / groundPointY match the
        fixture (tolerance 0.001, the story_check pin); a pinned
        poseId means the sampled pose deep-equals that library
        pose; pinned poseAngles / single-limb angles match to
        6dp.
      - section 6 (story_check): the fixture's storyCheckYoff
        set must equal the yoff checks of the shipped assert file
        A exactly (the drift pin). The checks themselves run in
        CI via scripts/story_check.mjs (a separate step).
      - section 8 (errors): every error case yields no story in
        either backend; the ERROR diagnostics are in ascending
        line order, match the pinned set exactly (line +
        substrings, per the fixture's errorMatchLaw), AND — the
        coordinator's completion pin — equal the pinned exact
        `message` in both backends, with the TS diagnostic's
        `code` equal to the pinned code. A pin still reading
        PENDING-COORDINATOR fails this section outright: the
        error gate is not complete while markers remain.

Canonical JSON: the same law as scripts/compare_expressions.py
(fixture canonicalJsonLaw): keys sorted, no whitespace, numbers
pinned to 6 decimal places before comparison, then exact
comparison.
"""

import argparse
import json
import math
import os
import sys

EXPECTED_POSE_IDS = [
    "rest",
    "wave-right",
    "step",
    "sit-prep",
    "think",
    "sit",
    "kneel",
    "crouch",
    "point-right",
    "run",
    "jump",
    # Batch 28 (POSES-2): the library grew append-only; the six
    # new ids' VALUES are pinned by poses2-golden.json, this list
    # only keeps the registry-order gate honest across the growth.
    "bow",
    "clap",
    "shrug",
    "wave-left",
    "dance-a",
    "dance-b",
]

JOINT_TOL = 0.5
ANGLE_TOL = 2e-6
SAMPLE_TOL = 0.001


def gen_inputs(fixture, outdir):
    os.makedirs(outdir, exist_ok=True)
    text = fixture["script"]["text"]
    with open(os.path.join(outdir, "canonical.story"), "w") as f:
        f.write(text)
    noheight = text.replace("jump for 1 height 90", "jump for 1")
    if noheight == text:
        raise ValueError(
            "gen: the fixture script does not contain 'jump for 1 height 90' — "
            "the default-height variant cannot be derived"
        )
    with open(os.path.join(outdir, "noheight.story"), "w") as f:
        f.write(noheight)
    for case in fixture["errorCases"]:
        with open(os.path.join(outdir, f"err-{case['id']}.story"), "w") as f:
            f.write(case["script"])
    times = ",".join(repr(row["t"]) for row in fixture["sampling"])
    with open(os.path.join(outdir, "times.txt"), "w") as f:
        f.write(times + "\n")


def canon(value):
    """Canonical JSON bytes (see module docstring)."""
    if value is None:
        return "null"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, (int, float)):
        if isinstance(value, float):
            if not math.isfinite(value):
                raise ValueError("non-finite number in dump output")
            value = round(value, 6)
            if value == int(value):
                return str(int(value))
            return repr(value)
        return str(value)
    if isinstance(value, str):
        return json.dumps(value, ensure_ascii=False)
    if isinstance(value, list):
        return "[" + ",".join(canon(v) for v in value) + "]"
    if isinstance(value, dict):
        items = sorted(value.items(), key=lambda kv: kv[0])
        return "{" + ",".join(json.dumps(k) + ":" + canon(v) for k, v in items) + "}"
    raise ValueError(f"uncanonicalizable value: {value!r}")


def errors_of(entry):
    return [d for d in entry["diagnostics"] if d.get("severity", "error") == "error"]


def check_angles(fail, label, pin, got, path):
    """Recursively compare a (possibly partial) pose-angle pin."""
    if isinstance(pin, dict):
        if not isinstance(got, dict):
            fail(f"{label}: {path}: expected an object, got {got!r}")
            return 0.0
        worst = 0.0
        for key, sub in pin.items():
            if key not in got:
                fail(f"{label}: {path}.{key}: missing from sampled pose")
                continue
            worst = max(worst, check_angles(fail, label, sub, got[key], f"{path}.{key}"))
        return worst
    if isinstance(pin, (int, float)):
        d = abs(float(got) - float(pin))
        if d > ANGLE_TOL:
            fail(f"{label}: {path}: got {got}, expected {pin} (6dp pin, diff {d:.2e})")
        return d
    if pin != got:
        fail(f"{label}: {path}: got {got!r}, expected {pin!r}")
    return 0.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR")
    ap.add_argument("--fixtures")
    ap.add_argument("--assembly-fixtures")
    ap.add_argument("--ts-dsl")
    ap.add_argument("--rust-dsl")
    ap.add_argument("--cli-out")
    ap.add_argument("--ts-poses")
    ap.add_argument("--rust-poses")
    ap.add_argument("--ts-samples")
    ap.add_argument("--rust-samples")
    ap.add_argument("--assert-file")
    args = ap.parse_args()

    with open(args.fixtures) as f:
        fixture = json.load(f)

    if args.gen:
        gen_inputs(fixture, args.gen)
        print(f"compare_poses_plus: inputs generated in {args.gen}")
        return 0

    failures = []

    def fail(msg):
        failures.append(msg)

    with open(args.assembly_fixtures) as f:
        assembly = json.load(f)
    rest_expected = assembly["fixtures"][0]["expected"]

    with open(args.ts_poses) as f:
        ts_poses = json.load(f)
    with open(args.rust_poses) as f:
        rust_poses = json.load(f)
    pose_dumps = (("TS", ts_poses), ("Rust", rust_poses))

    # --- section 2: pose registry -----------------------------------
    for label, dump in pose_dumps:
        if dump["poseIds"] != EXPECTED_POSE_IDS:
            fail(
                f"section 2: {label} pose id list {dump['poseIds']} != "
                f"the seventeen ids in append-only order {EXPECTED_POSE_IDS}"
            )
    library = {}
    for pose_id in EXPECTED_POSE_IDS:
        t_lib = ts_poses["library"].get(pose_id)
        r_lib = rust_poses["library"].get(pose_id)
        if t_lib is None:
            fail(f"section 2: TS library has no pose '{pose_id}'")
            continue
        if r_lib is None:
            fail(f"section 2: Rust library has no pose '{pose_id}'")
            continue
        if canon(t_lib) != canon(r_lib):
            fail(f"section 2: pose '{pose_id}' library value differs between backends")
        library[pose_id] = t_lib
    for pf in fixture["poseFixtures"]:
        for label, dump in pose_dumps:
            lib = dump["library"].get(pf["poseId"])
            if lib is None:
                continue  # already reported above
            if canon(lib) != canon(pf["pose"]):
                fail(
                    f"section 2: {label} library pose '{pf['poseId']}' != "
                    "the fixture's pinned pose value"
                )

    # --- section 3: assembled joints --------------------------------
    worst_joint = 0.0
    worst_joint_where = None
    for pf in fixture["poseFixtures"]:
        expected = pf["expected"]
        for label, dump in pose_dumps:
            entry = next((p for p in dump["poses"] if p["poseId"] == pf["poseId"]), None)
            if entry is None:
                fail(f"section 3: {label} pose dump has no entry for '{pf['poseId']}'")
                continue
            for joint, want in expected["joints"].items():
                got = entry["joints"].get(joint)
                if got is None:
                    fail(f"section 3: {label} '{pf['poseId']}': joint '{joint}' missing")
                    continue
                for axis in ("x", "y"):
                    d = abs(float(got[axis]) - float(want[axis]))
                    if d > worst_joint:
                        worst_joint = d
                        worst_joint_where = f"{label} {pf['poseId']}/{joint}.{axis}"
                    if d > JOINT_TOL:
                        fail(
                            f"section 3: {label} '{pf['poseId']}' joint {joint}.{axis}: "
                            f"got {got[axis]}, expected {want[axis]} (diff {d:.6f} > 0.5)"
                        )
            for field in ("headCentre",):
                got = entry[field]
                want = expected[field]
                for axis in ("x", "y"):
                    d = abs(float(got[axis]) - float(want[axis]))
                    if d > worst_joint:
                        worst_joint = d
                        worst_joint_where = f"{label} {pf['poseId']}/{field}.{axis}"
                    if d > JOINT_TOL:
                        fail(
                            f"section 3: {label} '{pf['poseId']}' {field}.{axis}: "
                            f"got {got[axis]}, expected {want[axis]} (diff {d:.6f} > 0.5)"
                        )
            d = abs(float(entry["groundY"]) - float(expected["groundY"]))
            if d > worst_joint:
                worst_joint = d
                worst_joint_where = f"{label} {pf['poseId']}/groundY"
            if d > JOINT_TOL:
                fail(
                    f"section 3: {label} '{pf['poseId']}' groundY: got {entry['groundY']}, "
                    f"expected {expected['groundY']} (diff {d:.6f} > 0.5)"
                )
            if expected.get("height") is not None:
                d = abs(float(entry["height"]) - float(expected["height"]))
                if d > JOINT_TOL:
                    fail(
                        f"section 3: {label} '{pf['poseId']}' height: got {entry['height']}, "
                        f"expected {expected['height']} (diff {d:.6f} > 0.5)"
                    )
            if pf["poseId"] == "kneel":
                for side in ("L", "R"):
                    ankle_y = round(float(entry["joints"][f"ankle{side}"]["y"]), 6)
                    knee_y = round(float(entry["joints"][f"knee{side}"]["y"]), 6)
                    if ankle_y != knee_y:
                        fail(
                            f"section 3: {label} 'kneel': ankle{side}.y {ankle_y} != "
                            f"knee{side}.y {knee_y} — the horizontal-shin equality pin "
                            "(shin angle sign flipped, or ground taken from footAnchor?)"
                        )
    print(
        f"poses-plus: assembled joints worst distance {worst_joint:.6f}"
        + (f" at {worst_joint_where}" if worst_joint_where else "")
    )

    # Fixture self cross-checks (PARITY-POSES-PLUS section 3): a
    # mismatch here indicts the fixture, not the code.
    by_id = {pf["poseId"]: pf for pf in fixture["poseFixtures"]}
    for joint in ("elbowL", "wristL", "handAnchorL", "elbowR", "wristR", "handAnchorR"):
        if canon(by_id["kneel"]["expected"]["joints"][joint]) != canon(rest_expected["joints"][joint]):
            fail(
                f"section 3 FIXTURE cross-check: kneel arm joint {joint} != assembly-golden "
                "REST — the fixture's derivation is indicted; resolve before any code change"
            )
    for joint in ("kneeL", "ankleL", "footAnchorL", "kneeR", "ankleR", "footAnchorR"):
        if canon(by_id["point-right"]["expected"]["joints"][joint]) != canon(rest_expected["joints"][joint]):
            fail(
                f"section 3 FIXTURE cross-check: point-right leg joint {joint} != "
                "assembly-golden REST — the fixture's derivation is indicted; resolve "
                "before any code change"
            )

    # --- section 4: compile ------------------------------------------
    with open(args.ts_dsl) as f:
        ts_dsl = json.load(f)
    with open(args.rust_dsl) as f:
        rust_dsl = json.load(f)
    backends = (("TS", ts_dsl), ("Rust", rust_dsl))
    expected_canon = canon(fixture["expectedStory"])
    for stem in ("canonical", "noheight"):
        for label, results in backends:
            entry = results.get(stem)
            if entry is None:
                fail(f"section 4: {label}: dumper output has no '{stem}' result")
                continue
            errors = errors_of(entry)
            if errors:
                fail(f"section 4: {label}: '{stem}' script produced error diagnostics: {errors}")
            if entry["story"] is None:
                fail(f"section 4: {label}: '{stem}' script produced no story")
                continue
            if canon(entry["story"]) != expected_canon:
                fail(
                    f"section 4: {label}: '{stem}' compile != expectedStory "
                    "(canonical JSON mismatch)"
                )
    with open(args.cli_out) as f:
        cli_story = json.load(f)
    if canon(cli_story) != expected_canon:
        fail("section 4: CLI happy-path output != expectedStory canonical bytes")

    # --- section 5: sampling ------------------------------------------
    with open(args.ts_samples) as f:
        ts_samples = json.load(f)
    with open(args.rust_samples) as f:
        rust_samples = json.load(f)
    worst_angle = 0.0
    for label, dump in (("TS", ts_samples), ("Rust", rust_samples)):
        by_t = {s["t"]: s for s in dump["samples"]}
        for row in fixture["sampling"]:
            sample = by_t.get(row["t"])
            if sample is None:
                fail(f"section 5: {label}: no sample at t={row['t']}")
                continue
            for member_id, want in row["members"].items():
                got = sample["members"].get(member_id)
                if got is None:
                    fail(f"section 5: {label}: sample at t={row['t']} has no member '{member_id}'")
                    continue
                for field in ("x", "yOff", "groundPointY"):
                    d = abs(float(got[field]) - float(want[field]))
                    if d > SAMPLE_TOL:
                        fail(
                            f"section 5: {label}: t={row['t']} '{member_id}' {field}: "
                            f"got {got[field]}, expected {want[field]} (diff {d:.6f})"
                        )
                if "poseId" in want:
                    lib = library.get(want["poseId"])
                    if lib is not None and canon(got["pose"]) != canon(lib):
                        fail(
                            f"section 5: {label}: t={row['t']} '{member_id}' sampled pose "
                            f"!= library pose '{want['poseId']}'"
                        )
                if "poseAngles" in want:
                    worst_angle = max(
                        worst_angle,
                        check_angles(
                            fail, f"section 5: {label}", want["poseAngles"], got["pose"],
                            f"t={row['t']} '{member_id}' pose",
                        ),
                    )
                for limb in ("armLeft", "armRight", "legLeft", "legRight"):
                    if limb in want:
                        worst_angle = max(
                            worst_angle,
                            check_angles(
                                fail, f"section 5: {label}", want[limb],
                                got["pose"].get(limb), f"t={row['t']} '{member_id}' pose.{limb}",
                            ),
                        )
    print(f"poses-plus: sampling angle pins worst diff {worst_angle:.2e}")

    # --- section 6: story_check yoff drift pin -------------------------
    with open(args.assert_file) as f:
        assert_doc = json.load(f)
    shipped = {
        (c["t"], c["member"], c["value"])
        for c in assert_doc["checks"]
        if c.get("field") == "yoff"
    }
    pinned = {
        (c["t"], c["member"], c["value"])
        for c in fixture["storyCheckYoff"]["yoffChecks"]
    }
    if shipped != pinned:
        fail(
            "section 6: the shipped assert file's yoff checks differ from the fixture's "
            f"storyCheckYoff pin: assert-only {sorted(shipped - pinned)}, "
            f"fixture-only {sorted(pinned - shipped)}"
        )

    # --- section 8: error cases --------------------------------------
    for case in fixture["errorCases"]:
        stem = f"err-{case['id']}"
        pinned_diags = case["expectDiagnostics"]
        for pin in pinned_diags:
            if pin.get("message") == "PENDING-COORDINATOR" or pin.get("code") == "PENDING-COORDINATOR":
                fail(
                    f"section 8: error case '{case['id']}' still carries a PENDING-COORDINATOR "
                    "pin — the error gate is not complete while markers remain"
                )
        for label, results in backends:
            entry = results.get(stem)
            if entry is None:
                fail(f"{label} {case['id']}: dumper output missing")
                continue
            if entry["story"] is not None:
                fail(f"{label} {case['id']}: compilation returned a story for an error case")
            diags = errors_of(entry)
            lines = [d["line"] for d in diags]
            if lines != sorted(lines):
                fail(f"{label} {case['id']}: error diagnostics not in ascending line order: {lines}")
            used = [False] * len(diags)
            for pin in pinned_diags:
                hit = None
                for i, d in enumerate(diags):
                    if used[i] or d["line"] != pin["line"]:
                        continue
                    if all(s in d["message"] for s in pin["contains"]):
                        hit = i
                        break
                if hit is None:
                    fail(
                        f"{label} {case['id']}: no error diagnostic at line {pin['line']} "
                        f"containing {pin['contains']}; got {[(d['line'], d['message']) for d in diags]}"
                    )
                else:
                    used[hit] = True
                    got = diags[hit]
                    if got["message"] != pin["message"]:
                        fail(
                            f"{label} {case['id']}: diagnostic message != pinned exact wording:\n"
                            f"  got:    {got['message']}\n"
                            f"  pinned: {pin['message']}"
                        )
                    if label == "TS" and "code" in pin and got.get("code") != pin["code"]:
                        fail(
                            f"{label} {case['id']}: diagnostic code {got.get('code')!r} != "
                            f"pinned {pin['code']!r}"
                        )
            if len(diags) != len(pinned_diags):
                fail(
                    f"{label} {case['id']}: expected exactly {len(pinned_diags)} error "
                    f"diagnostic(s), got {len(diags)}: {[(d['line'], d['message']) for d in diags]}"
                )

    if failures:
        print("POSES+ PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print(
        "PARITY OK — POSES+ registry + assembled joints + compile + sampling + "
        "story_check pin + error cases (TS + Rust + CLI) match poses-plus-golden.json"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
