import { test } from "node:test";
import { expect } from "./expect.mjs";
import { createHash as nodeHash, createHmac as nodeHmac } from "node:crypto";
import { createHash, createHmac, randomBytes } from "../../src/runtime/node-crypto-shim.mjs";

// The browser's `crypto` as the transpiled runtime sees it
// (src/runtime/node-crypto-shim.mjs): Node's createHash( ), computed in
// JavaScript because WebCrypto's digest is asynchronous. abap2UI5 1.147.0
// hashes the model the browser holds on every roundtrip through
// cl_abap_message_digest, whose kernel line is
// `createHash(node).update(data, "hex").digest("hex")` - a shim that threw
// there killed every app of the playground ("Network error:
// crypto.createHash is not available", the pin bump of 2026-10-14). What has
// to stay true: the bytes are Node's, for every input length around the
// block boundary, every way the data arrives, and every algorithm
// cl_abap_message_digest and cl_abap_hmac can name.

const lengths = [0, 1, 3, 55, 56, 63, 64, 65, 119, 120, 1000];

test("sha256 is byte for byte what node:crypto computes, hex in and hex out", () => {
  for (const n of lengths) {
    const hex = Buffer.from("x".repeat(n) + "✓", "utf8").toString("hex");
    expect(
      createHash("sha256").update(hex, "hex").digest("hex"),
      `${n} bytes`,
    ).toBe(nodeHash("sha256").update(hex, "hex").digest("hex"));
  }
});

test("utf-8 strings, byte arrays, chained updates, base64 and raw digests", () => {
  const text = '{"NAME":"Wörld ✓","ROWS":[1,2,3]}';
  expect(createHash("sha256").update(text).digest("base64")).toBe(
    nodeHash("sha256").update(text, "utf8").digest("base64"),
  );
  expect(createHash("SHA-256").update("ab").update("cd").digest("hex")).toBe(
    nodeHash("sha256").update("abcd").digest("hex"),
  );
  const bytes = Buffer.from(
    Array.from({ length: 777 }, (_, i) => (i * 7919) % 256),
  );
  expect(
    Buffer.from(createHash("sha256").update(bytes).digest()).equals(
      nodeHash("sha256").update(bytes).digest(),
    ),
  ).toBe(true);
});

// The names cl_abap_message_digest hands over (its gt_algorithms): SHA1 is the
// default there, and everything but SHA-256 dumped as a JavaScript error.
const ALGORITHMS = ["md5", "sha1", "sha224", "sha256", "sha384", "sha512"];

test("every algorithm ABAP can name is Node's, around both block sizes", () => {
  for (const name of ALGORITHMS) {
    for (const n of [...lengths, 111, 112, 127, 128, 129, 239, 240, 70000]) {
      const bytes = Buffer.from(Array.from({ length: n }, (_, i) => (i * 7919 + n) % 256));
      expect(createHash(name).update(bytes).digest("hex"), `${name}, ${n} bytes`).toBe(
        nodeHash(name).update(bytes).digest("hex"),
      );
    }
  }
});

test("an HMAC is Node's, for a short key, a key of one block and a longer one", () => {
  for (const name of ALGORITHMS) {
    for (const size of [0, 1, 64, 65, 128, 129, 300]) {
      const key = Buffer.alloc(size, "k€y");
      const hex = Buffer.from("Müller 😀").toString("hex");
      expect(createHmac(name, key).update(hex, "hex").digest("hex"), `${name}, key of ${size}`).toBe(
        nodeHmac(name, key).update(hex, "hex").digest("hex"),
      );
    }
  }
});

test("more random bytes than the browser hands out in one call", () => {
  const bytes = randomBytes(150000);
  expect(bytes.length).toBe(150000);
  // The tail is filled too: 1,000 zero bytes in a row are not chance.
  expect(bytes.subarray(-1000).some((x) => x !== 0)).toBe(true);
});

test("an algorithm beyond those, and a broken hex string, say so instead of pretending", () => {
  expect(() => createHash("ripemd160")).toThrow(/ripemd160.*not available in the playground/);
  expect(() => createHash("constructor")).toThrow(/not available in the playground/);
  expect(() => createHmac("ripemd160", "key")).toThrow(/createHmac.*not available/);
  expect(() => createHash("sha256").update("zz", "hex")).toThrow(
    /not a hex string/,
  );
});
