#!/usr/bin/env python3
"""storyforge / character-builder — AGENT-TEST comparator (CI gate).
UNVERIFIED — CI pending

Implements the gate in SPEC-AGENT-TEST.md ("Gate (PARITY-AGENT-TEST)"):
every agent-authored story compiles with ZERO error diagnostics in
TS and Rust, the canonical JSON is byte-identical across backends,
and every assertion check the author declared passes at sampling,
with ground checks exact.

Usage:
  python3 scripts/compare_agent_stories.py --bundle <bundle.json>

The bundle is produced by scripts/dump_agent_stories.mjs (see its
header for the producer's side of the contract). This comparator
never compiles or samples anything itself — it verifies the bundle.

BUNDLE CONTRACT (version 1)
---------------------------
Top level:
  { "bundleVersion": 1,
    "stories": [ <storyEntry>, ... ] }        // exactly the 4 pinned
                                              // agent-test stories

storyEntry:
  { "name":           file stem, e.g. "morning-shift",
    "script":         the .story file text, verbatim,
    "assertStory":    the "story" field of the .assert.json file
                      (must equal "name"),
    "checks":         the assert file's checks array, verbatim —
                      each check is one of:
                        {"t", "member", "field": "x",
                         "value": <number>, "tol"?: <number, default 1>}
                        {"t", "member", "field": "pose",
                         "poseId": <library pose id>}
                        {"t", "member", "field": "ground"},
    "tsCanonical":    canonical JSON string of the TS-compiled
                      StorySpec, or null if TS compilation failed,
    "rustCanonical":  canonical JSON string of the Rust-compiled
                      StorySpec, or null if the Rust dumper output
                      was not supplied to the producer / failed,
    "tsDiagnostics":  [{"line", "message", "severity", ...}],
    "rustDiagnostics":[{"line", "message", "severity", ...}]
                      (Rust diagnostics carry no severity in the
                      dump_dsl output; absent severity means error),
    "samples":        { "<checkIndex>": <sample> } — one entry per
                      check, keyed by the check's index in "checks",
    "libraryPoses":   { "<poseId>": <CharacterPose> } — the library
                      pose for every poseId named by a pose check }

sample (the TS model layer's sampled state for that check's member
at the check's t, produced by dump_agent_stories.mjs):
  { "t", "member",
    "x":           sampled member x (story/interpolate sampleTrack),
    "pose":        sampled full CharacterPose (sampleTrack),
    "groundY":     the placed member's groundY in the sampled
                   SceneRig (sampleStory) — by the placement law
                   this is the scene ground line,
    "sceneGroundY": the sampled SceneRig's groundLineY,
    "supportAnkleY": max(ankleL.y, ankleR.y) of the placed member —
                   the geometry-read ground contact for footless
                   members (PARITY-STORY section 3.4),
    "soleY":       max y over the placed member's foot outlines
                   when feet are present (the drawn sole line),
                   else null }

CANONICAL JSON: the fixture canonicalJsonLaw from the DSL batch —
object keys sorted, separators ',' and ':' with no whitespace,
numbers first pinned to 6 decimal places (the walk expansion's
sin(pi) residues), integral values without a decimal point. The
producer computes tsCanonical/rustCanonical with a JS port of that
law; this comparator compares the two strings byte-for-byte AND
re-canonicalizes both parsed values with the Python canon() below
and compares those bytes too, so a JS/Python rounding drift in the
producer cannot fake or break equality silently — either mismatch
fails.

GATE (per story):
  * assertStory == name; at least 3 checks (SPEC-AGENT-TEST law).
  * Zero ERROR diagnostics on both backends (warnings are printed
    as notes; they do not fail, per compiler law R7).
  * tsCanonical and rustCanonical both present (a null on either
    side fails — the story must compile in both backends) and
    byte-identical under both comparisons above.
  * Every check has a sample for its index, sampled for the same
    member the check names, and passes:
      - "x":      |sample.x - value| <= tol (tol defaults to 1).
      - "pose":   sample.pose deep-equals libraryPoses[poseId]
                  under canonical comparison (exact after the 6dp
                  pinning — a pose check is only meaningful at key
                  times / holds, per SPEC-AGENT-TEST).
      - "ground": |groundY - sceneGroundY| <= 1e-6 AND the
                  geometry-read contact (soleY when feet are
                  present, else supportAnkleY) is within 1e-6 of
                  sceneGroundY. Both halves are required: the first
                  catches a misreported ground, the second catches
                  a member that floats or sinks while reporting
                  the right line.
"""

import argparse
import json
import math
import sys

# The four stories pinned by SPEC-AGENT-TEST.md.
EXPECTED_STORIES = ["morning-shift", "the-approach", "hide-and-seek", "the-farewell"]

GROUND_TOL = 1e-6


def canon(value):
    """Canonical JSON bytes (fixture canonicalJsonLaw; identical to
    scripts/compare_dsl.py)."""
    if value is None:
        return "null"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, (int, float)):
        if isinstance(value, float):
            if not math.isfinite(value):
                raise ValueError("non-finite number in bundle")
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


def errors_of(diags):
    return [d for d in diags if d.get("severity", "error") == "error"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bundle", required=True)
    args = ap.parse_args()

    with open(args.bundle) as f:
        bundle = json.load(f)

    failures = []

    def fail(msg):
        failures.append(msg)

    if bundle.get("bundleVersion") != 1:
        fail(f"bundle: bundleVersion is {bundle.get('bundleVersion')!r}, expected 1")

    stories = bundle.get("stories")
    if not isinstance(stories, list):
        fail("bundle: 'stories' is not a list")
        stories = []

    by_name = {}
    for entry in stories:
        name = entry.get("name")
        if name in by_name:
            fail(f"bundle: duplicate story entry {name!r}")
        by_name[name] = entry
    for name in EXPECTED_STORIES:
        if name not in by_name:
            fail(f"bundle: pinned agent-test story {name!r} is missing")
    for name in by_name:
        if name not in EXPECTED_STORIES:
            fail(f"bundle: unexpected story {name!r} (SPEC-AGENT-TEST pins exactly 4)")

    for name in EXPECTED_STORIES:
        entry = by_name.get(name)
        if entry is None:
            continue
        label = name

        if not entry.get("script"):
            fail(f"{label}: bundle carries no script text")
        if entry.get("assertStory") != name:
            fail(
                f"{label}: assert file's story field is {entry.get('assertStory')!r}, "
                f"expected {name!r}"
            )

        checks = entry.get("checks")
        if not isinstance(checks, list):
            fail(f"{label}: 'checks' is not a list")
            checks = []
        if len(checks) < 3:
            fail(f"{label}: only {len(checks)} assertion check(s); SPEC-AGENT-TEST requires >= 3")

        # --- compilation gate: zero errors, both backends ---------
        for side in ("ts", "rust"):
            diags = entry.get(f"{side}Diagnostics")
            if diags is None:
                fail(f"{label}: bundle has no {side}Diagnostics")
                continue
            errs = errors_of(diags)
            if errs:
                fail(f"{label}: {side} compile produced error diagnostics: {errs}")
            elif diags:
                print(f"note: {label} {side} compile carries warning diagnostics: {diags}")

        # --- canonical byte equality -------------------------------
        ts_c = entry.get("tsCanonical")
        rust_c = entry.get("rustCanonical")
        if ts_c is None:
            fail(f"{label}: tsCanonical is null (TS compilation produced no story)")
        if rust_c is None:
            fail(
                f"{label}: rustCanonical is null (Rust compilation missing or failed — "
                "the producer must be given the dump_dsl output via --rust)"
            )
        if ts_c is not None and rust_c is not None:
            if ts_c != rust_c:
                fail(f"{label}: tsCanonical != rustCanonical (byte mismatch)")
            else:
                # Re-canonicalize both parsed values with the Python
                # canon and compare again (see header: guards against
                # producer-side rounding drift).
                try:
                    if canon(json.loads(ts_c)) != canon(json.loads(rust_c)):
                        fail(f"{label}: canonical mismatch after Python re-canonicalization")
                except ValueError as e:
                    fail(f"{label}: canonical re-check failed: {e}")

        # --- assertion checks ---------------------------------------
        samples = entry.get("samples") or {}
        poses = entry.get("libraryPoses") or {}
        for i, check in enumerate(checks):
            clabel = f"{label} check[{i}] {check}"
            sample = samples.get(str(i))
            if sample is None:
                fail(f"{clabel}: no sample in bundle for this check index")
                continue
            if sample.get("member") != check.get("member"):
                fail(
                    f"{clabel}: sample is for member {sample.get('member')!r}, "
                    f"check names {check.get('member')!r}"
                )
                continue
            if abs(sample.get("t", float("nan")) - check.get("t", float("nan"))) > 1e-9:
                fail(f"{clabel}: sample t {sample.get('t')} != check t {check.get('t')}")
                continue
            field = check.get("field")
            if field == "x":
                tol = check.get("tol", 1)
                got = sample.get("x")
                if got is None or abs(got - check["value"]) > tol:
                    fail(f"{clabel}: sampled x {got} not within tol {tol} of {check['value']}")
            elif field == "pose":
                pose_id = check.get("poseId")
                expected = poses.get(pose_id)
                if expected is None:
                    fail(f"{clabel}: bundle libraryPoses has no pose {pose_id!r}")
                elif canon(sample.get("pose")) != canon(expected):
                    fail(
                        f"{clabel}: sampled pose != library pose {pose_id!r}: "
                        f"{canon(sample.get('pose'))} vs {canon(expected)}"
                    )
            elif field == "ground":
                ground_y = sample.get("groundY")
                scene_y = sample.get("sceneGroundY")
                if ground_y is None or scene_y is None:
                    fail(f"{clabel}: sample lacks groundY/sceneGroundY")
                    continue
                if abs(ground_y - scene_y) > GROUND_TOL:
                    fail(f"{clabel}: placed groundY {ground_y} != scene ground line {scene_y}")
                contact = sample.get("soleY")
                contact_kind = "sole"
                if contact is None:
                    contact = sample.get("supportAnkleY")
                    contact_kind = "support ankle"
                if contact is None:
                    fail(f"{clabel}: sample lacks both soleY and supportAnkleY")
                elif abs(contact - scene_y) > GROUND_TOL:
                    fail(
                        f"{clabel}: {contact_kind} contact {contact} != scene ground "
                        f"line {scene_y} (member floats or sinks)"
                    )
            else:
                fail(f"{clabel}: unknown check field {field!r}")

    if failures:
        print("AGENT-TEST FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print(
        "PARITY OK — AGENT-TEST: 4 stories compile clean in TS + Rust, "
        "canonical bytes identical, all assertion checks pass"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
