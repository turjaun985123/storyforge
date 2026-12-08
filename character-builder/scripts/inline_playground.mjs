// storyforge / character-builder — INLINE PLAYGROUND compiler harness
// (Batch 21, SPEC-INLINE.md). CI-GREEN — run 47991309057
//
// Usage:
//   node scripts/inline_playground.mjs <file.story> [--page <page.html>]
//                                      > canonical.json
//
// Compiles a .story script with the INLINE DSL compiler embedded in
// examples/dsl-playground.html — NOT with the canonical src/
// compiler — and prints ONE JSON compile result on stdout:
//   {"story": <StorySpec|null>, "diagnostics": [{severity, line,
//   message}, ...]}
// exiting 0 for every compile outcome (accept or reject). The page's
// `errors` list is all-blocking, so each entry is mapped to severity
// "error". This is the producer half of the Batch-21 inline-parity
// gate (scripts/compare_inline.py): the comparator canonicalises
// the emitted story and the fixture expectedStory (the fixture
// canonicalJsonLaw: keys sorted at every depth, no whitespace,
// numbers pinned to 6 decimals first, integral values without a
// decimal point) and requires byte equality; for error scripts it
// requires story == null with at least one error diagnostic.
// Harness-level failures (unreadable input, extraction failure,
// compiler throw, nondeterministic compile) still exit 1 with the
// message on stderr and nothing on stdout — those are gate
// failures, not compile verdicts.
//
// Extraction approach (the page is a single self-contained file):
//   * The page carries ONE <script type="module"> (the importmap
//     script before it is not code). Its body is, in order: the
//     model (part tables, presets, poses, scenes), the story
//     sampler, the DSL compiler, the Three.js rendering helpers,
//     and finally the stage/playback bootstrap.
//   * Compile entry point: compileStoryScript(text) -> { story,
//     errors }, where errors is a list of { line, message }
//     diagnostics collected across the whole script (never
//     fail-fast) and story is null whenever errors is non-empty.
//   * The harness cuts the module body at the bootstrap line
//       const wrap = document.getElementById('stageWrap');
//     Everything above that line is pure data tables and function
//     declarations: verified at this batch to reference no
//     document / window / fetch at run time (THREE appears only
//     inside rendering function bodies, which are never called).
//     If the anchor line disappears the harness fails loudly —
//     the page was restructured and the cut must be re-audited,
//     never guessed.
//   * The retained body's `import * as THREE from 'three'` is
//     stripped (the bare specifier only resolves through the
//     page's CDN importmap) and a prelude is prepended defining
//     minimal stubs: THREE (a Proxy that throws on any property
//     access), document / window / fetch / requestAnimationFrame /
//     localStorage (stubs that throw on use). The compiler never
//     touches any of them; a stub firing means page code moved
//     above the cut, and the gate SHOULD fail loudly rather than
//     silently compile in a fake DOM.
//   * The cut body + prelude is written to a fresh temp .mjs and
//     imported for real, so the page's compiler runs exactly as
//     written — no transcription, no re-implementation.
//
// Compilation runs TWICE and the two canonical results (story +
// diagnostics) must be byte-identical (the determinism law, as in
// dump_dsl.mjs). A compile outcome — acceptance OR rejection — is
// reported as the wrapped JSON result on stdout with exit 0; only
// harness-level failures exit 1 (verdict parity with the canonical
// compiler: the page's diagnostic WORDING is its own, the
// accept/reject verdict is what the gate compares).

import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

function fail(message) {
  process.stderr.write(`inline_playground: ${message}\n`);
  process.exit(1);
}

const argv = process.argv.slice(2);
let storyPath = null;
let pagePath = join(root, 'examples', 'dsl-playground.html');
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--page') {
    const value = argv[(i += 1)];
    if (!value) fail('--page requires a path');
    pagePath = resolve(value);
  } else if (argv[i].startsWith('--')) {
    fail(`unknown argument ${argv[i]}`);
  } else if (storyPath === null) {
    storyPath = argv[i];
  } else {
    fail(`unexpected extra argument ${argv[i]}`);
  }
}
if (storyPath === null) {
  fail('usage: node scripts/inline_playground.mjs <file.story> [--page <page.html>]');
}

let source;
try {
  source = readFileSync(storyPath, 'utf8');
} catch (err) {
  fail(`${storyPath}: cannot read file: ${err.message}`);
}

let pageHtml;
try {
  pageHtml = readFileSync(pagePath, 'utf8');
} catch (err) {
  fail(`${pagePath}: cannot read page: ${err.message}`);
}

// --- Extract the module body -------------------------------------
const openTag = '<script type="module">';
const openIdx = pageHtml.indexOf(openTag);
if (openIdx < 0) fail(`${pagePath}: no <script type="module"> found`);
const bodyStart = openIdx + openTag.length;
const closeIdx = pageHtml.indexOf('</script>', bodyStart);
if (closeIdx < 0) fail(`${pagePath}: module script is never closed`);
let body = pageHtml.slice(bodyStart, closeIdx);

// The compile entry point must be present by that exact name; a
// rename is a page restructure the gate should surface, not absorb.
if (!/^function compileStoryScript\(/m.test(body)) {
  fail(`${pagePath}: compile entry 'function compileStoryScript(' not found in module body`);
}

// Cut at the stage/playback bootstrap. Everything from this line
// down is DOM wiring (getElementById handles, the WebGL renderer,
// playback listeners) that a compiler harness must never execute.
const cutAnchor = "const wrap = document.getElementById('stageWrap');";
const cutIdx = body.indexOf(cutAnchor);
if (cutIdx < 0) {
  fail(
    `${pagePath}: bootstrap anchor not found (${cutAnchor}) — ` +
      'the page was restructured; re-audit the extraction cut before trusting this harness',
  );
}
body = body.slice(0, cutIdx);

// Strip the THREE import (bare specifier, CDN-importmap only). Any
// OTHER import in the retained body breaks the extraction
// assumptions and fails loudly.
body = body.replace(/^import \* as THREE from 'three';[ \t]*$/m, '');
const strayImport = body.match(/^import .*$/m);
if (strayImport) {
  fail(`${pagePath}: unexpected import in retained module body: ${strayImport[0]}`);
}

// Prelude: minimal stubs for the browser surface. The retained body
// references none of these at run time (see header); every stub
// throws on use so a page change that moves browser code above the
// cut fails the gate loudly instead of compiling against a fake.
const prelude = `// GENERATED by scripts/inline_playground.mjs — prelude stubs, then
// the extracted module body of the playground page (bootstrap cut).
const THREE = new Proxy({}, {
  get(_target, prop) {
    throw new Error(
      'inline_playground: THREE.' + String(prop) + ' touched — ' +
      'the compiler region of the page must stay THREE-free at run time');
  },
});
const document = {
  getElementById(id) {
    throw new Error('inline_playground: document.getElementById(' + String(id) + ') touched above the extraction cut');
  },
  createElement(tag) {
    throw new Error('inline_playground: document.createElement(' + String(tag) + ') touched above the extraction cut');
  },
  createTextNode(text) {
    throw new Error('inline_playground: document.createTextNode touched above the extraction cut');
  },
  addEventListener() {
    throw new Error('inline_playground: document.addEventListener touched above the extraction cut');
  },
  activeElement: null,
};
const window = {
  addEventListener() {
    throw new Error('inline_playground: window.addEventListener touched above the extraction cut');
  },
  devicePixelRatio: 1,
};
const fetch = () => Promise.reject(
  new Error('inline_playground: fetch is unavailable in the extraction harness'));
const requestAnimationFrame = () => {
  throw new Error('inline_playground: requestAnimationFrame is unavailable in the extraction harness');
};
const localStorage = {
  getItem: () => null,
  setItem() {
    throw new Error('inline_playground: localStorage.setItem is unavailable in the extraction harness');
  },
  removeItem() {},
};
`;

const moduleText = `${prelude}\n${body}\nexport { compileStoryScript };\n`;

// --- Load the extracted module ------------------------------------
const tmpDir = mkdtempSync(join(tmpdir(), 'inline-playground-'));
let compileStoryScript;
try {
  const modulePath = join(tmpDir, 'dsl-playground-module.mjs');
  writeFileSync(modulePath, moduleText);
  const mod = await import(pathToFileURL(modulePath).href);
  compileStoryScript = mod.compileStoryScript;
} catch (err) {
  fail(`${pagePath}: extracted module failed to load: ${err.message}`);
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}
if (typeof compileStoryScript !== 'function') {
  fail(`${pagePath}: extracted module does not export compileStoryScript`);
}

// Canonical JSON (fixture canonicalJsonLaw, the JS port used by
// dump_agent_stories.mjs): keys sorted, no whitespace, numbers
// pinned to 6 decimals first, integral values without a decimal
// point. Undefined-valued object keys are dropped (JSON semantics —
// the page compiler may leave optional fields undefined where the
// canonical compiler omits them). Non-finite numbers are an error.
function canon(value) {
  if (value === null) return 'null';
  if (value === true) return 'true';
  if (value === false) return 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('inline_playground: non-finite number in compiler output');
    }
    const pinned = Math.round(value * 1e6) / 1e6;
    return String(pinned);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canon).join(',')}]`;
  if (typeof value === 'object') {
    const items = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canon(value[k])}`);
    return `{${items.join(',')}}`;
  }
  throw new Error(`inline_playground: uncanonicalizable value ${String(value)}`);
}

function compileOnce() {
  let result;
  try {
    result = compileStoryScript(source);
  } catch (err) {
    fail(`${storyPath}: inline compiler threw: ${err.message}`);
  }
  if (!result || typeof result !== 'object' || !('story' in result) || !('errors' in result)) {
    fail(`${storyPath}: compileStoryScript returned an unrecognised result shape`);
  }
  return result;
}

// The page's errors list is all-blocking (story is null whenever it
// is non-empty), so every entry maps to severity "error" in the
// wrapped result the comparator consumes.
function diagnosticsOf(result) {
  const errors = Array.isArray(result.errors) ? result.errors : [];
  return errors.map((d) => ({
    severity: 'error',
    line: typeof d?.line === 'number' ? d.line : 0,
    message: typeof d?.message === 'string' ? d.message : String(d),
  }));
}

const first = compileOnce();
const second = compileOnce();

// Determinism (PARITY-INLINE law 5): two compiles in fresh state
// must agree byte-for-byte, story and diagnostics alike — a page
// compiler leaking state between compiles fails even if the first
// output matched.
try {
  const firstCanon = canon({
    story: first.story ?? null,
    diagnostics: diagnosticsOf(first),
  });
  const secondCanon = canon({
    story: second.story ?? null,
    diagnostics: diagnosticsOf(second),
  });
  if (firstCanon !== secondCanon) {
    fail(`${storyPath}: nondeterministic inline compile`);
  }
} catch (err) {
  fail(`${storyPath}: ${err.message}`);
}

const diagnostics = diagnosticsOf(first);
const story = first.story ?? null;
if (!story && diagnostics.length === 0) {
  // Neither an acceptance nor a rejection: a compiler malfunction,
  // not a verdict — fail loudly rather than emit an empty result.
  fail(`${storyPath}: compilation produced no story and no diagnostics`);
}

process.stdout.write(`${JSON.stringify({ story, diagnostics })}\n`);
