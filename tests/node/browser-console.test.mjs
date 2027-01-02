import { test } from "node:test";
import { expect } from "./expect.mjs";
import { KEPT, StandardOutConsole } from "../../src/runtime/browser-console.mjs";

// What ABAP WRITEs into (src/runtime/browser-console.mjs). It goes to the page
// with the roundtrip's answer, so it is bounded: a WRITE in a loop of a million
// passes was 35 MB in the Console tab and froze the page for seconds.

test("what fits is kept as written, lines trimmed at their end", () => {
  const out = new StandardOutConsole();
  expect(out.isEmpty()).toBe(true);
  out.add("one   ");
  out.add("\n");
  out.add("two");
  expect(out.get()).toBe("one   \ntwo");
  expect(out.getTrimmed()).toBe("one\ntwo");
});

test("beyond the limit the first part stays and the rest is counted, until it is cleared", () => {
  const out = new StandardOutConsole();
  const line = `${"x".repeat(99)}\n`;
  for (let i = 0; i < KEPT / 100 + 50; i++) out.add(line);
  expect(out.get().length).toBe(KEPT);
  const text = out.getTrimmed();
  expect(text.startsWith("xxx")).toBe(true);
  expect(text.endsWith("… cut here: 5,000 more characters were written in this roundtrip")).toBe(true);
  // One piece across the limit is cut in the middle, not dropped whole.
  out.clear();
  expect(out.isEmpty()).toBe(true);
  out.add("a".repeat(KEPT - 2));
  out.add("bcde");
  expect(out.get().endsWith("abc")).toBe(true);
  expect(out.getTrimmed()).toContain("cut here: 2 more characters");
  out.clear();
  out.add("again");
  expect(out.getTrimmed()).toBe("again");
});
