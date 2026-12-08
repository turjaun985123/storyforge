// storyforge / character-builder — registry tripwire (CI gate).
// UNVERIFIED — CI pending
//
// Implements the PARITY-POSES2 section 7 tripwire (SPEC-POSES2
// section 2's proof gate), wired into the PROPS job:
//
//   node scripts/check_tripwire.mjs --gen <dir>
//   node scripts/check_tripwire.mjs --verify <dir> <ts-dsl.json>
//       <rust-dsl.json> <ts-props.json> <rust-props.json>
//
// --gen reads the prop kind id list FROM the canonical registry
// (.build/props/registry.js PROP_KIND_IDS — the list is never
// re-typed here) and generates, for EVERY kind, two minimal
// scripts into <dir>:
//   prop-<kind>.story — a custom scene block placing the kind
//   hold-<kind>.story — a story holding the kind at t=1
// plus manifest.json ({ kinds, cases: [{stem, kind, mode}] }).
//
// --verify checks the two dump_dsl outputs (TS + Rust) over the
// generated corpus: every script must compile with ZERO error
// diagnostics and produce a story; a prop script's compiled
// scene must carry the kind in its props; a hold script's
// compiled adult track must carry a key with hold === kind. It
// also cross-checks the kind lists the PROPS job's own registry
// dumpers read from their canonical tables: the TS registry's
// kindOrder (ts-props.json) and BOTH Rust surfaces' kindOrder
// (rust-props.json registryFromProp / registryFromScene) must
// equal the generated list exactly — so a registry addition that
// lands on one side only fails here, and a compiler whose kind
// list no longer follows the registry fails the compile checks.
// Fix the derivation, never the tripwire: it has no expectations
// of its own to edit.

import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

function gen(dir) {
  const registryMod = require(join(root, '.build', 'props', 'registry.js'));
  const kinds = registryMod.PROP_KIND_IDS;
  if (!Array.isArray(kinds) || kinds.length === 0) {
    process.stderr.write('tripwire: PROP_KIND_IDS missing from .build/props/registry.js\n');
    process.exit(1);
  }
  mkdirSync(dir, { recursive: true });
  const cases = [];
  for (const kind of kinds) {
    const propStem = `prop-${kind}`;
    writeFileSync(
      join(dir, `${propStem}.story`),
      `story tripwire-prop-${kind} duration 5\n` +
        'scene new tw\n' +
        'ground 1500\n' +
        `prop ${kind} as p1 at 100 1500\n` +
        'cast regular-adult as adult at 300\n',
    );
    cases.push({ stem: propStem, kind, mode: 'prop' });
    const holdStem = `hold-${kind}`;
    writeFileSync(
      join(dir, `${holdStem}.story`),
      `story tripwire-hold-${kind} duration 5\n` +
        'scene first-meeting\n' +
        `at 1: adult hold ${kind}\n`,
    );
    cases.push({ stem: holdStem, kind, mode: 'hold' });
  }
  writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify({ kinds, cases }, null, 1)}\n`);
  process.stdout.write(
    `tripwire: generated ${cases.length} scripts for ${kinds.length} registry kinds in ${dir}\n`,
  );
}

function verify(dir, tsDslPath, rustDslPath, tsPropsPath, rustPropsPath) {
  const failures = [];
  const fail = (msg) => failures.push(msg);
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  const kinds = manifest.kinds;

  // The registry lists read by the PROPS job's dumpers from their
  // canonical tables must equal the generated list exactly.
  const tsProps = JSON.parse(readFileSync(tsPropsPath, 'utf8'));
  if (JSON.stringify(tsProps.registry?.kindOrder) !== JSON.stringify(kinds)) {
    fail(
      `registry cross-check: TS registry kindOrder ${JSON.stringify(tsProps.registry?.kindOrder)} ` +
        `!= the tripwire list ${JSON.stringify(kinds)}`,
    );
  }
  const rustProps = JSON.parse(readFileSync(rustPropsPath, 'utf8'));
  for (const surface of ['registryFromProp', 'registryFromScene']) {
    const order = rustProps[surface]?.kindOrder;
    if (JSON.stringify(order) !== JSON.stringify(kinds)) {
      fail(
        `registry cross-check: Rust ${surface} kindOrder ${JSON.stringify(order)} ` +
          `!= the tripwire list ${JSON.stringify(kinds)}`,
      );
    }
  }

  const dumps = [
    ['TS', JSON.parse(readFileSync(tsDslPath, 'utf8'))],
    ['Rust', JSON.parse(readFileSync(rustDslPath, 'utf8'))],
  ];
  for (const c of manifest.cases) {
    for (const [label, dump] of dumps) {
      const entry = dump[c.stem];
      if (!entry) {
        fail(`${label} ${c.stem}: dumper output missing`);
        continue;
      }
      const errors = (entry.diagnostics ?? []).filter((d) => d.severity === 'error');
      if (errors.length > 0) {
        fail(
          `${label} ${c.stem}: ${errors.length} error diagnostic(s): ` +
            errors.map((d) => `line ${d.line}: ${d.message}`).join('; '),
        );
        continue;
      }
      if (!entry.story) {
        fail(`${label} ${c.stem}: compilation produced no story`);
        continue;
      }
      if (c.mode === 'prop') {
        const props = entry.story.scene?.props ?? [];
        if (!props.some((p) => p.kind === c.kind)) {
          fail(
            `${label} ${c.stem}: compiled scene props ${JSON.stringify(props.map((p) => p.kind))} ` +
              `do not carry kind '${c.kind}'`,
          );
        }
      } else {
        const track = (entry.story.tracks ?? []).find((t) => t.memberId === 'adult');
        const keys = track?.keys ?? [];
        if (!keys.some((k) => k.hold === c.kind)) {
          fail(
            `${label} ${c.stem}: compiled adult track carries no key with ` +
              `hold === '${c.kind}' (keys: ${JSON.stringify(keys)})`,
          );
        }
      }
    }
  }

  if (failures.length > 0) {
    process.stdout.write('REGISTRY TRIPWIRE FAILURES:\n');
    for (const f of failures) process.stdout.write(`  - ${f}\n`);
    process.exit(1);
  }
  process.stdout.write(
    `TRIPWIRE OK — all ${kinds.length} registry kinds accepted in prop + hold ` +
      'scripts by both compilers; TS + both Rust registry surfaces agree on the kind list\n',
  );
}

const [mode, ...rest] = process.argv.slice(2);
if (mode === '--gen' && rest.length === 1) {
  gen(rest[0]);
} else if (mode === '--verify' && rest.length === 5) {
  verify(...rest);
} else {
  process.stderr.write(
    'usage: node scripts/check_tripwire.mjs --gen <dir>\n' +
      '       node scripts/check_tripwire.mjs --verify <dir> <ts-dsl.json> <rust-dsl.json> <ts-props.json> <rust-props.json>\n',
  );
  process.exit(1);
}
