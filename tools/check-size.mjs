#!/usr/bin/env node
// A budget for what the playground weighs, and for what it asks of the browser
// it opens in.
//
// The page is big by nature - it carries a whole ABAP runtime, a whole UI5, and
// a compiler - so "big" is not the thing to guard against. What is worth
// catching is a change that makes it bigger without anyone noticing: a stray
// import that drags a second copy of abaplint into the page bundle, a corpus
// that stopped being filtered, a UI5 build that stopped being trimmed.
//
// The numbers are the measured sizes with a little room above them, not
// aspirations - close enough that a stray import shows up as red rather than
// as a number nobody looks at. Raising one is fine - it is a line in a commit
// that says the cost was accepted, which is the whole point.
//
// The second budget is not a size. Starting the playground parses nine hundred
// ABAP objects with abaplint, whose statement parser is a tree of recursive
// combinators - so one long enough statement is a stack deep enough to end the
// page, and how deep is too deep is not the same number in every browser.
// tools/build-site.mjs has the story of the phone that found this.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");

const MB = 1024 * 1024;

// How many samples the index holds, counted from the index this run measures.
// The note under its budget used to say "800 samples" in a string literal,
// beside a dialog and a page that counted the file and said 804 and 813: three
// numbers for one list, and the one written by hand was the one that was
// wrong. Unknown where there is no index to count - this is a size report,
// and a missing file is the size check's to fail, not this line's.
function samplesIndexed() {
  try {
    const entries = JSON.parse(fs.readFileSync(path.join(DIST, "samples", "apps.json"), "utf8")).entries;
    return Array.isArray(entries) ? `${entries.length} samples` : "no entries";
  } catch {
    return "not counted";
  }
}

// Everything a visitor downloads before the playground is usable. These are the
// ones measured compressed, because that is what travels.
//
// The page bundle is several files - assets/shell.mjs and the chunks esbuild
// split off it, whose names carry a hash - so that entry is a pattern, and
// the budget is over their sum: a chunk is still a download, and a module
// that moved from the entry into a chunk has not gotten any smaller.
const TRANSFERRED = [
  /* 1.15 -> 1.20 MB with monaco-editor 0.58.0 (dependabot group bump,
   * 2026-12-01): 1.16 MB compressed, 4.31 MB uncompressed. */
  { file: "assets/*.mjs", limit: 1.20 * MB, note: "Monaco" },
  /* The shell on its own - what every page evaluates before anything is on
   * screen. The AI rooms, the samples browser, the Share dialog and every
   * sample but the default one are chunks (src/shell/main.mjs says which and
   * why), so a module that drifts back into the entry shows here where the
   * sum above would hide it. 0.0415 MB rather than 0.04 since the help on
   * `?` (help.mjs) and the command palette's Ctrl+K (palette-commands.mjs)
   * joined it, 0.45 KB together: the shell sat 8 bytes under 0.04 MB, and
   * what they need to work on a page whose startup failed - the dialog, the
   * key - has to be in the entry. The palette itself, its commands and the
   * key table are chunks (palette.mjs, help-keys.mjs). 0.0425 MB since the
   * reader's work is kept where it used to be dropped - a file removed, the
   * draft a link or another tab writes over, the picks before the last
   * (files-ui.mjs, persistence.mjs, drafts.mjs), 0.6 KB together: all of it
   * has to have happened by the time the next keystroke is stored, so none
   * of it can wait for a chunk. 0.044 MB with the round of fixes that came
   * with it (view edit, the menus' keys, links that bring a superclass): no
   * module joined the entry, twenty of them grew by 50 to 900 bytes. */
  { file: "assets/shell.mjs", limit: 0.044 * MB, note: "the shell itself, on every page" },
  /* The stylesheets, apart on purpose: shell.css is on every page and
   * Monaco's only where an editor is drawn (index.html's inline script links
   * it; monacoCssPlugin in tools/esbuild-plugins.mjs keeps it out of
   * shell.css, where esbuild would fold it). A budget on each rather than on
   * the sum, because the sum is what hid Monaco's 150 KB in shell.css. */
  { file: "assets/pilot.css", limit: 0.007 * MB, note: "AI Agent only" },
  { file: "assets/shell.css", limit: 0.015 * MB, note: "the shell's own stylesheet, on every page" },
  { file: "assets/monaco-editor-*.css", limit: 0.03 * MB, note: "Monaco's stylesheet, where the editor is shown" },
  /* The worker's bundle and the linter's beside it: the abap2UI5 linter
   * moved here from the page's chunks when it moved off the page's thread,
   * and the budget moved with it - 0.15 MB out of the page's, into the
   * worker's.
   *
   * 0.85 -> 0.95 MB with linter 0.10.0: lint.mjs went from 0.16 to 0.26 MB
   * compressed (measured over this tree, 171,026 -> 269,243 bytes). The
   * linter kept a rule per file (lib/rules/), and each rule carried its
   * card - summary, detail, example, remedy, fix note: 0.07 MB compressed of
   * prose for 181 rules, which `./check` reached and nothing here shows.
   *
   * 0.95 -> 0.85 MB with linter 0.11.0, back where it was: the cards are
   * files of their own beside each rule that only `./rule-docs` imports, so
   * lint.mjs is 192,270 bytes (0.18 MB) and the two files together 832,721
   * (0.79 MB, registry.mjs 640,451). What 0.11.0 still adds over 0.9.0 is
   * 0.10.0's new rules.
   *
   * 0.85 -> 0.88 MB with linter 0.13.0 on transpiler 2.14.35: 892,473 bytes
   * (0.851 MB) - lint.mjs 210,344 (0.11.0: 192,270; 0.12/0.13 added
   * removed-api with its vendored deprecations table and the rules that
   * read a client-> call on frozen-builder classes), registry.mjs 682,129
   * (640,451 before the transpiler and abaplint moved). 1.1 KB over the old
   * line; the new one leaves room for a patch release, not for a minor.
   *
   * 0.88 -> 0.92 MB with abaplint 2.120.123 and transpiler 2.14.41
   * (dependabot group bump, 2026-12-01): the build sat at the 0.88 line,
   * 4.12 MB uncompressed.
   *
   * 0.92 -> 0.96 MB with abaplint 2.120.142 and transpiler 2.15.1: 968,800
   * bytes (0.924 MB) - registry.mjs 758,456 (682,129 before), lint.mjs
   * unchanged at 210,344; 4.29 MB uncompressed.
   *
   * 0.96 -> 1.04 MB with abaplint 2.120.156 and transpiler 2.15.8
   * (2027-01-01): 1,060,353 bytes (1.011 MB) - registry.mjs 845,386,
   * lint.mjs 214,967; 4.67 MB uncompressed. The build on 2.120.149 already
   * sat at the 0.96 line, and the growth is abaplint's own: one copy of
   * @abaplint/core in the tree before and after, its published package
   * 5.79 -> 6.27 MB unpacked between 2.120.149 and 2.120.155. */
  { file: "editor/*.mjs", limit: 1.04 * MB, note: "abaplint, the transpiler and the abap2UI5 linter, in the registry worker" },
  { file: "runtime/framework.mjs", limit: 0.8 * MB, note: "abap2UI5 and open-abap, transpiled" },
  /* 0.60 until the pin bump to abap2UI5@4e0f3a01: the framework grew by
   * z2ui5_cl_ui5_llm_guide (a thousand lines) and the corpus to 0.61 MB.
   * The corpus ships whole on purpose (AGENTS.md, "Deliberate limits"), so
   * the budget moved rather than the class. */
  { file: "editor/corpus.json", limit: 0.65 * MB, note: "the ABAP sources the editor checks against" },
  /* The corpus of the pages that show no editor (tools/slim-corpus.mjs):
   * 0.21 MB when it was added. A budget so that a pattern that quietly stops
   * matching - the bodies back in - fails here and not as a slower page. */
  { file: "editor/corpus-slim.json", limit: 0.3 * MB, note: "the same without method bodies, for the pages without an editor" },
  { file: "runtime/sql-wasm.wasm", limit: 0.4 * MB, note: "SQLite" },
  /* The sample index is its own wait: nobody downloads it to write ABAP.
   * Budgeted because it is the one file here that grows with the corpus - a sample added in any of the three repositories adds a row - and
   * it is what stands between opening the page and seeing a list. It
   * compresses hard: it is 800-odd near-identical objects. */
  { file: "samples/apps.json", limit: 0.15 * MB, note: `the sample catalogue's index, ${samplesIndexed()}` },
  /* The bar's search box, as the 404 loads it. What it searches is not in
   * here: the index is fetched from the documentation's deployment, and only
   * once somebody types. */
  { file: "samples/search.mjs", limit: 0.012 * MB, note: "the search box in the bar" },
];

// The whole site. Most of it is UI5, which is fetched a bundle at a time and
// never downloaded whole - so this guards the Pages artifact, not the visitor.
//
// It moved from 200 MB when every line of every printed class got an id and a
// numbered link (#L42 and #L42-L58 on a sample's page,
// docs/design/sample-catalogue.md says why):
// 191,000 lines of markup is 16 MB, and the sample pages went from 39 MB to
// 55. That is the accepted cost, written here as this file asks for it to be -
// deliberately, in the commit that spends it - and what is left above it is
// room for the sample corpus to keep growing, not for the next feature to
// land unmeasured.
const TOTAL_LIMIT = 220 * MB;

// How much JavaScript stack the boot parse is allowed to want. Measured: the
// shipped corpus needs a little over 130 KB, and needed more than 610 KB while
// abap2UI5's generated frontend was still in it. Node and Chrome hand out a
// little under a megabyte, mobile Safari less - so this is set where a change
// that costs several times more fails here rather than on somebody's phone,
// which is the only place the last one was reported from.
const STACK_BUDGET_KB = 256;

// The budget is checked by doing the thing: this file re-runs itself with that
// much stack and parses the corpus the way boot( ) does - the same registry,
// the same rules, out of the same dist/ the tests run against - so what is
// measured is the playground rather than a model of it.
if (process.argv[2] === "--parse-corpus") {
  const { buildRegistry } = await import(new URL("../src/editor/registry-core.mjs", import.meta.url));
  const corpus = JSON.parse(fs.readFileSync(path.join(DIST, "editor", "corpus.json"), "utf8"));
  await buildRegistry(corpus, Promise.resolve([]), () => {});
  process.exit(0);
}

const size = (p) => fs.statSync(p).size;
const gzipped = (p) => zlib.gzipSync(fs.readFileSync(p), { level: 9 }).length;
const mb = (n) => `${(n / MB).toFixed(2)} MB`;

let failed = false;

// The files a TRANSFERRED entry names: the one file, or - for a pattern with
// a `*` in its base name - every file in that directory the pattern matches.
function expand(file) {
  if (!file.includes("*")) return fs.existsSync(path.join(DIST, file)) ? [file] : [];
  const dir = path.dirname(file);
  const pattern = new RegExp(`^${path.basename(file).split("*").map((s) => s.replace(/[.]/g, "\\.")).join(".*")}$`);
  if (!fs.existsSync(path.join(DIST, dir))) return [];
  return fs
    .readdirSync(path.join(DIST, dir))
    .filter((name) => pattern.test(name))
    .sort()
    .map((name) => `${dir}/${name}`);
}

console.log("what a visitor downloads (compressed, as it is served):");
for (const { file, limit, note } of TRANSFERRED) {
  const files = expand(file);
  if (files.length === 0) {
    console.error(`  MISSING  ${file} - the build did not produce it`);
    failed = true;
    continue;
  }
  const actual = files.reduce((n, f) => n + gzipped(path.join(DIST, f)), 0);
  const raw = files.reduce((n, f) => n + size(path.join(DIST, f)), 0);
  const over = actual > limit;
  if (over) failed = true;
  console.log(
    `  ${over ? "OVER   " : "ok     "} ${file.padEnd(26)} ${mb(actual).padStart(9)} of ${mb(limit).padStart(9)}` +
      `   (${mb(raw)} uncompressed, ${note})`,
  );
  if (files.length > 1) {
    for (const f of files) console.log(`           ${f.padEnd(26)} ${mb(gzipped(path.join(DIST, f))).padStart(9)}`);
  }
}

console.log("\nwhat it asks of the browser:");
let stackDetail = "";
let stackOk = true;
try {
  execFileSync(process.execPath, [`--stack-size=${STACK_BUDGET_KB}`, fileURLToPath(import.meta.url), "--parse-corpus"], {
    stdio: ["ignore", "ignore", "pipe"],
  });
} catch (e) {
  stackOk = false;
  failed = true;
  stackDetail = String(e.stderr ?? "")
    .split("\n")
    .find((l) => l.includes("Error"))
    ?.trim() ?? "the parse did not finish";
}
console.log(
  `  ${stackOk ? "ok     " : "OVER   "} the corpus parses in ${STACK_BUDGET_KB} KB of JavaScript stack` +
    (stackOk ? "" : `   (${stackDetail})`),
);
if (!stackOk) {
  console.error(
    "  A statement somewhere in the corpus is deep enough to exhaust the stack. That is a page\n" +
      "  that does not start on a browser with less of one than this machine has - see the\n" +
      "  GENERATED_FRONTEND note in tools/build-site.mjs for the last source of it.",
  );
}

// And what an app-only page downloads of the bundle. ?view=app and
// ?view=full - every demo embedded in the documentation - show no editor,
// and src/editor/editor.mjs imports Monaco dynamically so that such a page
// never fetches it. That is a property of the module graph, so it is checked
// on esbuild's metafile: no Monaco source in the entry or in anything it
// imports statically, and Monaco's chunk reached by a dynamic import alone.
// The number printed beside it is what those pages wait for instead.
console.log("\nwhat an app-only page downloads of it:");
{
  const metafile = JSON.parse(fs.readFileSync(path.join(ROOT, "build", "site.metafile.json"), "utf8"));
  const outputs = metafile.outputs;
  const shell = Object.keys(outputs).find((o) => outputs[o].entryPoint === "src/shell/main.mjs");
  const reached = new Set();
  const stack = [shell];
  while (stack.length > 0) {
    const out = stack.pop();
    if (reached.has(out)) continue;
    reached.add(out);
    for (const { path: to, kind, external } of outputs[out]?.imports ?? []) {
      if (!external && kind === "import-statement" && outputs[to]) stack.push(to);
    }
  }
  const carriesMonaco = (out) => Object.keys(outputs[out].inputs).some((i) => i.includes("node_modules/monaco-editor/"));
  /* And its stylesheet: esbuild gives a dynamically imported chunk's CSS to
   * the entry, so this is the one place that would silently come back. */
  const shellCss = fs.readFileSync(path.join(DIST, "assets", "shell.css"), "utf8");
  if (shellCss.includes("--monaco-monospace-font")) {
    failed = true;
    console.error("  OVER    assets/shell.css carries Monaco's stylesheet again - see monacoCssPlugin in tools/esbuild-plugins.mjs");
  }
  const leaked = [...reached].filter(carriesMonaco);
  const monaco = Object.keys(outputs).find((o) => outputs[o].entryPoint === "src/editor/monaco-editor.mjs");
  const appOnlyBytes = [...reached].reduce((n, o) => n + gzipped(path.join(ROOT, o)), 0);
  /* Monaco's chunk has to carry Monaco, or the line above looks for a name
   * nothing has any more and finds no leak in anything. */
  const ok = leaked.length === 0 && monaco !== undefined && carriesMonaco(monaco) && !reached.has(monaco);
  if (!ok) failed = true;
  console.log(
    `  ${ok ? "ok     " : "OVER   "} the entry and its static imports carry no Monaco` +
      `   (${mb(appOnlyBytes)} compressed for an app-only page; Monaco's chunk ${monaco ? mb(gzipped(path.join(ROOT, monaco))) : "missing"})`,
  );
  if (!ok) {
    console.error(
      `  Monaco reached the app-only page: ${leaked.length ? leaked.join(", ") : "its chunk is imported statically"}.\n` +
        "  src/editor/editor.mjs has to import monaco-editor.mjs dynamically and nothing else may import it at all.",
    );
  }
}

const total = Number(execFileSync("du", ["-sb", DIST]).toString().split("\t")[0]);
const totalOver = total > TOTAL_LIMIT;
if (totalOver) failed = true;
console.log(`\nthe published site: ${mb(total)} of ${mb(TOTAL_LIMIT)} ${totalOver ? "OVER" : "ok"}`);

if (failed) {
  console.error(
    "\ncheck-size: over budget. Either the change is heavier than intended, or the budget in " +
      "tools/check-size.mjs should move - deliberately, in this commit.",
  );
  process.exit(1);
}
