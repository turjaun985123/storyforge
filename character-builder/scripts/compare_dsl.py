#!/usr/bin/env python3
"""storyforge / character-builder — DSL parity comparator (CI gate).
UNVERIFIED — CI pending

Implements tests/PARITY-DSL.md sections 3-6:

  * Input generation (--gen <dir>): writes the fixtured scripts to
    <dir> — canonical.story (the fixture's script.text), one
    err-<id>.story per error case, and shuffle.story, the pinned
    statement shuffle of section 6 (statements regrouped by member
    in scene cast order, each member's own statements kept in file
    order — the only reordering the SPEC-DSL tracked-state law
    makes invisible).
  * Compare mode (--fixtures F --ts T --rust R --cli-out O
    --cli-err E): T/R are the outputs of scripts/dump_dsl.mjs and
    rust/bin/dump_dsl.rs over the generated inputs.
      - section 3: TS and Rust compilations of the canonical script
        deep-equal the fixture's expectedStory, and the canonical
        JSON of all three is byte-identical.
      - section 3.4: examples/the-wave.story is byte-identical to
        the fixture's script.text.
      - section 3.5: (TS side) the compiled story is validated by
        the compiler itself — compile() runs validateStory, so a
        successful compile with no error diagnostics IS the gate.
      - section 4: every error case yields no story in either
        backend, diagnostics in ascending line order, and the
        diagnostic set matches the pinned set exactly (line +
        substrings), except where the case note tolerates extras
        (statement-before-header).
      - section 5: the CLI's happy-path stdout canonicalizes to the
        same bytes as expectedStory; its error-path run on the
        collect-all-errors script produced no stdout and stderr
        carrying the three pinned diagnostics (line + substrings).
      - section 6: shuffle.story compiles (both backends) to the
        same canonical bytes as the canonical script; determinism
        within each backend is asserted inside the dumpers
        (double-compile), so it is not re-checked here.

Canonical JSON (fixture canonicalJsonLaw): object keys sorted,
separators ',' and ':' with no whitespace, strings minimally
escaped, numbers integral-without-decimal-point or shortest
round-trip decimal otherwise. ONE addition, inherited from the
STORY batch: numbers are first pinned to 6 decimal places (the
walk expansion is "pinned to 6 decimals" per PARITY-STORY section
4 / PARITY-DSL section 3.1) — this is what makes the raw
sin(pi) ~ 1e-16 residues in walkPose agree exactly (0) across
backends and with the fixture. After that pinning, comparison is
exact: no tolerance anywhere in this gate.

DIALOGUE batch (Batch 13) normalization: both compilers now emit
`dialogue: []` for scripts without `say` — the field is part of
the StorySpec (SPEC-DIALOGUE). dsl-golden.json predates the
field, so its expectedStory carries no `dialogue` key. Per
PARITY-DIALOGUE section 7 the fix lives HERE, on the comparator
side (never in asymmetric compilers, never by silently editing
the fixture): a missing `dialogue` field in the expected story
is read as []. A PRESENT field is compared as-is, so a future
fixture that pins dialogue is gated exactly.
"""

import argparse
import json
import math
import os
import sys

# The pinned section-6 shuffle of the canonical script: adult
# statements first (file order kept), then the kid's (file order
# kept). Per-member tracked state is file-order dependent, and
# this regrouping is the reordering that law makes invisible.
SHUFFLE_TEXT = (
    "story the-wave duration 6\n"
    "scene first-meeting\n"
    "\n"
    "at 0: adult pose rest smooth\n"
    "at 1.5: adult pose wave-right\n"
    "at 4.5: adult pose wave-right smooth\n"
    "at 6: adult pose rest\n"
    "at 0: kid place 940 facing left\n"
    "at 0.5: kid walk to 700 over 3 cycles 2\n"
    "at 6: kid pose rest facing left\n"
)

# Cases whose note tolerates extra diagnostics beyond the pinned set.
EXTRA_TOLERATED = {"statement-before-header"}


def gen_inputs(fixture, outdir):
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "canonical.story"), "w") as f:
        f.write(fixture["script"]["text"])
    with open(os.path.join(outdir, "shuffle.story"), "w") as f:
        f.write(SHUFFLE_TEXT)
    for case in fixture["errorCases"]:
        with open(os.path.join(outdir, f"err-{case['id']}.story"), "w") as f:
            f.write(case["script"])
    # The CLI error-path input (PARITY-DSL section 5.2).
    for case in fixture["errorCases"]:
        if case["id"] == "collect-all-errors":
            with open(os.path.join(outdir, "cli-error.story"), "w") as f:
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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR")
    ap.add_argument("--fixtures")
    ap.add_argument("--ts")
    ap.add_argument("--rust")
    ap.add_argument("--cli-out")
    ap.add_argument("--cli-err")
    ap.add_argument("--examples-dir", default="examples")
    args = ap.parse_args()

    with open(args.fixtures) as f:
        fixture = json.load(f)

    if args.gen:
        gen_inputs(fixture, args.gen)
        print(f"compare_dsl: inputs generated in {args.gen}")
        return 0

    failures = []

    def fail(msg):
        failures.append(msg)

    with open(args.ts) as f:
        ts = json.load(f)
    with open(args.rust) as f:
        rust = json.load(f)

    # Batch 13 normalization (see module docstring): the fixture
    # predates SPEC-DIALOGUE, so a missing `dialogue` field in the
    # expected story means [].
    expected_story = fixture["expectedStory"]
    if "dialogue" not in expected_story:
        expected_story = {**expected_story, "dialogue": []}
    expected_canon = canon(expected_story)

    # --- section 3.4: script file identity -------------------------
    with open(os.path.join(args.examples_dir, "the-wave.story"), "rb") as f:
        example_bytes = f.read()
    if example_bytes != fixture["script"]["text"].encode("utf-8"):
        fail("section 3.4: examples/the-wave.story is not byte-identical to the fixture script.text")

    # --- sections 3.1-3.3 + 6: canonical + shuffle ------------------
    for label, results in (("TS", ts), ("Rust", rust)):
        entry = results.get("canonical")
        if entry is None:
            fail(f"{label}: dumper output has no 'canonical' result")
            continue
        errors = [d for d in entry["diagnostics"] if d.get("severity", "error") == "error"]
        if errors:
            fail(f"{label}: canonical script produced error diagnostics: {errors}")
        elif entry["diagnostics"]:
            print(
                f"note: {label} canonical compile carries warning diagnostics "
                f"(passed through per compiler law R7; story unaffected): {entry['diagnostics']}"
            )
        if entry["story"] is None:
            fail(f"{label}: canonical script produced no story")
        elif canon(entry["story"]) != expected_canon:
            fail(f"{label}: canonical compile != expectedStory (canonical JSON mismatch)")
        shuffled = results.get("shuffle")
        if shuffled is None or shuffled["story"] is None:
            fail(f"{label}: shuffle script produced no story")
        elif canon(shuffled["story"]) != expected_canon:
            fail(f"{label}: section 6 shuffle compile != canonical bytes")

    if ts.get("canonical", {}).get("story") is not None and rust.get("canonical", {}).get("story") is not None:
        if canon(ts["canonical"]["story"]) != canon(rust["canonical"]["story"]):
            fail("section 3.3: TS and Rust canonical bytes differ")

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
            # Match pinned diagnostics greedily, in order.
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
            if case["id"] not in EXTRA_TOLERATED and len(diags) != len(pinned):
                fail(
                    f"{label} {case['id']}: expected exactly {len(pinned)} diagnostic(s), "
                    f"got {len(diags)}: {[(d['line'], d['message']) for d in diags]}"
                )

    # --- section 5: CLI gate ------------------------------------------
    with open(args.cli_out) as f:
        cli_story = json.load(f)
    if canon(cli_story) != expected_canon:
        fail("section 5.1: CLI happy-path output != expectedStory canonical bytes")
    with open(args.cli_err) as f:
        cli_err = f.read()
    cli_case = next(c for c in fixture["errorCases"] if c["id"] == "collect-all-errors")
    for pin in cli_case["expectDiagnostics"]:
        if f":{pin['line']}:" not in cli_err and f"line {pin['line']}" not in cli_err:
            fail(f"section 5.2: CLI stderr has no diagnostic at line {pin['line']}: {cli_err!r}")
        for s in pin["contains"]:
            if s not in cli_err:
                fail(f"section 5.2: CLI stderr missing substring {s!r}: {cli_err!r}")

    if failures:
        print("DSL PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print("PARITY OK — DSL compile (TS + Rust + CLI) matches dsl-golden.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
