#!/usr/bin/env python3
"""storyforge / character-builder — RENDER / EXPORT parity comparator (CI gate).
UNVERIFIED — CI pending

Implements the SPEC-RENDER.md gates. Three independent sections; a
section runs when its arguments are given, and at least one section
must be requested. The CI coordinator wires the producers.

  (a) SVG byte parity (--fixtures F --ts-dir D1 --rust-dir D2
      [--golden-dir G]):
      F is tests/fixtures/render-golden.json. Its frame list is the
      first list found under one of the keys "frames", "pinnedFrames",
      "svgs", "renders"; each entry names a golden file ("file",
      "filename" or "path"), its time ("t"), and optionally the
      golden's "sha256" and byte length ("bytes", "byteLength",
      "length" or "size"). Golden files live in G (default:
      <dir of F>/render). For every pinned frame:
        - the golden file's sha256 / byte length, when the fixture
          records them, must match the golden file on disk;
        - the TS renderer's file and the Rust renderer's file (same
          basename, in D1 / D2) must equal the golden file
          BYTE-FOR-BYTE. On mismatch the first differing byte offset
          is printed with its line number and a context window from
          both files.
      TS == golden and Rust == golden together prove TS == Rust.

  (b) export_html embedded story (--html H --canonical C):
      H is the output of scripts/export_html.mjs; C is the canonical
      compile JSON (the exact bytes the compiler emits for the same
      script, e.g. scripts/compile_story.mjs stdout saved to a file).
      The embedded story JSON is extracted from H, in this order:
        1. a <script type="application/json" ...> block whose tag
           carries id="storyforge-story" (or any id containing
           "story", or a data-story attribute) — this is the form
           the export template SHOULD use;
        2. an assignment `window.__STORY__ = {...};` or
           `const|let|var STORY = {...};` (balanced-brace scan).
      The extracted text (surrounding whitespace stripped) must
      equal C's bytes (one trailing newline on C stripped) exactly.

  (c) export_frames manifest (--frames-dir D | --manifest M
      [--fps N]):
      M (default D/manifest.json) is the manifest written by
      scripts/export_frames.mjs: {story, duration, fps,
      frames: [{file, t}]}. fps comes from the manifest, else --fps.
      The pinned count law (SPEC-RENDER / PARITY-RENDER section
      5): grid frames are t = i/fps WHILE t < duration — duration
      itself is never a grid time — PLUS one final frame at
      exactly t = duration, always added. Homecoming (7s @ fps 8)
      is 56 grid frames + 1 final = 57 frames.
      Checks: the manifest's frame count and each frame's t (in
      order, 1e-9 tolerance) match that law; every listed file
      exists under the manifest's directory, is non-empty, and is
      named frame-<NNNN>.svg with NNNN sequential from 0000.

Exit code 0 and a "PARITY OK" line when every requested section
passes; 1 with a failure list otherwise.
"""

import argparse
import hashlib
import json
import math
import os
import re
import sys

EPS = 1e-9
CONTEXT = 40  # bytes of context shown either side of a first difference


# ---------------------------------------------------------------- (a)

def first_diff(a, b):
    """Index of the first differing byte, or -1 when equal up to the
    shorter length (callers check lengths separately)."""
    n = min(len(a), len(b))
    for i in range(n):
        if a[i] != b[i]:
            return i
    return -1 if len(a) == len(b) else n


def diff_report(label, got_name, got, want_name, want):
    off = first_diff(got, want)
    lines = [
        f"{label}: {got_name} != {want_name} "
        f"(lengths {len(got)} vs {len(want)} bytes)"
    ]
    if off >= 0:
        line_no = want[:off].count(b"\n") + 1
        lo = max(0, off - CONTEXT)
        hi = off + CONTEXT
        lines.append(
            f"  first difference at byte offset {off} (line {line_no} of {want_name})"
        )
        lines.append(f"  {want_name} context: {want[lo:hi]!r}")
        lines.append(f"  {got_name} context:  {got[lo:hi]!r}")
        if off < len(want) and off < len(got):
            lines.append(
                f"  bytes: {want_name} has 0x{want[off]:02x}, {got_name} has 0x{got[off]:02x}"
            )
    return "\n".join(lines)


def fixture_frames(fixture):
    for key in ("frames", "pinnedFrames", "svgs", "renders"):
        value = fixture.get(key)
        if isinstance(value, list) and value:
            return value
    return None


def frame_file(entry):
    for key in ("file", "filename", "path"):
        if entry.get(key):
            return entry[key]
    return None


def frame_hash(entry):
    for key in ("sha256", "hash"):
        if entry.get(key):
            return entry[key]
    return None


def frame_length(entry):
    for key in ("bytes", "byteLength", "length", "size"):
        if isinstance(entry.get(key), int):
            return entry[key]
    return None


def check_svg_parity(args, failures):
    with open(args.fixtures) as f:
        fixture = json.load(f)
    frames = fixture_frames(fixture)
    if frames is None:
        failures.append(
            "render fixture has no frame list under 'frames', 'pinnedFrames', "
            "'svgs' or 'renders' — cannot pin the SVG times"
        )
        return
    golden_dir = args.golden_dir or os.path.join(os.path.dirname(os.path.abspath(args.fixtures)), "render")
    checked = 0
    for entry in frames:
        name = frame_file(entry)
        if not name:
            failures.append(f"render fixture frame entry has no file name: {entry!r}")
            continue
        base = os.path.basename(name)
        golden_path = os.path.join(golden_dir, base)
        if not os.path.exists(golden_path):
            failures.append(f"golden SVG missing: {golden_path}")
            continue
        with open(golden_path, "rb") as f:
            golden = f.read()
        pinned_hash = frame_hash(entry)
        if pinned_hash and hashlib.sha256(golden).hexdigest() != pinned_hash:
            failures.append(
                f"golden {base}: sha256 on disk does not match the fixture record "
                f"(fixture integrity failure, not a renderer failure)"
            )
        pinned_len = frame_length(entry)
        if pinned_len is not None and len(golden) != pinned_len:
            failures.append(
                f"golden {base}: byte length {len(golden)} != fixture record {pinned_len} "
                f"(fixture integrity failure, not a renderer failure)"
            )
        for label, directory in (("TS", args.ts_dir), ("Rust", args.rust_dir)):
            path = os.path.join(directory, base)
            if not os.path.exists(path):
                failures.append(f"{label}: rendered SVG missing: {path}")
                continue
            with open(path, "rb") as f:
                got = f.read()
            if got != golden:
                failures.append(diff_report(f"{label} t={entry.get('t')}", base, got, f"golden {base}", golden))
        checked += 1
    if checked:
        print(f"render: SVG byte parity checked for {checked} pinned frame(s)")


# ---------------------------------------------------------------- (b)

SCRIPT_BLOCK_RE = re.compile(
    r"<script\b(?P<attrs>[^>]*\btype\s*=\s*\"application/json\"[^>]*)>(?P<body>.*?)</script\s*>",
    re.IGNORECASE | re.DOTALL,
)
ASSIGN_RE = re.compile(r"(?:window\.__STORY__|(?:const|let|var)\s+STORY)\s*=\s*")


def extract_embedded_json(html_text):
    """Return the embedded story JSON text, or None."""
    for m in SCRIPT_BLOCK_RE.finditer(html_text):
        attrs = m.group("attrs").lower()
        if "story" in attrs or "data-story" in attrs:
            return m.group("body").strip()
    m = ASSIGN_RE.search(html_text)
    if m:
        start = html_text.find("{", m.end() - 1)
        if start == -1:
            return None
        depth = 0
        in_str = False
        escaped = False
        for i in range(start, len(html_text)):
            ch = html_text[i]
            if in_str:
                if escaped:
                    escaped = False
                elif ch == "\\":
                    escaped = True
                elif ch == '"':
                    in_str = False
            elif ch == '"':
                in_str = True
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    return html_text[start : i + 1]
    return None


def check_export_html(args, failures):
    with open(args.html, encoding="utf-8") as f:
        html_text = f.read()
    with open(args.canonical, "rb") as f:
        canonical = f.read()
    if canonical.endswith(b"\n"):
        canonical = canonical[:-1]
    embedded = extract_embedded_json(html_text)
    if embedded is None:
        failures.append(
            "export_html: no embedded story JSON found (looked for a "
            '<script type="application/json"> block marked as the story, and '
            "for a window.__STORY__ / STORY assignment)"
        )
        return
    embedded_bytes = embedded.encode("utf-8")
    if embedded_bytes != canonical:
        failures.append(
            diff_report("export_html embedded story", "embedded JSON", embedded_bytes, "canonical compile", canonical)
        )
    else:
        print("render: export_html embedded story JSON is byte-identical to the canonical compile")


# ---------------------------------------------------------------- (c)

FRAME_NAME_RE = re.compile(r"^frame-(\d{4})\.svg$")


def expected_frame_times(duration, fps):
    # SPEC-RENDER / PARITY-RENDER section 5 frame-count law: grid
    # frames are t = i/fps WHILE t < duration (so duration itself is
    # never a grid time), plus ONE final frame at exactly
    # t = duration — always added. Homecoming (7s @ fps 8): 56 grid
    # frames (t = 0 .. 6.875) + the final frame = 57.
    times = []
    i = 0
    while i / fps < duration - EPS:
        times.append(i / fps)
        i += 1
    if not times or abs(times[-1] - duration) > EPS:
        times.append(duration)
    return times


def check_frames_manifest(args, failures):
    manifest_path = args.manifest or os.path.join(args.frames_dir, "manifest.json")
    base_dir = os.path.dirname(os.path.abspath(manifest_path))
    with open(manifest_path) as f:
        manifest = json.load(f)
    duration = manifest.get("duration")
    fps = manifest.get("fps", args.fps)
    if not isinstance(duration, (int, float)) or not isinstance(fps, (int, float)):
        failures.append(f"frames manifest lacks numeric duration/fps: {manifest_path}")
        return
    frames = manifest.get("frames")
    if not isinstance(frames, list):
        failures.append("frames manifest has no 'frames' list")
        return
    expected = expected_frame_times(float(duration), float(fps))
    if len(frames) != len(expected):
        failures.append(
            f"frames manifest: frame count {len(frames)} != expected {len(expected)} "
            f"(grid frames with t < duration, plus the final frame at t=duration) "
            f"for duration={duration}, fps={fps}"
        )
    for i, frame in enumerate(frames):
        name = frame.get("file")
        t = frame.get("t")
        if name is None or t is None:
            failures.append(f"frames manifest: frame {i} lacks 'file' or 't': {frame!r}")
            continue
        m = FRAME_NAME_RE.match(os.path.basename(name))
        if not m or int(m.group(1)) != i:
            failures.append(f"frames manifest: frame {i} file '{name}' is not the sequential frame-{i:04d}.svg")
        if i < len(expected) and abs(float(t) - expected[i]) > EPS:
            failures.append(f"frames manifest: frame {i} t={t} != expected grid time {expected[i]}")
        path = os.path.join(base_dir, name)
        if not os.path.exists(path):
            failures.append(f"frames manifest: listed file missing: {path}")
        elif os.path.getsize(path) == 0:
            failures.append(f"frames manifest: listed file is empty: {path}")
    if not failures:
        print(f"render: frames manifest OK — {len(frames)} frame(s), duration={duration}, fps={fps}")


# ---------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser(description="StoryForge RENDER / EXPORT parity comparator (SPEC-RENDER).")
    ap.add_argument("--fixtures", help="render-golden.json (section a)")
    ap.add_argument("--ts-dir", help="directory of TS-rendered SVGs, named as the golden files (section a)")
    ap.add_argument("--rust-dir", help="directory of Rust-rendered SVGs, named as the golden files (section a)")
    ap.add_argument("--golden-dir", help="directory of pinned golden SVGs (default: <fixtures dir>/render)")
    ap.add_argument("--html", help="export_html.mjs output file (section b)")
    ap.add_argument("--canonical", help="canonical compile JSON for the same script (section b)")
    ap.add_argument("--frames-dir", help="export_frames.mjs output directory containing manifest.json (section c)")
    ap.add_argument("--manifest", help="explicit manifest.json path (section c)")
    ap.add_argument("--fps", type=float, help="fps fallback when the manifest does not carry one (section c)")
    args = ap.parse_args()

    failures = []
    ran = False
    if args.fixtures or args.ts_dir or args.rust_dir:
        if not (args.fixtures and args.ts_dir and args.rust_dir):
            failures.append("section (a) needs --fixtures, --ts-dir and --rust-dir together")
        else:
            check_svg_parity(args, failures)
        ran = True
    if args.html or args.canonical:
        if not (args.html and args.canonical):
            failures.append("section (b) needs --html and --canonical together")
        else:
            check_export_html(args, failures)
        ran = True
    if args.frames_dir or args.manifest:
        check_frames_manifest(args, failures)
        ran = True
    if not ran:
        ap.error("no section requested: pass (a) --fixtures/--ts-dir/--rust-dir, (b) --html/--canonical, or (c) --frames-dir/--manifest")

    if failures:
        print("RENDER PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print("PARITY OK — RENDER svg byte parity + export_html embedded story + frames manifest (SPEC-RENDER)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
