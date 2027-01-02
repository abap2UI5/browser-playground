import fs from "node:fs";
import { test } from "node:test";
import { expect } from "./expect.mjs";
import { ON_USE_ENTRIES, precachedChunks } from "../../tools/service-worker.mjs";

// Which of the page bundle's chunks the service worker downloads for every
// visitor (precachedChunks( ), tools/service-worker.mjs): what the shell
// reaches without opening one of the two AI pages.

const load = (path, kind) => ({ path: `dist/assets/${path}.mjs`, kind });
const graph = () => ({
  outputs: {
    "dist/assets/shell.mjs": {
      entryPoint: "src/shell/main.mjs",
      imports: [load("shared", "import-statement"), load("share", "dynamic-import"), load("chat", "dynamic-import"), load("pilot", "dynamic-import")],
    },
    "dist/assets/shared.mjs": { imports: [] },
    "dist/assets/share.mjs": { entryPoint: "src/share/share-dialog.mjs", imports: [load("shared", "import-statement")] },
    "dist/assets/chat.mjs": { entryPoint: "src/ai/chat.mjs", imports: [load("ai-agent", "dynamic-import"), load("rooms", "import-statement")] },
    "dist/assets/ai-agent.mjs": { entryPoint: "src/ai/ai-agent.mjs", imports: [load("sdk", "import-statement")] },
    "dist/assets/pilot.mjs": { entryPoint: "src/pilot/pilot.mjs", imports: [load("pilot-agent", "dynamic-import"), load("rooms", "import-statement")] },
    "dist/assets/pilot-agent.mjs": { entryPoint: "src/pilot/pilot-agent.mjs", imports: [load("sdk", "import-statement")] },
    "dist/assets/rooms.mjs": { imports: [] },
    "dist/assets/sdk.mjs": { imports: [] },
  },
});

test("the AI pages' chunks, and what only they reach, are not precached", () => {
  expect([...precachedChunks(graph())].sort()).toEqual(["assets/share.mjs", "assets/shared.mjs", "assets/shell.mjs"]);
});

test("an AI entry that moved stops the build instead of joining the precache", () => {
  const moved = graph();
  moved.outputs["dist/assets/chat.mjs"].entryPoint = "src/studio/chat.mjs";
  let said = "";
  try {
    precachedChunks(moved);
  } catch (e) {
    said = e.message;
  }
  expect(said).toContain("src/ai/chat.mjs");
});

test("every AI entry left out of the precache is a module of this tree", () => {
  for (const entry of ON_USE_ENTRIES) expect(fs.existsSync(new URL(`../../${entry}`, import.meta.url)), entry).toBe(true);
});
