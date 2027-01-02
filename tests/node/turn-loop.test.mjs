import { test } from "node:test";
import { expect } from "./expect.mjs";
import Anthropic from "@anthropic-ai/sdk";
import { explainError, runTurnLoop } from "../../src/ai/ai-common.mjs";

// The turn loop of both AI chats (src/ai/ai-common.mjs) over answers made up
// here: what it leaves in the history has to be something the API takes again.

// One message of the reader's, answered by `answers` in turn.
async function turn(answers) {
  const messages = [{ role: "user", content: "go" }];
  const notices = [];
  const quiet = () => {};
  const ui = {
    assistantStart: quiet, thinkingStart: quiet, thinking: quiet, text: quiet, toolPending: quiet, tool: quiet, usage: quiet,
    notice: (t) => notices.push(t),
  };
  await runTurnLoop({
    provider: {
      modelFor: () => "m",
      isApiError: () => false,
      stream: () => ({ on() { return this; }, abort() {}, finalMessage: async () => ({ usage: {}, ...answers.shift() }) }),
    },
    messages,
    total: { input: 0, output: 0, cached: 0, written: 0 },
    ui,
    speed: () => undefined,
    request: () => ({ system: "", tools: [], maxTokens: 1000 }),
    pendingText: (name) => name,
    halted: () => false,
    onStream: quiet,
    runTools: async (uses) => uses.map((u) => ({ type: "tool_result", tool_use_id: u.id, content: "done" })),
    cutText: "cut",
  });
  return { messages, notices };
}

test("an empty answer leaves no empty message in the history, and is said", async () => {
  const use = { type: "tool_use", id: "t1", name: "run_app", input: {} };
  // What a model does that has nothing to add after its tools.
  const { messages, notices } = await turn([
    { stop_reason: "tool_use", content: [use] },
    { stop_reason: "end_turn", content: [] },
  ]);
  expect(messages.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);
  expect(messages.at(-1).content).toEqual([{ type: "text", text: "(No answer.)" }]);
  expect(notices.length).toBe(1);
  expect(notices[0]).toContain("without an answer");

  // Cut before the first word of its text: the thinking stays, the empty
  // text block goes.
  const thinking = { type: "thinking", thinking: "", signature: "s" };
  const cut = await turn([{ stop_reason: "max_tokens", content: [thinking, { type: "text", text: "" }] }]);
  expect(cut.messages.at(-1).content).toEqual([thinking]);
  expect(cut.notices[0]).toContain("cut off");

  // An ordinary answer is kept as it came, without a word about it.
  const plain = await turn([{ stop_reason: "end_turn", content: [{ type: "text", text: "Done." }] }]);
  expect(plain.messages.at(-1).content).toEqual([{ type: "text", text: "Done." }]);
  expect(plain.notices).toEqual([]);
});

test("a refusal is said in the API's words, not as its JSON", () => {
  const refused = (status, message) =>
    explainError(Anthropic.APIError.generate(status, { type: "error", error: { type: "x", message }, request_id: "req_1" }, undefined, new Headers()));
  expect(refused(400, "Your credit balance is too low.").text).toBe("The request was refused: Your credit balance is too low.");
  expect(refused(429, "This would exceed 30,000 input tokens per minute.").text).toContain("wait a moment and send again. The API says: This would exceed 30,000");
  expect(refused(403, "No access.").text).toMatch(/another key: No access\.$/);
  // A body that is not the API's is said as it came.
  expect(explainError(Anthropic.APIError.generate(400, undefined, "Bad gateway", new Headers())).text).toContain("Bad gateway");
});
