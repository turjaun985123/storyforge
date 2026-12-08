#!/usr/bin/env python3
"""storyforge / character-builder — DSL v0.2 parity comparator (CI gate).
UNVERIFIED — CI pending

Implements tests/PARITY-DSL-V02.md sections 3-4 (the regression
sections 5.1/5.2 are the pre-existing DSL and AGENT-TEST jobs,
re-run unchanged; the showcase section 6 is the story checker,
wired as its own CI step):

  * Input generation (--gen <dir>): writes the fixtured scripts
    to <dir> — feat-<id>.story per feature script and
    err-<id>.story per error case, from
    tests/fixtures/dsl-v02-golden.json.
  * Compare mode (--fixtures F --ts T --rust R): T/R are the
    outputs of scripts/dump_dsl.mjs and rust/bin/dump_dsl.rs over
    the generated inputs.
      - section 3: for each feature script, both backends compile
        with no error diagnostics and produce a story whose
        {name, duration, tracks} deep-equals the fixture's
        hand-computed expectedStory (the scene is referenced by
        id in the fixture — sceneLaw — so the pinned surface is
        the tracks; the full compiled stories, scene included,
        must additionally be canonical-byte-identical across
        backends, which pins the scene expansion too).
      - section 3.5: determinism lives inside the dumpers
        (double-compile), as in the v0.1 gate.
      - section 4: every error case yields no story in either
        backend, diagnostics in ascending line order, and the
        diagnostic set matches the pinned set exactly (line +
        substrings) — no v0.2 case tolerates extras.

Canonical JSON: the same law as scripts/compare_dsl.py (fixture
canonicalJsonLaw, applied by reference): keys sorted, no
whitespace, numbers pinned to 6 decimal places before comparison
(what makes walkPose's sin(pi) residue agree exactly), then exact
comparison — no tolerance anywhere in this gate.

Rust dumper diagnostics carry no severity field; absent severity
is an error (the convention of the agent-test comparator).
"""

import argparse
import json
import math
import os
import sys


def gen_inputs(fixture, outdir):
    os.makedirs(outdir, exist_ok=True)
    for feat in fixture["featureScripts"]:
        with open(os.path.join(outdir, f"feat-{feat['id']}.story"), "w") as f:
            f.write(feat["script"])
    for case in fixture["errorCases"]:
        with open(os.path.join(outdir, f"err-{case['id']}.story"), "w") as f:
            f.write(case["script"])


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


def pinned_surface(story):
    """The fixture-pinned part of a compiled story: name, duration,
    tracks (the scene is id-referenced in the fixture — sceneLaw)."""
    return {
        "name": story["name"],
        "duration": story["duration"],
        "tracks": story["tracks"],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR")
    ap.add_argument("--fixtures")
    ap.add_argument("--ts")
    ap.add_argument("--rust")
    args = ap.parse_args()

    with open(args.fixtures) as f:
        fixture = json.load(f)

    if args.gen:
        gen_inputs(fixture, args.gen)
        print(f"compare_dsl_v02: inputs generated in {args.gen}")
        return 0

    failures = []

    def fail(msg):
        failures.append(msg)

    with open(args.ts) as f:
        ts = json.load(f)
    with open(args.rust) as f:
        rust = json.load(f)

    # --- section 3: feature scripts --------------------------------
    for feat in fixture["featureScripts"]:
        stem = f"feat-{feat['id']}"
        expected_canon = canon(pinned_surface(feat["expectedStory"]))
        stories = {}
        for label, results in (("TS", ts), ("Rust", rust)):
            entry = results.get(stem)
            if entry is None:
                fail(f"{label} {feat['id']}: dumper output missing")
                continue
            errors = [
                d for d in entry["diagnostics"] if d.get("severity", "error") == "error"
            ]
            if errors:
                fail(f"{label} {feat['id']}: error diagnostics: {errors}")
            elif entry["diagnostics"]:
                print(
                    f"note: {label} {feat['id']} carries warning diagnostics "
                    f"(passed through per compiler law R7): {entry['diagnostics']}"
                )
            if entry["story"] is None:
                fail(f"{label} {feat['id']}: feature script produced no story")
                continue
            stories[label] = entry["story"]
            if canon(pinned_surface(entry["story"])) != expected_canon:
                fail(
                    f"{label} {feat['id']}: compiled {{name, duration, tracks}} "
                    f"!= fixture expectedStory (canonical JSON mismatch)"
                )
        if "TS" in stories and "Rust" in stories:
            if canon(stories["TS"]) != canon(stories["Rust"]):
                fail(
                    f"section 3.4 {feat['id']}: TS and Rust full-story canonical "
                    f"bytes differ (scene expansion included)"
                )

    # --- section 4: error cases --------------------------------------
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
            diags = entry["diagnostics"]
            lines = [d["line"] for d in diags]
            if lines != sorted(lines):
                fail(f"{label} {case['id']}: diagnostics not in ascending line order: {lines}")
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
                        f"{label} {case['id']}: no diagnostic at line {pin['line']} "
                        f"containing {pin['contains']}; got {[(d['line'], d['message']) for d in diags]}"
                    )
                else:
                    used[hit] = True
            if len(diags) != len(pinned):
                fail(
                    f"{label} {case['id']}: expected exactly {len(pinned)} diagnostic(s), "
                    f"got {len(diags)}: {[(d['line'], d['message']) for d in diags]}"
                )

    if failures:
        print("DSL V0.2 PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print("PARITY OK — DSL v0.2 features (TS + Rust) match dsl-v02-golden.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
