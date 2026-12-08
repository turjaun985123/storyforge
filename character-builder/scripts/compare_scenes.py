#!/usr/bin/env python3
"""storyforge / character-builder — MULTI-SCENE parity comparator (CI gate).
UNVERIFIED — CI pending

Implements tests/PARITY-SCENES.md sections 2-5 and 7:

  * Input generation (--gen <dir>): writes the fixtured scripts
    to <dir> — canonical.story (the fixture's script.text), one
    err-<id>.story per error case, the four section 5
    cut-semantics scripts (recut.story, cutback.story,
    examples.story, cross.story — authored here from the
    PARITY-SCENES section 5 law), and the times files for the
    sampling dumpers (times.txt for the canonical story, one
    times-<case>.txt per section 5 case).
  * Compare mode (--fixtures F --expressions-fixtures EF --ts T
    --rust R --cli-out O --ts-samples TS --rust-samples RS
    --ts-case-samples TD --rust-case-samples RD --assert-file A):
    T/R are the outputs of scripts/dump_dsl.mjs and
    rust/bin/dump_dsl.rs over the generated inputs; O is the
    CLI's happy-path stdout on the canonical script; TS/RS are
    the dump_scenes outputs (TS script / Rust bin) on the
    canonical story; TD/RD are directories holding the
    dump_scenes outputs for the four section 5 cases
    (recut.json, cutback.json, examples.json, cross.json); A is
    the shipped examples/v06/the-outing.assert.json; EF is the
    expressions fixture (the registry the sampled faces must
    deep-equal, per PARITY-EXPRESSIONS).
      - section 2 (compile): TS, Rust and CLI compilations of
        the canonical script deep-equal the fixture's
        expectedStory (canonical JSON byte-identical) — the
        legacy `scene` field AND the `scenes` cut list, both
        SceneSpecs in canonical form, the kid's global track
        (hold key, R2-completed face key at x 620, five walk
        keys 620->700), and the two dialogue lines.
      - section 3 (sampling): at t = 0, 5.9, 6, 8, 11 both
        samplers match the fixture's sampling table: active
        scene name, per-member presence, x, pose (library id or
        the exact inline pose), facing where pinned, face style
        ids + the full FaceSpec deep-equal to the named
        expression's registry entry, and the active dialogue
        list. The pins that carry the batch: cut boundary
        (home at 5.9, park at 6), state carry (kid x 620 and
        happy face in the park at t=6), untracked re-seat
        (adult 400 -> 300), mid-walk (kid x 660, walkPose(0.5)
        at t=8).
      - section 4 (story_check): the fixture's storyCheckScene
        set must equal the shipped assert file's scene checks
        exactly, and the assert file must carry the section 4
        x/face pins (kid x 620 at t=6, x 660 at t=8, x 700 at
        t=11; kid face happy at t=8). The checks themselves run
        in CI via scripts/story_check.mjs (a separate step).
      - section 5 (cut semantics): the four generated cases
        compile cleanly in both backends with the pinned cut
        lists, and sample as the section 5 law states (see
        CASE_CHECKS below — expectations authored from
        PARITY-SCENES section 5, not from a run).
      - section 7 (errors): every error case yields no story in
        either backend; the ERROR diagnostics are in ascending
        line order, match the pinned set exactly (line +
        substrings, per the fixture's errorMatchLaw), AND equal
        the pinned exact `message` in both backends, with the TS
        diagnostic's `code` equal to the pinned code (the
        coordinator's completion pin — a pin still reading
        PENDING-COORDINATOR fails this section outright).

Canonical JSON: the same law as scripts/compare_dialogue.py
(fixture canonicalJsonLaw): keys sorted, no whitespace, numbers
pinned to 6 decimal places before comparison, then exact
comparison.
"""

import argparse
import json
import os
import sys


def gen_inputs(fixture, outdir):
    os.makedirs(outdir, exist_ok=True)
    text = fixture["script"]["text"]
    with open(os.path.join(outdir, "canonical.story"), "w") as f:
        f.write(text)
    for case in fixture["errorCases"]:
        with open(os.path.join(outdir, f"err-{case['id']}.story"), "w") as f:
            f.write(case["script"])
    # Section 5 cases, authored from PARITY-SCENES section 5.
    with open(os.path.join(outdir, "recut.story"), "w") as f:
        f.write(text + "at 9: cut to park\n")
    with open(os.path.join(outdir, "cutback.story"), "w") as f:
        f.write(text + "at 9: cut to home\n")
    with open(os.path.join(outdir, "examples.story"), "w") as f:
        f.write(
            "story two-examples duration 8\n"
            "scene first-meeting\n"
            "scene worker-at-dawn\n"
            "\n"
            "at 1: adult say \"Time to work.\" for 2\n"
            "at 5: cut to worker-at-dawn\n"
        )
    with open(os.path.join(outdir, "cross.story"), "w") as f:
        f.write(
            "story cross-scene duration 10\n"
            "scene new home\n"
            "ground 1500\n"
            "cast regular-adult as adult at 400\n"
            "scene new park\n"
            "ground 1450\n"
            "cast regular-adult as adult at 300\n"
            "cast kid as kid at 480\n"
            "\n"
            "at 2: kid face happy\n"
            "at 6: cut to park\n"
        )
    times = ",".join(repr(row["t"]) for row in fixture["sampling"])
    with open(os.path.join(outdir, "times.txt"), "w") as f:
        f.write(times + "\n")
    for name, content in (
        ("times-recut.txt", "9.5\n"),
        ("times-cutback.txt", "10\n"),
        ("times-examples.txt", "0,6\n"),
        ("times-cross.txt", "3,7\n"),
    ):
        with open(os.path.join(outdir, name), "w") as f:
            f.write(content)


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
            import math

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


# Section 5 expectations, authored from PARITY-SCENES section 5
# (NOT captured from a run). `cuts` is the compiled scenes list
# as (t, scene name) pairs. `samples` rows pin the active scene
# and, per member, presence plus x / face-expression where the
# law states them.
CASE_CHECKS = {
    "recut": {
        "cuts": [(0, "home"), (6, "park"), (9, "park")],
        "samples": [
            {"t": 9.5, "scene": "park", "members": {
                "kid": {"present": True, "x": 700, "face": "happy"},
                "adult": {"present": True, "x": 300},
            }},
        ],
    },
    "cutback": {
        "cuts": [(0, "home"), (6, "park"), (9, "home")],
        "samples": [
            {"t": 10, "scene": "home", "members": {
                "kid": {"present": True, "x": 700, "face": "happy"},
                "adult": {"present": True, "x": 400},
            }},
        ],
    },
    "examples": {
        "cuts": [(0, "first-meeting"), (5, "worker-at-dawn")],
        "samples": [
            {"t": 0, "scene": "first-meeting", "members": {
                "adult": {"present": True},
                "kid": {"present": True},
                "worker": {"present": False},
            }},
            {"t": 6, "scene": "worker-at-dawn", "members": {
                "worker": {"present": True},
                "adult": {"present": False},
                "kid": {"present": False},
            }},
        ],
    },
    "cross": {
        "cuts": [(0, "home"), (6, "park")],
        "samples": [
            {"t": 3, "scene": "home", "members": {
                "adult": {"present": True, "x": 400},
                "kid": {"present": False},
            }},
            {"t": 7, "scene": "park", "members": {
                "kid": {"present": True, "face": "happy"},
                "adult": {"present": True, "x": 300},
            }},
        ],
    },
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR")
    ap.add_argument("--fixtures")
    ap.add_argument("--expressions-fixtures")
    ap.add_argument("--ts")
    ap.add_argument("--rust")
    ap.add_argument("--cli-out")
    ap.add_argument("--ts-samples")
    ap.add_argument("--rust-samples")
    ap.add_argument("--ts-case-samples")
    ap.add_argument("--rust-case-samples")
    ap.add_argument("--assert-file")
    args = ap.parse_args()

    with open(args.fixtures) as f:
        fixture = json.load(f)

    if args.gen:
        gen_inputs(fixture, args.gen)
        print(f"compare_scenes: inputs generated in {args.gen}")
        return 0

    with open(args.expressions_fixtures) as f:
        expressions = json.load(f)["expressions"]

    failures = []

    def fail(msg):
        failures.append(msg)

    def check_face(label, where, face, expr_name):
        want = expressions[expr_name]
        got_styles = (face["eyes"]["style"], face["mouth"]["style"], face["brows"]["style"])
        want_styles = (want["eyes"]["style"], want["mouth"]["style"], want["brows"]["style"])
        if got_styles != want_styles:
            fail(
                f"{label}: {where}: face styles {got_styles} != "
                f"'{expr_name}' registry styles {want_styles}"
            )
        if canon(face) != canon(want):
            fail(f"{label}: {where}: face does not deep-equal the '{expr_name}' registry entry")

    def check_member(label, where, got, want):
        if got is None:
            fail(f"{label}: {where}: member missing from the sample")
            return
        if got.get("present") != want["present"]:
            fail(f"{label}: {where}: present {got.get('present')} != {want['present']}")
            return
        if not want["present"]:
            return
        if "x" in want and canon(got.get("x")) != canon(want["x"]):
            fail(f"{label}: {where}: x {got.get('x')} != {want['x']}")
        if "pose" in want:
            if isinstance(want["pose"], str):
                if got.get("pose") != want["pose"]:
                    fail(f"{label}: {where}: pose {got.get('pose')!r} != '{want['pose']}'")
            elif canon(got.get("pose")) != canon(want["pose"]):
                fail(f"{label}: {where}: inline pose != fixture pose")
        if "facing" in want and got.get("facing") != want["facing"]:
            fail(f"{label}: {where}: facing {got.get('facing')!r} != '{want['facing']}'")
        if "face" in want:
            check_face(label, where, got.get("face"), want["face"])

    with open(args.ts) as f:
        ts = json.load(f)
    with open(args.rust) as f:
        rust = json.load(f)
    backends = (("TS", ts), ("Rust", rust))

    # --- section 2: canonical compile --------------------------------
    expected_canon = canon(fixture["expectedStory"])
    backend_stories = {}
    for label, results in backends:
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
            fail(f"{label}: canonical compile != expectedStory (canonical JSON mismatch, scenes list included)")

    if "TS" in backend_stories and "Rust" in backend_stories:
        if canon(backend_stories["TS"]) != canon(backend_stories["Rust"]):
            fail("section 2: TS and Rust canonical bytes differ")

    with open(args.cli_out) as f:
        cli_story = json.load(f)
    if canon(cli_story) != expected_canon:
        fail("section 2: CLI happy-path output != expectedStory canonical bytes")

    # --- section 3: canonical sampling --------------------------------
    with open(args.ts_samples) as f:
        ts_samples = json.load(f)
    with open(args.rust_samples) as f:
        rust_samples = json.load(f)
    for label, dump in (("TS", ts_samples), ("Rust", rust_samples)):
        by_t = {s["t"]: s for s in dump["samples"]}
        for row in fixture["sampling"]:
            sample = by_t.get(row["t"])
            if sample is None:
                fail(f"{label}: no sample at t={row['t']}")
                continue
            if sample["scene"] != row["scene"]:
                fail(f"{label}: active scene at t={row['t']}: {sample['scene']!r} != '{row['scene']}'")
            got_dialogue = [
                {"memberId": l["memberId"], "text": l["text"]} for l in sample["dialogue"]
            ]
            if canon(got_dialogue) != canon(row["dialogueActive"]):
                fail(
                    f"{label}: active dialogue at t={row['t']}: {got_dialogue} != "
                    f"{row['dialogueActive']}"
                )
            for member_id, want in row["members"].items():
                want_full = dict(want)
                if "face" in want_full:
                    want_full["face"] = want_full["face"]["expression"]
                check_member(
                    label,
                    f"t={row['t']} member '{member_id}'",
                    sample["members"].get(member_id),
                    want_full,
                )

    # --- section 4: story_check pins -----------------------------------
    with open(args.assert_file) as f:
        assert_doc = json.load(f)
    shipped_scene = {
        (c["t"], c["value"]) for c in assert_doc["checks"] if c.get("field") == "scene"
    }
    pinned_scene = {(c["t"], c["value"]) for c in fixture["storyCheckScene"]}
    if shipped_scene != pinned_scene:
        fail(
            "section 4: the shipped assert file's scene checks differ from the fixture's "
            f"storyCheckScene pin: assert-only {sorted(shipped_scene - pinned_scene)}, "
            f"fixture-only {sorted(pinned_scene - shipped_scene)}"
        )
    shipped_x = {
        (c["member"], c["t"]): c["value"]
        for c in assert_doc["checks"]
        if c.get("field") == "x"
    }
    for key, value in ((("kid", 6), 620), (("kid", 8), 660), (("kid", 11), 700)):
        if shipped_x.get(key) != value:
            fail(
                f"section 4: assert file must pin kid x {value} at t={key[1]} "
                f"(got {shipped_x.get(key)})"
            )
    shipped_face = {
        (c["member"], c["t"], c.get("eyes"), c.get("mouth"), c.get("brows"))
        for c in assert_doc["checks"]
        if c.get("field") == "face"
    }
    if ("kid", 8, "happy-arc", "grin", "raised") not in shipped_face:
        fail("section 4: assert file must pin the kid's happy face at t=8")

    # --- section 5: cut semantics ---------------------------------------
    case_samples = {}
    for label, dirpath in (("TS", args.ts_case_samples), ("Rust", args.rust_case_samples)):
        case_samples[label] = {}
        for stem in CASE_CHECKS:
            with open(os.path.join(dirpath, f"{stem}.json")) as f:
                case_samples[label][stem] = json.load(f)
    for stem, check in CASE_CHECKS.items():
        for label, results in backends:
            entry = results.get(stem)
            if entry is None:
                fail(f"{label} section 5 '{stem}': dumper output missing")
                continue
            errors = errors_of(entry)
            if errors:
                fail(f"{label} section 5 '{stem}': produced error diagnostics: {errors}")
            if entry["story"] is None:
                fail(f"{label} section 5 '{stem}': produced no story")
                continue
            got_cuts = [(c["t"], c["scene"]["name"]) for c in entry["story"].get("scenes", [])]
            want_cuts = [(t, name) for t, name in check["cuts"]]
            if got_cuts != want_cuts:
                fail(
                    f"{label} section 5 '{stem}': compiled cut list {got_cuts} != {want_cuts}"
                )
        for label in ("TS", "Rust"):
            dump = case_samples[label][stem]
            by_t = {s["t"]: s for s in dump["samples"]}
            for row in check["samples"]:
                sample = by_t.get(row["t"])
                if sample is None:
                    fail(f"{label} section 5 '{stem}': no sample at t={row['t']}")
                    continue
                if sample["scene"] != row["scene"]:
                    fail(
                        f"{label} section 5 '{stem}': active scene at t={row['t']}: "
                        f"{sample['scene']!r} != '{row['scene']}'"
                    )
                for member_id, want in row["members"].items():
                    check_member(
                        label,
                        f"section 5 '{stem}' t={row['t']} member '{member_id}'",
                        sample["members"].get(member_id),
                        want,
                    )

    # --- section 7: error cases ------------------------------------------
    for case in fixture["errorCases"]:
        stem = f"err-{case['id']}"
        pinned = case["expectDiagnostics"]
        for pin in pinned:
            if pin.get("message") == "PENDING-COORDINATOR" or pin.get("code") == "PENDING-COORDINATOR":
                fail(
                    f"section 7: error case '{case['id']}' still carries a PENDING-COORDINATOR "
                    "pin — the error gate is not complete while markers remain"
                )
        for label, results in backends:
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
            if len(diags) != len(pinned):
                fail(
                    f"{label} {case['id']}: expected exactly {len(pinned)} error diagnostic(s), "
                    f"got {len(diags)}: {[(d['line'], d['message']) for d in diags]}"
                )

    if failures:
        print("SCENES PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print(
        "PARITY OK — SCENES compile + sampling + story_check pin + cut semantics "
        "+ error cases (TS + Rust + CLI) match scenes-golden.json"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
