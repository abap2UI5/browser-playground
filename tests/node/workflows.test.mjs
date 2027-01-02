// What a workflow hands to the code it runs. Every job here runs npm packages
// and fetched sources - upstream.yml whatever upstream's HEAD is today, in a
// job that may write issues - so the checkout leaves no token on the disk for
// them to find, and no text from an event is pasted into a shell script.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const DIR = new URL("../../.github/workflows/", import.meta.url);
const workflows = fs.readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f)).map((name) => ({ name, text: fs.readFileSync(new URL(name, DIR), "utf8") }));

test("no checkout leaves the job's token behind", () => {
  for (const { name, text } of workflows) {
    const checkouts = text.match(/uses: actions\/checkout@/g) ?? [];
    const without = text.match(/uses: actions\/checkout@.*\n(?: +if: .*\n)? +with:\n +persist-credentials: false\n/g) ?? [];
    assert.equal(without.length, checkouts.length, `${name}: a checkout without persist-credentials: false`);
  }
});

test("no event text is expanded inside a script", () => {
  for (const { name, text } of workflows) {
    const lines = text.split("\n");
    let block = -1;
    for (const [i, line] of lines.entries()) {
      const indent = line.search(/\S/);
      if (indent < 0) continue;
      if (block >= 0 && indent <= block) block = -1;
      const key = /^\s*(?:- )?(run|script):/.exec(line);
      if (key) block = line.indexOf(key[1]);
      if (block < 0) continue;
      assert.doesNotMatch(line, /\$\{\{[^}]*\b(github\.(event\b|head_ref|ref_name|actor)|inputs\.)/, `${name}:${i + 1}`);
    }
  }
});
