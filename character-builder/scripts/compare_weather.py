#!/usr/bin/env python3
"""storyforge / character-builder — WEATHER parity comparator (CI gate).
UNVERIFIED — CI pending

Implements tests/PARITY-WEATHER.md sections 3-5:

  * Input generation (--gen <dir>): writes the fixtured scripts
    to <dir> — the-storm.story (the fixture's script.text),
    snow-day.story (the fixture's snowDay.script.text), one
    err-<id>.story per error case, and spec.txt (the pinned
    weather probes for the dump_weather dumpers: rain/snow
    element times, fade-sample times, story-sample times).
  * Compare mode (--fixtures F --expressions-fixtures E --ts T
    --rust R --cli-storm CS --cli-snow CW --ts-weather TW
    --rust-weather RW): T/R are the outputs of
    scripts/dump_dsl.mjs and rust/bin/dump_dsl.rs over the
    generated inputs; CS/CW are the CLI's happy-path stdouts on
    the two scripts; TW/RW are the outputs of
    scripts/dump_weather.mjs and rust/bin/dump_weather.rs.
      - section 3: TS, Rust and CLI compilations of the-storm
        deep-equal the fixture's expectedStory (park weather
        "rain", home weather ABSENT, fade 1.2 on the t=6 cut
        only) and snow-day deep-equals snowDay.expectedStory;
        canonical JSON byte-identical across compilers. (The
        validate + serialize round-trip duties live in
        scripts/check_weather_roundtrip.mjs, a step of the
        same CI job.)
      - section 4: both backends' weatherElements dumps equal
        the fixture's rain elements (t=2, all 90, endpoints
        unwrapped) and snow elements (t=3.5, all 70) EXACTLY
        under canonical JSON; absent weather dumps [].
      - section 5: both backends' fadeAlphaAt values match the
        fixture's fadeSamples within 1e-6 (window edges exactly
        0 — the strict-inequality law), and the story samples
        match the fixture's sampling rows (active scene,
        member presence/x/pose/face, active dialogue, the
        frame's fadeAlpha).
      - section 3 error cases: every case yields no story in
        either backend; the ERROR diagnostics are in ascending
        line order, match the pinned set exactly (count +
        line + substrings), and — the Batch 25 completion pin —
        a pinned `message` must EQUAL the diagnostic's message
        in BOTH backends and a pinned `code` must equal the TS
        diagnostic's code (the fixture's errorMatchLaw).

Canonical JSON: the same law as scripts/compare_camera_follow.py
(fixture canonicalJsonLaw): keys sorted, no whitespace, numbers
pinned to 6 decimal places before comparison, then exact
comparison.
"""

import argparse
import json
import math
import os
import sys

TOL = 1e-6


def gen_inputs(fixture, outdir):
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "the-storm.story"), "w") as f:
        f.write(fixture["script"]["text"])
    with open(os.path.join(outdir, "snow-day.story"), "w") as f:
        f.write(fixture["snowDay"]["script"]["text"])
    for case in fixture["errorCases"]:
        with open(os.path.join(outdir, f"err-{case['id']}.story"), "w") as f:
            f.write(case["script"])
    fade_times = ",".join(repr(row["t"]) for row in fixture["fadeSamples"])
    sample_times = ",".join(repr(row["t"]) for row in fixture["sampling"])
    with open(os.path.join(outdir, "spec.txt"), "w") as f:
        f.write(f"rain {fixture['rainElements']['t']!r}\n")
        f.write(f"snow {fixture['snowDay']['snowElements']['t']!r}\n")
        f.write(f"fade {fade_times}\n")
        f.write(f"sample {sample_times}\n")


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
    return [d for d in entry["diagnostics"] if d.get("severity", "error") == "error"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR")
    ap.add_argument("--fixtures")
    ap.add_argument("--expressions-fixtures")
    ap.add_argument("--ts")
    ap.add_argument("--rust")
    ap.add_argument("--cli-storm")
    ap.add_argument("--cli-snow")
    ap.add_argument("--ts-weather")
    ap.add_argument("--rust-weather")
    args = ap.parse_args()

    with open(args.fixtures) as f:
        fixture = json.load(f)

    if args.gen:
        gen_inputs(fixture, args.gen)
        print(f"compare_weather: inputs generated in {args.gen}")
        return 0

    with open(args.expressions_fixtures) as f:
        expressions = json.load(f)["expressions"]

    failures = []

    def fail(msg):
        failures.append(msg)

    with open(args.ts) as f:
        ts = json.load(f)
    with open(args.rust) as f:
        rust = json.load(f)

    # --- section 3: compile (both backends + CLI) ------------------
    compile_targets = [
        ("the-storm", fixture["expectedStory"], "expectedStory"),
        ("snow-day", fixture["snowDay"]["expectedStory"], "snowDay.expectedStory"),
    ]
    backend_stories = {}
    for stem, expected, label in compile_targets:
        expected_canon = canon(expected)
        for bname, results in (("TS", ts), ("Rust", rust)):
            entry = results.get(stem)
            if entry is None:
                fail(f"{bname}: dumper output has no '{stem}' result")
                continue
            errors = errors_of(entry)
            if errors:
                fail(f"{bname}: {stem} produced error diagnostics: {errors}")
            elif entry["diagnostics"]:
                print(
                    f"note: {bname} {stem} compile carries warning diagnostics "
                    f"(passed through per compiler law R7; story unaffected): "
                    f"{entry['diagnostics']}"
                )
            if entry["story"] is None:
                fail(f"{bname}: {stem} produced no story")
                continue
            backend_stories[(bname, stem)] = entry["story"]
            if canon(entry["story"]) != expected_canon:
                fail(
                    f"{bname}: {stem} compile != fixture {label} (canonical JSON "
                    f"mismatch); " + first_diff(canon(entry["story"]), expected_canon)
                )
        if ("TS", stem) in backend_stories and ("Rust", stem) in backend_stories:
            if canon(backend_stories[("TS", stem)]) != canon(backend_stories[("Rust", stem)]):
                fail(f"section 3: TS and Rust {stem} bytes differ")

    for path_arg, stem, label in (
        (args.cli_storm, "the-storm", "expectedStory"),
        (args.cli_snow, "snow-day", "snowDay.expectedStory"),
    ):
        expected = fixture["expectedStory"] if stem == "the-storm" else fixture["snowDay"]["expectedStory"]
        with open(path_arg) as f:
            cli_story = json.load(f)
        if canon(cli_story) != canon(expected):
            fail(
                f"section 3: CLI {stem} output != fixture {label}; "
                + first_diff(canon(cli_story), canon(expected))
            )

    # --- sections 4 + 5: elements, fade, sampling ------------------
    with open(args.ts_weather) as f:
        ts_weather = json.load(f)
    with open(args.rust_weather) as f:
        rust_weather = json.load(f)

    for bname, dump in (("TS", ts_weather), ("Rust", rust_weather)):
        # section 4: element fields, exact
        rain = dump["elements"]["rain"]
        if canon(rain) != canon(fixture["rainElements"]["elements"]):
            fail(
                f"{bname}: rain elements at t={fixture['rainElements']['t']} != "
                f"fixture (count got {len(rain)}, want "
                f"{fixture['rainElements']['count']}); "
                + first_diff(canon(rain), canon(fixture["rainElements"]["elements"]))
            )
        snow = dump["elements"]["snow"]
        if canon(snow) != canon(fixture["snowDay"]["snowElements"]["elements"]):
            fail(
                f"{bname}: snow elements at t={fixture['snowDay']['snowElements']['t']} "
                f"!= fixture (count got {len(snow)}, want "
                f"{fixture['snowDay']['snowElements']['count']}); "
                + first_diff(canon(snow), canon(fixture["snowDay"]["snowElements"]["elements"]))
            )
        if dump["absentElements"] != []:
            fail(f"{bname}: absent weather dumped {dump['absentElements']}, expected []")

        # section 5: fade samples
        by_t = {s["t"]: s for s in dump["fadeSamples"]}
        for row in fixture["fadeSamples"]:
            sample = by_t.get(row["t"])
            if sample is None:
                fail(f"{bname}: no fade sample at t={row['t']}")
                continue
            if abs(sample["alpha"] - row["alpha"]) > TOL:
                fail(
                    f"{bname}: fadeAlphaAt t={row['t']} = {sample['alpha']}, "
                    f"expected {row['alpha']} (tolerance {TOL})"
                )

        # section 5: story samples
        samples_by_t = {s["t"]: s for s in dump["samples"]}
        for row in fixture["sampling"]:
            sample = samples_by_t.get(row["t"])
            if sample is None:
                fail(f"{bname}: no story sample at t={row['t']}")
                continue
            if sample["scene"] != row["scene"]:
                fail(
                    f"{bname}: active scene at t={row['t']}: "
                    f"{sample['scene']!r} != '{row['scene']}'"
                )
            got_dialogue = [
                {"memberId": l["memberId"], "text": l["text"]}
                for l in sample["dialogue"]
            ]
            if canon(got_dialogue) != canon(row["dialogueActive"]):
                fail(
                    f"{bname}: active dialogue at t={row['t']}: "
                    f"{got_dialogue} != {row['dialogueActive']}"
                )
            if abs(sample["fadeAlpha"] - row["fadeAlpha"]) > TOL:
                fail(
                    f"{bname}: sample fadeAlpha at t={row['t']} = "
                    f"{sample['fadeAlpha']}, expected {row['fadeAlpha']}"
                )
            for member_id, want in row["members"].items():
                where = f"t={row['t']} member '{member_id}'"
                got = sample["members"].get(member_id)
                if got is None:
                    fail(f"{bname}: {where}: member missing from the sample")
                    continue
                if got.get("present") != want["present"]:
                    fail(
                        f"{bname}: {where}: present {got.get('present')} "
                        f"!= {want['present']}"
                    )
                    continue
                if not want["present"]:
                    continue
                if "x" in want and canon(got.get("x")) != canon(want["x"]):
                    fail(f"{bname}: {where}: x {got.get('x')} != {want['x']}")
                if "pose" in want:
                    if isinstance(want["pose"], str):
                        if got.get("pose") != want["pose"]:
                            fail(
                                f"{bname}: {where}: pose {got.get('pose')!r} "
                                f"!= {want['pose']!r}"
                            )
                    elif canon(got.get("pose")) != canon(want["pose"]):
                        fail(
                            f"{bname}: {where}: inline pose != fixture pose "
                            f"(a mid-lerp pose, pinned as an object)"
                        )
                if "face" in want:
                    registry = expressions[want["face"]]
                    if got.get("face") is None:
                        fail(f"{bname}: {where}: no sampled face")
                    elif canon(got["face"]) != canon(registry):
                        fail(
                            f"{bname}: {where}: face does not deep-equal the "
                            f"'{want['face']}' registry entry; "
                            + first_diff(canon(got["face"]), canon(registry))
                        )

    # --- section 3: error cases (completion pin) -------------------
    for case in fixture["errorCases"]:
        stem = f"err-{case['id']}"
        pinned = case["expectDiagnostics"]
        for bname, results in (("TS", ts), ("Rust", rust)):
            entry = results.get(stem)
            if entry is None:
                fail(f"{bname} {case['id']}: dumper output missing")
                continue
            if entry["story"] is not None:
                fail(f"{bname} {case['id']}: compilation returned a story for an error case")
            warnings = [d for d in entry["diagnostics"] if d.get("severity", "error") != "error"]
            if warnings:
                print(f"note: {bname} {case['id']} carries warning diagnostics (pass-through): {warnings}")
            diags = errors_of(entry)
            lines = [d["line"] for d in diags]
            if lines != sorted(lines):
                fail(f"{bname} {case['id']}: error diagnostics not in ascending line order: {lines}")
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
                        f"{bname} {case['id']}: no error diagnostic at line {pin['line']} "
                        f"containing {pin['contains']}; got {[(d['line'], d['message']) for d in diags]}"
                    )
                    continue
                used[hit] = True
                got = diags[hit]
                if "message" in pin and got["message"] != pin["message"]:
                    fail(
                        f"{bname} {case['id']}: diagnostic message {got['message']!r} "
                        f"!= pinned {pin['message']!r} (completion pin — full equality)"
                    )
                if bname == "TS" and "code" in pin and got.get("code") != pin["code"]:
                    fail(
                        f"{bname} {case['id']}: diagnostic code {got.get('code')!r} "
                        f"!= pinned {pin['code']!r}"
                    )
            if len(diags) != len(pinned):
                fail(
                    f"{bname} {case['id']}: expected exactly {len(pinned)} error "
                    f"diagnostic(s), got {len(diags)}: "
                    f"{[(d['line'], d['message']) for d in diags]}"
                )

    if failures:
        print("WEATHER PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print(
        "PARITY OK — WEATHER compile (the-storm + snow-day, TS + Rust + CLI) "
        "+ elements (rain 90 @ t=2, snow 70 @ t=3.5, exact) + fade samples "
        "(7 rows) + story samples (3 rows) + error cases (3, completion pin) "
        "match weather-golden.json"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
