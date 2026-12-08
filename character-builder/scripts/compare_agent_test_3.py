#!/usr/bin/env python3
"""storyforge / character-builder — AGENT-TEST-3 parity comparator (CI gate).
UNVERIFIED — CI pending (Batch 29)

Implements the gate in tests/PARITY-AGENT-TEST-3.md:

  * section 10 step 1 — the fixture's script.text for all five
    stories is byte-identical to the landed example files, and
    each author story's landedSha256 matches its file bytes;
  * section 2 — the compile gate: the SHOWCASE (the-birthday)
    compiles under TS / Rust / CLI to the fixture's hand-derived
    expectedStory byte-for-byte (canonical JSON); the four AUTHOR
    stories compile under all three canonical compilers to
    byte-identical output (DERIVE-IN-CI five-way agreement is
    completed by the INLINE job's two page compilers — see
    scripts/compare_inline.py's round-3 corpus). Determinism of
    the TS compiler lives in scripts/dump_dsl.mjs (compiles
    twice); the job cmps the Rust dump and the CLI outputs across
    two runs;
  * section 2 brief gate / census — the showcase requirements
    and each author brief's mandated features are COUNTED from
    the compiled stories (never read from script prose) and
    compared with the fixture's pinned census expectations;
  * section 3 — the sampling gate (showcase only): TS and Rust
    samples (scripts/dump_agent_test_3.mjs /
    rust/bin/dump_agent_test_3.rs) must agree with each other
    canonically at every sampled time, and every pinned field of
    the fixture's sampling rows must match;
  * section 4 — the story_check pins: the showcase assert file
    carries exactly the fixture's pinned check count, and every
    load-bearing check in the fixture's storyCheckPins appears
    verbatim in the shipped assert file (the story_check runs
    themselves are separate CI steps); each author assert file
    carries at least its brief floor of checks.

Canonical JSON comparison: sorted keys, no whitespace, numbers
pinned to 6 decimal places first, then exact byte equality (the
house law, as in scripts/compare_inline.py).

Usage:
  python3 scripts/compare_agent_test_3.py --gen <dir>
  python3 scripts/compare_agent_test_3.py --fixtures <fixture.json> \
      --gen-dir <dir> --ts <ts-compile.json> --rust <rust-compile.json> \
      --cli-dir <dir> --ts-samples <ts-samples.json> \
      --rust-samples <rust-samples.json> [--root .]
"""

import argparse
import hashlib
import json
import math
import os
import sys

SHOWCASE_STEM = "the-birthday"
SHOWCASE_FILE = "examples/showcase/the-birthday.story"
SHOWCASE_ASSERT = "examples/showcase/the-birthday.assert.json"

# Expression identity for census purposes: (eyes style, mouth
# style, brows style, mouth openness, brow raise) — the registry
# values in src/story/expressions.ts. happy and joyful share
# their style triple and differ only in the two scalars.
EXPRESSIONS = {
    "happy": ("happy-arc", "grin", "raised", 0.5, 0.5),
    "joyful": ("happy-arc", "grin", "raised", 1, 0.8),
}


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


# ------------------------------------------------------------------
# Brief census — counted from a compiled story, never from prose
# ------------------------------------------------------------------

def scenes_of(story):
    """[(cutT, scene)] in time order; the opening scene sits at 0."""
    cuts = story.get("scenes")
    if isinstance(cuts, list) and cuts:
        return sorted(
            ((c["t"], c["scene"]) for c in cuts), key=lambda p: p[0]
        )
    return [(0, story["scene"])]


def scene_windows(story):
    """[(startT, endT, scene)] — each scene's active window."""
    cuts = scenes_of(story)
    out = []
    for i, (t, scene) in enumerate(cuts):
        end = cuts[i + 1][0] if i + 1 < len(cuts) else story["duration"]
        out.append((t, end, scene))
    return out


def tracks_of(story):
    return {tr["memberId"]: tr["keys"] for tr in story.get("tracks", [])}


def hold_keys(story):
    """[(memberId, key)] for every key carrying a hold field."""
    out = []
    for member, keys in tracks_of(story).items():
        for key in keys:
            if "hold" in key:
                out.append((member, key))
    return out


def give_pairs(story):
    """[(t, giver, receiver, kind)] — a same-t pair: one member's
    hold key null, another's a kind string."""
    by_t = {}
    for member, key in hold_keys(story):
        by_t.setdefault(key["t"], []).append((member, key["hold"]))
    pairs = []
    for t, entries in by_t.items():
        givers = [m for m, v in entries if v is None]
        receivers = [(m, v) for m, v in entries if isinstance(v, str)]
        for g in givers:
            for r, kind in receivers:
                if g != r:
                    pairs.append((t, g, r, kind))
    return pairs


def pose_ids(story):
    out = set()
    for keys in tracks_of(story).values():
        for key in keys:
            if isinstance(key.get("pose"), str):
                out.add(key["pose"])
    return out


def face_expressions(story):
    """The set of registry expression names whose full FaceSpec
    (style triple + the two identity scalars) appears on a key."""
    found = set()
    for keys in tracks_of(story).values():
        for key in keys:
            face = key.get("face")
            if not isinstance(face, dict):
                continue
            sig = (
                face["eyes"]["style"],
                face["mouth"]["style"],
                face["brows"]["style"],
                round(face["mouth"]["openness"], 6),
                round(face["brows"]["raise"], 6),
            )
            for name, want in EXPRESSIONS.items():
                if sig == want:
                    found.add(name)
    return found


def prop_kinds(story):
    kinds = set()
    for _t, scene in scenes_of(story):
        for prop in scene.get("props", []):
            kinds.add(prop["kind"])
    return kinds


def resolved_hold_at(keys, t):
    """The SPEC-HELD step law over raw keys: (present, value)."""
    present = False
    value = None
    for key in sorted(keys, key=lambda k: k["t"]):
        if key["t"] <= t and "hold" in key:
            present = True
            value = key["hold"]
    return present, value


def census_showcase(story):
    pairs = give_pairs(story)
    gift = None
    for t, giver, receiver, kind in pairs:
        gkeys = tracks_of(story)[giver]
        rkeys = tracks_of(story)[receiver]
        giver_held = any(
            k["t"] < t and k.get("hold") == kind for k in gkeys
        )
        receiver_free = not any("hold" in k and k["t"] < t for k in rkeys)
        if giver_held and receiver_free:
            gift = (t, giver, receiver, kind)
            break
    camera = story.get("camera") or []
    return {
        "roomScene": any(
            s.get("background", {}).get("kind") == "room"
            for _t, s in scenes_of(story)
        ),
        "rugAndWindow": {"rug", "window"}
        <= {p["kind"] for p in story["scene"].get("props", [])},
        "castAtLeast2": len(story["scene"].get("cast", [])) >= 2,
        "giftPair": gift is not None,
        "celebration": {"dance-a", "dance-b", "clap"} <= pose_ids(story),
        "happyAndJoyful": {"happy", "joyful"} <= face_expressions(story),
        "cameraZoomAtGift": gift is not None
        and any(
            k["t"] == gift[0] and k.get("zoom", 1) >= 1.5 for k in camera
        ),
        "dialogueAtLeast4": len(story.get("dialogue") or []) >= 4,
        "duration45": story.get("duration") == 45,
    }


def census_a(story):
    return {
        "roomScene": any(
            s.get("background", {}).get("kind") == "room"
            for _t, s in scenes_of(story)
        ),
        "roomProps": {"window", "door", "rug"} <= prop_kinds(story),
        "holdKey": any(
            isinstance(k["hold"], str) for _m, k in hold_keys(story)
        ),
        "givePair": len(give_pairs(story)) >= 1,
        "mandatedPose": len({"bow", "clap", "shrug"} & pose_ids(story)) >= 1,
        "dialogueLines": len(story.get("dialogue") or []) >= 1,
        "expressionChanges": sum(
            1
            for keys in tracks_of(story).values()
            for k in keys
            if "face" in k
        )
        >= 2,
    }


def census_b(story):
    windows = scene_windows(story)
    dialogue = story.get("dialogue") or []

    def active_in(start, end):
        return any(
            line["start"] < end and line["start"] + line["duration"] > start
            for line in dialogue
        )

    return {
        "weatherScene": any(
            s.get("weather") for _t, s in scenes_of(story)
        ),
        "fadeCut": any(
            isinstance(c.get("fade"), (int, float)) and c["fade"] > 0
            for c in story.get("scenes") or []
        ),
        "dancePoses": {"dance-a", "dance-b"} <= pose_ids(story),
        "cameraMove": len(story.get("camera") or []) >= 2,
        "dialogueBothScenes": all(
            active_in(start, end) for start, end, _s in windows
        )
        and len(windows) >= 2,
    }


def census_c(story):
    tracks = tracks_of(story)
    held = False
    for _member, keys in tracks.items():
        walk_ts = [
            k["t"]
            for k in keys
            if k.get("ease") == "linear" and isinstance(k.get("pose"), dict)
        ]
        if not walk_ts:
            continue
        start_hold = None
        for k in sorted(keys, key=lambda k: k["t"]):
            if "hold" in k and isinstance(k["hold"], str) and k["t"] < min(walk_ts):
                start_hold = k["hold"]
        if start_hold is not None:
            present, value = resolved_hold_at(keys, max(walk_ts))
            if present and value == start_hold:
                held = True
    cuts = [t for t, _s in scenes_of(story) if t > 0]
    pairs = give_pairs(story)
    return {
        "followKey": any(
            "follow" in k for k in story.get("camera") or []
        ),
        "heldThroughWalk": held,
        "cut": len(cuts) >= 1,
        "givePairAfterCut": bool(cuts)
        and any(t > min(cuts) for t, _g, _r, _k in pairs),
        "joyfulFace": "joyful" in face_expressions(story),
    }


def census_d(story):
    windows = scene_windows(story)
    kinds = [
        s.get("background", {}).get("kind") for _a, _b, s in windows
    ]
    watered = False
    for member, key in hold_keys(story):
        if key.get("hold") != "watering-can":
            continue
        for start, end, scene in windows:
            if start <= key["t"] < end and (
                scene.get("background", {}).get("kind") != "room"
            ):
                watered = True
    spanning = False
    for line in story.get("dialogue") or []:
        for cut_t, _s in scenes_of(story):
            if cut_t > 0 and line["start"] < cut_t < line["start"] + line["duration"]:
                spanning = True
    return {
        "threeScenes": len(windows) == 3
        and "room" in kinds
        and any(k != "room" for k in kinds),
        "castVariety": {"elder", "kid", "youngster"}
        <= {
            m["character"]
            for _t, s in scenes_of(story)
            for m in s.get("cast", [])
        },
        "wateringCanOutdoors": watered,
        "sitOrKneel": len({"sit", "kneel"} & pose_ids(story)) >= 1,
        "dialogueSpanningCut": spanning,
    }


CENSUS = {
    "the-new-room": census_a,
    "storm-dance": census_b,
    "the-long-walk": census_c,
    "gran-in-the-garden": census_d,
}


# ------------------------------------------------------------------
# Sampling rows
# ------------------------------------------------------------------

def check_sampling_row(row, sample, label, fail):
    t = row["t"]
    if "scene" in row and sample.get("scene") != row["scene"]:
        fail(f"{label}: scene {sample.get('scene')!r} != pinned {row['scene']!r}")
    if "weather" in row and sample.get("weather") != row["weather"]:
        fail(f"{label}: weather {sample.get('weather')!r} != pinned {row['weather']!r}")
    if "fadeAlpha" in row and canon(sample.get("fadeAlpha")) != canon(row["fadeAlpha"]):
        fail(f"{label}: fadeAlpha {sample.get('fadeAlpha')!r} != pinned {row['fadeAlpha']!r}")
    if "camera" in row and canon(sample.get("camera")) != canon(row["camera"]):
        fail(
            f"{label}: camera {canon(sample.get('camera'))} != pinned "
            f"{canon(row['camera'])}"
        )
    if "dialogue" in row and canon(sample.get("dialogue")) != canon(row["dialogue"]):
        fail(
            f"{label}: dialogue {canon(sample.get('dialogue'))} != pinned "
            f"{canon(row['dialogue'])}"
        )
    for member, pins in (row.get("members") or {}).items():
        actual = (sample.get("members") or {}).get(member)
        mlabel = f"{label}/{member}"
        if actual is None:
            fail(f"{mlabel}: member missing from the sample")
            continue
        if "present" in pins and actual.get("present") != pins["present"]:
            fail(f"{mlabel}: present {actual.get('present')} != pinned {pins['present']}")
            continue
        if pins.get("present") is False:
            continue
        if "x" in pins and canon(actual.get("x")) != canon(pins["x"]):
            fail(f"{mlabel}: x {actual.get('x')!r} != pinned {pins['x']!r}")
        if "poseId" in pins and actual.get("pose") != pins["poseId"]:
            fail(f"{mlabel}: pose {actual.get('pose')!r} != pinned poseId {pins['poseId']!r}")
        if "poseAngles" in pins and canon(actual.get("pose")) != canon(pins["poseAngles"]):
            fail(
                f"{mlabel}: pose {canon(actual.get('pose'))} != pinned "
                f"poseAngles {canon(pins['poseAngles'])}"
            )
        if "facing" in pins and actual.get("facing") != pins["facing"]:
            fail(f"{mlabel}: facing {actual.get('facing')!r} != pinned {pins['facing']!r}")
        if "faceStyles" in pins:
            face = actual.get("face") or {}
            styles = {
                "eyes": (face.get("eyes") or {}).get("style"),
                "mouth": (face.get("mouth") or {}).get("style"),
                "brows": (face.get("brows") or {}).get("style"),
            }
            if styles != pins["faceStyles"]:
                fail(f"{mlabel}: face styles {styles} != pinned {pins['faceStyles']}")
        if "faceScalars" in pins:
            face = actual.get("face") or {}
            scalars = {
                "mouthOpenness": (face.get("mouth") or {}).get("openness"),
                "browRaise": (face.get("brows") or {}).get("raise"),
                "eyesOpenness": (face.get("eyes") or {}).get("openness"),
                "gazeX": (face.get("eyes") or {}).get("gazeX"),
                "gazeY": (face.get("eyes") or {}).get("gazeY"),
            }
            for name, want in pins["faceScalars"].items():
                if canon(scalars.get(name)) != canon(want):
                    fail(
                        f"{mlabel}: face scalar {name} = {scalars.get(name)!r} "
                        f"!= pinned {want!r}"
                    )
        if "holdPresent" in pins and actual.get("holdPresent") != pins["holdPresent"]:
            fail(
                f"{mlabel}: holdPresent {actual.get('holdPresent')} != "
                f"pinned {pins['holdPresent']}"
            )
        if "hold" in pins:
            if actual.get("holdPresent") is not True:
                fail(f"{mlabel}: pinned hold {pins['hold']!r} but the sample carries no hold field")
            elif canon(actual.get("hold")) != canon(pins["hold"]):
                fail(f"{mlabel}: hold {actual.get('hold')!r} != pinned {pins['hold']!r}")


# ------------------------------------------------------------------
# Main
# ------------------------------------------------------------------

def load_json(path, label, fail):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError) as e:
        fail(f"{label}: cannot read {path}: {e}")
        return None


def gen_inputs(fixture, outdir):
    os.makedirs(outdir, exist_ok=True)
    entries = [(SHOWCASE_STEM, fixture["script"]["text"])]
    for entry in fixture["agentStories"]:
        entries.append((entry["id"], entry["script"]["text"]))
    for stem, text in entries:
        with open(os.path.join(outdir, f"{stem}.story"), "w") as f:
            f.write(text)
    times = ",".join(
        repr(row["t"]) if isinstance(row["t"], float) else str(row["t"])
        for row in fixture["sampling"]
    )
    with open(os.path.join(outdir, "times.txt"), "w") as f:
        f.write(times)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR")
    ap.add_argument("--fixtures", default="tests/fixtures/agent-test-3-golden.json")
    ap.add_argument("--gen-dir")
    ap.add_argument("--ts")
    ap.add_argument("--rust")
    ap.add_argument("--cli-dir")
    ap.add_argument("--ts-samples")
    ap.add_argument("--rust-samples")
    ap.add_argument("--root", default=".")
    args = ap.parse_args()

    failures = []

    def fail(msg):
        failures.append(msg)

    fixture = load_json(args.fixtures, "fixture", fail)
    if fixture is None:
        for f_ in failures:
            print(f"  - {f_}")
        return 1

    if args.gen:
        gen_inputs(fixture, args.gen)
        print(f"compare_agent_test_3: inputs generated in {args.gen}")
        return 0

    root = args.root

    def read_repo(rel):
        path = os.path.join(root, rel)
        try:
            with open(path, "rb") as f:
                return f.read()
        except OSError as e:
            fail(f"repo: cannot read {rel}: {e}")
            return None

    # --- section 10 step 1: verbatim texts + landed hashes ---
    story_files = {SHOWCASE_STEM: SHOWCASE_FILE}
    for entry in fixture["agentStories"]:
        story_files[entry["id"]] = entry["files"]["story"]
    texts = {SHOWCASE_STEM: fixture["script"]["text"]}
    for entry in fixture["agentStories"]:
        texts[entry["id"]] = entry["script"]["text"]
    for stem, rel in story_files.items():
        data = read_repo(rel)
        if data is None:
            continue
        if data.decode("utf-8") != texts[stem]:
            fail(f"{stem}: fixture script.text != landed file {rel} (verbatim law)")
    for entry in fixture["agentStories"]:
        data = read_repo(entry["files"]["story"])
        if data is not None:
            digest = hashlib.sha256(data).hexdigest()
            if digest != entry["landedSha256"]:
                fail(
                    f"{entry['id']}: landedSha256 {entry['landedSha256']} != "
                    f"sha256 of the landed file {digest}"
                )

    # --- section 2: compile gate ---
    ts_dump = load_json(args.ts, "ts-compile", fail) if args.ts else None
    rust_dump = load_json(args.rust, "rust-compile", fail) if args.rust else None
    compiled = {}
    for stem in story_files:
        label = f"compile/{stem}"
        ts_entry = (ts_dump or {}).get(stem)
        rust_entry = (rust_dump or {}).get(stem)
        cli_story = None
        if args.cli_dir:
            cli_path = os.path.join(args.cli_dir, f"{stem}.json")
            cli_story = load_json(cli_path, f"cli/{stem}", fail)
        for name, entry in (("TS", ts_entry), ("Rust", rust_entry)):
            if entry is None:
                fail(f"{label}: {name} dump has no entry for this stem")
                continue
            errs = errors_of(entry)
            if errs:
                fail(f"{label}: {name} compiler reported errors: {errs}")
            if entry.get("story") is None:
                fail(f"{label}: {name} compiler produced no story")
        if ts_entry and rust_entry and cli_story is not None:
            ts_c = canon(ts_entry["story"])
            rust_c = canon(rust_entry["story"])
            cli_c = canon(cli_story)
            if ts_c != rust_c:
                fail(f"{label}: TS != Rust; " + first_diff(ts_c, rust_c))
            if ts_c != cli_c:
                fail(f"{label}: TS != CLI; " + first_diff(ts_c, cli_c))
            compiled[stem] = ts_entry["story"]
    if SHOWCASE_STEM in compiled:
        want = canon(fixture["expectedStory"])
        got = canon(compiled[SHOWCASE_STEM])
        if got != want:
            fail(
                "compile/the-birthday: compiled story != fixture "
                "expectedStory (hand-derived); " + first_diff(got, want)
            )

    # --- section 2: brief gate + censuses (from the compiled stories) ---
    if SHOWCASE_STEM in compiled:
        got_census = census_showcase(compiled[SHOWCASE_STEM])
        for name, want in fixture["showcaseCensus"].items():
            if got_census.get(name) != want:
                fail(
                    f"census/the-birthday: {name} counted {got_census.get(name)} "
                    f"from the compiled story, fixture pins {want}"
                )
    for entry in fixture["agentStories"]:
        stem = entry["id"]
        if stem not in compiled:
            continue
        got_census = CENSUS[stem](compiled[stem])
        for name, want in entry["briefCensusResults"].items():
            if got_census.get(name) != want:
                fail(
                    f"census/{stem}: {name} counted {got_census.get(name)} "
                    f"from the compiled story, fixture pins {want}"
                )

    # --- section 3: sampling gate (showcase only) ---
    ts_samples = load_json(args.ts_samples, "ts-samples", fail) if args.ts_samples else None
    rust_samples = (
        load_json(args.rust_samples, "rust-samples", fail) if args.rust_samples else None
    )
    if ts_samples is not None and rust_samples is not None:
        ts_by_t = {canon(s["t"]): s for s in ts_samples["samples"]}
        rust_by_t = {canon(s["t"]): s for s in rust_samples["samples"]}
        for key, ts_sample in ts_by_t.items():
            rust_sample = rust_by_t.get(key)
            if rust_sample is None:
                fail(f"sampling: Rust dumper has no sample at t={ts_sample['t']}")
                continue
            if canon(ts_sample) != canon(rust_sample):
                fail(
                    f"sampling: TS != Rust at t={ts_sample['t']}; "
                    + first_diff(canon(ts_sample), canon(rust_sample))
                )
        for row in fixture["sampling"]:
            sample = ts_by_t.get(canon(row["t"]))
            if sample is None:
                fail(f"sampling: no TS sample at pinned t={row['t']}")
                continue
            check_sampling_row(row, sample, f"sampling/t={row['t']}", fail)

    # --- section 4: story_check pins + author assert floors ---
    assert_data = read_repo(SHOWCASE_ASSERT)
    if assert_data is not None:
        assert_doc = json.loads(assert_data.decode("utf-8"))
        checks = assert_doc.get("checks") or []
        want_count = fixture["storyCheckFile"]["checks"]
        if len(checks) != want_count:
            fail(
                f"story_check/the-birthday: assert file carries {len(checks)} "
                f"checks, fixture pins {want_count}"
            )
        canon_checks = {canon(c) for c in checks}
        for pin in fixture["storyCheckPins"]:
            if canon(pin) not in canon_checks:
                fail(
                    "story_check/the-birthday: pinned load-bearing check "
                    f"missing from the shipped assert file: {canon(pin)}"
                )
    for entry in fixture["agentStories"]:
        data = read_repo(entry["files"]["assert"])
        if data is None:
            continue
        doc = json.loads(data.decode("utf-8"))
        count = len(doc.get("checks") or [])
        if count < entry["minAssertChecks"]:
            fail(
                f"story_check/{entry['id']}: assert file carries {count} "
                f"checks, below the brief floor {entry['minAssertChecks']}"
            )

    if failures:
        print("AGENT-TEST-3 PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print(
        "PARITY OK — AGENT-TEST-3: fixture texts verbatim; the-birthday "
        "compiles to the hand-derived expectedStory under TS + Rust + CLI; "
        "4 author stories in three-way canonical agreement; brief censuses "
        "counted from the compiled stories all match; showcase sampling "
        "rows reproduced by both samplers (and the samplers agree with "
        "each other at every sampled t); story_check pins present, "
        "assert floors met"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
