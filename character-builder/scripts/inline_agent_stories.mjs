// storyforge / character-builder — agent-stories INLINE compiler CLI.
// CI-GREEN — run 47991309057
//
// Usage:
//   node scripts/inline_agent_stories.mjs <file.story>
//
// SPEC-INLINE (Batch 21): examples/agent-stories.html carries its own
// self-contained inline DSL compiler, compileStoryScript(text), which
// historically drifted behind the canonical src/ compiler. This
// harness puts that inline compiler under gate: it compiles a .story
// script with the PAGE's compiler — not the src/ one — and prints ONE
// JSON compile result on stdout:
//   {"story": <StorySpec|null>, "diagnostics": [{severity, line,
//   message}, ...]}
// exiting 0 for every compile outcome (accept or reject), in the
// contract scripts/compare_inline.py consumes: the comparator
// canonicalises the emitted story and the fixture expectedStory and
// requires byte equality; for error scripts it requires story ==
// null with at least one error diagnostic. compileStoryScript
// collects ALL diagnostics and returns { story, errors } (errors:
// [{ line, message }], story null whenever errors is non-empty); the
// page's errors list is all-blocking, so each entry is mapped to
// severity "error". Compilation runs TWICE and the two results must
// agree (the PARITY-INLINE determinism law). Usage, file-read,
// extraction, compiler-throw and nondeterminism failures are
// harness-level failures: stderr message, exit 1, nothing on
// stdout — gate failures, not compile verdicts.
//
// APPROACH — extraction, not re-implementation:
//   1. Read examples/agent-stories.html and lift out the
//      <script type="module"> block verbatim (asserted to contain
//      `function compileStoryScript`). The importmap block is not
//      used; the page has exactly one module script.
//   2. Rewrite its single import — `import * as THREE from 'three'`
//      — to a generated ./three-stub.mjs in a scratch dir. THREE is
//      a RENDER dependency only: the compiler (lines from
//      compileStoryScript through the sampler) never touches it, but
//      the module's top-level player boot constructs a
//      WebGLRenderer/OrthographicCamera, so the stub must exist and
//      be permissive. The stub exports every THREE.* member the page
//      names, each a constructor returning one universal no-op proxy
//      (any property read / call / construct returns the proxy;
//      Symbol.toPrimitive yields 0), plus DoubleSide as a constant.
//   3. Append `export { compileStoryScript };` — the entry point is
//      a top-level function declaration in the module, so the export
//      binds it without editing any page code.
//   4. Install the import-time DOM surface on globalThis BEFORE the
//      dynamic import, because the boot code runs at module scope:
//        - document.getElementById (ten elements: stageWrap,
//          stageCanvas, playBtn, scrubber, timeReadout, scriptBox,
//          compileBtn, diagnostics, sourceNote, captionBar) ->
//          permissive FakeElement stubs (style/dataset objects,
//          addEventListener/append/focus/querySelector(All) no-ops);
//        - document.createElement / createTextNode /
//          querySelectorAll (-> []) / querySelector (-> null) /
//          activeElement (null);
//        - fetch -> a REJECTING stub. The boot calls
//          selectStory('morning-shift'), which fetches the story
//          file; the rejection lands in the page's own catch and
//          takes its paste-fallback path against the stub elements —
//          exactly the file:// failure mode the page is built for.
//          No network is ever touched.
//        - requestAnimationFrame -> a no-op that NEVER invokes its
//          callback (the boot's tick() reschedules itself; invoking
//          it would loop) and cancelAnimationFrame likewise;
//        - window -> globalThis, defensively (the module does not
//          reference it today).
//      Nothing the boot does can reach the compiler's results: the
//      harness calls compileStoryScript itself, on the argv file.
//   5. Import the rewritten module from a per-run scratch dir under
//      os.tmpdir() (removed afterwards), call compileStoryScript
//      with the script text (twice — determinism), and emit the
//      wrapped JSON compile result per the contract above.
//
// The page file is never modified; the scratch copies live only for
// the duration of the run.

import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PAGE_PATH = join(root, 'examples', 'agent-stories.html');
// The page compiler's entry point (see APPROACH step 3).
const ENTRY_NAME = 'compileStoryScript';

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

const args = process.argv.slice(2);
if (args.length !== 1) {
  fail('usage: node scripts/inline_agent_stories.mjs <file.story>');
}
const scriptPath = args[0];

let source;
try {
  source = readFileSync(scriptPath, 'utf8');
} catch (err) {
  fail(`${scriptPath}: error: cannot read file: ${err.message}`);
}

// --- Step 1+2: extract the module script and rewrite the THREE import.
let pageHtml;
try {
  pageHtml = readFileSync(PAGE_PATH, 'utf8');
} catch (err) {
  fail(`inline_agent_stories: cannot read ${PAGE_PATH}: ${err.message}`);
}
const moduleOpen = pageHtml.indexOf('<script type="module">');
if (moduleOpen === -1) {
  fail('inline_agent_stories: no <script type="module"> block in agent-stories.html');
}
const moduleStart = moduleOpen + '<script type="module">'.length;
const moduleEnd = pageHtml.indexOf('</script>', moduleStart);
if (moduleEnd === -1) {
  fail('inline_agent_stories: unterminated module script in agent-stories.html');
}
let moduleSource = pageHtml.slice(moduleStart, moduleEnd);
if (!moduleSource.includes(`function ${ENTRY_NAME}`)) {
  fail(`inline_agent_stories: module script does not define ${ENTRY_NAME}`);
}
if (!/from\s+['"]three['"]/.test(moduleSource)) {
  fail("inline_agent_stories: module script has no `from 'three'` import to rewrite");
}
moduleSource = moduleSource.replace(
  /from\s+['"]three['"]/,
  "from './three-stub.mjs'",
);
// Step 3: bind the entry point as an export of the scratch copy.
moduleSource += `\nexport { ${ENTRY_NAME} };\n`;

// The THREE stub: every member the page names, over one universal
// no-op proxy. Render-only; the compiler never calls into it.
const THREE_STUB = `// Generated by scripts/inline_agent_stories.mjs — permissive THREE
// stand-in for the extraction harness. Any property read, call or
// construct returns the same proxy; numeric coercion yields 0.
const anyStub = new Proxy(function () {}, {
  get(target, prop) {
    if (prop === Symbol.toPrimitive) return () => 0;
    if (prop === 'then') return undefined; // never a thenable
    return anyStub;
  },
  apply() { return anyStub; },
  construct() { return anyStub; },
  set() { return true; },
});
class Stub {
  constructor() { return anyStub; }
}
export {
  Stub as Box3,
  Stub as BufferAttribute,
  Stub as BufferGeometry,
  Stub as CircleGeometry,
  Stub as Color,
  Stub as Group,
  Stub as Line,
  Stub as LineBasicMaterial,
  Stub as LineLoop,
  Stub as Mesh,
  Stub as MeshBasicMaterial,
  Stub as OrthographicCamera,
  Stub as Scene,
  Stub as Shape,
  Stub as ShapeGeometry,
  Stub as Vector3,
  Stub as WebGLRenderer,
};
export const DoubleSide = 2;
export default anyStub;
`;

// --- Step 4: the import-time DOM/fetch/rAF surface.
class FakeElement {
  constructor() {
    this.style = {};
    this.dataset = {};
    this.children = [];
    this.value = '';
    this.textContent = '';
    this.innerHTML = '';
    this.className = '';
    this.placeholder = '';
    this.max = '';
    this.hidden = false;
    this.classList = {
      toggle() {},
      add() {},
      remove() {},
      contains() { return false; },
    };
  }
  addEventListener() {}
  removeEventListener() {}
  append(...kids) { this.children.push(...kids); }
  querySelectorAll() { return []; }
  querySelector() { return null; }
  focus() {}
  remove() {}
}
const elementsById = new Map();
globalThis.document = {
  getElementById(id) {
    if (!elementsById.has(id)) elementsById.set(id, new FakeElement());
    return elementsById.get(id);
  },
  createElement() { return new FakeElement(); },
  createTextNode(text) { return { textContent: String(text) }; },
  querySelectorAll() { return []; },
  querySelector() { return null; },
  activeElement: null,
};
globalThis.window = globalThis;
globalThis.fetch = () =>
  Promise.reject(
    new Error('inline_agent_stories: fetch is stubbed (the harness runs offline)'),
  );
globalThis.requestAnimationFrame = () => 0; // never invoked: tick() reschedules itself
globalThis.cancelAnimationFrame = () => {};

// --- Step 5: import the scratch module and call the entry point.
const scratch = mkdtempSync(join(tmpdir(), 'storyforge-inline-agent-stories-'));
let compileFn;
try {
  writeFileSync(join(scratch, 'three-stub.mjs'), THREE_STUB);
  writeFileSync(join(scratch, 'page-module.mjs'), moduleSource);
  const mod = await import(pathToFileURL(join(scratch, 'page-module.mjs')).href);
  compileFn = mod[ENTRY_NAME];
} catch (err) {
  fail(`inline_agent_stories: cannot load the extracted page module: ${err.message}`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
if (typeof compileFn !== 'function') {
  fail(`inline_agent_stories: extracted module exports no ${ENTRY_NAME} function`);
}

// Canonical JSON text: object keys sorted recursively, arrays kept
// in order, undefined-valued keys dropped — used for the
// determinism comparison below (the comparator re-canonicalises
// the emitted story with its own canon; this one only needs to be
// stable within the harness).
function canonicalise(value) {
  if (Array.isArray(value)) return value.map(canonicalise);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) {
      if (value[key] !== undefined) out[key] = canonicalise(value[key]);
    }
    return out;
  }
  return value;
}

// The page's errors list is all-blocking (story is null whenever it
// is non-empty), so every entry maps to severity "error" in the
// wrapped result the comparator consumes.
function diagnosticsOf(result) {
  const errors = Array.isArray(result.errors) ? result.errors : [];
  return errors.map((e) => ({
    severity: 'error',
    line: e && typeof e.line === 'number' ? e.line : 0,
    message: e && typeof e.message === 'string' ? e.message : String(e),
  }));
}

// The page compiler collects ALL diagnostics and returns them (no
// throw, no partial story). A throw is still handled: it is a
// harness-level failure, reported like the other CLI failures.
function compileOnce() {
  try {
    const result = compileFn(source);
    if (!result || typeof result !== 'object' || !Array.isArray(result.errors)) {
      fail('inline_agent_stories: compileStoryScript returned an unrecognised result shape');
    }
    return result;
  } catch (err) {
    fail(`${scriptPath}: error: page compiler threw: ${err.message}`);
  }
}

const first = compileOnce();
const second = compileOnce();

// Determinism (PARITY-INLINE law 5): two compiles in fresh state
// must agree, story and diagnostics alike.
const firstCanon = JSON.stringify(
  canonicalise({ story: first.story ?? null, diagnostics: diagnosticsOf(first) }),
);
const secondCanon = JSON.stringify(
  canonicalise({ story: second.story ?? null, diagnostics: diagnosticsOf(second) }),
);
if (firstCanon !== secondCanon) {
  fail('inline_agent_stories: nondeterministic inline compile');
}

const diagnostics = diagnosticsOf(first);
const story = first.story ?? null;
if (!story && diagnostics.length === 0) {
  // Neither an acceptance nor a rejection: a compiler malfunction,
  // not a verdict — fail loudly rather than emit an empty result.
  fail('inline_agent_stories: compilation produced no story and no diagnostics');
}

process.stdout.write(`${JSON.stringify({ story, diagnostics })}\n`);
