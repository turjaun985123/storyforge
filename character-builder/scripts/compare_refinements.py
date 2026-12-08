#!/usr/bin/env python3
"""Refinements parity comparator (Batch 31).

Implements the gates of tests/PARITY-REFINEMENTS.md:

  --gen <dir>  write the canonical scripts (the-garden-shift from
               the fixture's script text + the three error scripts)
               and the sampling times file into <dir>.

  compare mode compares, against tests/fixtures/refinements-golden.json:
    1. the landed example examples/v14/the-garden-shift.story is
       byte-identical to the fixture's script text;
    2. the-garden-shift compiled by TS dump_dsl, Rust dump_dsl
       and the CLI equals the fixture's hand-derived
       expectedStory, canonically (numbers pinned to 6 decimals,
       sorted keys) — the fixture is canonical, never regenerated
       from a backend;
    3. the three error scripts fail to compile in TS and Rust
       (verdict parity only: story null + at least one error
       diagnostic — message wording is TS-pinned in the fixture's
       errorCases but the Rust wording is not gated here);
    4. weather element probes, exact both backends: rain light
       at t=2 == the fixture's 45 streaks, rain heavy at t=10 ==
       the 140 streaks (SPEC-REFINEMENTS section 1);
    5. sampling rows (section 3): scene, weather {kind,
       intensity}, fadeAlpha (<=1e-6), dialogue, and per member
       present / x / pose / facing / hold / holdFlip — both
       backends;
    6. samplingHold rows (section 4): per member the hold and
       holdFlip FIELD-PRESENCE flags and the sampled hold value,
       both backends;
    7. fade samples (section 5): fadeAlpha at the pinned times,
       both backends (read from the same samples);
    8. the flipped held entry (section 4): gran's t=2 entry from
       BOTH backends equals the fixture's flippedHeldEntry
       canonically — anchor, spout and rose pinned;
    9. story_check coverage: the landed assert file carries
       exactly the fixture's 26 checks, and every fixture-pinned
       weather / facing / hold expectation appears in it
       (story_check itself runs as a separate CI step).

Numbers are pinned to 6 decimals before comparison (the
canonical-JSON law of the DSL batch). The Batch-25 regression
(the-storm byte-identical) is gated by the WEATHER job, not
here. Exit code 0 = every gate passed; 1 = at least one failed.
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FIXTURE = ROOT / "tests" / "fixtures" / "refinements-golden.json"
LANDED = ROOT / "examples" / "v14" / "the-garden-shift.story"
ASSERT_FILE = ROOT / "examples" / "v14" / "the-garden-shift.assert.json"

FADE_TOL = 1e-6


def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def pin(value):
    """Pin numbers to 6 decimals (round half up on magnitude via
    Python's round on the scaled value, matching the fixtures'
    canonical-JSON law closely enough at these magnitudes; the
    comparators' established tolerance is on the pinned form)."""
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        r = round(float(value) * 1e6) / 1e6
        return 0.0 if r == 0 else r
    if isinstance(value, list):
        return [pin(v) for v in value]
    if isinstance(value, dict):
        return {k: pin(v) for k, v in value.items()}
    return value


def canon(value):
    return json.dumps(pin(value), sort_keys=True, separators=(",", ":"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR")
    ap.add_argument("--gen-dir")
    ap.add_argument("--ts")
    ap.add_argument("--rust")
    ap.add_argument("--cli-dir")
    ap.add_argument("--ts-samples")
    ap.add_argument("--rust-samples")
    ap.add_argument("--root", default=str(ROOT))
    args = ap.parse_args()

    fixture = load(FIXTURE)

    if args.gen:
        gen_dir = Path(args.gen)
        gen_dir.mkdir(parents=True, exist_ok=True)
        (gen_dir / "the-garden-shift.story").write_text(
            fixture["script"]["text"], encoding="utf-8"
        )
        for case in fixture["errorCases"]:
            (gen_dir / f"err-{case['name']}.story").write_text(
                case["script"], encoding="utf-8"
            )
        times = set()
        for row in fixture["sampling"]:
            times.add(row["t"])
        for row in fixture["samplingHold"]:
            times.add(row["t"])
        for row in fixture["fadeSamples"]:
            times.add(row["t"])
        (gen_dir / "times.txt").write_text(
            ",".join(fmt_t(t) for t in sorted(times)), encoding="utf-8"
        )
        print(
            f"generated the-garden-shift + {len(fixture['errorCases'])} error "
            f"scripts + times.txt ({len(times)} times) in {gen_dir}"
        )
        return 0

    failures = []

    def check(label, ok, detail=""):
        print(f"{'PASS' if ok else 'FAIL'}  {label}" + (f" — {detail}" if detail and not ok else ""))
        if not ok:
            failures.append(label)

    # Gate 1: landed example == fixture script text, byte for byte.
    landed = LANDED.read_text(encoding="utf-8")
    check(
        "landed the-garden-shift.story is byte-identical to the fixture script",
        landed == fixture["script"]["text"],
    )

    # Gate 2: compile gate — TS / Rust / CLI vs the hand-derived
    # expectedStory (canonically). The fixture is canonical. The
    # dump_dsl outputs are stem-keyed maps ({ "<stem>": { story,
    # diagnostics } }), the CLI output is a single compile.
    expected = fixture["expectedStory"]
    ts_map = load(args.ts)
    rust_map = load(args.rust)
    ts_entry = ts_map.get("the-garden-shift") or {}
    rust_entry = rust_map.get("the-garden-shift") or {}
    # The CLI writes the bare StorySpec (no wrapper object).
    cli_story = load(Path(args.cli_dir) / "the-garden-shift.json")
    check("TS compile == expectedStory", canon(ts_entry.get("story")) == canon(expected))
    check("Rust compile == expectedStory", canon(rust_entry.get("story")) == canon(expected))
    check("CLI compile == expectedStory", canon(cli_story) == canon(expected))
    # No ERROR diagnostics (warnings are legitimate validator
    # output — the garden-shift cast draws cast.mayOverflowStage
    # warnings in TS; the established errors_of law reads a
    # missing severity as 'error', which is also how the Rust
    # dump_dsl diagnostics arrive: {line, message} only).
    check(
        "TS compile has no error diagnostics",
        not any(
            d.get("severity", "error") == "error"
            for d in (ts_entry.get("diagnostics") or [])
        ),
    )
    check(
        "Rust compile has no error diagnostics",
        not any(
            d.get("severity", "error") == "error"
            for d in (rust_entry.get("diagnostics") or [])
        ),
    )

    # Gate 3: error cases — verdict parity only, read from the
    # same dump_dsl maps under their err-<name> stems.
    for case in fixture["errorCases"]:
        for backend, cmap in (("TS", ts_map), ("Rust", rust_map)):
            entry = cmap.get(f"err-{case['name']}") or {}
            diags = entry.get("diagnostics") or []
            has_error = any(d.get("severity", "error") == "error" for d in diags)
            check(
                f"error case {case['name']} fails in {backend} (verdict only)",
                entry.get("story") is None and has_error,
            )

    ts_samples = load(args.ts_samples)
    rust_samples = load(args.rust_samples)
    backends = (("TS", ts_samples), ("Rust", rust_samples))

    # Gate 4: weather element probes, exact.
    for backend, dump in backends:
        for probe, key in (
            ("rainLightElements", "rainLight"),
            ("rainHeavyElements", "rainHeavy"),
        ):
            want = fixture[probe]
            got = dump["elements"][key]
            check(
                f"{backend} {probe}: count == {want['count']}",
                len(got) == want["count"],
                f"got {len(got)}",
            )
            check(
                f"{backend} {probe}: elements exact",
                canon(got) == canon(want["elements"]),
            )

    def sample_at(dump, t):
        for s in dump["samples"]:
            if abs(s["t"] - t) < 1e-9:
                return s
        return None

    # Gate 5: sampling rows.
    for backend, dump in backends:
        for row in fixture["sampling"]:
            t = row["t"]
            s = sample_at(dump, t)
            if s is None:
                check(f"{backend} sampling t={t}: sample present", False)
                continue
            check(
                f"{backend} sampling t={t}: scene == {row['scene']}",
                s["scene"] == row["scene"],
                f"got {s['scene']}",
            )
            want_weather = row.get("weather")
            if want_weather is not None:
                check(
                    f"{backend} sampling t={t}: weather == {canon(want_weather)}",
                    canon(s["weather"]) == canon(want_weather),
                    f"got {canon(s['weather'])}",
                )
            check(
                f"{backend} sampling t={t}: fadeAlpha == {row['fadeAlpha']}",
                abs(s["fadeAlpha"] - row["fadeAlpha"]) <= FADE_TOL,
                f"got {s['fadeAlpha']}",
            )
            if "dialogueActive" in row:
                check(
                    f"{backend} sampling t={t}: dialogueActive",
                    canon(s["dialogue"]) == canon(row["dialogueActive"]),
                    f"got {canon(s['dialogue'])}",
                )
            for mid, want in row["members"].items():
                got = s["members"].get(mid)
                if got is None:
                    check(f"{backend} sampling t={t} {mid}: member present in dump", False)
                    continue
                check(
                    f"{backend} sampling t={t} {mid}: present == {want['present']}",
                    got["present"] == want["present"],
                    f"got {got['present']}",
                )
                if not want["present"]:
                    continue
                if "x" in want:
                    check(
                        f"{backend} sampling t={t} {mid}: x == {want['x']}",
                        abs(got["x"] - want["x"]) <= FADE_TOL,
                        f"got {got['x']}",
                    )
                if "pose" in want:
                    check(
                        f"{backend} sampling t={t} {mid}: pose",
                        canon(got["pose"]) == canon(want["pose"]),
                        f"got {canon(got['pose'])} want {canon(want['pose'])}",
                    )
                if "facing" in want:
                    check(
                        f"{backend} sampling t={t} {mid}: facing == {want['facing']}",
                        got.get("facing") == want["facing"],
                        f"got {got.get('facing')}",
                    )
                if "hold" in want:
                    check(
                        f"{backend} sampling t={t} {mid}: hold present, == {want['hold']}",
                        got["holdPresent"] and got.get("hold") == want["hold"],
                        f"got present={got['holdPresent']} hold={got.get('hold')}",
                    )
                if "holdFlip" in want:
                    check(
                        f"{backend} sampling t={t} {mid}: holdFlip present, == {want['holdFlip']}",
                        got["holdFlipPresent"] and got.get("holdFlip") == want["holdFlip"],
                        f"got present={got['holdFlipPresent']} flip={got.get('holdFlip')}",
                    )

    # Gate 6: samplingHold rows — field presence + sampled value.
    for backend, dump in backends:
        for row in fixture["samplingHold"]:
            t = row["t"]
            s = sample_at(dump, t)
            if s is None:
                check(f"{backend} samplingHold t={t}: sample present", False)
                continue
            # A samplingHold row may pin only the scene (the
            # fixture's t=8 cut-instant row carries no members).
            for mid, want in row.get("members", {}).items():
                got = s["members"].get(mid)
                if got is None:
                    check(f"{backend} samplingHold t={t} {mid}: member present in dump", False)
                    continue
                check(
                    f"{backend} samplingHold t={t} {mid}: hold field present == {want['holdFieldPresent']}",
                    got["holdPresent"] == want["holdFieldPresent"],
                    f"got {got['holdPresent']}",
                )
                check(
                    f"{backend} samplingHold t={t} {mid}: holdFlip field present == {want['holdFlipFieldPresent']}",
                    got["holdFlipPresent"] == want["holdFlipFieldPresent"],
                    f"got {got['holdFlipPresent']}",
                )
                if want["holdFieldPresent"]:
                    check(
                        f"{backend} samplingHold t={t} {mid}: hold == {want['hold']}",
                        got.get("hold") == want["hold"],
                        f"got {got.get('hold')}",
                    )
                if "holdFlip" in want:
                    check(
                        f"{backend} samplingHold t={t} {mid}: holdFlip == {want['holdFlip']}",
                        got.get("holdFlip") == want["holdFlip"],
                        f"got {got.get('holdFlip')}",
                    )

    # Gate 7: fade samples (read from the same sample dumps).
    for backend, dump in backends:
        for row in fixture["fadeSamples"]:
            s = sample_at(dump, row["t"])
            check(
                f"{backend} fade t={row['t']}: alpha == {row['alpha']}",
                s is not None and abs(s["fadeAlpha"] - row["alpha"]) <= FADE_TOL,
                f"got {None if s is None else s['fadeAlpha']}",
            )

    # Gate 8: the flipped held entry, both backends.
    want_entry = {
        "name": fixture["flippedHeldEntry"]["entryId"],
        "kind": fixture["flippedHeldEntry"]["kind"],
        "primitives": fixture["flippedHeldEntry"]["primitives"],
    }
    for backend, dump in backends:
        check(
            f"{backend} flippedHeldEntry == fixture (anchor, spout, rose)",
            canon(dump["heldEntry"]) == canon(want_entry),
        )

    # Gate 9: story_check coverage — the landed assert file.
    sc = fixture["storyCheck"]
    assert_data = load(ASSERT_FILE)
    checks = assert_data["checks"]
    check(
        f"assert file carries exactly {sc['checks']} checks",
        len(checks) == sc["checks"],
        f"got {len(checks)}",
    )
    for want in sc["weatherChecks"]:
        found = any(
            c.get("field") == "weather"
            and c.get("value") == want["value"]
            and c.get("intensity") == want["intensity"]
            and abs(c.get("t", -1) - want["t"]) < 1e-9
            for c in checks
        )
        check(
            f"assert covers weather {want['value']}/{want['intensity']} at t={want['t']}",
            found,
        )
    for want in sc["facingChecks"]:
        found = any(
            c.get("field") == "facing"
            and c.get("member") == want["member"]
            and c.get("kind") == want["kind"]
            and abs(c.get("t", -1) - want["t"]) < 1e-9
            for c in checks
        )
        check(
            f"assert covers facing {want['member']} {want['kind']} at t={want['t']}",
            found,
        )
    for want in sc["holdChecks"]:
        found = any(
            c.get("field") == "hold"
            and c.get("member") == want["member"]
            and c.get("kind") == want["kind"]
            and abs(c.get("t", -1) - want["t"]) < 1e-9
            and ("flip" not in want or c.get("flip") == want["flip"])
            for c in checks
        )
        check(
            f"assert covers hold {want['member']} {want['kind']} at t={want['t']}",
            found,
        )

    if failures:
        print(f"\nREFINEMENTS PARITY: FAIL ({len(failures)} gate(s) failed)")
        return 1
    print("\nREFINEMENTS PARITY: OK — compile gate (TS/Rust/CLI vs hand-derived fixture), "
          "error verdicts, weather probes exact (45 light / 140 heavy), sampling + "
          "samplingHold + fade rows, flipped held entry, story_check coverage — both backends")
    return 0


def fmt_t(t):
    if float(t) == int(t):
        return str(int(t))
    return repr(float(t))


if __name__ == "__main__":
    sys.exit(main())
