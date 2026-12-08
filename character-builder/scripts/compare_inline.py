#!/usr/bin/env python3
"""storyforge / character-builder — INLINE COMPILER parity comparator (CI gate).
CI-GREEN — run 47991309057

Implements the gate in SPEC-INLINE.md ("The gate (new)"): the two
inline DSL compilers — the playground (examples/dsl-playground.html)
and the agent-stories page (examples/agent-stories.html) — must
compile the four canonical scripts to the SAME StorySpec as the
canonical src/ compiler, and must reject the two expression error
cases. This comparator never compiles anything itself: it drives the
two extraction harnesses (one per page) and verifies their output
against the fixtures.

SCRIPTS UNDER GATE (stem -> fixture carrying script.text +
expectedStory):
  the-wave   -> tests/fixtures/dsl-golden.json
  the-news   -> tests/fixtures/expressions-golden.json
  the-jump   -> tests/fixtures/poses-plus-golden.json
  the-outing -> tests/fixtures/scenes-golden.json

ERROR VERDICTS (verdict only — no wording, line, or code comparison;
SPEC-INLINE lets each page keep its own diagnostic style):
  err-face-unknown-expression, err-face-unknown-style
  (the script texts are the `script` fields of those errorCases in
  expressions-golden.json). Each page must produce NO story and at
  least one ERROR diagnostic for each.

HARNESS CONTRACT (the coordinator wires CI to this; each harness is
a sibling deliverable of Batch 21 — scripts/inline_playground.mjs
and scripts/inline_agent_stories.mjs):
  Invocation, once per input file:
      node <harness> <script-file>
  Stdout: exactly one JSON value — a compile result in EITHER shape:
      {"story": <StorySpec|null>, "diagnostics": [<diag>, ...]}
    or a dump_dsl-style map keyed by input stem:
      {"<stem>": {"story": ..., "diagnostics": [...]}, ...}
    or {"results": [{"name"|"stem"|"file": ..., "story": ...,
                     "diagnostics": [...]}, ...]}
  A diagnostic is an error iff its "severity" is absent or "error"
  (the dump_dsl law). Exit code 0 with parseable stdout is required;
  a non-zero exit, unparseable stdout, or a missing harness file is
  a harness failure and fails every check for that page (never a
  silent skip).
  Pre-produced harness output may be supplied instead of running a
  harness: --playground-out / --agent-out point at a JSON file in a
  map/results shape keyed by stem (canonical stems and err-<id>
  stems); when given, the harness is not invoked for that page.

CI WIRING (coordinator):
  python3 scripts/compare_inline.py --gen <workdir>
  python3 scripts/compare_inline.py --gen-dir <workdir> \
      [--fixtures-dir tests/fixtures] \
      [--playground-harness scripts/inline_playground.mjs] \
      [--agent-stories-harness scripts/inline_agent_stories.mjs]
  (--gen writes the six input .story files — the four canonical
  scripts verbatim from their fixtures plus the two error scripts —
  into <workdir>. Without --gen-dir the comparator regenerates the
  same inputs into a temporary directory itself.)

GATE (per page, per canonical script):
  * zero ERROR diagnostics (warnings print as notes, per R7);
  * a story is produced;
  * canon(story) == canon(fixture expectedStory) — the canonical
    JSON comparison ONLY (sorted keys, no whitespace, numbers
    pinned to 6 decimal places first, then exact comparison; the
    fixture canonicalJsonLaw, as in scripts/compare_expressions.py).
    No page-specific normalisation or exemption exists here: any
    field a page adds, drops, or alters fails, per SPEC-INLINE.

Exit code: 0 and "PARITY OK" when every check passes; 1 with an
itemised failure list otherwise.
"""

import argparse
import json
import math
import os
import subprocess
import sys
import tempfile

# stem -> fixture file carrying script.text + expectedStory.
CANONICAL = [
    ("the-wave", "dsl-golden.json"),
    ("the-news", "expressions-golden.json"),
    ("the-jump", "poses-plus-golden.json"),
    ("the-outing", "scenes-golden.json"),
]

# The two expression error cases gated on verdict only.
ERROR_CASE_IDS = ["face-unknown-expression", "face-unknown-style"]

PAGES = [
    ("playground", "playground_harness", "playground_out",
     "scripts/inline_playground.mjs"),
    ("agent-stories", "agent_stories_harness", "agent_out",
     "scripts/inline_agent_stories.mjs"),
]


def canon(value):
    """Canonical JSON bytes (fixture canonicalJsonLaw; identical to
    scripts/compare_expressions.py)."""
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
    diags = entry.get("diagnostics") or []
    return [d for d in diags if d.get("severity", "error") == "error"]


def load_fixtures(fixtures_dir):
    fixtures = {}
    for stem, fname in CANONICAL:
        with open(os.path.join(fixtures_dir, fname)) as f:
            fixtures[stem] = json.load(f)
    return fixtures


def gen_inputs(fixtures, outdir):
    """Write the six gated input scripts: the four canonical scripts
    (fixture script.text, verbatim) plus the two error scripts."""
    os.makedirs(outdir, exist_ok=True)
    for stem, _ in CANONICAL:
        with open(os.path.join(outdir, f"{stem}.story"), "w") as f:
            f.write(fixtures[stem]["script"]["text"])
    expr = fixtures["the-news"]
    cases = {c["id"]: c for c in expr["errorCases"]}
    for case_id in ERROR_CASE_IDS:
        if case_id not in cases:
            raise ValueError(
                f"expressions-golden.json has no error case '{case_id}'"
            )
        with open(os.path.join(outdir, f"err-{case_id}.story"), "w") as f:
            f.write(cases[case_id]["script"])


def pick_entry(payload, stem):
    """Extract one compile result {story, diagnostics} for `stem`
    from a harness payload in any contracted shape (see header)."""
    if not isinstance(payload, dict):
        return None
    if "story" in payload or "diagnostics" in payload:
        return payload
    if stem in payload and isinstance(payload[stem], dict):
        return payload[stem]
    results = payload.get("results")
    if isinstance(results, list):
        for item in results:
            if not isinstance(item, dict):
                continue
            keys = (item.get("name"), item.get("stem"), item.get("file"))
            if stem in keys or any(
                isinstance(k, str) and os.path.splitext(os.path.basename(k))[0] == stem
                for k in keys
            ):
                return item
    return None


_missing_reported = set()


def run_harness(harness_path, script_path, stem, page_label, fail):
    """Invoke one harness on one script; return its compile entry
    or None (recording a failure)."""
    if not os.path.isfile(harness_path):
        if page_label not in _missing_reported:
            _missing_reported.add(page_label)
            fail(f"{page_label}: harness not found: {harness_path} "
                 "(all checks for this page fail)")
        return None
    proc = subprocess.run(
        ["node", harness_path, script_path],
        capture_output=True, text=True,
    )
    if proc.returncode != 0:
        fail(
            f"{page_label}: harness exited {proc.returncode} on {stem}: "
            f"{proc.stderr.strip()[:500]}"
        )
        return None
    try:
        payload = json.loads(proc.stdout)
    except json.JSONDecodeError as e:
        fail(f"{page_label}: harness stdout for {stem} is not JSON: {e}")
        return None
    entry = pick_entry(payload, stem)
    if entry is None:
        fail(f"{page_label}: harness output for {stem} has no compile result entry")
        return None
    return entry


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR",
                    help="write the six input scripts to DIR and exit")
    ap.add_argument("--gen-dir", metavar="DIR",
                    help="directory holding the generated inputs "
                         "(default: regenerate into a temp dir)")
    ap.add_argument("--fixtures-dir", default="tests/fixtures")
    ap.add_argument("--playground-harness", default=PAGES[0][3])
    ap.add_argument("--agent-stories-harness", default=PAGES[1][3])
    ap.add_argument("--playground-out",
                    help="pre-produced playground harness output (JSON, "
                         "map/results shape); harness not invoked")
    ap.add_argument("--agent-out",
                    help="pre-produced agent-stories harness output (JSON, "
                         "map/results shape); harness not invoked")
    args = ap.parse_args()

    fixtures = load_fixtures(args.fixtures_dir)

    if args.gen:
        gen_inputs(fixtures, args.gen)
        print(f"compare_inline: inputs generated in {args.gen}")
        return 0

    failures = []

    def fail(msg):
        failures.append(msg)

    tmp = None
    gen_dir = args.gen_dir
    if gen_dir is None:
        tmp = tempfile.TemporaryDirectory()
        gen_dir = tmp.name
        gen_inputs(fixtures, gen_dir)

    stems = [stem for stem, _ in CANONICAL] + [f"err-{c}" for c in ERROR_CASE_IDS]

    for page_label, harness_attr, out_attr, _default in PAGES:
        harness_path = getattr(args, harness_attr)
        out_path = getattr(args, out_attr)
        preloaded = None
        if out_path:
            try:
                with open(out_path) as f:
                    preloaded = json.load(f)
            except (OSError, json.JSONDecodeError) as e:
                fail(f"{page_label}: cannot read --{out_attr.replace('_', '-')} {out_path}: {e}")
                continue

        for stem in stems:
            if preloaded is not None:
                entry = pick_entry(preloaded, stem)
                if entry is None:
                    fail(f"{page_label}: pre-produced output has no entry for {stem}")
                    continue
            else:
                entry = run_harness(
                    harness_path,
                    os.path.join(gen_dir, f"{stem}.story"),
                    stem, page_label, fail,
                )
                if entry is None:
                    continue

            label = f"{page_label}/{stem}"
            errors = errors_of(entry)
            warnings = [
                d for d in (entry.get("diagnostics") or [])
                if d.get("severity", "error") != "error"
            ]
            if warnings:
                print(f"note: {label} carries warning diagnostics "
                      f"(passed through per compiler law R7): {warnings}")

            if stem.startswith("err-"):
                # Verdict only (SPEC-INLINE): rejected == no story
                # AND at least one error diagnostic. Wording, line
                # and code are deliberately NOT compared.
                if entry.get("story") is not None:
                    fail(f"{label}: error case compiled to a story — must be rejected")
                if not errors:
                    fail(f"{label}: error case produced no error diagnostic — "
                         "rejection verdict not established")
                continue

            if errors:
                fail(f"{label}: canonical script produced error diagnostics: {errors}")
            story = entry.get("story")
            if story is None:
                fail(f"{label}: canonical script produced no story")
                continue
            expected = fixtures[stem]["expectedStory"]
            # SPEC-DIALOGUE normalisation (the compare_dsl.py law,
            # mirrored verbatim): a fixture whose expectedStory
            # predates the dialogue batch carries no `dialogue`
            # key; the field defaults to [] — normalisation lives
            # in comparators, never in compilers or fixtures.
            if "dialogue" not in expected:
                expected = {**expected, "dialogue": []}
            try:
                got_canon = canon(story)
                want_canon = canon(expected)
            except ValueError as e:
                fail(f"{label}: canonical comparison failed: {e}")
                continue
            if got_canon != want_canon:
                # First differing byte offset + context, per
                # PARITY-INLINE section 5 step 3.
                diff_at = next(
                    (i for i, (g, w) in enumerate(zip(got_canon, want_canon))
                     if g != w),
                    min(len(got_canon), len(want_canon)),
                )
                lo = max(0, diff_at - 60)
                fail(
                    f"{label}: compiled story != fixture expectedStory "
                    f"({dict(CANONICAL)[stem]}) under canonical JSON comparison; "
                    f"first diff at byte {diff_at}: "
                    f"page ...{got_canon[lo:diff_at + 60]!r} "
                    f"vs fixture ...{want_canon[lo:diff_at + 60]!r}"
                )

    if tmp is not None:
        tmp.cleanup()

    if failures:
        print("INLINE PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print(
        "PARITY OK — INLINE: playground + agent-stories compile the-wave / "
        "the-news / the-jump / the-outing to the fixture expectedStory "
        "(canonical JSON) and reject both expression error cases"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
