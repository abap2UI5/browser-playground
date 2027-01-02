// What the State tab marks as changed between two roundtrips
// (src/workbench/insight-state.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { changesSince } from "../../src/workbench/insight-state.mjs";

const text = (value, length) => ({ name: "log", type: "string", value, ...(length === undefined ? {} : { length }) });

test("a long text that grew past where it is cut is a change", () => {
  const head = "x".repeat(200);
  assert.deepEqual([...changesSince([text(head, 300)], [text(head, 250)])], ["log"]);
  assert.deepEqual([...changesSince([text(head, 250)], [text(head)])], ["log"]);
  assert.deepEqual([...changesSince([text(head, 250)], [text(head, 250)])], []);
});

test("nothing is marked without a state to compare with", () => {
  assert.deepEqual([...changesSince([text("a")], undefined)], []);
});
