#!/usr/bin/env python3
"""storyforge / character-builder — preset measurements comparator (Batch 22).

Usage:
    python3 scripts/compare_measurements.py <ts.json> <rust.json>

Compares the TS and Rust preset-measurement dumps
(scripts/dump_measurements.mjs, rust/bin/dump_measurements.rs)
per tests/PARITY-EPISODE.md section 8: the same seven presets in
(Batch 23 added youngster)
the same order, heights and bboxes agreeing within the parity
tolerance (0.5 rig units; the assembly gates are exact, so any
real disagreement is far larger). On success it prints the
measured guide table (preset, height, width = bbox.maxX -
bbox.minX, each rounded to 3 decimals) — the numbers the
coordinator transcribes into examples/v02/guide-data.md and
DSL.md section 7.3, marked measured-in-CI. Exit code 0 iff every
check passes.
"""

import json
import sys

TOL = 0.5
EXPECTED = [
    "regular-adult",
    "kid",
    "elder",
    "broad-worker",
    "round-belly-dad",
    "tall-slim",
    "youngster",
]


def load(path, label, failures):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError) as e:
        failures.append(f"{label}: cannot read {path}: {e}")
        return None


def main():
    if len(sys.argv) != 3:
        print("usage: compare_measurements.py <ts.json> <rust.json>")
        return 2
    failures = []

    def fail(msg):
        failures.append(msg)

    ts = load(sys.argv[1], "ts", failures)
    rust = load(sys.argv[2], "rust", failures)
    if failures:
        for f_ in failures:
            print(f"  - {f_}")
        return 1

    for label, rows in (("ts", ts), ("rust", rust)):
        ids = [r.get("preset") for r in rows]
        if ids != EXPECTED:
            fail(f"{label}: preset list {ids} != expected {EXPECTED}")

    table = []
    if not failures:
        for t_row, r_row in zip(ts, rust):
            preset = t_row["preset"]
            for field in ("height",):
                d = abs(t_row[field] - r_row[field])
                if d > TOL:
                    fail(f"{preset}.{field}: TS {t_row[field]} vs Rust "
                         f"{r_row[field]} differ by {d} > {TOL}")
            for corner in ("minX", "minY", "maxX", "maxY"):
                d = abs(t_row["bbox"][corner] - r_row["bbox"][corner])
                if d > TOL:
                    fail(f"{preset}.bbox.{corner}: TS {t_row['bbox'][corner]} "
                         f"vs Rust {r_row['bbox'][corner]} differ by {d} > {TOL}")
            width = t_row["bbox"]["maxX"] - t_row["bbox"]["minX"]
            table.append((preset, t_row["height"], width))

    if failures:
        print(f"compare_measurements: {len(failures)} FAILURE(S)")
        for f_ in failures:
            print(f"  - {f_}")
        return 1

    print("compare_measurements: TS and Rust preset measurements agree "
          f"within {TOL} on all 7 presets")
    print("measured guide table (REST, scale 1):")
    print("| Preset | Height | Width |")
    print("|---|---|---|")
    for preset, height, width in table:
        print(f"| `{preset}` | {height:.3f} | {width:.3f} |")
    return 0


if __name__ == "__main__":
    sys.exit(main())
