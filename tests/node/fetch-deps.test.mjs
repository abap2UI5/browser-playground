import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { expect } from "./expect.mjs";

// tools/fetch-deps.mjs in a tree of its own, with GitHub answered by a
// directory that is not there - so nothing here touches the network.

const TOOLS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "tools");

test("--latest with upstream out of reach keeps the clones it has, and says why", () => {
  const tree = fs.mkdtempSync(path.join(os.tmpdir(), "fetch deps "));
  try {
    fs.mkdirSync(path.join(tree, "tools"));
    for (const name of ["fetch-deps.mjs", "fetch-text.mjs"]) fs.copyFileSync(path.join(TOOLS, name), path.join(tree, "tools", name));
    const clone = path.join(tree, "deps", "abap2ui5");
    fs.mkdirSync(clone, { recursive: true });
    execFileSync("git", ["init", "--quiet"], { cwd: clone });
    fs.writeFileSync(path.join(clone, "README.md"), "a clone that took minutes");

    const run = spawnSync(process.execPath, [path.join(tree, "tools", "fetch-deps.mjs"), "--latest"], {
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_CONFIG_COUNT: "1",
        GIT_CONFIG_KEY_0: `url.file://${path.join(tree, "nowhere").replaceAll(" ", "%20")}/.insteadOf`,
        GIT_CONFIG_VALUE_0: "https://github.com/",
      },
    });
    expect(run.status).toBe(1);
    expect(fs.existsSync(path.join(clone, "README.md")), "the clone is still there").toBe(true);
    // Git's own sentence, not "Command failed: git ls-remote ...".
    expect(run.stderr).toMatch(/ERROR abap2ui5 - fatal: /);
  } finally {
    fs.rmSync(tree, { recursive: true, force: true });
  }
});
