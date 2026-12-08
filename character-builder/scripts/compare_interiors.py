#!/usr/bin/env python3
"""storyforge / character-builder — INTERIORS parity comparator (CI gate).

Implements tests/PARITY-INTERIORS.md sections 3-5:

  * Input generation (--gen <dir>): writes the fixtured scripts
    to <dir> — canonical.story (the fixture's script.text, the
    the-visit script), one err-<id>.story per error case, and
    times.txt (the pinned sampling times of the fixture's
    sampling rows).
  * Compare mode (--fixtures F --ts T --rust R --cli-out C
    --ts-interiors TI --rust-interiors RI): T/R are the outputs
    of scripts/dump_dsl.mjs and rust/bin/dump_dsl.rs over the
    generated inputs; C is the CLI's happy-path stdout on
    canonical.story; TI/RI are the outputs of
    scripts/dump_interiors.mjs and rust/bin/dump_interiors.rs.
      - section 3: TS, Rust and CLI compilations of the-visit
        deep-equal the fixture's expectedStory — including the
        room background {floor: '#C89B6D', horizonY: 1560,
        kind: 'room', wall: '#F3E5CF'} (indoor floor default, no
        sun/sky/ground field), the raised window placement, the
        trackless elder, the kid's bare {t: 0} seed, the hold
        key with R2 x-completion, and the 13 walk keys with NO
        facing on any of them (DERIVE items 1-3, discharged at
        this gate's first run per section 3.1) — and canonical
        JSON is byte-identical across compilers. The validate +
        serialize round-trip duties live in
        scripts/check_interiors_roundtrip.mjs, a step of the
        same CI job. Script identity: examples/v11/the-visit
        .story is byte-identical to the fixture's script.text.
      - section 3 error cases: matched under the fixture's
        errorMatchLaw — no story, error diagnostics in
        ascending line order, exactly the pinned diagnostic
        count, every pinned diagnostic matched at the same
        line containing the pinned substrings; a pinned `code`
        must equal the TS diagnostic's code (the Batch-25
        completion-pin precedent; page compilers are
        verdict-only under the INLINE gate).
      - section 4: both backends' sampling dumps match every
        sampling row (kid x / hold presence + value / pose
        where pinned — a pose is either a full joint object
        pinned directly (the t=5 walkPose(0) object; the t=7
        and t=8.5 segment lerps, per the fixture's
        coordinatorCorrections) or an id label resolved from
        an older canonical fixture ('rest' from story-golden's
        resolved tracks, 'crouch' from poses-plus-golden);
        elder x / hold presence — the trackless member samples
        from scene state).
      - section 5: registry — the placed-prop dumps of both
        backends deep-equal the placements derived here from
        the fixture's expectedStory scene props x the registry
        primitives (props-golden.json's registry, as extended
        by this batch) under the placed-prop law; both
        backends' draw order is exactly [background,
        prop:window, prop:flower, elder, kid, prop:rug]; and
        the four page/template prop tables each carry each of
        the 18 kind ids EXACTLY ONCE (the census law) with
        window/door/rug primitive lists deep-equal to the
        fixture's newKinds. (The full 18-kind registry dump
        parity — TS registry vs both Rust surfaces vs
        props-golden — is gated by the PROPS job.)

Canonical JSON: the same law as scripts/compare_held.py
(fixture canonicalJsonLaw): keys sorted, no whitespace,
numbers pinned to 6 decimal places before comparison, then
exact comparison.
"""

import argparse
import json
import math
import os
import re
import sys

EXPECTED_DRAW_ORDER = [
    "background",
    "prop:window",
    "prop:flower",
    "elder",
    "kid",
    "prop:rug",
]

PAGE_TABLES = [
    os.path.join("examples", "dsl-playground.html"),
    os.path.join("examples", "agent-stories.html"),
    os.path.join("examples", "story-viewer.html"),
    os.path.join("scripts", "export_player_template.html"),
]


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


def place_primitives(placement, registry):
    """The placed-prop law (props-golden): stage transform of the
    registry primitives at the authored x/y/scale."""
    kind = placement["kind"]
    px, py = placement["x"], placement["y"]
    s = placement.get("scale", 1)
    out = []
    for prim in registry[kind]["primitives"]:
        if prim["type"] == "rect":
            out.append({
                "type": "rect",
                "x": px + prim["x"] * s,
                "y": py - (prim["y"] + prim["h"]) * s,
                "w": prim["w"] * s,
                "h": prim["h"] * s,
                "color": prim["color"],
            })
        elif prim["type"] == "circle":
            out.append({
                "type": "circle",
                "cx": px + prim["cx"] * s,
                "cy": py - prim["cy"] * s,
                "r": prim["r"] * s,
                "color": prim["color"],
            })
        elif prim["type"] == "poly":
            out.append({
                "type": "poly",
                "points": [[px + x * s, py - y * s] for x, y in prim["points"]],
                "color": prim["color"],
            })
        else:
            raise ValueError(f"unknown primitive type {prim['type']!r}")
    return out


def extract_page_kind(text, kind):
    """Extract the primitive list of `'kind': [ ... ]` from a page
    prop table (a JS literal), or None if absent. The literal is
    flat (objects of numbers/strings/point arrays), so a bracket
    scan + a JS->JSON spelling transform parses it."""
    marker = f"'{kind}': ["
    start = text.find(marker)
    if start < 0:
        return None
    i = start + len(marker) - 1  # at the '['
    depth = 0
    j = i
    while j < len(text):
        c = text[j]
        if c == "[":
            depth += 1
        elif c == "]":
            depth -= 1
            if depth == 0:
                break
        j += 1
    literal = text[i:j + 1]
    literal = re.sub(r"'([^']*)'", r'"\1"', literal)
    literal = re.sub(r"([{,]\s*)([A-Za-z]+):", r'\1"\2":', literal)
    # The page tables are JS: trailing commas before ] or } are
    # legal there and illegal in JSON — strip them.
    literal = re.sub(r",(\s*[\]}])", r"\1", literal)
    return json.loads(literal)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR")
    ap.add_argument("--fixtures")
    ap.add_argument("--ts")
    ap.add_argument("--rust")
    ap.add_argument("--cli-out")
    ap.add_argument("--ts-interiors")
    ap.add_argument("--rust-interiors")
    ap.add_argument("--examples-dir", default="examples")
    ap.add_argument("--root", default=".")
    args = ap.parse_args()

    with open(args.fixtures) as f:
        fixture = json.load(f)
    fixtures_dir = os.path.dirname(os.path.abspath(args.fixtures))
    with open(os.path.join(fixtures_dir, "props-golden.json")) as f:
        props_fixture = json.load(f)
    with open(os.path.join(fixtures_dir, "poses-plus-golden.json")) as f:
        poses_fixture = json.load(f)
    with open(os.path.join(fixtures_dir, "story-golden.json")) as f:
        story_fixture = json.load(f)

    if args.gen:
        gen_inputs(fixture, args.gen)
        print(f"compare_interiors: inputs generated in {args.gen}")
        return 0

    failures = []

    def fail(msg):
        failures.append(msg)

    with open(args.ts) as f:
        ts = json.load(f)
    with open(args.rust) as f:
        rust = json.load(f)

    # --- script identity ----------------------------------------
    with open(os.path.join(args.examples_dir, "v11", "the-visit.story"), "rb") as f:
        example_bytes = f.read()
    if example_bytes != fixture["script"]["text"].encode("utf-8"):
        fail("examples/v11/the-visit.story is not byte-identical to the fixture script.text")

    # --- section 3: compile (both backends + CLI) ----------------
    expected_canon = canon(fixture["expectedStory"])
    backend_stories = {}
    for bname, results in (("TS", ts), ("Rust", rust)):
        entry = results.get("canonical")
        if entry is None:
            fail(f"{bname}: dumper output has no 'canonical' result")
            continue
        errors = errors_of(entry)
        if errors:
            fail(f"{bname}: the-visit produced error diagnostics: {errors}")
        elif entry["diagnostics"]:
            print(
                f"note: {bname} the-visit compile carries warning diagnostics "
                f"(passed through per compiler law R7; story unaffected): "
                f"{entry['diagnostics']}"
            )
        if entry["story"] is None:
            fail(f"{bname}: the-visit produced no story")
            continue
        backend_stories[bname] = entry["story"]
        if canon(entry["story"]) != expected_canon:
            fail(
                f"{bname}: the-visit compile != fixture expectedStory "
                f"(canonical JSON mismatch); "
                + first_diff(canon(entry["story"]), expected_canon)
            )
    if "TS" in backend_stories and "Rust" in backend_stories:
        if canon(backend_stories["TS"]) != canon(backend_stories["Rust"]):
            fail("section 3: TS and Rust the-visit bytes differ")

    with open(args.cli_out) as f:
        cli_story = json.load(f)
    if canon(cli_story) != expected_canon:
        fail(
            "section 3: CLI the-visit output != fixture expectedStory; "
            + first_diff(canon(cli_story), expected_canon)
        )

    # --- section 3: error cases (fixture errorMatchLaw) ----------
    for case in fixture["errorCases"]:
        stem = f"err-{case['id']}"
        for bname, results in (("TS", ts), ("Rust", rust)):
            entry = results.get(stem)
            if entry is None:
                fail(f"{bname} {case['id']}: dumper output missing")
                continue
            if entry["story"] is not None:
                fail(f"{bname} {case['id']}: compilation returned a story for an error case")
            diags = errors_of(entry)
            lines = [d["line"] for d in diags]
            if lines != sorted(lines):
                fail(f"{bname} {case['id']}: error diagnostics not in ascending line order: {lines}")
            pinned = case["expectDiagnostics"]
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
                        f"{bname} {case['id']}: no error diagnostic at line "
                        f"{pin['line']} containing {pin['contains']}; got "
                        f"{[(d['line'], d['message']) for d in diags]}"
                    )
                    continue
                used[hit] = True
                got = diags[hit]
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

    # --- section 4: sampling --------------------------------------
    with open(args.ts_interiors) as f:
        ts_in = json.load(f)
    with open(args.rust_interiors) as f:
        rust_in = json.load(f)

    # Pose pins: a row's pose is either a full joint object
    # (pinned directly — the t=5 walkPose(0) object and the
    # t=7 / t=8.5 segment lerps lerp(crouch, rest, 3/7 | 6/7);
    # see the fixture's coordinatorCorrections) or a pose-id
    # label resolved from an older canonical fixture: 'rest' is
    # story-golden's resolved rest pose (SPEC-ASSEMBLY values),
    # 'crouch' is the poses-plus-golden poseFixture.
    rest_pose = story_fixture["resolvedTracks"]["adult"][0]["pose"]
    crouch_pose = next(
        pf["pose"] for pf in poses_fixture["poseFixtures"] if pf["id"] == "crouch"
    )
    pose_pins = {"rest": rest_pose, "crouch": crouch_pose}

    for bname, dump in (("TS", ts_in), ("Rust", rust_in)):
        samples_by_t = {s["t"]: s for s in dump["samples"]}
        for row in fixture["sampling"]:
            sample = samples_by_t.get(row["t"])
            if sample is None:
                fail(f"{bname}: no sample at t={row['t']}")
                continue
            for member_id in ("elder", "kid"):
                want = row[member_id]
                where = f"t={row['t']} member '{member_id}'"
                got = sample["members"].get(member_id)
                if got is None:
                    fail(f"{bname}: {where}: member missing from the sample")
                    continue
                if got.get("holdPresent") != want["holdFieldPresent"]:
                    fail(
                        f"{bname}: {where}: hold presence "
                        f"{got.get('holdPresent')} != {want['holdFieldPresent']} "
                        "(presence is pinned — absent is not null)"
                    )
                if "hold" in want and got.get("hold") != want["hold"]:
                    fail(
                        f"{bname}: {where}: hold {got.get('hold')!r} "
                        f"!= {want['hold']!r}"
                    )
                if canon(got.get("x")) != canon(want["x"]):
                    fail(f"{bname}: {where}: x {got.get('x')} != {want['x']}")
                if "pose" in want:
                    pin = (
                        want["pose"]
                        if isinstance(want["pose"], dict)
                        else pose_pins[want["pose"]]
                    )
                    if canon(got.get("pose")) != canon(pin):
                        fail(
                            f"{bname}: {where}: sampled pose != pinned pose "
                            f"({want['pose'] if isinstance(want['pose'], str) else 'object pin'}); "
                            + first_diff(canon(got.get("pose")), canon(pin))
                        )

    # --- section 5: placed props + draw order ----------------------
    registry = props_fixture["registry"]
    expected_placed = []
    for placement in fixture["expectedStory"]["scene"]["props"]:
        expected_placed.append({
            "id": placement["id"],
            "kind": placement["kind"],
            "layer": placement["layer"],
            "primitives": place_primitives(placement, registry),
        })
    for bname, dump in (("TS", ts_in), ("Rust", rust_in)):
        if canon(dump.get("placedProps")) != canon(expected_placed):
            fail(
                f"{bname}: placed props != fixture-derived placements "
                f"(placed-prop law over props-golden registry); "
                + first_diff(
                    canon(dump.get("placedProps")), canon(expected_placed)
                )
            )
        if dump.get("drawOrder") != EXPECTED_DRAW_ORDER:
            fail(f"{bname}: drawOrder {dump.get('drawOrder')} != {EXPECTED_DRAW_ORDER}")

    # --- section 5: page/template census + new-kind primitives -----
    kind_order = props_fixture["kindOrder"]
    for rel in PAGE_TABLES:
        path = os.path.join(args.root, rel)
        with open(path) as f:
            text = f.read()
        for kind in kind_order:
            n = len(re.findall(r"'" + re.escape(kind) + r"': \[", text))
            if n != 1:
                fail(f"{rel}: kind '{kind}' appears {n} times in the prop table (census law: exactly once)")
        for kind in ("window", "door", "rug"):
            got = extract_page_kind(text, kind)
            if got is None:
                fail(f"{rel}: no '{kind}' entry in the prop table")
            elif canon(got) != canon(fixture["newKinds"][kind]["primitives"]):
                fail(
                    f"{rel}: '{kind}' primitives != fixture newKinds; "
                    + first_diff(canon(got), canon(fixture["newKinds"][kind]["primitives"]))
                )

    if failures:
        print("INTERIORS PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print(
        "PARITY OK — INTERIORS compile (the-visit, TS + Rust + CLI, "
        "room background byte-exact) + sampling (8 rows) + placed "
        "props + draw order + page census (18 kinds x 4 surfaces) + "
        "error cases (2, sunIndoors code pinned on TS) match "
        "interiors-golden.json"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
