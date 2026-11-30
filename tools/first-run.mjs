// The default sample, compiled at build time: what lets the first app start
// before the corpus has been parsed.
//
// Between opening the page and an app on screen stands the corpus parse -
// more than a second on a desk, several on a phone (docs/design/load-time.md)
// - and it stands there for one reason: the class in the editor has to be
// checked and compiled against it. For the class every first visit opens on,
// both answers are known when the site is built. So the build compiles the
// default sample the way the page would (the same registry-core.mjs and
// transpile-core.mjs, the plain build and the debug build) and writes the
// result beside the corpus; the page starts the app from it as soon as the
// runtime is up, and the parse goes on behind an app that is already there
// (headStart( ) in src/workbench/run.mjs).
//
// Only what the page itself would have compiled to: the files are in the
// answer, and the page compares them with what the editor holds before it
// uses a byte of it. A sample with unit tests is not written - a run tests
// before it starts, and that order stays the page's.
import fs from "node:fs";
import path from "node:path";

export async function writeFirstRun({ dist, samplesDir, log }) {
  const out = path.join(dist, "editor", "first-run.json");
  const core = await import("../src/editor/registry-core.mjs");
  const { compile } = await import("../src/editor/transpile-core.mjs");
  const samples = JSON.parse(fs.readFileSync(path.join(samplesDir, "index.json"), "utf8"));
  const files = samples[0].files.map((name) => ({ name, source: fs.readFileSync(path.join(samplesDir, name), "utf8") }));
  const corpus = JSON.parse(fs.readFileSync(path.join(dist, "editor", "corpus-slim.json"), "utf8"));
  await core.buildRegistry(corpus, Promise.resolve(files), () => {});
  core.updateFiles(files);
  const errors = Object.values(core.analyseFiles(files).diagnostics ?? {}).flat().filter((d) => d.severity === 1);
  if (errors.length > 0) {
    throw new Error(`build-site: the default sample has abaplint errors - ${errors[0].message}. The page opens on it; fix the pin or the sample list.`);
  }
  const plain = await compile(files);
  const debug = await compile(files, { debug: true });
  if (plain.tests.length > 0) {
    log("first-run.json: not written - the default sample has unit tests, which a run executes before the app");
    return;
  }
  fs.writeFileSync(out, JSON.stringify({ settings: core.abaplintDefaults(), files, plain, debug }));
  log(`first-run.json: ${samples[0].files[0]} compiled ahead (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
}
