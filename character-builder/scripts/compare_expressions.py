#!/usr/bin/env python3
"""storyforge / character-builder — EXPRESSIONS parity comparator (CI gate).
UNVERIFIED — CI pending

Implements tests/PARITY-EXPRESSIONS.md sections 2-6 and 8:

  * Input generation (--gen <dir>): writes the fixtured scripts
    to <dir> — canonical.story (the fixture's script.text),
    granular.story (the fixture's granularScript.text),
    registry.story (generated here: one member stepping through
    all ten expressions at t=1..10, the section 2 probe), one
    err-<id>.story per error case, and times.txt (the fixture's
    sampling times, comma-separated, for the Rust sampling
    dumper).
  * Compare mode (--fixtures F --ts T --rust R --cli-out O
    --ts-samples TS --rust-samples RS --ts-face-kid TFK
    --ts-face-adult TFA --rust-face-kid RFK --rust-face-adult RFA
    --assert-file A): T/R are the outputs of
    scripts/dump_dsl.mjs and rust/bin/dump_dsl.rs over the
    generated inputs; O is the CLI's happy-path stdout on the
    canonical script; TS/RS are the outputs of
    scripts/dump_expressions.mjs and rust/bin/dump_expressions.rs;
    TFK/TFA/RFK/RFA are the dump_story_face outputs (TS script and
    Rust bin) for the-news at t=3, per member; A is the shipped
    examples/v04/the-news.assert.json.
      - section 2 (registry): the registry probe's compiled face
        keys, in time order, deep-equal the fixture's
        `expressions` table entry for each id in registry order —
        in both backends. The registry is gated through compiled
        face keys (a keyframe's face is the registry value,
        verbatim), so a table drift in either backend moves its
        compiled keys and fails here.
      - section 3 (compile): TS, Rust and CLI compilations of
        the canonical script deep-equal the fixture's
        expectedStory (canonical JSON byte-identical); TS and
        Rust compilations of the granular script deep-equal
        granularExpectedStory (the style-only cumulative merge
        and the named-expression reset pin).
      - section 4 (sampling): at each pinned time, both
        samplers' per-member faces carry the fixture's style ids
        and deep-equal the named expression's registry entry.
      - section 5 (story face dump): at t=3, both members' face
        entries match the fixture's geometry signature (names in
        render-list order, fills, point counts — the surprised
        kid [9, 9, 24, 24, 24] vs the neutral adult
        [2, 2, 24, 24, 17]) and the points agree between
        backends: target exact after the canonical 6dp pin (both
        dumpers emit pinned values), hard bound 0.5 rig units —
        a non-exact point fails here; it passes only as a
        recorded, explained residue in the batch report, which
        this comparator cannot know (the PARITY-FACES section 2
        rule, as in compare_face.py).
      - section 6 (story_check): the fixture's storyCheckFace
        set must equal the face checks of the shipped assert
        file A exactly (the drift pin). The checks themselves run
        in CI via scripts/story_check.mjs (a separate step).
      - section 8 (errors): every error case yields no story in
        either backend; the ERROR diagnostics are in ascending
        line order, match the pinned set exactly (line +
        substrings, per the fixture's errorMatchLaw), AND — the
        coordinator's completion pin — equal the pinned exact
        `message` in both backends, with the TS diagnostic's
        `code` equal to the pinned code. A pin still reading
        PENDING-COORDINATOR fails this section outright: the
        error gate is not complete while markers remain.

Canonical JSON: the same law as scripts/compare_dialogue.py
(fixture canonicalJsonLaw): keys sorted, no whitespace, numbers
pinned to 6 decimal places before comparison, then exact
comparison.
"""

import argparse
import json
import math
import os
import sys

# Registry order (src/story/expressions.ts registration order;
# the unknown-expression diagnostic lists the ids in this order,
# and the registry probe steps through them in this order).
REGISTRY_ORDER = [
    "neutral",
    "happy",
    "joyful",
    "sad",
    "surprised",
    "angry",
    "worried",
    "sleepy",
    "thinking",
    "bored",
]

HARD_BOUND = 0.5


def gen_inputs(fixture, outdir):
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "canonical.story"), "w") as f:
        f.write(fixture["script"]["text"])
    with open(os.path.join(outdir, "granular.story"), "w") as f:
        f.write(fixture["granularScript"]["text"])
    probe = ["story registry-probe duration 11", "scene first-meeting", ""]
    for i, expr_id in enumerate(REGISTRY_ORDER):
        probe.append(f"at {i + 1}: kid face {expr_id}")
    with open(os.path.join(outdir, "registry.story"), "w") as f:
        f.write("\n".join(probe) + "\n")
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


def as_points(entry):
    raw = entry.get("outline", entry.get("points"))
    out = []
    for p in raw:
        if isinstance(p, dict):
            out.append((float(p["x"]), float(p["y"])))
        else:
            out.append((float(p[0]), float(p[1])))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR")
    ap.add_argument("--fixtures")
    ap.add_argument("--ts")
    ap.add_argument("--rust")
    ap.add_argument("--cli-out")
    ap.add_argument("--ts-samples")
    ap.add_argument("--rust-samples")
    ap.add_argument("--ts-face-kid")
    ap.add_argument("--ts-face-adult")
    ap.add_argument("--rust-face-kid")
    ap.add_argument("--rust-face-adult")
    ap.add_argument("--assert-file")
    args = ap.parse_args()

    with open(args.fixtures) as f:
        fixture = json.load(f)

    if args.gen:
        gen_inputs(fixture, args.gen)
        print(f"compare_expressions: inputs generated in {args.gen}")
        return 0

    failures = []

    def fail(msg):
        failures.append(msg)

    with open(args.ts) as f:
        ts = json.load(f)
    with open(args.rust) as f:
        rust = json.load(f)
    backends = (("TS", ts), ("Rust", rust))

    # --- section 3: canonical + granular compile -------------------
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
            fail(f"{label}: canonical compile != expectedStory (canonical JSON mismatch, face keys included)")

    if "TS" in backend_stories and "Rust" in backend_stories:
        if canon(backend_stories["TS"]) != canon(backend_stories["Rust"]):
            fail("section 3: TS and Rust canonical bytes differ")

    with open(args.cli_out) as f:
        cli_story = json.load(f)
    if canon(cli_story) != expected_canon:
        fail("section 3: CLI happy-path output != expectedStory canonical bytes")

    granular_canon = canon(fixture["granularExpectedStory"])
    for label, results in backends:
        entry = results.get("granular")
        if entry is None:
            fail(f"{label}: dumper output has no 'granular' result")
            continue
        errors = errors_of(entry)
        if errors:
            fail(f"{label}: granular script produced error diagnostics: {errors}")
        if entry["story"] is None:
            fail(f"{label}: granular script produced no story")
            continue
        if canon(entry["story"]) != granular_canon:
            fail(
                f"{label}: granular compile != granularExpectedStory "
                "(style-only cumulative merge / named-expression reset pin)"
            )

    # --- section 2: registry via compiled face keys -----------------
    for label, results in backends:
        entry = results.get("registry")
        if entry is None:
            fail(f"{label}: dumper output has no 'registry' result")
            continue
        errors = errors_of(entry)
        if errors:
            fail(f"{label}: registry probe produced error diagnostics: {errors}")
        if entry["story"] is None:
            fail(f"{label}: registry probe produced no story")
            continue
        tracks = {t["memberId"]: t for t in entry["story"]["tracks"]}
        kid = tracks.get("kid")
        if kid is None:
            fail(f"{label}: registry probe has no kid track")
            continue
        face_keys = [k for k in sorted(kid["keys"], key=lambda k: k["t"]) if "face" in k]
        if len(face_keys) != len(REGISTRY_ORDER):
            fail(
                f"{label}: registry probe produced {len(face_keys)} face keys, "
                f"expected {len(REGISTRY_ORDER)} (one per expression)"
            )
            continue
        for key, expr_id in zip(face_keys, REGISTRY_ORDER):
            if canon(key["face"]) != canon(fixture["expressions"][expr_id]):
                fail(
                    f"{label}: registry '{expr_id}' (probe key at t={key['t']}) != "
                    "fixture expressions table — one backend's registry table drifted"
                )

    # --- section 4: sampling ----------------------------------------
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
            for member_id, want in row["faces"].items():
                face = sample["faces"].get(member_id)
                if face is None:
                    fail(f"{label}: sample at t={row['t']} has no face for member '{member_id}'")
                    continue
                got_styles = (face["eyes"]["style"], face["mouth"]["style"], face["brows"]["style"])
                want_styles = (want["eyes"], want["mouth"], want["brows"])
                if got_styles != want_styles:
                    fail(
                        f"{label}: sampled styles at t={row['t']} for '{member_id}': "
                        f"got eyes/mouth/brows {got_styles}, expected {want_styles}"
                    )
                if canon(face) != canon(fixture["expressions"][want["expression"]]):
                    fail(
                        f"{label}: sampled face at t={row['t']} for '{member_id}' does not "
                        f"deep-equal the '{want['expression']}' registry entry"
                    )

    # --- section 5: story face dump geometry -------------------------
    face_dumps = {
        "kid": (args.ts_face_kid, args.rust_face_kid),
        "adult": (args.ts_face_adult, args.rust_face_adult),
    }
    geo = fixture["geometry"]
    worst = 0.0
    worst_where = None
    total_points = 0
    for member_id, (ts_path, rust_path) in face_dumps.items():
        want_entries = geo["members"][member_id]["entries"]
        per_backend = {}
        for label, path in (("TS", ts_path), ("Rust", rust_path)):
            with open(path) as f:
                dump = json.load(f)
            if dump.get("member") != member_id:
                fail(f"{label}: story face dump member {dump.get('member')!r} != '{member_id}'")
            samples = dump.get("samples") or []
            if len(samples) != 1 or samples[0].get("t") != geo["t"]:
                fail(f"{label}: story face dump for '{member_id}' must hold exactly the t={geo['t']} sample")
                continue
            entries = samples[0]["face"]
            per_backend[label] = entries
            names = [e["name"] for e in entries]
            want_names = [e["name"] for e in want_entries]
            if names != want_names:
                fail(f"{label}: '{member_id}' face entry names/order {names} != fixture {want_names}")
            for e, w in zip(entries, want_entries):
                if e["fill"] != w["fill"]:
                    fail(f"{label}: '{member_id}'/{e['name']} fill {e['fill']!r} != fixture {w['fill']!r}")
                pts = as_points(e)
                if len(pts) != w["points"]:
                    fail(
                        f"{label}: '{member_id}'/{e['name']} point count {len(pts)} != "
                        f"fixture signature {w['points']} (wrong active style?)"
                    )
        if "TS" not in per_backend or "Rust" not in per_backend:
            continue
        for t_entry, r_entry in zip(per_backend["TS"], per_backend["Rust"]):
            if t_entry["name"] != r_entry["name"]:
                continue  # already reported by the name checks above
            t_pts = as_points(t_entry)
            r_pts = as_points(r_entry)
            if len(t_pts) != len(r_pts):
                continue  # already reported by the count checks above
            for i, ((tx, ty), (rx, ry)) in enumerate(zip(t_pts, r_pts)):
                total_points += 1
                d = math.hypot(tx - rx, ty - ry)
                if d > worst:
                    worst = d
                    worst_where = f"{member_id}/{t_entry['name']} point {i}"
                if d > HARD_BOUND:
                    fail(
                        f"{member_id}/{t_entry['name']} point {i}: distance {d:.6f} exceeds "
                        f"the 0.5 hard bound (TS ({tx}, {ty}) vs Rust ({rx}, {ry}))"
                    )
                elif d != 0.0:
                    fail(
                        f"{member_id}/{t_entry['name']} point {i}: not exact after 6dp pinning — "
                        f"distance {d:.6f} (TS ({tx}, {ty}) vs Rust ({rx}, {ry})); "
                        "a residue inside 0.5 passes only as a recorded, explained "
                        "residue in the batch report (PARITY-EXPRESSIONS section 5)"
                    )
    print(
        f"expressions: story-face geometry compared {total_points} points at t={geo['t']}; "
        f"worst distance {worst:.6f}" + (f" at {worst_where}" if worst_where else "")
    )

    # --- section 6: story_check face-check drift pin ------------------
    with open(args.assert_file) as f:
        assert_doc = json.load(f)
    shipped = {
        (c["t"], c["member"], c.get("eyes"), c.get("mouth"), c.get("brows"))
        for c in assert_doc["checks"]
        if c.get("field") == "face"
    }
    pinned = {
        (c["t"], c["member"], c.get("eyes"), c.get("mouth"), c.get("brows"))
        for c in fixture["storyCheckFace"]
    }
    if shipped != pinned:
        fail(
            "section 6: the shipped assert file's face checks differ from the fixture's "
            f"storyCheckFace pin: assert-only {sorted(shipped - pinned)}, "
            f"fixture-only {sorted(pinned - shipped)}"
        )

    # --- section 8: error cases --------------------------------------
    for case in fixture["errorCases"]:
        stem = f"err-{case['id']}"
        pinned = case["expectDiagnostics"]
        for pin in pinned:
            if pin.get("message") == "PENDING-COORDINATOR" or "PENDING-COORDINATOR" in pin.get("contains", []):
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
        print("EXPRESSIONS PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print(
        "PARITY OK — EXPRESSIONS registry + compile + sampling + story-face geometry "
        "+ story_check pin + error cases (TS + Rust + CLI) match expressions-golden.json"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
