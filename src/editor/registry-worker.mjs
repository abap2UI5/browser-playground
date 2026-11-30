// @ts-check
// The registry worker: abaplint, the corpus and the transpiler, on a thread of
// their own.
//
// Parsing the corpus is the largest single cost between opening the page and
// an app on screen - two seconds on a desk, eight on a phone - and it used to
// run on the page's thread, yielding every frame so the page could paint, in
// front of everything else the page wanted that thread for: Monaco's own
// start, the chunks landing, the first render of the editor. Here it runs
// beside all of that. The corpus is fetched from here too, so its JSON is
// parsed off the page as well.
//
// What crosses the thread is exactly what src/editor/registry.mjs exports to
// the page, as messages: {id, op, args} in, {id, ok, value} or {id, ok: false,
// error} out, plus three the worker sends on its own - "corpus" when the JSON
// has landed, "progress" while the parse runs, "failed" when the worker could
// not get as far as being asked anything. Everything in between is plain LSP
// objects and strings, which structured cloning copies as they are.
import * as core from "./registry-core.mjs";
import { compile } from "./transpile-core.mjs";
import * as lint from "./lint-core.mjs";
import { isAbapFile } from "./files.mjs";

const post = (message) => self.postMessage(message);

// Fetched the moment the worker starts - before the page has said anything,
// because nothing about the corpus depends on the page. Relative to this
// script, which is served from the same directory as the corpus.
//
// A page that shows no editor names its worker "slim" (the inline script in
// src/shell/index.html): it is handed the corpus without method bodies
// (tools/slim-corpus.mjs), which is all a check and a compile read and less
// than half the parse. Where that file cannot be had - a deploy half way, a
// cache of the build before it existed - the whole corpus answers, as it
// always did.
const slim = self.name === "slim";
const fetchCorpus = (file) =>
  fetch(new URL(`./${file}`, self.location.href)).then((response) => {
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    return response.json();
  });
const corpusReady = slim ? fetchCorpus("corpus-slim.json").catch(() => fetchCorpus("corpus.json")) : fetchCorpus("corpus.json");
corpusReady.then(
  () => post({ type: "corpus" }),
  (e) => post({ type: "failed", error: describe(e) }),
);

// And the abap2UI5 linter's chunk, asked for in the same breath so it
// downloads beside the corpus and is evaluated when it lands, between two
// objects of the parse. Heard here: the page waits on it through the
// loadLinter op and reports a failure there.
const linterReady = lint.loadLinter();
linterReady.catch(() => {});

// The files the editor holds, handed over when the page knows them - which
// for a ?src= link is two round trips to GitHub later. The parse does not
// wait for them: the corpus is parsed against itself, and these are added
// incrementally afterwards (see buildRegistry in registry-core.mjs).
let resolveFiles;
const filesReady = new Promise((resolve) => {
  resolveFiles = resolve;
});

const progress = (done, total) => post({ type: "progress", done, total });

/** @type {{ key: string, result: any } | undefined} */
let lastCompile;

const OPS = {
  async build({ settings }) {
    if (settings) core.useAbaplintSettings(settings);
    const corpus = await corpusReady;
    await core.buildRegistry(corpus, filesReady, progress);
    return {
      rules: core.allRuleNames(),
      names: core.corpusObjectNames(),
      legend: core.semanticTokensLegend(),
    };
  },
  files(files) {
    resolveFiles(files);
  },
  // One analysis of what is open: the registry brought in line with the
  // editor, then everything abaplint has to say about each file and how much
  // of that it could fix itself - one run of the rules for all of it - and
  // the abap2UI5 linter's answer per file beside it (lint-core.mjs): the
  // findings, their fixable count, the views they came from.
  analyse(files) {
    core.updateFiles(files);
    const told = core.analyseFiles(files);
    told.lint = {};
    // ABAP only: a table's XML and its rows hold no view to lint.
    for (const file of files) if (isAbapFile(file.name)) told.lint[file.name] = lint.lintFor(file.source);
    return told;
  },
  loadLinter() {
    return linterReady;
  },
  lintSettings(settings) {
    lint.useLinterSettings(settings);
  },
  lintFix(source) {
    return lint.applyLinterFixes(source);
  },
  controlInfo(name) {
    return lint.controlInfo(name);
  },
  applyFixes(files) {
    return core.applyAbaplintFixes(files);
  },
  format(files) {
    return core.formatFiles(files);
  },
  symbols(name) {
    return core.documentSymbols(name);
  },
  // Every language-server question comes with the files as the editor has
  // them - but not every file with its text: one the worker was sent under
  // the same version before comes as `{ name, version }` alone (the client
  // half is in src/editor/providers.mjs). A version this worker does not
  // hold - a fresh worker, a text that moved under it through another door
  // - is answered with `needsText`, the names to send in full, and the
  // client asks again; so a restarted worker costs one extra round trip and
  // never a stale answer.
  ls(method, params, files) {
    if (files) {
      const needsText = files.filter((f) => f.source === undefined && !core.holdsVersion(f.name, f.version)).map((f) => f.name);
      if (needsText.length > 0) return { needsText };
      core.updateFiles(files);
    }
    return core.languageServer(method, params);
  },
  // The same files under the same options compile to the same JavaScript:
  // Run pressed again, Restart on the AI Agent, a run_app after a turn that
  // changed nothing - each paid the whole compile (300 ms for four classes)
  // for the answer it had just been given. One answer is kept, for the
  // whole set: a class's output depends on the classes beside it, so a memo
  // per file would be a guess. A refused compile is not kept.
  async compile(files, options) {
    const key = JSON.stringify([files, options ?? null]);
    if (lastCompile?.key === key) return lastCompile.result;
    lastCompile = undefined;
    const result = await compile(files, options);
    lastCompile = { key, result };
    return result;
  },
  validateSettings(next) {
    core.validateSettings(next);
  },
  async applySettings(next) {
    lastCompile = undefined;
    await core.applyAbaplintSettings(next, progress);
  },
};

// What has to wait while the whole corpus is being parsed - the build, or an
// applied abaplint configuration, which yields between objects so progress
// can be reported. An analysis arriving in one of those yields called
// registry.parse( ) itself and parsed every object still dirty in one
// blocking go: seconds with the progress frozen. Behind `busy` it waits for
// the parse that is already under way instead. `files` is not on the list -
// the build waits for it.
const WAITS = new Set(["analyse", "applyFixes", "format", "symbols", "ls", "compile", "lintFix"]);
let busy = Promise.resolve();

self.addEventListener("message", async (event) => {
  const { id, op, args } = event.data ?? {};
  try {
    if (WAITS.has(op)) await busy.catch(() => {});
    const fn = OPS[op];
    if (fn === undefined) throw new Error(`The registry worker has no operation called ${op}.`);
    const running = fn(...(args ?? []));
    if (op === "build" || op === "applySettings") busy = Promise.resolve(running);
    const value = await running;
    post({ id, ok: true, value });
  } catch (e) {
    post({ id, ok: false, error: describe(e) });
  }
});

// An error as fields, because an Error does not cross the thread with its
// name and stack intact in every browser. `problems` is the transpiler's
// list of what it refused, with a file and a line each - see
// transpile-core.mjs.
function describe(e) {
  return {
    name: e?.name,
    message: String(e?.message ?? e),
    stack: typeof e?.stack === "string" ? e.stack : "",
    problems: Array.isArray(e?.problems) ? e.problems : undefined,
  };
}
