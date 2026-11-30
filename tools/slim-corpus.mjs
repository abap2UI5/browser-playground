// The corpus without its method bodies: what a page with no editor checks
// and compiles against.
//
// The registry needs every object of abap2UI5 and open-abap to resolve the
// types of the class it is about to run - and of those objects only their
// DEFINITIONS: the framework itself was compiled at build time and is
// already running (src/editor/transpile-core.mjs compiles the reader's
// objects and nothing else). The bodies are in the corpus for the one thing
// that reads them, the editor, where reading the framework is the playground
// (AGENTS.md, "Deliberate limits").
//
// A page that shows no editor - `?view=app` and `?view=full`, which is every
// Run button in the documentation, and the AI Agent - pays for them all the
// same: they are 60% of the download and of the parse, and the parse is the
// largest single cost between opening the page and an app on screen
// (docs/design/load-time.md). Measured 2026-11-30 on the published corpus,
// Node 22, three runs each: 2.67 MB / 524 KB gzip / 750-1300 ms whole,
// 1.3 MB / 210 KB / 280-340 ms without the bodies.
//
// What goes is the text between METHOD and ENDMETHOD, in a class and in its
// local classes; both lines stay, so every method is still implemented and
// abaplint has nothing to say about the class. Line numbers do not survive,
// and nothing on those pages shows one of the corpus's.
const BODY = /^([ \t]*METHOD[ \t]+[^.\n]+\.)[\s\S]*?^([ \t]*ENDMETHOD[ \t]*\.)/gim;

export function slimSource(name, source) {
  if (!/\.clas(?:\.locals_imp)?\.abap$/.test(name)) return source;
  return source.replace(BODY, "$1\n$2");
}

/** @param {Record<string, string>} files */
export function slimCorpus(files) {
  return Object.fromEntries(Object.entries(files).map(([name, source]) => [name, slimSource(name, source)]));
}
