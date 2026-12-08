#!/usr/bin/env python3
"""storyforge / character-builder — TRANSITIONS parity comparator (CI gate).
UNVERIFIED — CI pending (Batch 30)

Implements the gate in tests/PARITY-TRANSITIONS.md:

  * section 2 — compile gate: the-recital compiles under TS /
    Rust / CLI to the fixture's hand-derived expectedStory
    byte-for-byte (canonical JSON). The two inline page compilers
    are gated on the same expectation by the INLINE job
    (scripts/compare_inline.py, Batch-30 corpus extension), which
    completes the five-compiler agreement.
  * sections 3-5 — sampling gates: the fixture's `sampling` rows
    (blend faces, dance poses) and `cameraSampling` rows (the
    leading-cut seed, the cut instant, the glide back) are checked
    EXACTLY against both backends' samplers (scripts/
    dump_transitions.mjs / rust/bin/dump_transitions.rs).
  * section 7 — story_check coverage: the shipped assert file
    carries >= 12 checks and the load-bearing coverage of the
    fixture's storyCheckPlan (the blend midpoint and quarter
    points asserted through the checker's numeric face aspects;
    the camera on both sides of the cut; the dance key times;
    the say line). The story_check run itself is a separate CI
    step.
  * section 8 — error gate: the fixture's three error cases fail
    with an error and no story in both canonical compilers
    (verdict parity; diagnostic wording not compared).

The leading-cut ruling (Batch 30 coordinator; INTEGRATION-
TRANSITIONS.md): a `camera cut` that is a script's first camera
statement at t > 0 compiles with the tracked static seed key
{t: 0, x: 540, y: 960, zoom: 1} written first, in every compiler;
the fixture's expectedStory carries that seed key and the
sampling rows pin the static state before the cut.

Canonical JSON comparison: sorted keys, no whitespace, numbers
pinned to 6 decimal places first, then exact byte equality (the
house law, as in scripts/compare_inline.py).

Usage:
  python3 scripts/compare_transitions.py --gen <dir>
  python3 scripts/compare_transitions.py --gen-dir <dir> \
      --ts <ts-compile.json> --rust <rust-compile.json> \
      --cli-dir <dir> --ts-samples <ts-samples.json> \
      --rust-samples <rust-samples.json> [--root .]
"""

import argparse
import json
import math
import os
import sys

FIXTURE = "tests/fixtures/transitions-golden.json"
STORY_FILE = "examples/v13/the-recital.story"
ASSERT_FILE = "examples/v13/the-recital.assert.json"
STEM = "the-recital"


def canon(value):
    """Canonical JSON bytes (house law; identical to
    scripts/compare_inline.py)."""
    if value is None:
        return "null"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, (int, float)):
        if isinstance(value, float):
            if not math.isfinite(value):
                raise ValueError("non-finite number in compiler output")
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


def first_diff(got_canon, want_canon):
    diff_at = next(
        (i for i, (g, w) in enumerate(zip(got_canon, want_canon)) if g != w),
        min(len(got_canon), len(want_canon)),
    )
    lo = max(0, diff_at - 60)
    return (
        f"first diff at byte {diff_at}: "
        f"got ...{got_canon[lo:diff_at + 60]!r} "
        f"vs want ...{want_canon[lo:diff_at + 60]!r}"
    )


def errors_of(entry):
    diags = (entry or {}).get("diagnostics") or []
    return [d for d in diags if d.get("severity", "error") == "error"]


def load_json(path, label, fail):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError) as e:
        fail(f"{label}: cannot read {path}: {e}")
        return None


def gen_inputs(fixture, outdir):
    """Write the gated inputs: the-recital (fixture script.text,
    verbatim), the three error scripts, and the union of sampling
    times for the two sampling dumpers."""
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, f"{STEM}.story"), "w") as f:
        f.write(fixture["script"]["text"])
    stems = {}
    for case in fixture["errorCases"]:
        stem = f"err-{case['name']}"
        stems[case["name"]] = stem
        with open(os.path.join(outdir, f"{stem}.story"), "w") as f:
            f.write(case["script"])
    times = sorted(
        {row["t"] for row in fixture["sampling"]}
        | {row["t"] for row in fixture["cameraSampling"]}
    )
    with open(os.path.join(outdir, "times.txt"), "w") as f:
        f.write(",".join(repr(t) for t in times))
    return stems


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR",
                    help="write the input scripts + times.txt to DIR and exit")
    ap.add_argument("--gen-dir", metavar="DIR",
                    help="directory holding the generated inputs")
    ap.add_argument("--ts", help="TS dump_dsl output (map shape)")
    ap.add_argument("--rust", help="Rust dump_dsl output (map shape)")
    ap.add_argument("--cli-dir", help="dir holding the CLI compile of the-recital (<stem>.json)")
    ap.add_argument("--ts-samples", help="TS dump_transitions output")
    ap.add_argument("--rust-samples", help="Rust dump_transitions output")
    ap.add_argument("--root", default=".",
                    help="character-builder root (default: cwd)")
    args = ap.parse_args()

    failures = []

    def fail(msg):
        failures.append(msg)

    fixture = load_json(os.path.join(args.root, FIXTURE), "fixture", fail)
    if fixture is None:
        for f_ in failures:
            print(f"  - {f_}")
        return 1

    if args.gen:
        gen_inputs(fixture, args.gen)
        print(f"compare_transitions: inputs generated in {args.gen}")
        return 0

    if not args.gen_dir:
        fail("compare_transitions: --gen-dir is required in compare mode")
    if failures:
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    err_stems = gen_inputs(fixture, args.gen_dir) \
        if not os.path.isdir(args.gen_dir) else {
            case["name"]: f"err-{case['name']}" for case in fixture["errorCases"]
        }

    # -- Fixture hygiene: the fixture script is the landed file. --
    story_path = os.path.join(args.root, STORY_FILE)
    try:
        with open(story_path) as f:
            landed = f.read()
        if landed != fixture["script"]["text"]:
            fail("fixture script.text is not byte-identical to "
                 f"{STORY_FILE} (the landed example is canonical)")
    except OSError as e:
        fail(f"cannot read {STORY_FILE}: {e}")

    expected = fixture["expectedStory"]
    if "dialogue" not in expected:
        expected = {**expected, "dialogue": []}
    want_canon = canon(expected)

    # -- Compile gate (TS + Rust over dump_dsl maps). --
    compiles = {}
    for label, path in (("ts", args.ts), ("rust", args.rust)):
        if not path:
            fail(f"compare_transitions: --{label} is required in compare mode")
            continue
        bundle = load_json(path, label, fail)
        if bundle is None:
            continue
        entry = bundle.get(STEM) if isinstance(bundle, dict) else None
        if entry is None:
            fail(f"{label}: dump output has no entry for {STEM}")
            continue
        compiles[label] = entry
        errs = errors_of(entry)
        if errs:
            fail(f"{label}/{STEM}: compile produced error diagnostics: {errs}")
            continue
        story = entry.get("story")
        if story is None:
            fail(f"{label}/{STEM}: compile produced no story")
            continue
        got = canon(story)
        if got != want_canon:
            fail(f"{label}/{STEM}: compiled story != fixture expectedStory "
                 "under canonical JSON comparison; "
                 + first_diff(got, want_canon))

    # -- Compile gate (CLI: bare StorySpec on stdout). --
    if args.cli_dir:
        cli_story = load_json(os.path.join(args.cli_dir, f"{STEM}.json"),
                              "cli", fail)
        if cli_story is not None:
            got = canon(cli_story)
            if got != want_canon:
                fail(f"cli/{STEM}: compiled story != fixture expectedStory "
                     "under canonical JSON comparison; "
                     + first_diff(got, want_canon))
    else:
        fail("compare_transitions: --cli-dir is required in compare mode")

    # -- Error gate (verdict parity, both canonical compilers). --
    for label in ("ts", "rust"):
        bundle = None
        path = args.ts if label == "ts" else args.rust
        if path:
            bundle = load_json(path, label, fail)
        if not isinstance(bundle, dict):
            continue
        for case in fixture["errorCases"]:
            stem = err_stems[case["name"]]
            entry = bundle.get(stem)
            if entry is None:
                fail(f"{label}/{stem}: dump output has no entry for "
                     f"error case '{case['name']}'")
                continue
            if entry.get("story") is not None:
                fail(f"{label}/{stem}: error case '{case['name']}' "
                     "compiled to a story — must be rejected")
            if not errors_of(entry):
                fail(f"{label}/{stem}: error case '{case['name']}' "
                     "produced no error diagnostic — rejection verdict "
                     "not established")

    # -- Sampling gates (both backends, exact). --
    sample_maps = {}
    for label, path in (("ts", args.ts_samples), ("rust", args.rust_samples)):
        if not path:
            fail(f"compare_transitions: --{label}-samples is required "
                 "in compare mode")
            continue
        data = load_json(path, f"{label}-samples", fail)
        if data is None:
            continue
        sample_maps[label] = {row["t"]: row for row in data.get("samples", [])}

    for label, smap in sample_maps.items():
        for row in fixture["sampling"]:
            t = row["t"]
            sample = smap.get(t)
            if sample is None:
                fail(f"{label}: no sample at t={t} (sampling row)")
                continue
            for member, pin in row["members"].items():
                got_member = (sample.get("members") or {}).get(member)
                if got_member is None or not got_member.get("present", True):
                    fail(f"{label} t={t}: member '{member}' missing or "
                         "not present in the sample")
                    continue
                if "x" in pin and canon(got_member.get("x")) != canon(pin["x"]):
                    fail(f"{label} t={t} {member}: x "
                         f"{got_member.get('x')!r} != pinned {pin['x']!r}")
                if "face" in pin:
                    got_face = canon(got_member.get("face"))
                    want_face = canon(pin["face"])
                    if got_face != want_face:
                        fail(f"{label} t={t} {member}: sampled face != "
                             "pinned face; " + first_diff(got_face, want_face))
                if "poseId" in pin:
                    if got_member.get("pose") != pin["poseId"]:
                        fail(f"{label} t={t} {member}: pose "
                             f"{got_member.get('pose')!r} != pinned poseId "
                             f"{pin['poseId']!r}")
                if "poseAngles" in pin:
                    got_pose = got_member.get("pose")
                    if not isinstance(got_pose, dict):
                        fail(f"{label} t={t} {member}: poseAngles row but "
                             f"the sampled pose resolved to {got_pose!r} "
                             "(a library id) instead of an angle object")
                    elif canon(got_pose) != canon(pin["poseAngles"]):
                        fail(f"{label} t={t} {member}: sampled pose angles "
                             "!= pinned poseAngles; "
                             + first_diff(canon(got_pose),
                                          canon(pin["poseAngles"])))
        for row in fixture["cameraSampling"]:
            t = row["t"]
            sample = smap.get(t)
            if sample is None:
                fail(f"{label}: no sample at t={t} (camera row)")
                continue
            got_cam = sample.get("camera") or {}
            got = canon({k: got_cam.get(k) for k in ("x", "y", "zoom")})
            want = canon(row["camera"])
            if got != want:
                fail(f"{label} t={t}: sampled camera {got} != pinned "
                     f"camera {want}")

    # -- story_check coverage (the fixture's storyCheckPlan). --
    assert_data = load_json(os.path.join(args.root, ASSERT_FILE),
                            "assert", fail)
    if assert_data is not None:
        checks = assert_data.get("checks") or []
        if len(checks) < 12:
            fail(f"story_check coverage: assert file carries "
                 f"{len(checks)} checks (< 12, SPEC-TRANSITIONS section 4)")

        def has_check(pred):
            return any(pred(c) for c in checks)

        # Blend midpoint (mandatory, PARITY-TRANSITIONS section 7):
        # target styles + halfway numerics at t=5; source styles +
        # quarter numerics at t=4.5.
        if not has_check(lambda c: c.get("field") == "face"
                         and c.get("member") == "adult"
                         and c.get("t") == 5
                         and c.get("eyes") == "happy-arc"
                         and c.get("mouth") == "grin"
                         and c.get("brows") == "raised"
                         and c.get("mouthOpenness") == 0.25
                         and c.get("browRaise") == 0.25):
            fail("story_check coverage: no face check at t=5 pinning the "
                 "blend midpoint (target styles, mouthOpenness 0.25, "
                 "browRaise 0.25)")
        if not has_check(lambda c: c.get("field") == "face"
                         and c.get("member") == "adult"
                         and c.get("t") == 4.5
                         and c.get("eyes") == "dot"
                         and c.get("mouth") == "sad"
                         and c.get("brows") == "worried"
                         and c.get("mouthOpenness") == 0.125
                         and c.get("browRaise") == 0.125):
            fail("story_check coverage: no face check at t=4.5 pinning "
                 "the blend quarter point (source styles, mouthOpenness "
                 "0.125, browRaise 0.125)")
        # Camera on both sides of the cut.
        if not has_check(lambda c: c.get("field") == "camera"
                         and c.get("t") == 7
                         and c.get("x") == 620 and c.get("y") == 1100
                         and c.get("zoom") == 1.7):
            fail("story_check coverage: no camera check at t=7 pinning "
                 "the cut target {620, 1100, 1.7}")
        if not has_check(lambda c: c.get("field") == "camera"
                         and isinstance(c.get("t"), (int, float))
                         and c.get("t") < 7
                         and c.get("x") == 540 and c.get("y") == 960
                         and c.get("zoom") == 1):
            fail("story_check coverage: no camera check before t=7 "
                 "pinning the pre-cut static state {540, 960, 1} "
                 "(the leading-cut seed)")
        # Dance key times: at least four of the five expansion keys
        # asserted with the alternating pose ids.
        dance = {2: "dance-a", 3: "dance-b", 4: "dance-a",
                 5: "dance-b", 6: "dance-a"}
        hits = [t for t, pose_id in dance.items()
                if has_check(lambda c, t=t, p=pose_id:
                             c.get("field") == "pose"
                             and c.get("member") == "kid"
                             and c.get("t") == t
                             and c.get("poseId") == p)]
        if len(hits) < 4:
            fail(f"story_check coverage: dance pose checks cover "
                 f"{len(hits)} of the 5 expansion key times (< 4)")
        if not has_check(lambda c: c.get("field") == "say"
                         and c.get("member") == "kid"
                         and c.get("text") == "Did you see?"):
            fail("story_check coverage: no say check for the kid's "
                 "'Did you see?' line")

    if failures:
        print("TRANSITIONS PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print("PARITY OK — TRANSITIONS: the-recital compiles under TS / "
          "Rust / CLI to the fixture expectedStory (canonical JSON, "
          "leading-cut seed included); blend, dance and camera "
          "sampling rows exact in both backends; story_check "
          "coverage complete; 3 error cases rejected by both "
          "canonical compilers")
    return 0


if __name__ == "__main__":
    sys.exit(main())
