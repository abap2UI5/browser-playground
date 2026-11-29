// The part of Playwright's `expect` that the pure tests use, over node:assert,
// so a test that needs no browser runs under `node --test` with the same
// words it was written in.
import assert from "node:assert/strict";

const plain = (v) => v !== null && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype;
// toEqual, as Playwright means it: undefined properties do not count.
const strip = (v) => {
  if (Array.isArray(v)) return v.map(strip);
  if (!plain(v)) return v;
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, strip(x)]));
};
const subset = (actual, expected) => {
  if (Array.isArray(expected)) return Array.isArray(actual) && actual.length === expected.length && expected.every((e, i) => subset(actual[i], e));
  if (plain(expected)) return actual !== null && typeof actual === "object" && Object.entries(expected).every(([k, e]) => subset(actual[k], e));
  try {
    assert.deepStrictEqual(actual, expected);
    return true;
  } catch {
    return false;
  }
};
const thrownBy = (fn) => {
  try {
    fn();
  } catch (e) {
    return { threw: true, error: e };
  }
  return { threw: false };
};
const matchesError = (error, expected) =>
  expected === undefined ||
  (expected instanceof RegExp ? expected.test(String(error?.message ?? error)) : typeof expected === "function" ? error instanceof expected : String(error?.message ?? error).includes(expected));

function matchers(actual, message, negate) {
  const check = (pass, what) => {
    if (pass === negate) assert.fail(message ?? `expected ${negate ? "not " : ""}${what}`);
  };
  const equal = (a, b) => {
    try {
      assert.deepStrictEqual(a, b);
      return true;
    } catch {
      return false;
    }
  };
  return {
    toBe: (expected) => check(Object.is(actual, expected), `${String(actual)} to be ${String(expected)}`),
    toEqual: (expected) => {
      if (!negate) return assert.deepStrictEqual(strip(actual), strip(expected), message);
      check(equal(strip(actual), strip(expected)), "to equal");
    },
    toMatchObject: (expected) => check(subset(actual, expected), `${JSON.stringify(actual)} to match ${JSON.stringify(expected)}`),
    toContain: (expected) => check(actual?.includes?.(expected) ?? false, `${JSON.stringify(actual)} to contain ${JSON.stringify(expected)}`),
    toBeDefined: () => check(actual !== undefined, "to be defined"),
    toBeUndefined: () => check(actual === undefined, `${String(actual)} to be undefined`),
    toBeNull: () => check(actual === null, `${String(actual)} to be null`),
    toBeInstanceOf: (type) => check(actual instanceof type, `to be an instance of ${type?.name}`),
    toBeGreaterThan: (n) => check(actual > n, `${actual} > ${n}`),
    toBeGreaterThanOrEqual: (n) => check(actual >= n, `${actual} >= ${n}`),
    toBeLessThan: (n) => check(actual < n, `${actual} < ${n}`),
    toBeLessThanOrEqual: (n) => check(actual <= n, `${actual} <= ${n}`),
    toMatch: (re) => check((typeof re === "string" ? new RegExp(re) : re).test(actual), `${actual} to match ${re}`),
    toHaveLength: (n) => check(actual?.length === n, `length ${actual?.length} to be ${n}`),
    toThrow: (expected) => {
      const { threw, error } = thrownBy(actual);
      check(threw && matchesError(error, expected), `to throw ${expected ?? ""}`);
    },
  };
}

export function expect(actual, message) {
  const m = matchers(actual, message, false);
  m.not = matchers(actual, message, true);
  m.rejects = {
    toThrow: async (expected) => {
      let error;
      try {
        await actual;
      } catch (e) {
        error = e ?? new Error("rejected");
      }
      if (error === undefined) assert.fail(message ?? "expected a rejection");
      if (!matchesError(error, expected)) assert.fail(message ?? `rejected with ${error?.message}, not ${expected}`);
    },
  };
  return m;
}
