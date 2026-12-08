#!/usr/bin/env python3
"""storyforge / character-builder — INLINE COMPILER parity comparator (CI gate).
UNVERIFIED — CI pending (Batch 28: POSES-2 corpus extension)

Implements the gate in SPEC-INLINE.md ("The gate (new)"), extended
by SPEC-EPISODE.md (Batch 22): the two inline DSL compilers — the
playground (examples/dsl-playground.html) and the agent-stories page
(examples/agent-stories.html) — must compile the canonical scripts
to the SAME StorySpec as the canonical src/ compiler, and must
reject the two expression error cases. This comparator never
compiles anything itself: it drives the two extraction harnesses
(one per page) and verifies their output against the fixtures.

SCRIPTS UNDER GATE (stem -> fixture carrying script.text +
expectedStory):
  the-wave   -> tests/fixtures/dsl-golden.json
  the-news   -> tests/fixtures/expressions-golden.json
  the-jump   -> tests/fixtures/poses-plus-golden.json
  the-outing -> tests/fixtures/scenes-golden.json
  the-follow -> tests/fixtures/camera-follow-golden.json
    (Batch 24: the camera-follow story joins the corpus as a
    PINNED-expectation script — each page's compiled camera array,
    follow keys and nominal values included, must byte-equal the
    fixture's expectedStory.)
  the-storm  -> tests/fixtures/weather-golden.json
  snow-day   -> tests/fixtures/weather-golden.json (snowDay block)
    (Batch 25: the weather stories join the corpus as
    PINNED-expectation scripts — each page's compiled scene
    `weather` fields and the t=6 cut's `fade` must byte-equal
    the fixture's expectedStory / snowDay.expectedStory.)
  the-gift   -> tests/fixtures/held-golden.json
    (Batch 26: the held-prop story joins the corpus as a
    PINNED-expectation script — each page's compiled keyframe
    `hold` values (string, present null, and absence) must
    byte-equal the fixture's expectedStory.)
  the-visit  -> tests/fixtures/interiors-golden.json
    (Batch 27: the interiors story joins the corpus as a
    PINNED-expectation script — each page's compiled room
    background ({kind: 'room', wall, floor, horizonY}, the
    indoor floor default, no sun field) and the three new
    prop kinds' placements must byte-equal the fixture's
    expectedStory.)
  the-talent-show -> tests/fixtures/poses2-golden.json
    (Batch 28: the poses-2 story joins the corpus as a
    PINNED-expectation script — each page's compiled dance /
    clap / bow / wave-left pose keys and the joyful face key
    must byte-equal the fixture's expectedStory, which gates
    the pages' pose tables on the six new poses.)
  the-recital -> tests/fixtures/transitions-golden.json
    (Batch 30: the transitions story joins the corpus as a
    PINNED-expectation script — each page's compiled faceBlend
    key, dance expansion keys, the leading-cut SEED key
    {t: 0, x: 540, y: 960, zoom: 1} and the cut key must
    byte-equal the fixture's expectedStory, which gates the
    pages' Batch-30 compiler surfaces including the
    coordinator's leading-cut seeding ruling.)

EPISODE CORPUS (Batch 22 — expectations from
tests/fixtures/episode-golden.json):
  The corpus grows by the five episode stories: the four
  agent-test-2 author stories (the-lost-kite as authored in
  examples/agent-test-2/, first-day, the-rainy-day,
  grandpas-garden) and the showcase the-lost-kite
  (examples/showcase/the-lost-kite.story). How each episode
  entry's expectation resolves:
  * SHOWCASE — fully pinned: the entry carries an expectedStory
    and each page's output must equal it under the canonical JSON
    comparison, exactly like the four canonical scripts above.
    When a canonical compile is available (see below) it is ALSO
    compared against the pinned expectedStory.
  * AGENT STORIES — DERIVE-IN-CI: the entry carries no pinned
    expectedStory (it is marked DERIVE-IN-CI in the fixture).
    There is nothing to pin against — the stories are agent-test
    evidence, authored against DSL.md alone. The gate is
    three-way AGREEMENT instead: the canonical compile (below)
    must accept the script, each page must accept it, and each
    page's canonical JSON must equal the canonical compile's.
    A compiler bug that makes any one of the three diverge —
    or makes the canonical compiler reject an agent story the
    pages accept — fails here, which is the Batch-22 point.

THE CANONICAL COMPILE (for the DERIVE-IN-CI entries, the CI job
provides it in one of two ways):
  * --canonical-out <bundle.json>: pre-produced canonical compile
    results in the same map/results shape as the page bundles
    (e.g. produced by the job running the canonical dumper over
    the generated inputs). Preferred.
  * --canonical-harness <script.mjs> (default
    scripts/compile_story.mjs): invoked once per episode script;
    its stdout is the BARE compiled StorySpec (that CLI's
    contract), adapted here to {story: <payload>, diagnostics:
    []}; a non-zero exit means the canonical compiler rejected
    the script, adapted to {story: null, diagnostics: [the
    stderr text as one error]}. This route needs the TS build
    (.build/) present in the job.
  If neither route yields an entry for a DERIVE-IN-CI stem, that
  stem fails itemised — a derived expectation is never skipped
  silently.

EPISODE FIXTURE SHAPE (assumed — episode-golden.json is a sibling
deliverable of this batch; the reader below is deliberately
tolerant so the coordinator wires whatever landed):
  Entries are collected from the fixture's "stories" /
  "episodes" / "entries" / "corpus" / "agentStories" lists, a
  "showcase" object, and/or a top-level script+expectedStory
  pair (the house single-story shape, read as the showcase).
  Per entry: the stem comes from "stem" / "id" / "name" (else
  the script file's basename, else a derived default —
  "showcase-the-lost-kite" for the showcase, "agent-<name>"
  for agent stories; collisions are disambiguated with an
  "agent-" prefix, since author A's story and the showcase
  share the name the-lost-kite). The script text comes from
  "script"."text" (or a bare "script" string / "scriptText").
  An entry with an expectedStory object is PINNED; an entry
  marked DERIVE-IN-CI ("expectation": "DERIVE-IN-CI",
  "deriveInCi": true, "derive": true, or "mode":
  "DERIVE-IN-CI") — or simply carrying no expectedStory — is
  DERIVE-IN-CI, EXCEPT a showcase entry with neither, which is
  a fixture defect and fails itemised (the showcase must be
  pinned, per SPEC-EPISODE).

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
  map/results shape keyed by stem (canonical stems, episode stems
  and err-<id> stems); when given, the harness is not invoked for
  that page.

CI WIRING (coordinator):
  python3 scripts/compare_inline.py --gen <workdir>
  python3 scripts/compare_inline.py --gen-dir <workdir> \
      [--fixtures-dir tests/fixtures] \
      [--playground-harness scripts/inline_playground.mjs] \
      [--agent-stories-harness scripts/inline_agent_stories.mjs] \
      [--canonical-out <canonical-bundle.json>]
  (--gen writes the sixteen input .story files — the eight
  canonical scripts verbatim from their fixtures, the five episode
  scripts verbatim from episode-golden.json, the kite-day example,
  plus the two error scripts — into <workdir>. Without --gen-dir
  the comparator regenerates the same inputs into a temporary
  directory itself.)

GATE (per page, per canonical or pinned-episode script):
  * zero ERROR diagnostics (warnings print as notes, per R7);
  * a story is produced;
  * canon(story) == canon(fixture expectedStory) — the canonical
    JSON comparison ONLY (sorted keys, no whitespace, numbers
    pinned to 6 decimal places first, then exact comparison; the
    fixture canonicalJsonLaw, as in scripts/compare_expressions.py).
    No page-specific normalisation or exemption exists here: any
    field a page adds, drops, or alters fails, per SPEC-INLINE.
GATE (per DERIVE-IN-CI episode story):
  * the canonical compile accepts it (story, zero errors);
  * each page accepts it (story, zero errors);
  * canon(page story) == canon(canonical story) for both pages.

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
    ("the-follow", "camera-follow-golden.json"),
    ("the-storm", "weather-golden.json"),
    ("snow-day", "weather-golden.json"),
    ("the-gift", "held-golden.json"),
    ("the-visit", "interiors-golden.json"),
    ("the-talent-show", "poses2-golden.json"),
    ("the-recital", "transitions-golden.json"),
    ("the-garden-shift", "refinements-golden.json"),
]

# Batch 22: the episode corpus' expectations live here.
EPISODE_FIXTURE = "episode-golden.json"

# Batch 29 (PARITY-AGENT-TEST-3 section 5): the round-3 corpus —
# the showcase the-birthday (PINNED to the fixture's hand-derived
# expectedStory) plus the four agent-test-3 author stories
# (DERIVE-IN-CI: three-way agreement with the canonical compile).
# Same entry shape as the episode corpus; loaded by
# load_agent_test_3_entries below.
AGENT_TEST_3_FIXTURE = "agent-test-3-golden.json"

# Batch 23 (PARITY-PROPS-PLUS section 6): the kite-day example joins
# the corpus as a DERIVE-IN-CI entry — its script is the example file
# itself (examples/v07/kite-day.story, the file the RENDER gate also
# renders), and the expectation is the canonical compile, exactly as
# for the Batch-22 author stories. Compiling it in both pages gates
# the pages' prop (kite), preset (youngster) and expression (bored)
# tables: a page missing any of them rejects the story.
KITE_DAY_STORY = os.path.join("examples", "v07", "kite-day.story")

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
    # Batch 25: snow-day's script + expectation are nested in the
    # weather fixture's snowDay block (the top level of that file
    # is the-storm's canonical shape); expose them under the
    # canonical stem shape.
    weather = fixtures["the-storm"]
    fixtures["snow-day"] = {
        "script": weather["snowDay"]["script"],
        "expectedStory": weather["snowDay"]["expectedStory"],
    }
    return fixtures


# ------------------------------------------------------------------
# Batch 22: episode corpus (episode-golden.json)
# ------------------------------------------------------------------

def _episode_script_text(entry):
    script = entry.get("script")
    if isinstance(script, dict):
        text = script.get("text")
        return text if isinstance(text, str) else None
    if isinstance(script, str):
        return script
    text = entry.get("scriptText")
    return text if isinstance(text, str) else None


def _episode_is_showcase(entry, origin):
    if origin in ("showcase", "top-level"):
        return True
    for key in ("kind", "role", "type"):
        value = entry.get(key)
        if isinstance(value, str) and "showcase" in value.lower():
            return True
    return False


def _episode_marked_derive(entry):
    if entry.get("deriveInCi") is True or entry.get("derive") is True:
        return True
    for key in ("expectation", "mode", "resolution"):
        value = entry.get(key)
        if isinstance(value, str) and value.strip().upper() == "DERIVE-IN-CI":
            return True
    return False


def _episode_raw_stem(entry, origin, showcase):
    for key in ("stem", "id", "name"):
        value = entry.get(key)
        if isinstance(value, str) and value:
            return value
    script = entry.get("script")
    if isinstance(script, dict) and isinstance(script.get("file"), str):
        return os.path.splitext(os.path.basename(script["file"]))[0]
    if showcase:
        return "showcase-the-lost-kite"
    return None


def load_episode_entries(fixtures_dir, fail):
    """Read episode-golden.json into a list of entry dicts:
    {stem, text, expected (dict|None), pinned (bool), showcase}.
    A missing or malformed fixture is an itemised failure (never
    a silent skip); the canonical corpus still runs."""
    path = os.path.join(fixtures_dir, EPISODE_FIXTURE)
    if not os.path.isfile(path):
        fail(f"episodes: fixture not found: {path} "
             "(the episode corpus cannot be gated without it)")
        return []
    try:
        with open(path) as f:
            fixture = json.load(f)
    except (OSError, json.JSONDecodeError) as e:
        fail(f"episodes: cannot read {path}: {e}")
        return []
    if not isinstance(fixture, dict):
        fail(f"episodes: {path} is not a JSON object")
        return []

    raw = []  # (entry dict, origin)
    showcase_obj = fixture.get("showcase")
    if isinstance(showcase_obj, dict):
        raw.append((showcase_obj, "showcase"))
    for key in ("stories", "episodes", "entries", "corpus",
                "agentStories", "agentTestStories", "agentTest2Stories"):
        value = fixture.get(key)
        if isinstance(value, list):
            for item in value:
                if isinstance(item, dict):
                    raw.append((item, key))
    if isinstance(fixture.get("script"), (dict, str)) \
            and "expectedStory" in fixture:
        raw.append((fixture, "top-level"))

    entries = []
    used_stems = set()
    for entry, origin in raw:
        showcase = _episode_is_showcase(entry, origin)
        text = _episode_script_text(entry)
        stem = _episode_raw_stem(entry, origin, showcase)
        if stem is None:
            fail(f"episodes: an entry in {EPISODE_FIXTURE} has no "
                 "stem/id/name and no script file to derive one from")
            continue
        if text is None:
            fail(f"episodes/{stem}: entry carries no script text "
                 f"(in {EPISODE_FIXTURE})")
            continue
        if stem in used_stems:
            # Author A's the-lost-kite and the showcase share a
            # name; the showcase keeps the plain stem.
            stem = f"agent-{stem}" if not showcase else f"showcase-{stem}"
            while stem in used_stems:
                stem = f"{stem}-2"
        used_stems.add(stem)
        expected = entry.get("expectedStory")
        pinned = isinstance(expected, dict)
        if not pinned and showcase and not _episode_marked_derive(entry):
            fail(f"episodes/{stem}: showcase entry is neither pinned "
                 "(no expectedStory) nor marked DERIVE-IN-CI — "
                 "SPEC-EPISODE requires the showcase fully pinned")
            continue
        entries.append({
            "stem": stem,
            "text": text,
            "expected": expected if pinned else None,
            "pinned": pinned,
            "showcase": showcase,
        })
    if not entries:
        fail(f"episodes: {EPISODE_FIXTURE} yielded no episode entries")
    return entries


def load_agent_test_3_entries(fixtures_dir, fail):
    """Batch 29: read agent-test-3-golden.json into episode-shaped
    entry dicts: the showcase (top-level script + expectedStory,
    PINNED) and the four author stories (agentStories,
    DERIVE-IN-CI). A missing or malformed fixture is an itemised
    failure, never a silent skip."""
    path = os.path.join(fixtures_dir, AGENT_TEST_3_FIXTURE)
    if not os.path.isfile(path):
        fail(f"agent-test-3: fixture not found: {path} "
             "(the round-3 corpus cannot be gated without it)")
        return []
    try:
        with open(path) as f:
            fixture = json.load(f)
    except (OSError, json.JSONDecodeError) as e:
        fail(f"agent-test-3: cannot read {path}: {e}")
        return []
    entries = []
    script = fixture.get("script") or {}
    text = script.get("text")
    expected = fixture.get("expectedStory")
    if not isinstance(text, str) or not isinstance(expected, dict):
        fail("agent-test-3: the showcase entry is not fully pinned "
             "(script.text + expectedStory required) — "
             "PARITY-AGENT-TEST-3 requires the showcase pinned")
    else:
        entries.append({
            "stem": "the-birthday",
            "text": text,
            "expected": expected,
            "pinned": True,
            "showcase": True,
        })
    for item in fixture.get("agentStories") or []:
        if not isinstance(item, dict):
            continue
        stem = item.get("id")
        itext = (item.get("script") or {}).get("text")
        if not isinstance(stem, str) or not isinstance(itext, str):
            fail("agent-test-3: an author entry carries no id or "
                 "script text (in agent-test-3-golden.json)")
            continue
        entries.append({
            "stem": stem,
            "text": itext,
            "expected": None,
            "pinned": False,
            "showcase": False,
        })
    if not entries:
        fail("agent-test-3: agent-test-3-golden.json yielded no entries")
    return entries


def load_kite_day_entry(fixtures_dir, fail):
    """Batch 23: read examples/v07/kite-day.story (relative to the
    repo root two levels above the fixtures dir) into a DERIVE-IN-CI
    entry dict of the episode shape. A missing file is an itemised
    failure, never a silent skip."""
    path = os.path.join(fixtures_dir, "..", "..", KITE_DAY_STORY)
    if not os.path.isfile(path):
        fail(f"kite-day: example script not found: {path} "
             "(the Batch-23 corpus entry cannot be gated without it)")
        return None
    try:
        with open(path) as f:
            text = f.read()
    except OSError as e:
        fail(f"kite-day: cannot read {path}: {e}")
        return None
    return {
        "stem": "kite-day",
        "text": text,
        "expected": None,
        "pinned": False,
        "showcase": False,
    }


def gen_inputs(fixtures, episode_entries, outdir):
    """Write the gated input scripts: the nine canonical scripts
    (fixture script.text, verbatim), the five episode scripts
    (episode-golden.json, verbatim), the kite-day example, plus
    the two error scripts."""
    os.makedirs(outdir, exist_ok=True)
    for stem, _ in CANONICAL:
        with open(os.path.join(outdir, f"{stem}.story"), "w") as f:
            f.write(fixtures[stem]["script"]["text"])
    for entry in episode_entries:
        with open(os.path.join(outdir, f"{entry['stem']}.story"), "w") as f:
            f.write(entry["text"])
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


_canonical_missing_reported = False


def run_canonical_harness(harness_path, script_path, stem, fail):
    """Invoke the canonical compile CLI on one script and adapt its
    contract (bare StorySpec on stdout, exit 0; diagnostics on
    stderr, exit 1) to a compile entry. A rejection is a legitimate
    compile RESULT here, not a harness failure — the gate decides
    what a rejection means for each stem."""
    global _canonical_missing_reported
    if not os.path.isfile(harness_path):
        if not _canonical_missing_reported:
            _canonical_missing_reported = True
            fail(f"canonical: harness not found: {harness_path} "
                 "(DERIVE-IN-CI expectations cannot be resolved; "
                 "pass --canonical-out or --canonical-harness)")
        return None
    proc = subprocess.run(
        ["node", harness_path, script_path],
        capture_output=True, text=True,
    )
    if proc.returncode != 0:
        return {
            "story": None,
            "diagnostics": [{
                "severity": "error",
                "message": proc.stderr.strip()[:500]
                or f"canonical compile exited {proc.returncode}",
            }],
        }
    try:
        story = json.loads(proc.stdout)
    except json.JSONDecodeError as e:
        fail(f"canonical: stdout for {stem} is not JSON: {e}")
        return None
    return {"story": story, "diagnostics": []}


def first_diff(got_canon, want_canon):
    """First differing byte offset + context windows (PARITY-INLINE
    section 5 step 3)."""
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


def canon_or_fail(value, label, fail):
    try:
        return canon(value)
    except ValueError as e:
        fail(f"{label}: canonical comparison failed: {e}")
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", metavar="DIR",
                    help="write the sixteen input scripts to DIR and exit")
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
    ap.add_argument("--canonical-out",
                    help="pre-produced canonical compile output (JSON, "
                         "map/results shape) for the episode stems; "
                         "when given, the canonical harness is not invoked")
    ap.add_argument("--canonical-harness", default="scripts/compile_story.mjs",
                    help="canonical compile CLI for the episode stems "
                         "(default: scripts/compile_story.mjs)")
    args = ap.parse_args()

    failures = []

    def fail(msg):
        failures.append(msg)

    fixtures = load_fixtures(args.fixtures_dir)
    episode_entries = load_episode_entries(args.fixtures_dir, fail)
    episode_entries = episode_entries + load_agent_test_3_entries(
        args.fixtures_dir, fail
    )
    kite_day = load_kite_day_entry(args.fixtures_dir, fail)
    if kite_day is not None:
        episode_entries = episode_entries + [kite_day]
    episode_by_stem = {e["stem"]: e for e in episode_entries}

    if args.gen:
        if failures:
            for f_ in failures:
                print(f"  - {f_}")
            return 1
        gen_inputs(fixtures, episode_entries, args.gen)
        print(f"compare_inline: inputs generated in {args.gen}")
        return 0

    tmp = None
    gen_dir = args.gen_dir
    if gen_dir is None:
        tmp = tempfile.TemporaryDirectory()
        gen_dir = tmp.name
        gen_inputs(fixtures, episode_entries, gen_dir)

    stems = [stem for stem, _ in CANONICAL] \
        + [e["stem"] for e in episode_entries] \
        + [f"err-{c}" for c in ERROR_CASE_IDS]

    # Canonical compile entries for the episode stems, resolved
    # lazily (only DERIVE-IN-CI stems strictly need them; pinned
    # stems use them for the extra canonical-vs-fixture check).
    canonical_preloaded = None
    if args.canonical_out:
        try:
            with open(args.canonical_out) as f:
                canonical_preloaded = json.load(f)
        except (OSError, json.JSONDecodeError) as e:
            fail(f"canonical: cannot read --canonical-out "
                 f"{args.canonical_out}: {e}")
    canonical_cache = {}

    def canonical_entry(stem):
        if stem in canonical_cache:
            return canonical_cache[stem]
        entry = None
        if canonical_preloaded is not None:
            entry = pick_entry(canonical_preloaded, stem)
            if entry is None:
                fail(f"canonical/{stem}: pre-produced canonical output "
                     "has no entry for this stem")
        else:
            entry = run_canonical_harness(
                args.canonical_harness,
                os.path.join(gen_dir, f"{stem}.story"),
                stem, fail,
            )
        canonical_cache[stem] = entry
        return entry

    # canon strings of accepted page outputs, per (page, stem) —
    # the DERIVE-IN-CI agreement check runs after the page loop.
    page_canons = {}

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
            got_canon = canon_or_fail(story, label, fail)
            if got_canon is None:
                continue
            page_canons[(page_label, stem)] = got_canon

            episode = episode_by_stem.get(stem)
            if episode is not None and not episode["pinned"]:
                # DERIVE-IN-CI: acceptance is checked above; the
                # agreement check runs after both pages are done.
                continue

            if episode is not None:
                expected = episode["expected"]
                source = EPISODE_FIXTURE
            else:
                expected = fixtures[stem]["expectedStory"]
                source = dict(CANONICAL)[stem]
            # SPEC-DIALOGUE normalisation (the compare_dsl.py law,
            # mirrored verbatim): a fixture whose expectedStory
            # predates the dialogue batch carries no `dialogue`
            # key; the field defaults to [] — normalisation lives
            # in comparators, never in compilers or fixtures.
            if "dialogue" not in expected:
                expected = {**expected, "dialogue": []}
            want_canon = canon_or_fail(expected, label, fail)
            if want_canon is None:
                continue
            if got_canon != want_canon:
                fail(
                    f"{label}: compiled story != fixture expectedStory "
                    f"({source}) under canonical JSON comparison; "
                    + first_diff(got_canon, want_canon)
                )

    # Episode agreement phase (Batch 22).
    for episode in episode_entries:
        stem = episode["stem"]
        centry = canonical_entry(stem)
        if centry is None:
            if not episode["pinned"]:
                fail(f"episodes/{stem}: DERIVE-IN-CI expectation cannot "
                     "be resolved — no canonical compile available")
            continue
        cerrors = errors_of(centry)
        cstory = centry.get("story")
        if episode["pinned"]:
            # Extra check: the canonical compile itself must match
            # the pinned showcase expectation.
            if cerrors:
                fail(f"canonical/{stem}: pinned showcase produced error "
                     f"diagnostics in the canonical compile: {cerrors}")
            if cstory is None:
                fail(f"canonical/{stem}: pinned showcase produced no "
                     "story in the canonical compile")
                continue
            expected = episode["expected"]
            if "dialogue" not in expected:
                expected = {**expected, "dialogue": []}
            got_canon = canon_or_fail(cstory, f"canonical/{stem}", fail)
            want_canon = canon_or_fail(expected, f"canonical/{stem}", fail)
            if got_canon is not None and want_canon is not None \
                    and got_canon != want_canon:
                fail(
                    f"canonical/{stem}: canonical compile != fixture "
                    f"expectedStory ({EPISODE_FIXTURE}) under canonical "
                    "JSON comparison; " + first_diff(got_canon, want_canon)
                )
            continue
        # DERIVE-IN-CI: canonical must accept, and both pages must
        # agree with the canonical compile byte-for-byte (canonical
        # JSON), which also makes the pages agree with each other.
        if cerrors:
            fail(f"canonical/{stem}: DERIVE-IN-CI story rejected by the "
                 f"canonical compile: {cerrors}")
            continue
        if cstory is None:
            fail(f"canonical/{stem}: DERIVE-IN-CI story produced no "
                 "story in the canonical compile")
            continue
        want_canon = canon_or_fail(cstory, f"canonical/{stem}", fail)
        if want_canon is None:
            continue
        for page_label, _ha, _oa, _d in PAGES:
            got_canon = page_canons.get((page_label, stem))
            if got_canon is None:
                continue  # acceptance failure already recorded above
            if got_canon != want_canon:
                fail(
                    f"{page_label}/{stem}: DERIVE-IN-CI disagreement — "
                    "page output != canonical compile under canonical "
                    "JSON comparison; " + first_diff(got_canon, want_canon)
                )

    if tmp is not None:
        tmp.cleanup()

    if failures:
        print("INLINE PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    episode_stems = ", ".join(e["stem"] for e in episode_entries)
    print(
        "PARITY OK — INLINE: playground + agent-stories compile the-wave / "
        "the-news / the-jump / the-outing / the-follow / the-storm / snow-day / "
        "the-gift / the-visit "
        "to the fixture expectedStory "
        "(canonical JSON) and reject both expression error cases; "
        f"episode corpus ({episode_stems}): showcases pinned to "
        "their fixtures (episode-golden.json / agent-test-3-golden.json), "
        "agent stories in three-way agreement "
        "(both pages == canonical compile)"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
