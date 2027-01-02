// The measurement's summary (tools/docs-examples-summary.mjs): a Playwright
// JSON report read into "n of m started" and a row per failure.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { summarise, testsOf } from "../../tools/docs-examples-summary.mjs";

const REPORT = {
  suites: [{
    title: "docs-examples.spec.js",
    specs: [],
    suites: [{
      title: "",
      specs: [
        { title: "00 cookbook/a.md :: zcl_a", tests: [{ results: [{ status: "passed" }] }] },
        { title: "01 cookbook/b.md :: zcl_b", tests: [{ results: [{ status: "failed", error: { message: "\u001b[31mthe app frame | never showed anything\u001b[39m\nstack" } }] }] },
      ],
    }],
  }],
};

test("every test in the report is found, nested or not", () => {
  const tests = testsOf(REPORT);
  assert.deepEqual(tests.map((t) => [t.title, t.ok]), [["00 cookbook/a.md :: zcl_a", true], ["01 cookbook/b.md :: zcl_b", false]]);
});

test("the summary counts, names the failing page, and escapes the table", () => {
  const { markdown, ok } = summarise(testsOf(REPORT));
  assert.equal(ok, false);
  assert.match(markdown, /^### Documentation examples: 1 of 2 started/);
  assert.match(markdown, /\| 01 cookbook\/b\.md :: zcl_b \| the app frame \\\| never showed anything \|/);
  assert.ok(!markdown.includes("\u001b"));
});

test("an empty report is not a green one", () => {
  assert.equal(summarise(testsOf({})).ok, false);
  assert.equal(summarise([{ title: "x", ok: true, error: "" }]).ok, true);
});

// Compared as `file://${argv[1]}`, the script never recognised itself under a
// path with a space in it: it printed nothing and exited 0, which reads as
// every example having started.
test("run from a folder with a space in its name it still reports", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "docs examples "));
  try {
    const script = path.join(folder, "summary.mjs");
    fs.copyFileSync(new URL("../../tools/docs-examples-summary.mjs", import.meta.url), script);
    const run = spawnSync(process.execPath, [script, path.join(folder, "none.json")], { encoding: "utf8" });
    assert.match(run.stdout, /0 of 0 started/);
    assert.equal(run.status, 1);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
