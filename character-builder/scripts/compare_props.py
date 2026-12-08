#!/usr/bin/env python3
"""StoryForge PROPS parity comparator (CI gate).

UNVERIFIED — CI pending

Implements the gates from tests/PARITY-PROPS.md:

  * Input generation (--gen <dir>): writes the fixtured scripts to
    <dir> — canonical.story (the fixture's script.text) and one
    err-<id>.story per error case.
  * Compare mode (--fixtures F --ts-dsl T --rust-dsl R --cli-out O
    --ts-props TP --rust-props RP): T/R are the outputs of
    scripts/dump_dsl.mjs and rust/bin/dump_dsl.rs over the generated
    inputs; TP is scripts/dump_props.mjs (TS registry + placement +
    assembly + compile/round-trip), RP is rust/bin/dump_props.rs
    (both Rust registry surfaces + placed props + draw order).
      - section 3 (registry): the TS registry dump deep-equals the
        fixture's registry (descriptors included); EACH Rust
        registry surface (crate::prop and crate::scene) matches the
        fixture's primitives per kind; kind order exact; total
        primitive count exactly the fixture's tripwire (26 for the
        Batch-15 registry; the Batch-23 propsPlusExtension block
        raises it to its pinned registryTotal, 48).
      - section 4 (compile): TS and Rust compilations of the
        canonical script deep-equal the fixture's expectedStory and
        their canonical JSON is byte-identical to it and to each
        other; the CLI happy-path output matches too; the TS dump's
        serialize round-trip of the compiled story is exact.
      - section 5 (placement): the TS placed-prop dump (place.ts)
        deep-equals the fixture's placedProps; the TS assembled
        rig's back/front props carry the same placed primitives;
        the Rust assembled rig's placed props match the fixture per
        prop (id, kind, layer, primitives); both backends' draw
        order is exactly [background, prop:home, prop:tree1, adult,
        kid, prop:lamp1].
      - section 6 (error cases): every error case yields no story
        in either backend, diagnostics in ascending line order, and
        the diagnostic set matches the pinned set exactly (the
        fixture's errorMatchLaw; no case tolerates extras).
      - script identity: examples/v03/homecoming.story is
        byte-identical to the fixture's script.text.

Canonical JSON: the dsl-golden law (see compare_dsl.py) — sorted
keys, no whitespace, numbers pinned to 6 decimals before comparison,
then exact. No tolerance anywhere in this gate.
"""

import argparse
import json
import math
import os
import sys

EXPECTED_DRAW_ORDER = [
    "background",
    "prop:home",
    "prop:tree1",
    "adult",
    "kid",
    "prop:lamp1",
]


def gen_inputs(fixture, outdir):
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "canonical.story"), "w") as f:
        f.write(fixture["script"]["text"])
    for case in fixture["errorCases"]:
        with open(os.path.join(outdir, f"err-{case['id']}.story"), "w") as f:
            f.write(case["script"])


def canon(value):
    """Canonical JSON bytes (the dsl-golden law)."""
    if value is None:
        return "null"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, (int, float)):
        if isinstance(value, float):
            if not math.isfinite(value):
                raise ValueError("non-finite number in output")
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
    ap.add_argument("--ts-dsl")
    ap.add_argument("--rust-dsl")
    ap.add_argument("--cli-out")
    ap.add_argument("--ts-props")
    ap.add_argument("--rust-props")
    ap.add_argument("--examples-dir", default="examples")
    args = ap.parse_args()

    with open(args.fixtures) as f:
        fixture = json.load(f)

    if args.gen:
        gen_inputs(fixture, args.gen)
        print(f"compare_props: inputs generated in {args.gen}")
        return 0

    failures = []

    def fail(msg):
        failures.append(msg)

    with open(args.ts_dsl) as f:
        ts_dsl = json.load(f)
    with open(args.rust_dsl) as f:
        rust_dsl = json.load(f)
    with open(args.ts_props) as f:
        ts_props = json.load(f)
    with open(args.rust_props) as f:
        rust_props = json.load(f)
    with open(args.cli_out) as f:
        cli_story = json.load(f)

    expected_story = fixture["expectedStory"]
    expected_canon = canon(expected_story)
    registry = fixture["registry"]
    kind_order = fixture["kindOrder"]

    # --- script identity ------------------------------------------
    with open(os.path.join(args.examples_dir, "v03", "homecoming.story"), "rb") as f:
        example_bytes = f.read()
    if example_bytes != fixture["script"]["text"].encode("utf-8"):
        fail("examples/v03/homecoming.story is not byte-identical to the fixture script.text")

    # --- section 3: registry gate ----------------------------------
    ts_reg = ts_props.get("registry") or {}
    if ts_reg.get("kindOrder") != kind_order:
        fail(f"TS registry kindOrder {ts_reg.get('kindOrder')} != {kind_order}")
    if canon(ts_reg.get("kinds")) != canon(registry):
        fail("TS registry dump != fixture registry (canonical JSON mismatch)")
    total = sum(len(d["primitives"]) for d in registry.values())
    expected_total = (
        fixture.get("propsPlusExtension", {})
        .get("primitiveCounts", {})
        .get("registryTotal", 26)
    )
    if total != expected_total:
        fail(
            f"fixture registry primitive total {total} != {expected_total} "
            "(fixture tripwire)"
        )
    for surface in ("registryFromProp", "registryFromScene"):
        rust_reg = rust_props.get(surface) or {}
        if rust_reg.get("kindOrder") != kind_order:
            fail(f"Rust {surface} kindOrder {rust_reg.get('kindOrder')} != {kind_order}")
        kinds = rust_reg.get("kinds") or {}
        for kind in kind_order:
            if canon(kinds.get(kind)) != canon(registry[kind]["primitives"]):
                fail(f"Rust {surface}: primitives for kind '{kind}' != fixture registry")
        extra = set(kinds) - set(kind_order)
        if extra:
            fail(f"Rust {surface}: unexpected kinds {sorted(extra)}")
    print("  registry: TS dump vs fixture + both Rust surfaces checked")

    # --- section 4: compile gate ------------------------------------
    for label, results in (("TS", ts_dsl), ("Rust", rust_dsl)):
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
    ts_story = (ts_dsl.get("canonical") or {}).get("story")
    rust_story = (rust_dsl.get("canonical") or {}).get("story")
    if ts_story is not None and rust_story is not None:
        if canon(ts_story) != canon(rust_story):
            fail("TS and Rust canonical bytes differ")
    if canon(cli_story) != expected_canon:
        fail("CLI happy-path output != expectedStory canonical bytes")
    if canon(ts_props.get("compiledStory")) != expected_canon:
        fail("TS dump_props compiled story != expectedStory (canonical JSON mismatch)")
    if ts_props.get("roundTripEqual") is not True:
        fail("TS serialize round-trip of the compiled homecoming story is not exact")
    print("  compile: TS + Rust + CLI vs expectedStory checked")

    # --- section 5: placement gate ----------------------------------
    if canon(ts_props.get("placedProps")) != canon(fixture["placedProps"]):
        fail("TS placed-prop dump (place.ts) != fixture placedProps")
    # The assembled rig (assembleScene) must carry the same placed
    # primitives, split by layer.
    rig_by_id = {}
    for entry in (ts_props.get("backProps") or []) + (ts_props.get("frontProps") or []):
        rig_by_id[entry["id"]] = entry
    for fx in fixture["placedProps"]:
        entry = rig_by_id.get(fx["id"])
        if entry is None:
            fail(f"TS rig: placed prop '{fx['id']}' missing from back/front props")
            continue
        if entry.get("layer") != fx["layer"]:
            fail(f"TS rig: prop '{fx['id']}' layer {entry.get('layer')} != {fx['layer']}")
        if canon(entry.get("primitives")) != canon(fx["primitives"]):
            fail(f"TS rig: prop '{fx['id']}' placed primitives != fixture")
    back_ids = [p["id"] for p in ts_props.get("backProps") or []]
    front_ids = [p["id"] for p in ts_props.get("frontProps") or []]
    if back_ids != ["home", "tree1"] or front_ids != ["lamp1"]:
        fail(f"TS rig layer split back={back_ids} front={front_ids} != home/tree1 + lamp1")
    rust_by_id = {p["id"]: p for p in rust_props.get("placedProps") or []}
    for fx in fixture["placedProps"]:
        entry = rust_by_id.get(fx["id"])
        if entry is None:
            fail(f"Rust rig: placed prop '{fx['id']}' missing")
            continue
        subset = {
            "id": entry.get("id"),
            "kind": entry.get("kind"),
            "layer": entry.get("layer"),
            "primitives": entry.get("primitives"),
        }
        want = {
            "id": fx["id"],
            "kind": fx["kind"],
            "layer": fx["layer"],
            "primitives": fx["primitives"],
        }
        if canon(subset) != canon(want):
            fail(f"Rust rig: prop '{fx['id']}' placed entry != fixture")
    if ts_props.get("drawOrder") != EXPECTED_DRAW_ORDER:
        fail(f"TS drawOrder {ts_props.get('drawOrder')} != {EXPECTED_DRAW_ORDER}")
    if rust_props.get("drawOrder") != EXPECTED_DRAW_ORDER:
        fail(f"Rust drawOrder {rust_props.get('drawOrder')} != {EXPECTED_DRAW_ORDER}")
    print("  placement: placed dumps + draw order checked")

    # --- section 5b: Batch-23 extension placement (PARITY-PROPS-PLUS
    # section 3): the kite1 placement, both backends.
    plus_fixture = fixture.get("propsPlusExtension", {}).get("placedPropsPlus")
    if plus_fixture is not None:
        if canon(ts_props.get("placedPropsPlus")) != canon(plus_fixture):
            fail("TS placedPropsPlus dump != fixture placedPropsPlus")
        rust_plus_by_id = {p["id"]: p for p in rust_props.get("placedPropsPlus") or []}
        for fx in plus_fixture:
            entry = rust_plus_by_id.get(fx["id"])
            if entry is None:
                fail(f"Rust rig: extension prop '{fx['id']}' missing from placedPropsPlus")
                continue
            subset = {
                "id": entry.get("id"),
                "kind": entry.get("kind"),
                "layer": entry.get("layer"),
                "primitives": entry.get("primitives"),
            }
            want = {
                "id": fx["id"],
                "kind": fx["kind"],
                "layer": fx["layer"],
                "primitives": fx["primitives"],
            }
            if canon(subset) != canon(want):
                fail(f"Rust rig: extension prop '{fx['id']}' placed entry != fixture")
        print("  placement+: Batch-23 extension placements (kite1) checked")

    # --- section 6: error cases --------------------------------------
    for case in fixture["errorCases"]:
        stem = f"err-{case['id']}"
        pinned = case["expectDiagnostics"]
        for label, results in (("TS", ts_dsl), ("Rust", rust_dsl)):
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
            if len(diags) != len(pinned):
                fail(
                    f"{label} {case['id']}: expected exactly {len(pinned)} diagnostic(s), "
                    f"got {len(diags)}: {[(d['line'], d['message']) for d in diags]}"
                )
    print("  error cases: exact diagnostic sets checked in both backends")

    if failures:
        print("\nPROPS PARITY FAILURES:")
        for f_ in failures:
            print(f"  - {f_}")
        return 1
    print(
        "\nPARITY OK — PROPS registry + compile + placement + error cases "
        "(TS + Rust + CLI) match props-golden.json"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
