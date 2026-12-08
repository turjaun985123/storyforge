#!/usr/bin/env python3
"""storyforge / character-builder — CAMERA parity comparator (CI gate).
UNVERIFIED — CI pending

Implements tests/PARITY-CAMERA.md sections 3-6:

  * Input generation (--gen <dir>): writes the fixtured scripts
    to <dir> — canonical.story (the fixture's script.text), one
    err-<id>.story per error case, times.txt (the fixture's
    sampling times, comma-separated, for the Rust sampling
    dumper), and joint.txt (the pinned stage joint "<x> <y>" from
    the fixture's screenTransform checks, for the Rust dumper).
  * Compare mode (--fixtures F --ts T --rust R --cli-out O
    --ts-samples TS --rust-samples RS): T/R are the outputs of
    scripts/dump_dsl.mjs and rust/bin/dump_dsl.rs over the
    generated inputs; O is the CLI's happy-path stdout on the
    canonical script; TS/RS are the outputs of
    scripts/dump_camera.mjs and rust/bin/dump_camera.rs.
      - section 3: TS, Rust and CLI compilations of the canonical
        script deep-equal the fixture's expectedStory INCLUDING
        the camera array (five keys, ease only on the t=2 key),
        and their canonical JSON is byte-identical to the
        expected story's and to each other's. The camera
        fixture's expectedStory carries its `camera` field
        explicitly (authored after SPEC-CAMERA), so no
        normalization applies here.
      - section 4: at each pinned time, both samplers' camera
        states match the fixture's pinned {x, y, zoom} within
        1e-6 on every component.
      - section 5: at each screenTransform check row, both
        samplers' transform of the pinned stage joint equals
        the fixture's pinned screen position EXACTLY after the
        canonical 6-decimal pinning.
      - section 6: every error case yields no story in either
        backend; the ERROR diagnostics are in ascending line
        order and match the pinned set exactly (line +
        substrings). Warning diagnostics are pass-through notes,
        never part of the set — the same clarification the DSL
        batch applied to its gate (compiler law R7).

Canonical JSON: the same law as scripts/compare_dsl.py (fixture
canonicalJsonLaw): keys sorted, no whitespace, numbers pinned to
6 decimal places before comparison, then exact comparison.
"""

import argparse
import json
import math
import os
import sys

TOL = 1e-6


def gen_inputs(fixture, outdir):
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "canonical.story"), "w") as f:
        f.write(fixture["script"]["text"])
    for case in fixture["errorCases"]:
        with open(os.path.join(outdir, f"err-{case['id']}.story"), "w") as f:
            f.write(case["script"])
    times = ",".join(repr(row["t"]) for row in fixture["sampling"])
    with open(os.path.join(outdir, "times.txt"), "w") as f:
        f.write(times + "\n")
    stage = fixture["screenTransform"]["checks"][0]["stage"]
    with open(os.path.join(outdir, "joint.txt"), "w") as f:
        f.write(f"{stage['x']} {stage['y']}\n")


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


def errors_of(entry):
    return [d for d in entry["diagnostics"] if d.get("severity", "error") == "error"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR")
    ap.add_argument("--fixtures")
    ap.add_argument("--ts")
    ap.add_argument("--rust")
    ap.add_argument("--cli-out")
    ap.add_argument("--ts-samples")
    ap.add_argument("--rust-samples")
    args = ap.parse_args()

    with open(args.fixtures) as f:
        fixture = json.load(f)

    if args.gen:
        gen_inputs(fixture, args.gen)
        print(f"compare_camera: inputs generated in {args.gen}")
        return 0

    failures = []

    def fail(msg):
        failures.append(msg)

    with open(args.ts) as f:
        ts = json.load(f)
    with open(args.rust) as f:
        rust = json.load(f)

    expected_canon = canon(fixture["expectedStory"])

    # --- section 3: canonical compile (both backends + CLI) --------
    backend_stories = {}
    for label, results in (("TS", ts), ("Rust", rust)):
        entry = results.get("canonical")
        if entry is None:
            fail(f"{label}: dumper output has no 'canonical' result")
            continue
        errors = errors_of(entry)
        if errors:
            fail(f"{label}: canonical script produced error diagnostics: {errors}")
        elif entry["diagnostics"]:
            print(
                f"note: {label} canonical compile carries warning diagnostics "
                f"(passed through per compiler law R7; story unaffected): {entry['diagnostics']}"
            )
        if entry["story"] is None:
            fail(f"{label}: canonical script produced no story")
            continue
        backend_stories[label] = entry["story"]
        if canon(entry["story"]) != expected_canon:
            fail(f"{label}: canonical compile != expectedStory (canonical JSON mismatch, camera included)")

    if "TS" in backend_stories and "Rust" in backend_stories:
        if canon(backend_stories["TS"]) != canon(backend_stories["Rust"]):
            fail("section 3: TS and Rust canonical bytes differ")

    with open(args.cli_out) as f:
        cli_story = json.load(f)
    if canon(cli_story) != expected_canon:
        fail("section 3: CLI happy-path output != expectedStory canonical bytes")

    # --- sections 4-5: sampling + screen transform -----------------
    with open(args.ts_samples) as f:
        ts_samples = json.load(f)
    with open(args.rust_samples) as f:
        rust_samples = json.load(f)
    sample_dumps = (("TS", ts_samples), ("Rust", rust_samples))
    for label, dump in sample_dumps:
        by_t = {s["t"]: s for s in dump["samples"]}
        for row in fixture["sampling"]:
            sample = by_t.get(row["t"])
            if sample is None:
                fail(f"{label}: no camera sample at t={row['t']}")
                continue
            for comp in ("x", "y", "zoom"):
                got = sample["camera"][comp]
                want = row["camera"][comp]
                if abs(got - want) > TOL:
                    fail(
                        f"{label}: sampled camera {comp} at t={row['t']} = {got}, "
                        f"expected {want} (tolerance {TOL})"
                    )
    checks_by_t = {c["t"]: c for c in fixture["screenTransform"]["checks"]}
    for label, dump in sample_dumps:
        by_t = {s["t"]: s for s in dump["samples"]}
        for t, check in checks_by_t.items():
            sample = by_t.get(t)
            if sample is None:
                fail(f"{label}: no camera sample at t={t} for the screen-transform check")
                continue
            if canon(sample["screen"]) != canon(check["screen"]):
                fail(
                    f"{label}: screen transform at t={t} != fixture: "
                    f"got {sample['screen']}, expected {check['screen']}"
                )
            if canon(sample["camera"]) != canon(check["camera"]):
                fail(
                    f"{label}: sampled camera at screen-check t={t} != fixture: "
                    f"got {sample['camera']}, expected {check['camera']}"
                )

    # --- section 6: error cases --------------------------------------
    for case in fixture["errorCases"]:
        stem = f"err-{case['id']}"
        pinned = case["expectDiagnostics"]
        for label, results in (("TS", ts), ("Rust", rust)):
            entry = results.get(stem)
            if entry is None:
                fail(f"{label} {case['id']}: dumper output missing")
                continue
            if entry["story"] is not None:
                fail(f"{label} {case['id']}: compilation returned a story for an error case")
            warnings = [d for d in entry["diagnostics"] if d.get("severity", "error") != "error"]
            if warnings:
                print(f"note: {label} {case['id']} carries warning diagnostics (pass-through): {warnings}")
            diags = errors_of(entry)
            lines = [d["line"] for d in diags]
            if lines != sorted(lines):
                fail(f"{label} {case['id']}: error diagnostics not in ascending line order: {lines}")
            used = [False] * len(diags)
            for pin in pinned:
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
            if len(diags) != len(pinned):
                fail(
                    f"{label} {case['id']}: expected exactly {len(pinned)} error diagnostic(s), "
                    f"got {len(diags)}: {[(d['line'], d['message']) for d in diags]}"
                )

    if failures:
        print("CAMERA PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print("PARITY OK — CAMERA compile + sampling + screen transform + error cases (TS + Rust + CLI) match camera-golden.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
