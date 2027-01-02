import { test } from "node:test";
import { expect } from "./expect.mjs";
import { fetchText } from "../../tools/fetch-text.mjs";

// The build's one GET (tools/fetch-text.mjs): what is asked again and what is
// taken as the answer it is.

const answers = (...list) => {
  const asked = { times: 0 };
  const fetchFn = async () => {
    const next = list[Math.min(asked.times++, list.length - 1)];
    if (next instanceof Error) throw next;
    return new Response(next.body ?? "", { status: next.status });
  };
  return { asked, options: { fetchFn, wait: 1 } };
};
const failure = async (promise) => {
  try {
    await promise;
  } catch (e) {
    return e.message;
  }
  return "";
};

test("a dropped connection and a 503 are asked again", async () => {
  const { asked, options } = answers(new TypeError("fetch failed"), { status: 503 }, { status: 200, body: "here" });
  expect(await fetchText("https://example.test/a", options)).toBe("here");
  expect(asked.times).toBe(3);
});

test("a 404 is the answer, not a reason to ask again", async () => {
  const { asked, options } = answers({ status: 404 });
  expect(await failure(fetchText("https://example.test/a", options))).toContain("HTTP 404");
  expect(asked.times).toBe(1);
});

test("a host that stays down fails after the last attempt, with its reason", async () => {
  const { asked, options } = answers(new TypeError("fetch failed"));
  expect(await failure(fetchText("https://example.test/a", options))).toContain("fetch failed");
  expect(asked.times).toBe(3);
});
