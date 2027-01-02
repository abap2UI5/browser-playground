// A file a document names is a file that is there.
//
// The guidance says "`tests/gist.spec.js` holds it" and a reader - a person,
// or an agent told to read the design doc first - goes to look. Three of
// those had moved to tests/node/ under another name and the sentence stayed:
// the test that holds the rule was not where the rule said. So the documents
// that describe the repository AS IT IS are held to the tree:
//
// - AGENTS.md, README.md, CONTRIBUTING.md and SECURITY.md: every path under
//   src/, tools/, tests/, docs/ and .github/ they put in backticks;
// - docs/design/*.md: the tests they name. A design doc also tells how an
//   area came to be, and names modules that are gone on purpose; a test it
//   says "holds" something is a claim about today.
//
// What is named and not here, deliberately, is in ELSEWHERE with the reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const root = new URL("../../", import.meta.url);
const read = (file) => fs.readFileSync(new URL(file, root), "utf8");
const exists = (file) => fs.existsSync(new URL(file, root));

// [document, path]: named there, and not a file of this tree.
const ELSEWHERE = new Set([
  // The layout editor's copy of src/family/family.mjs, in its repository.
  "AGENTS.md src/family.js",
  // The catalogue's pages and the site memory moved to abap2UI5/samples-site
  // on 2026-10-31; these two documents keep the history of what was built
  // here, tests included ("Now: the catalogue is a site of its own").
  "docs/design/sample-catalogue.md tests/catalogue.spec.js",
  "docs/design/sample-catalogue.md tests/sample-pages.spec.js",
  "docs/design/one-site.md tests/catalogue.spec.js",
  "docs/design/one-site.md tests/site-memory.spec.js",
]);

// `src/shell/main.mjs`, `tests/node/`, `docs/design/<area>.md` - a path in
// backticks. One with a placeholder or a glob in it names a shape, not a file.
const named = (text, roots) => [...text.matchAll(/`((?:\.github|[a-z]+)\/[\w./-]+)`/g)]
  .map((m) => m[1].replace(/[.,:]+$/, ""))
  .filter((p) => roots.some((r) => p.startsWith(`${r}/`)));

const missing = (doc, roots) => [...new Set(named(read(doc), roots))]
  .filter((p) => !exists(p) && !ELSEWHERE.has(`${doc} ${p}`))
  .map((p) => `${doc}: ${p}`);

test("the guidance names files that exist", () => {
  const gone = ["AGENTS.md", "README.md", "CONTRIBUTING.md", "SECURITY.md"]
    .flatMap((doc) => missing(doc, ["src", "tools", "tests", "docs", ".github"]));
  assert.deepEqual(gone, [], "a file moved or went - say where it is now, or list it in ELSEWHERE with the reason");
});

test("a design doc names tests that exist", () => {
  const docs = fs.readdirSync(new URL("docs/design/", root)).filter((f) => f.endsWith(".md")).map((f) => `docs/design/${f}`);
  assert.ok(docs.length > 5, "docs/design/ is where the design docs are");
  const gone = docs.flatMap((doc) => missing(doc, ["tests"]));
  assert.deepEqual(gone, [], "the test moved or went - name the one that holds it now, or list it in ELSEWHERE with the reason");
});

test("ELSEWHERE lists only what is still named and still not here", () => {
  const stale = [...ELSEWHERE].filter((entry) => {
    const [doc, file] = entry.split(" ");
    return exists(file) || !read(doc).includes(`\`${file}\``);
  });
  assert.deepEqual(stale, [], "these are no longer exceptions - take them out of ELSEWHERE");
});
