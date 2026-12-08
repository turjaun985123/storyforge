#!/usr/bin/env python3
"""storyforge / character-builder — POSES-2 parity comparator (CI gate).
UNVERIFIED — CI pending

Implements tests/PARITY-POSES2.md sections 2-5 and the story_check
count pin of section 5:

  * Input generation (--gen <dir>): writes the fixtured script to
    <dir> — canonical.story (the fixture's script.text) and
    times.txt (the fixture's sampling times, comma-separated, for
    the sampling dumpers).
  * Compare mode (--fixtures F --assembly-fixtures AF
    --expressions-fixtures EF --ts-dsl T --rust-dsl R --cli-out O
    --ts-poses TP --rust-poses RP --ts-samples TS --rust-samples RS
    --assert-file A --root ROOT): T/R are the outputs of
    scripts/dump_dsl.mjs and rust/bin/dump_dsl.rs over the
    generated inputs; O is the CLI's happy-path stdout on the
    canonical script; TP/RP are the outputs of
    scripts/dump_poses2.mjs and rust/bin/dump_poses2.rs; TS/RS are
    the outputs of scripts/dump_scenes.mjs and
    rust/bin/dump_scenes.rs over the canonical script at the
    fixture times; A is the shipped
    examples/v12/the-talent-show.assert.json; ROOT is the
    character-builder root (the page pose-table census reads the
    four page/template files under it).
      - section 2 (registry): both backends' pose id lists are
        exactly the seventeen ids in append-only order; the two
        libraries agree value-for-value on all seventeen; each
        new pose's library value deep-equals the fixture's
        poseFixtures[].pose; the four page/template POSES tables
        carry exactly the seventeen ids in order, with the six
        new poses' values equal to the fixture's.
      - section 3 (assembled joints): for each of the twelve
        fixture entries, both backends' assembled joints /
        headCentre / groundY / height (where pinned) match the
        fixture within 0.5 rig units per coordinate (the
        derivation is exact arithmetic; the worst distance is
        printed — anything near the bound is a smell). The
        fixture's own cross-checks (the REST-legged poses'
        leg joints and wave-left's right arm equal the
        assembly-golden REST joints of the same preset, read
        from AF) must hold exactly, or the fixture — not the
        code — is indicted.
      - section 4 (compile): TS, Rust and CLI compilations of
        the canonical script deep-equal the fixture's
        expectedStory (canonical JSON byte-identical).
      - section 5 (sampling): at each pinned time, both
        samplers' per-member x matches the fixture (tolerance
        0.001, the story_check pin); a pinned poseId means the
        sampled pose equals that library pose; pinned poseAngles
        match to 6dp; a pinned face names an expression whose
        FaceSpec (from EF) the sampled face deep-equals. The
        shipped assert file must carry exactly 18 checks for
        this story (the count pin); the checks themselves run
        in CI via scripts/story_check.mjs (a separate step).

Canonical JSON: the same law as scripts/compare_poses_plus.py
(fixture canonicalJsonLaw): keys sorted, no whitespace, numbers
pinned to 6 decimal places before comparison, then exact
comparison.
"""

import argparse
import json
import math
import os
import re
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
    "bow",
    "clap",
    "shrug",
    "wave-left",
    "dance-a",
    "dance-b",
]

NEW_POSE_IDS = ["bow", "clap", "shrug", "wave-left", "dance-a", "dance-b"]

PAGE_FILES = [
    "examples/dsl-playground.html",
    "examples/agent-stories.html",
    "examples/story-viewer.html",
    "scripts/export_player_template.html",
]

JOINT_TOL = 0.5
ANGLE_TOL = 2e-6
SAMPLE_TOL = 0.001
EXPECTED_CHECK_COUNT = 18


def gen_inputs(fixture, outdir):
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "canonical.story"), "w") as f:
        f.write(fixture["script"]["text"])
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


def extract_page_poses(text):
    """Extract the `const POSES = { ... }` table from a page file
    (a JS literal) as a dict, or None if absent/unparseable. The
    literal holds only numbers under bare keys, so a brace scan +
    a JS->JSON spelling transform (the compare_interiors.py
    pattern) parses it."""
    marker = "const POSES = {"
    start = text.find(marker)
    if start < 0:
        return None
    i = start + len(marker) - 1  # at the '{'
    depth = 0
    j = i
    while j < len(text):
        c = text[j]
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                break
        j += 1
    if depth != 0:
        return None
    literal = text[i:j + 1]
    literal = re.sub(r"//[^\n]*", "", literal)
    literal = re.sub(r"'([^']*)'", r'"\1"', literal)
    literal = re.sub(r"([{,]\s*)([A-Za-z]+):", r'\1"\2":', literal)
    # JS trailing commas are illegal in JSON — strip them.
    literal = re.sub(r",(\s*[\]}])", r"\1", literal)
    try:
        return json.loads(literal)
    except json.JSONDecodeError:
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR")
    ap.add_argument("--fixtures")
    ap.add_argument("--assembly-fixtures")
    ap.add_argument("--expressions-fixtures")
    ap.add_argument("--ts-dsl")
    ap.add_argument("--rust-dsl")
    ap.add_argument("--cli-out")
    ap.add_argument("--ts-poses")
    ap.add_argument("--rust-poses")
    ap.add_argument("--ts-samples")
    ap.add_argument("--rust-samples")
    ap.add_argument("--assert-file")
    ap.add_argument("--root", default=".")
    args = ap.parse_args()

    with open(args.fixtures) as f:
        fixture = json.load(f)

    if args.gen:
        gen_inputs(fixture, args.gen)
        print(f"compare_poses2: inputs generated in {args.gen}")
        return 0

    failures = []

    def fail(msg):
        failures.append(msg)

    with open(args.assembly_fixtures) as f:
        assembly = json.load(f)
    rest_expected = {
        "regular-adult": assembly["fixtures"][0]["expected"],
        "kid": assembly["fixtures"][1]["expected"],
    }
    with open(args.expressions_fixtures) as f:
        expressions = json.load(f)["expressions"]

    with open(args.ts_poses) as f:
        ts_poses = json.load(f)
    with open(args.rust_poses) as f:
        rust_poses = json.load(f)
    pose_dumps = (("TS", ts_poses), ("Rust", rust_poses))

    # The fixture's pinned pose value per new pose id.
    fixture_pose = {}
    for pf in fixture["poseFixtures"]:
        fixture_pose[pf["poseId"]] = pf["pose"]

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
    for pose_id in NEW_POSE_IDS:
        for label, dump in pose_dumps:
            lib = dump["library"].get(pose_id)
            if lib is None:
                continue  # already reported above
            if canon(lib) != canon(fixture_pose[pose_id]):
                fail(
                    f"section 2: {label} library pose '{pose_id}' != "
                    "the fixture's pinned pose value"
                )

    # Page/template pose-table census (the §8 data copies).
    for rel in PAGE_FILES:
        path = os.path.join(args.root, rel)
        try:
            with open(path) as f:
                text = f.read()
        except OSError:
            fail(f"section 2 census: page file {rel} unreadable")
            continue
        table = extract_page_poses(text)
        if table is None:
            fail(f"section 2 census: {rel}: POSES table not found or unparseable")
            continue
        if list(table.keys()) != EXPECTED_POSE_IDS:
            fail(
                f"section 2 census: {rel}: POSES ids {list(table.keys())} != "
                f"the seventeen ids in append-only order"
            )
        for pose_id in NEW_POSE_IDS:
            entry = table.get(pose_id)
            if entry is None:
                continue  # already reported above
            if canon(entry) != canon(fixture_pose[pose_id]):
                fail(
                    f"section 2 census: {rel}: pose '{pose_id}' value != "
                    "the fixture's pinned pose value"
                )

    # --- section 3: assembled joints --------------------------------
    worst_joint = 0.0
    worst_joint_where = None
    for pf in fixture["poseFixtures"]:
        expected = pf["expected"]
        for label, dump in pose_dumps:
            entry = next(
                (
                    p
                    for p in dump["poses"]
                    if p["poseId"] == pf["poseId"] and p["preset"] == pf["preset"]
                ),
                None,
            )
            if entry is None:
                fail(
                    f"section 3: {label} pose dump has no entry for "
                    f"'{pf['poseId']}' on '{pf['preset']}'"
                )
                continue
            if canon(entry["pose"]) != canon(pf["pose"]):
                fail(
                    f"section 3: {label} '{pf['id']}' assembled with a pose != "
                    "the fixture's pinned pose value"
                )
            for joint, want in expected["joints"].items():
                got = entry["joints"].get(joint)
                if got is None:
                    fail(f"section 3: {label} '{pf['id']}': joint '{joint}' missing")
                    continue
                for axis in ("x", "y"):
                    d = abs(float(got[axis]) - float(want[axis]))
                    if d > worst_joint:
                        worst_joint = d
                        worst_joint_where = f"{label} {pf['id']}/{joint}.{axis}"
                    if d > JOINT_TOL:
                        fail(
                            f"section 3: {label} '{pf['id']}' joint {joint}.{axis}: "
                            f"got {got[axis]}, expected {want[axis]} (diff {d:.6f} > 0.5)"
                        )
            for field in ("headCentre",):
                got = entry[field]
                want = expected[field]
                for axis in ("x", "y"):
                    d = abs(float(got[axis]) - float(want[axis]))
                    if d > worst_joint:
                        worst_joint = d
                        worst_joint_where = f"{label} {pf['id']}/{field}.{axis}"
                    if d > JOINT_TOL:
                        fail(
                            f"section 3: {label} '{pf['id']}' {field}.{axis}: "
                            f"got {got[axis]}, expected {want[axis]} (diff {d:.6f} > 0.5)"
                        )
            d = abs(float(entry["groundY"]) - float(expected["groundY"]))
            if d > worst_joint:
                worst_joint = d
                worst_joint_where = f"{label} {pf['id']}/groundY"
            if d > JOINT_TOL:
                fail(
                    f"section 3: {label} '{pf['id']}' groundY: got {entry['groundY']}, "
                    f"expected {expected['groundY']} (diff {d:.6f} > 0.5)"
                )
            if expected.get("height") is not None:
                d = abs(float(entry["height"]) - float(expected["height"]))
                if d > JOINT_TOL:
                    fail(
                        f"section 3: {label} '{pf['id']}' height: got {entry['height']}, "
                        f"expected {expected['height']} (diff {d:.6f} > 0.5)"
                    )
    print(
        f"poses2: assembled joints worst distance {worst_joint:.6f}"
        + (f" at {worst_joint_where}" if worst_joint_where else "")
    )

    # Fixture self cross-checks (PARITY-POSES2 section 3): the
    # REST-legged poses' leg joints — and wave-left's right arm —
    # must equal the same preset's assembly-golden REST joints
    # exactly. A mismatch here indicts the fixture, not the code.
    leg_joints = ("kneeL", "ankleL", "footAnchorL", "kneeR", "ankleR", "footAnchorR")
    for pf in fixture["poseFixtures"]:
        rest = rest_expected[pf["preset"]]["joints"]
        if pf["poseId"] in ("bow", "clap", "shrug", "wave-left"):
            for joint in leg_joints:
                if canon(pf["expected"]["joints"][joint]) != canon(rest[joint]):
                    fail(
                        f"section 3 FIXTURE cross-check: {pf['id']} leg joint {joint} "
                        f"!= assembly-golden REST ({pf['preset']}) — the fixture's "
                        "derivation is indicted; resolve before any code change"
                    )
        if pf["poseId"] == "wave-left":
            for joint in ("elbowR", "wristR", "handAnchorR"):
                if canon(pf["expected"]["joints"][joint]) != canon(rest[joint]):
                    fail(
                        f"section 3 FIXTURE cross-check: {pf['id']} right-arm joint "
                        f"{joint} != assembly-golden REST ({pf['preset']}) — the "
                        "fixture's derivation is indicted; resolve before any "
                        "code change"
                    )

    # --- section 4: compile ------------------------------------------
    with open(args.ts_dsl) as f:
        ts_dsl = json.load(f)
    with open(args.rust_dsl) as f:
        rust_dsl = json.load(f)
    expected_canon = canon(fixture["expectedStory"])
    for label, results in (("TS", ts_dsl), ("Rust", rust_dsl)):
        entry = results.get("canonical")
        if entry is None:
            fail(f"section 4: {label}: dumper output has no 'canonical' result")
            continue
        errors = errors_of(entry)
        if errors:
            fail(f"section 4: {label}: canonical script produced error diagnostics: {errors}")
        if entry["story"] is None:
            fail(f"section 4: {label}: canonical script produced no story")
            continue
        if canon(entry["story"]) != expected_canon:
            fail(f"section 4: {label}: canonical compile != expectedStory (canonical JSON mismatch)")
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
                if got.get("present") is not True:
                    fail(f"section 5: {label}: t={row['t']} '{member_id}' not present in frame")
                    continue
                d = abs(float(got["x"]) - float(want["x"]))
                if d > SAMPLE_TOL:
                    fail(
                        f"section 5: {label}: t={row['t']} '{member_id}' x: "
                        f"got {got['x']}, expected {want['x']} (diff {d:.6f})"
                    )
                if "poseId" in want:
                    lib = library.get(want["poseId"])
                    sampled = got["pose"]
                    if isinstance(sampled, str):
                        if sampled != want["poseId"]:
                            fail(
                                f"section 5: {label}: t={row['t']} '{member_id}' sampled "
                                f"pose id '{sampled}' != pinned '{want['poseId']}'"
                            )
                    elif lib is not None and canon(sampled) != canon(lib):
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
                if "face" in want:
                    want_face = expressions.get(want["face"])
                    if want_face is None:
                        fail(
                            f"section 5 FIXTURE: expression '{want['face']}' not in "
                            "expressions-golden — the fixture is indicted"
                        )
                    elif canon(got.get("face")) != canon(want_face):
                        fail(
                            f"section 5: {label}: t={row['t']} '{member_id}' sampled face "
                            f"!= the '{want['face']}' expression FaceSpec"
                        )
    print(f"poses2: sampling angle pins worst diff {worst_angle:.2e}")

    # --- section 5: story_check count pin ------------------------------
    with open(args.assert_file) as f:
        assert_doc = json.load(f)
    if assert_doc.get("story") != "the-talent-show":
        fail(
            f"section 5: assert file story {assert_doc.get('story')!r} != 'the-talent-show'"
        )
    if len(assert_doc["checks"]) != EXPECTED_CHECK_COUNT:
        fail(
            f"section 5: assert file carries {len(assert_doc['checks'])} checks, "
            f"expected exactly {EXPECTED_CHECK_COUNT} (the PARITY-POSES2 count pin)"
        )

    if failures:
        print("POSES-2 PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print(
        "PARITY OK — POSES-2 registry (17 poses, both backends + 4 page tables) + "
        "assembled joints (12 fixtures) + compile + sampling + story_check pin "
        "(TS + Rust + CLI) match poses2-golden.json"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
