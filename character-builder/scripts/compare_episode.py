#!/usr/bin/env python3
"""storyforge / character-builder — EPISODE parity comparator (CI gate).
UNVERIFIED — CI pending

Implements tests/PARITY-EPISODE.md sections 2-5 and 7:

  * Input generation (--gen <dir>): writes the fixtured scripts
    to <dir> — canonical.story (the showcase, fixture
    script.text verbatim), one <id>.story per agent-test-2
    author story (fixture agentStories[].script.text verbatim),
    and times.txt (the showcase sampling times for the episode
    dumpers).
  * Compare mode (--fixtures F --expressions-fixtures EF --ts T
    --rust R --cli-dir D --ts-samples TS --rust-samples RS
    --assert-file A [--repo-root .]):
    T/R are the outputs of scripts/dump_dsl.mjs and
    rust/bin/dump_dsl.rs over the generated inputs (the dsl
    dumpers compile every input twice — determinism is theirs);
    D holds the CLI's happy-path stdout per story
    (canonical.json + one <id>.json per author story); TS/RS
    are the dump_episode outputs (TS script / Rust bin) on the
    showcase; A is the shipped
    examples/showcase/the-lost-kite.assert.json; EF is the
    expressions fixture (the registry the sampled faces must
    deep-equal, per PARITY-EXPRESSIONS).
      - section 7 (fixture hygiene): the fixture's script.text
        for the showcase AND for every author story byte-equals
        the shipped file on disk, and every author entry's
        recorded sha256 equals the shipped file's sha256
        (evidence pinning). A missing author file fails here —
        the gate never skips a cell.
      - section 2 (showcase compile): TS, Rust and CLI
        compilations of the showcase deep-equal the fixture's
        hand-derived expectedStory (canonical JSON
        byte-identical) — legacy `scene` AND the 3-entry
        `scenes` list, all three global tracks (77 keys), the
        8-line dialogue list and the 5-key camera track.
      - section 2b (brief requirements): the counts in the
        fixture's showcaseRequirements are read off the compiled
        TS story (duration, scene count, distinct cast members,
        dialogue lines, camera keys, face-carrying keys, jump
        (yOff-carrying) keys, final camera zoom, prop kinds
        within the closed registry, a walk inside every scene).
      - section 5 (author stories, DERIVE-IN-CI): for each of
        the four author stories, TS and Rust compilations agree
        byte-for-byte with each other and with the CLI's output.
        No expectedStory is pinned for them (evidence, not
        artefact — SPEC-EPISODE honesty protocol).
      - section 3 (sampling): at the fixture's nine act-boundary
        times both episode samplers match the fixture's rows:
        active scene name, per-member presence, x, pose
        (library id or the exact inline pose), facing where
        pinned, yOff, face (expression deep-equal to the
        registry entry, or style ids for unkeyed faces), the
        active dialogue list, and the sampled camera.
      - section 4 (story_check): the fixture's storyCheckPins
        set equals the shipped showcase assert file's complete
        check set exactly (either direction of drift fails);
        the checks themselves run in CI via
        scripts/story_check.mjs (separate steps, all five
        assert files).

Canonical JSON: the same law as scripts/compare_scenes.py
(sorted keys, no whitespace, numbers pinned to 6 decimal
places before comparison, then exact comparison).
"""

import argparse
import hashlib
import json
import os
import sys

PROP_KINDS = {
    "tree", "house", "rock", "bush", "table",
    "chair", "lamp", "box", "fence",
}


def gen_inputs(fixture, outdir):
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "canonical.story"), "w") as f:
        f.write(fixture["script"]["text"])
    for entry in fixture["agentStories"]:
        with open(os.path.join(outdir, f"{entry['id']}.story"), "w") as f:
            f.write(entry["script"]["text"])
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
    ap.add_argument("--cli-dir")
    ap.add_argument("--ts-samples")
    ap.add_argument("--rust-samples")
    ap.add_argument("--assert-file")
    ap.add_argument("--repo-root", default=".")
    args = ap.parse_args()

    with open(args.fixtures) as f:
        fixture = json.load(f)

    if args.gen:
        gen_inputs(fixture, args.gen)
        print(f"compare_episode: inputs generated in {args.gen}")
        return 0

    with open(args.expressions_fixtures) as f:
        expressions = json.load(f)["expressions"]

    failures = []

    def fail(msg):
        failures.append(msg)

    root = args.repo_root

    def read_repo(rel):
        path = os.path.join(root, rel)
        if not os.path.isfile(path):
            return None
        with open(path, "rb") as f:
            return f.read()

    # --- section 7: fixture hygiene (evidence pins) -----------------
    showcase_bytes = read_repo(fixture["script"]["file"])
    if showcase_bytes is None:
        fail(f"section 7: showcase script missing on disk: {fixture['script']['file']}")
    elif showcase_bytes.decode("utf-8") != fixture["script"]["text"]:
        fail("section 7: fixture script.text != shipped showcase file bytes")

    author_ids = []
    for entry in fixture["agentStories"]:
        author_ids.append(entry["id"])
        rel = entry["files"]["story"]
        data = read_repo(rel)
        if data is None:
            fail(f"section 7: author story missing on disk: {rel} "
                 "(the gate fails on the missing cell, never skips it)")
            continue
        if data.decode("utf-8") != entry["script"]["text"]:
            fail(f"section 7: fixture script.text for '{entry['id']}' != "
                 f"shipped file bytes ({rel})")
        digest = hashlib.sha256(data).hexdigest()
        pinned = entry.get("status", {}).get("sha256")
        if pinned != digest:
            fail(f"section 7: author '{entry['id']}' sha256 pin {pinned} != "
                 f"shipped file sha256 {digest}")

    # --- load backend outputs ---------------------------------------
    with open(args.ts) as f:
        ts = json.load(f)
    with open(args.rust) as f:
        rust = json.load(f)
    backends = (("TS", ts), ("Rust", rust))

    def cli_story(stem):
        path = os.path.join(args.cli_dir, f"{stem}.json")
        if not os.path.isfile(path):
            fail(f"CLI: output missing for '{stem}': {path}")
            return None
        with open(path) as f:
            return json.load(f)

    # --- section 2: showcase compile ---------------------------------
    expected_canon = canon(fixture["expectedStory"])
    backend_stories = {}
    for label, results in backends:
        entry = results.get("canonical")
        if entry is None:
            fail(f"{label}: dumper output has no 'canonical' result")
            continue
        errors = errors_of(entry)
        if errors:
            fail(f"{label}: showcase produced error diagnostics: {errors}")
        elif entry["diagnostics"]:
            print(
                f"note: {label} showcase compile carries warning diagnostics "
                f"(passed through per compiler law R7; story unaffected): "
                f"{entry['diagnostics']}"
            )
        if entry["story"] is None:
            fail(f"{label}: showcase produced no story")
            continue
        backend_stories[label] = entry["story"]
        got = canon(entry["story"])
        if got != expected_canon:
            fail(f"{label}: showcase compile != hand-derived expectedStory; "
                 + first_diff(got, expected_canon))

    cli_canonical = cli_story("canonical")
    if cli_canonical is not None and canon(cli_canonical) != expected_canon:
        fail("CLI: showcase output != expectedStory; "
             + first_diff(canon(cli_canonical), expected_canon))

    # --- section 2b: brief requirements off the compiled story -------
    story = backend_stories.get("TS")
    req = fixture["showcaseRequirements"]
    if story is not None:
        if story["duration"] != req["durationSeconds"]:
            fail(f"requirements: duration {story['duration']} != "
                 f"{req['durationSeconds']}")
        scenes = story.get("scenes", [])
        if len(scenes) != 3:
            fail(f"requirements: compiled scenes list has {len(scenes)} "
                 "entries, brief requires exactly 3 scenes / 2 cuts")
        cast_ids = set()
        for cut in scenes:
            for m in cut["scene"]["cast"]:
                cast_ids.add(m["id"])
        if len(cast_ids) < 3:
            fail(f"requirements: only {len(cast_ids)} distinct cast members")
        if len(story.get("dialogue", [])) < 6:
            fail(f"requirements: only {len(story.get('dialogue', []))} "
                 "dialogue lines (< 6)")
        camera = story.get("camera", [])
        if len(camera) < 2:
            fail(f"requirements: camera track has {len(camera)} keys (< 2: "
                 "no move)")
        if camera and not camera[-1]["zoom"] > 1:
            fail("requirements: final camera key zoom is not > 1 "
                 "(cameraZoomFinale)")
        face_keys = sum(
            1 for tr in story["tracks"] for k in tr["keys"] if "face" in k
        )
        if face_keys < 4:
            fail(f"requirements: only {face_keys} face-carrying keys (< 4)")
        yoff_keys = sum(
            1 for tr in story["tracks"] for k in tr["keys"] if "yOff" in k
        )
        if yoff_keys < 1:
            fail("requirements: no yOff-carrying keys (no jump)")
        for cut in scenes:
            for p in cut["scene"].get("props", []):
                if p["kind"] not in PROP_KINDS:
                    fail(f"requirements: prop kind '{p['kind']}' is outside "
                         "the closed registry")
        # A walk inside every scene: >= 3 keys with inline (dict)
        # poses in one track within the scene's span.
        spans = []
        for i, cut in enumerate(scenes):
            end = scenes[i + 1]["t"] if i + 1 < len(scenes) else story["duration"]
            spans.append((cut["t"], end, cut["scene"]["name"]))
        for start, end, name in spans:
            found = False
            for tr in story["tracks"]:
                n = sum(
                    1 for k in tr["keys"]
                    if isinstance(k.get("pose"), dict) and start <= k["t"] < end
                )
                if n >= 3:
                    found = True
            if not found:
                fail(f"requirements: no walk plays inside scene '{name}' "
                     f"[{start}, {end})")

    # --- section 5: author stories, five-compiler agreement ----------
    for stem in author_ids:
        stories = {}
        for label, results in backends:
            entry = results.get(stem)
            if entry is None:
                fail(f"{label}: dumper output has no '{stem}' result")
                continue
            errors = errors_of(entry)
            if errors:
                fail(f"{label}: author story '{stem}' produced error "
                     f"diagnostics: {errors}")
            if entry["story"] is None:
                fail(f"{label}: author story '{stem}' produced no story")
                continue
            stories[label] = canon(entry["story"])
        cli = cli_story(stem)
        if cli is not None:
            stories["CLI"] = canon(cli)
        values = set(stories.values())
        if len(values) > 1:
            labels = sorted(stories)
            fail(f"section 5: author story '{stem}': compilers disagree "
                 f"({', '.join(labels)}); "
                 + first_diff(stories[labels[0]], stories[labels[-1]]))
        elif len(values) == 1:
            print(f"note: author story '{stem}': TS + Rust + CLI agree "
                  "byte-for-byte (DERIVE-IN-CI)")

    # --- section 3: sampling ------------------------------------------
    def check_face(label, where, face, want):
        if "expression" in want:
            name = want["expression"]
            registry = expressions[name]
            got_styles = (face["eyes"]["style"], face["mouth"]["style"],
                          face["brows"]["style"])
            want_styles = (registry["eyes"]["style"],
                           registry["mouth"]["style"],
                           registry["brows"]["style"])
            if got_styles != want_styles:
                fail(f"{label}: {where}: face styles {got_styles} != "
                     f"'{name}' registry styles {want_styles}")
            if canon(face) != canon(registry):
                fail(f"{label}: {where}: face does not deep-equal the "
                     f"'{name}' registry entry")
        else:
            styles = want["styles"]
            got = (face["eyes"]["style"], face["mouth"]["style"],
                   face["brows"]["style"])
            want_t = (styles["eyes"], styles["mouth"], styles["brows"])
            if got != want_t:
                fail(f"{label}: {where}: face styles {got} != pinned "
                     f"{want_t} (unkeyed face)")

    def check_member(label, where, got, want):
        if got is None:
            fail(f"{label}: {where}: member missing from the sample")
            return
        if got.get("present") != want["present"]:
            fail(f"{label}: {where}: present {got.get('present')} != "
                 f"{want['present']}")
            return
        if not want["present"]:
            return
        if "x" in want and canon(got.get("x")) != canon(want["x"]):
            fail(f"{label}: {where}: x {got.get('x')} != {want['x']}")
        if "pose" in want:
            if isinstance(want["pose"], str):
                if got.get("pose") != want["pose"]:
                    fail(f"{label}: {where}: pose {got.get('pose')!r} != "
                         f"'{want['pose']}'")
            elif canon(got.get("pose")) != canon(want["pose"]):
                fail(f"{label}: {where}: inline pose != fixture pose")
        if "facing" in want and got.get("facing") != want["facing"]:
            fail(f"{label}: {where}: facing {got.get('facing')!r} != "
                 f"'{want['facing']}'")
        if "yOff" in want and canon(got.get("yOff")) != canon(want["yOff"]):
            fail(f"{label}: {where}: yOff {got.get('yOff')} != {want['yOff']}")
        if "face" in want:
            check_face(label, where, got.get("face"), want["face"])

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
                fail(f"{label}: active scene at t={row['t']}: "
                     f"{sample['scene']!r} != '{row['scene']}'")
            got_dialogue = [
                {"memberId": l["memberId"], "text": l["text"]}
                for l in sample["dialogue"]
            ]
            if canon(got_dialogue) != canon(row["dialogueActive"]):
                fail(f"{label}: active dialogue at t={row['t']}: "
                     f"{got_dialogue} != {row['dialogueActive']}")
            if "camera" in row and canon(sample.get("camera")) != canon(row["camera"]):
                fail(f"{label}: camera at t={row['t']}: {sample.get('camera')} "
                     f"!= {row['camera']}")
            for member_id, want in row["members"].items():
                check_member(
                    label,
                    f"t={row['t']} member '{member_id}'",
                    sample["members"].get(member_id),
                    want,
                )

    # --- section 4: story_check pin set --------------------------------
    with open(args.assert_file) as f:
        assert_doc = json.load(f)
    shipped = sorted(canon(c) for c in assert_doc["checks"])
    pinned = sorted(canon(c) for c in fixture["storyCheckPins"])
    if shipped != pinned:
        only_shipped = [c for c in shipped if c not in pinned]
        only_pinned = [c for c in pinned if c not in shipped]
        fail("section 4: the shipped showcase assert file's check set "
             "differs from the fixture's storyCheckPins: "
             f"assert-only {only_shipped[:3]}, fixture-only {only_pinned[:3]}")
    if len(assert_doc["checks"]) < 20:
        fail(f"section 4: showcase assert file carries only "
             f"{len(assert_doc['checks'])} checks (< 20)")

    if failures:
        print("EPISODE PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print(
        "PARITY OK — EPISODE showcase compile (TS + Rust + CLI vs "
        "hand-derived expectedStory) + brief requirements + author "
        "agreement + sampling + story_check pin set match "
        "episode-golden.json"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
