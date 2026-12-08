#!/usr/bin/env python3
"""storyforge / character-builder — HELD parity comparator (CI gate).
UNVERIFIED — CI pending

Implements tests/PARITY-HELD.md sections 3-5:

  * Input generation (--gen <dir>): writes the fixtured scripts
    to <dir> — canonical.story (the fixture's script.text, the
    the-gift script), one err-<id>.story per error case,
    times.txt (the pinned sampling times of the fixture's
    samplingHold rows), and the-wave.story (the regression
    script, from dsl-golden.json's script.text).
  * Compare mode (--fixtures F --ts T --rust R --cli-out C
    --ts-held TH --rust-held RH): T/R are the outputs of
    scripts/dump_dsl.mjs and rust/bin/dump_dsl.rs over the
    generated inputs; C is the CLI's happy-path stdout on
    canonical.story; TH/RH are the outputs of
    scripts/dump_held.mjs and rust/bin/dump_held.rs.
      - section 3: TS, Rust and CLI compilations of the-gift
        deep-equal the fixture's expectedStory — including the
        adult's {hold: "book", t: 0, x: 340} and {hold: null,
        t: 5} keys, the kid's bare {t: 0} seed and
        {hold: "book", t: 5, x: 700} key — and canonical JSON
        is byte-identical across compilers (a present null
        hold must survive canonicalization). The validate +
        serialize round-trip duties live in
        scripts/check_held_roundtrip.mjs, a step of the same
        CI job.
      - section 3 error cases: matched under the fixture's
        errorMatchLaw — no story, error diagnostics in
        ascending line order, every pinned diagnostic matched
        by an actual diagnostic at the same line containing
        the pinned substrings. Verdict + line are gated;
        diagnostic WORDING is not (the Rust unknown-kind
        message follows its backend family's scene-block
        wording — the recorded precedent; see
        tests/PARITY-HELD.md section 3 and the batch report).
      - section 4: both backends' sampling dumps match every
        samplingHold row (adult hold/presence/x, kid
        hold/presence — presence is pinned, not just value:
        the kid's field is ABSENT before t=5), and the
        regression probe: sampling the-wave (pre-Batch-26)
        yields no hold field on any member.
      - section 5: the kid's held entry at t=6.5 in both
        backends — name 'held:book', kind 'book', primitives
        deep-equal heldRenderEntry's pinned rects exactly
        (canonical 6dp numbers); on the TS render list the
        entry sits immediately after 'handRight' and before
        'head'; the Rust entry reports afterPart 'handRight'
        (by construction in svg's member_elements; its
        position is proven end-to-end by the byte-identical
        adopted frame, PARITY-HELD section 7). The adult has
        NO entry at t=6.5 in either backend; at t=2 the
        situation is inverted (adult holds, kid does not) and
        the two backends' adult primitives must agree with
        each other (the anchor law — those numbers are a
        sampler product the fixture deliberately does not
        hand-derive).

Canonical JSON: the same law as scripts/compare_weather.py
(fixture canonicalJsonLaw): keys sorted, no whitespace,
numbers pinned to 6 decimal places before comparison, then
exact comparison.
"""

import argparse
import json
import math
import os
import sys


def gen_inputs(fixture, dsl_fixture, outdir):
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "canonical.story"), "w") as f:
        f.write(fixture["script"]["text"])
    for case in fixture["errorCases"]:
        with open(os.path.join(outdir, f"err-{case['id']}.story"), "w") as f:
            f.write(case["script"])
    times = ",".join(repr(row["t"]) for row in fixture["samplingHold"])
    with open(os.path.join(outdir, "times.txt"), "w") as f:
        f.write(times + "\n")
    with open(os.path.join(outdir, "the-wave.story"), "w") as f:
        f.write(dsl_fixture["script"]["text"])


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
    ap.add_argument("--ts")
    ap.add_argument("--rust")
    ap.add_argument("--cli-out")
    ap.add_argument("--ts-held")
    ap.add_argument("--rust-held")
    args = ap.parse_args()

    with open(args.fixtures) as f:
        fixture = json.load(f)
    fixtures_dir = os.path.dirname(os.path.abspath(args.fixtures))
    with open(os.path.join(fixtures_dir, "dsl-golden.json")) as f:
        dsl_fixture = json.load(f)

    if args.gen:
        gen_inputs(fixture, dsl_fixture, args.gen)
        print(f"compare_held: inputs generated in {args.gen}")
        return 0

    failures = []

    def fail(msg):
        failures.append(msg)

    with open(args.ts) as f:
        ts = json.load(f)
    with open(args.rust) as f:
        rust = json.load(f)

    # --- section 3: compile (both backends + CLI) ------------------
    expected_canon = canon(fixture["expectedStory"])
    backend_stories = {}
    for bname, results in (("TS", ts), ("Rust", rust)):
        entry = results.get("canonical")
        if entry is None:
            fail(f"{bname}: dumper output has no 'canonical' result")
            continue
        errors = errors_of(entry)
        if errors:
            fail(f"{bname}: the-gift produced error diagnostics: {errors}")
        elif entry["diagnostics"]:
            print(
                f"note: {bname} the-gift compile carries warning diagnostics "
                f"(passed through per compiler law R7; story unaffected): "
                f"{entry['diagnostics']}"
            )
        if entry["story"] is None:
            fail(f"{bname}: the-gift produced no story")
            continue
        backend_stories[bname] = entry["story"]
        if canon(entry["story"]) != expected_canon:
            fail(
                f"{bname}: the-gift compile != fixture expectedStory "
                f"(canonical JSON mismatch); "
                + first_diff(canon(entry["story"]), expected_canon)
            )
    if "TS" in backend_stories and "Rust" in backend_stories:
        if canon(backend_stories["TS"]) != canon(backend_stories["Rust"]):
            fail("section 3: TS and Rust the-gift bytes differ")

    with open(args.cli_out) as f:
        cli_story = json.load(f)
    if canon(cli_story) != expected_canon:
        fail(
            "section 3: CLI the-gift output != fixture expectedStory; "
            + first_diff(canon(cli_story), expected_canon)
        )

    # --- section 3: error cases (fixture errorMatchLaw) ------------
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
            for pin in case["expectDiagnostics"]:
                hit = any(
                    d["line"] == pin["line"]
                    and all(s in d["message"] for s in pin["contains"])
                    for d in diags
                )
                if not hit:
                    fail(
                        f"{bname} {case['id']}: no error diagnostic at line "
                        f"{pin['line']} containing {pin['contains']}; got "
                        f"{[(d['line'], d['message']) for d in diags]}"
                    )

    # --- sections 4 + 5: sampling + render list --------------------
    with open(args.ts_held) as f:
        ts_held = json.load(f)
    with open(args.rust_held) as f:
        rust_held = json.load(f)

    for bname, dump in (("TS", ts_held), ("Rust", rust_held)):
        samples_by_t = {s["t"]: s for s in dump["samples"]}
        for row in fixture["samplingHold"]:
            sample = samples_by_t.get(row["t"])
            if sample is None:
                fail(f"{bname}: no sample at t={row['t']}")
                continue
            for member_id in ("adult", "kid"):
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
                if got.get("hold") != want["hold"]:
                    fail(
                        f"{bname}: {where}: hold {got.get('hold')!r} "
                        f"!= {want['hold']!r}"
                    )
                if "x" in want and canon(got.get("x")) != canon(want["x"]):
                    fail(f"{bname}: {where}: x {got.get('x')} != {want['x']}")
        # section 4 regression probe: the-wave samples hold-free
        for member_id, reg in dump["regression"]["members"].items():
            if reg.get("holdPresent") is not False:
                fail(
                    f"{bname}: regression probe — member '{member_id}' of "
                    "the-wave reports a hold field at t=3; pre-Batch-26 "
                    "stories must sample hold-free"
                )

    # section 5: render list
    pinned = fixture["heldRenderEntry"]
    ts_rl = ts_held["renderList"]
    rust_rl = rust_held["renderList"]
    for bname, rl in (("TS", ts_rl), ("Rust", rust_rl)):
        at65 = rl.get("6.5", {})
        kid = at65.get("kid", {})
        entry = kid.get("entry")
        if entry is None:
            fail(f"{bname}: kid has no held entry at t=6.5 (expected held:book)")
        else:
            if entry.get("name") != pinned["entryId"]:
                fail(
                    f"{bname}: kid held entry name {entry.get('name')!r} "
                    f"!= {pinned['entryId']!r}"
                )
            if entry.get("kind") != pinned["kind"]:
                fail(
                    f"{bname}: kid held entry kind {entry.get('kind')!r} "
                    f"!= {pinned['kind']!r}"
                )
            if canon(entry.get("primitives")) != canon(pinned["primitives"]):
                fail(
                    f"{bname}: kid held:book primitives at t=6.5 != "
                    f"heldRenderEntry pins; "
                    + first_diff(
                        canon(entry.get("primitives")), canon(pinned["primitives"])
                    )
                )
        adult = at65.get("adult", {})
        if adult.get("entry") is not None:
            fail(f"{bname}: adult has a held entry at t=6.5 — its hold is null since t=5")
        at2 = rl.get("2", {})
        if at2.get("kid", {}).get("entry") is not None:
            fail(f"{bname}: kid has a held entry at t=2 — its first hold key is at t=5")
        adult2 = at2.get("adult", {}).get("entry")
        if adult2 is None:
            fail(f"{bname}: adult has no held entry at t=2 (it holds the book from t=0)")
        elif adult2.get("kind") != "book":
            fail(f"{bname}: adult held entry at t=2 has kind {adult2.get('kind')!r} != 'book'")

    # TS position law: the entry sits immediately after handRight,
    # before head, in the kid's render-list sequence at t=6.5.
    kid_seq = ts_rl.get("6.5", {}).get("kid", {}).get("sequence", [])
    if pinned["entryId"] in kid_seq:
        idx = kid_seq.index(pinned["entryId"])
        if idx == 0 or kid_seq[idx - 1] != "handRight":
            fail(
                f"TS: {pinned['entryId']} at t=6.5 does not immediately "
                f"follow 'handRight' in the kid's render list: {kid_seq}"
            )
        if idx + 1 >= len(kid_seq) or kid_seq[idx + 1] != "head":
            fail(
                f"TS: {pinned['entryId']} at t=6.5 is not immediately "
                f"before 'head' in the kid's render list: {kid_seq}"
            )
    # Rust position: reported by construction (see module docstring).
    rust_kid = rust_rl.get("6.5", {}).get("kid", {})
    if rust_kid.get("entry") is not None and rust_kid.get("afterPart") != "handRight":
        fail(
            f"Rust: kid held entry at t=6.5 reports afterPart "
            f"{rust_kid.get('afterPart')!r} != 'handRight'"
        )
    # Cross-backend anchor law at t=2 (numbers unpinned in the
    # fixture, but the two backends must agree exactly).
    ts_adult2 = ts_rl.get("2", {}).get("adult", {}).get("entry")
    rust_adult2 = rust_rl.get("2", {}).get("adult", {}).get("entry")
    if ts_adult2 is not None and rust_adult2 is not None:
        if canon(ts_adult2.get("primitives")) != canon(rust_adult2.get("primitives")):
            fail(
                "section 5: TS and Rust adult held:book primitives at "
                "t=2 disagree (the anchor law); "
                + first_diff(
                    canon(ts_adult2.get("primitives")),
                    canon(rust_adult2.get("primitives")),
                )
            )

    if failures:
        print("HELD PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print(
        "PARITY OK — HELD compile (the-gift, TS + Rust + CLI, three "
        "hold states byte-exact) + sampling (8 rows, presence law) + "
        "regression probe (the-wave hold-free) + render list "
        "(kid held:book at t=6.5 pinned primitives, adult inverted "
        "at t=2) + error cases (3, verdict + line) match held-golden.json"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
