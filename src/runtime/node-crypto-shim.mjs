// @ts-check
// Node's `crypto`, as far as the browser can honestly provide it.
//
// open-abap's cl_system_uuid asks for `crypto` and falls back to
// window.crypto.randomUUID when the module has no randomUUID of its own - but
// only when the property is absent, and a stub that throws on call still has
// the property. Every abap2UI5 roundtrip mints a draft id through it, so this
// is on the hot path, not an edge case.
//
// Randomness the browser has natively. Hashing it has only asynchronously
// (WebCrypto's digest is a promise, Node's createHash is not), so a hash is
// computed here, in JavaScript: the six algorithms open-abap's
// cl_abap_message_digest and cl_abap_hmac name - MD5, SHA-1 (the ABAP default),
// SHA-224, SHA-256, SHA-384, SHA-512 - and the HMAC over each.
// SHA-256 is the hot one: from 1.147.0 on every abap2UI5 roundtrip hashes the
// model the browser holds (z2ui5_cl_ui5_util_context=>hash_string, whose kernel
// line is `crypto.createHash(node).update(data, "hex").digest("hex")`), and a
// stub that threw here killed the roundtrip as a JS error the framework's
// CATCH never saw: "Network error: crypto.createHash is not available" on
// every app, found by the pin bump to 1.147.0 (bump-sources, 2026-10-14). The
// others threw on until an app asked for an MD5 and dumped the same way.
// An algorithm beyond these six says so instead of pretending.

// randomUUID exists only in a secure context (https, or localhost); served
// over plain http - a phone on the LAN, an http mirror - every roundtrip failed
// with "randomUUID is not a function". getRandomValues exists everywhere, and a
// version 4 UUID is sixteen random bytes with two fields set.
export function randomUUID() {
  if (typeof globalThis.crypto.randomUUID === "function")
    return globalThis.crypto.randomUUID();
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function randomBytes(size) {
  const bytes = new Uint8Array(size);
  // The browser hands out 65,536 bytes a call and throws on more; Node has no
  // such limit, and neither has GENERATE_SEC_RANDOM.
  for (let at = 0; at < bytes.length; at += 65536)
    globalThis.crypto.getRandomValues(bytes.subarray(at, at + 65536));
  return Buffer.from(bytes);
}

// --- the hashes, synchronous -------------------------------------------------
// Straight from the specifications (FIPS 180-4, RFC 1321). Node's
// `crypto.createHash( )` gives the same bytes;
// `tests/node/crypto-shim.test.mjs` holds the two together.

// The message as every one of them takes it: 0x80, zeros, and the length in
// bits in the last eight bytes of a whole number of blocks - little-endian for
// MD5. SHA-512's length field is sixteen bytes, of which the upper eight stay
// zero.
function pad(bytes, block = 64, littleEndian = false) {
  const length = bytes.length;
  const tail = block === 128 ? 17 : 9;
  const padded = new Uint8Array(Math.ceil((length + tail) / block) * block);
  padded.set(bytes);
  padded[length] = 0x80;
  const view = new DataView(padded.buffer);
  const bits = length * 8;
  const high = Math.floor(bits / 0x100000000);
  view.setUint32(padded.length - 8, littleEndian ? bits >>> 0 : high, littleEndian);
  view.setUint32(padded.length - 4, littleEndian ? high : bits >>> 0, littleEndian);
  return view;
}

// The state words as bytes.
function wordsOut(words, littleEndian = false) {
  const view = new DataView(new ArrayBuffer(words.length * 4));
  words.forEach((word, i) => view.setUint32(i * 4, word, littleEndian));
  return new Uint8Array(view.buffer);
}

// SHA-256: 64 rounds per block over eight 32-bit words.
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const SHA256_START = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
  0x1f83d9ab, 0x5be0cd19,
];

function sha256(bytes, start = SHA256_START) {
  const view = pad(bytes);
  const h = new Uint32Array(start);
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < view.byteLength; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }
  return wordsOut(h);
}

const rotl = (x, n) => (x << n) | (x >>> (32 - n));

function sha1(bytes) {
  const view = pad(bytes);
  const h = new Uint32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]);
  const w = new Uint32Array(80);
  for (let offset = 0; offset < view.byteLength; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 80; i++) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let [a, b, c, d, e] = h;
    for (let i = 0; i < 80; i++) {
      let f;
      if (i < 20) f = ((b & c) | (~b & d)) + 0x5a827999;
      else if (i < 40) f = (b ^ c ^ d) + 0x6ed9eba1;
      else if (i < 60) f = ((b & c) | (b & d) | (c & d)) + 0x8f1bbcdc;
      else f = (b ^ c ^ d) + 0xca62c1d6;
      const t = (rotl(a, 5) + f + e + w[i]) >>> 0;
      e = d;
      d = c;
      c = rotl(b, 30);
      b = a;
      a = t;
    }
    [a, b, c, d, e].forEach((x, i) => (h[i] += x));
  }
  return wordsOut(h);
}

// MD5's shift per round, four of them for each of its four passes.
const MD5_SHIFT = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];

function md5(bytes) {
  const view = pad(bytes, 64, true);
  const h = new Uint32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]);
  const sine = Uint32Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000));
  for (let offset = 0; offset < view.byteLength; offset += 64) {
    let [a, b, c, d] = h;
    for (let i = 0; i < 64; i++) {
      const pass = i >> 4;
      let f;
      let g;
      if (pass === 0) [f, g] = [(b & c) | (~b & d), i];
      else if (pass === 1) [f, g] = [(d & b) | (~d & c), (5 * i + 1) & 15];
      else if (pass === 2) [f, g] = [b ^ c ^ d, (3 * i + 5) & 15];
      else [f, g] = [c ^ (b | ~d), (7 * i) & 15];
      const t = (a + f + sine[i] + view.getUint32(offset + g * 4, true)) | 0;
      a = d;
      d = c;
      c = b;
      b = (b + rotl(t, MD5_SHIFT[pass * 4 + (i & 3)])) | 0;
    }
    [a, b, c, d].forEach((x, i) => (h[i] += x));
  }
  return wordsOut(h, true);
}

// SHA-512's constants are the first 64 bits behind the point of the cube roots
// of the first eighty primes, its start the square roots of the first eight,
// SHA-384's those of the next eight, and SHA-224's the lower halves of
// SHA-384's. Worked out here, once, when one of the three is first asked for,
// rather than carried as a hundred literals.
const MASK = (1n << 64n) - 1n;
/** @type {{ rounds: bigint[], start512: bigint[], start384: bigint[], start224: number[] } | undefined} */
let wide;
function wideConstants() {
  if (wide) return wide;
  const primes = [];
  for (let n = 2; primes.length < 80; n++) if (primes.every((p) => n % p)) primes.push(n);
  // The first 64 bits behind the point of the `degree`th root of a prime.
  const root = (prime, degree) => {
    const value = BigInt(prime) << (64n * degree);
    let bits = 0n;
    for (let bit = 1n << 68n; bit; bit >>= 1n) if ((bits | bit) ** degree <= value) bits |= bit;
    return bits & MASK;
  };
  const start384 = primes.slice(8, 16).map((p) => root(p, 2n));
  wide = {
    rounds: primes.map((p) => root(p, 3n)),
    start512: primes.slice(0, 8).map((p) => root(p, 2n)),
    start384,
    start224: start384.map((x) => Number(x & 0xffffffffn)),
  };
  return wide;
}

// SHA-512: SHA-256's shape over 64-bit words, eighty rounds. In BigInts, which
// is a good deal slower - nothing calls it on every roundtrip.
function sha512(bytes, start = wideConstants().start512) {
  const { rounds } = wideConstants();
  const view = pad(bytes, 128);
  const h = BigUint64Array.from(start);
  const w = new BigUint64Array(80);
  const rotr = (/** @type {bigint} */ x, /** @type {bigint} */ n) => (x >> n) | ((x << (64n - n)) & MASK);
  for (let offset = 0; offset < view.byteLength; offset += 128) {
    for (let i = 0; i < 16; i++) w[i] = view.getBigUint64(offset + i * 8);
    for (let i = 16; i < 80; i++) {
      const s0 = rotr(w[i - 15], 1n) ^ rotr(w[i - 15], 8n) ^ (w[i - 15] >> 7n);
      const s1 = rotr(w[i - 2], 19n) ^ rotr(w[i - 2], 61n) ^ (w[i - 2] >> 6n);
      w[i] = w[i - 16] + s0 + w[i - 7] + s1;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 80; i++) {
      const S1 = rotr(e, 14n) ^ rotr(e, 18n) ^ rotr(e, 41n);
      const t1 = hh + S1 + ((e & f) ^ (~e & g)) + rounds[i] + w[i];
      const S0 = rotr(a, 28n) ^ rotr(a, 34n) ^ rotr(a, 39n);
      const t2 = S0 + ((a & b) ^ (a & c) ^ (b & c));
      hh = g;
      g = f;
      f = e;
      e = (d + t1) & MASK;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) & MASK;
    }
    [a, b, c, d, e, f, g, hh].forEach((x, i) => (h[i] += x));
  }
  const out = new DataView(new ArrayBuffer(64));
  h.forEach((word, i) => out.setBigUint64(i * 8, word));
  return new Uint8Array(out.buffer);
}

// What `update( )` takes, as Node reads it: a Buffer or typed array as it is,
// a string by its encoding - "hex" (open-abap's digest hands its xstring over
// this way), "base64", else UTF-8.
function toBytes(data, encoding) {
  if (data instanceof Uint8Array) return data;
  if (typeof data !== "string")
    throw new TypeError(
      "crypto.createHash: update( ) takes a string or a byte array",
    );
  if (encoding === "hex") {
    if (data.length % 2 || /[^0-9a-fA-F]/.test(data))
      throw new TypeError("crypto.createHash: not a hex string");
    const bytes = new Uint8Array(data.length / 2);
    for (let i = 0; i < bytes.length; i++)
      bytes[i] = parseInt(data.substr(i * 2, 2), 16);
    return bytes;
  }
  if (encoding === "base64")
    return Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  return new TextEncoder().encode(data);
}

/** name -> the hash and its block size, which the HMAC needs
 *  @type {Record<string, { fn: (bytes: Uint8Array) => Uint8Array, block: number }>} */
const ALGORITHMS = {
  md5: { fn: md5, block: 64 },
  sha1: { fn: sha1, block: 64 },
  sha224: { fn: (bytes) => sha256(bytes, wideConstants().start224).subarray(0, 28), block: 64 },
  sha256: { fn: (bytes) => sha256(bytes), block: 64 },
  sha384: { fn: (bytes) => sha512(bytes, wideConstants().start384).subarray(0, 48), block: 128 },
  sha512: { fn: (bytes) => sha512(bytes), block: 128 },
};

function algorithmOf(caller, algorithm) {
  const name = String(algorithm).toLowerCase().replace(/^sha-/, "sha");
  if (!Object.hasOwn(ALGORITHMS, name)) {
    throw new Error(
      `crypto.${caller}("${algorithm}") is not available in the playground: only ${Object.keys(ALGORITHMS).join(", ")} are computed here ` +
        `(the browser's own digest is asynchronous, so the hash is JavaScript of the playground's)`,
    );
  }
  return ALGORITHMS[name];
}

function concat(parts) {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}

// What createHash( ) and createHmac( ) answer: `update(data[, encoding])`
// chains, `digest([encoding])` is hex, base64 or the bytes, once.
function collector(caller, finish) {
  const parts = [];
  let done = false;
  const hash = {
    update(data, encoding) {
      if (done) throw new Error(`crypto.${caller}: update( ) after digest( )`);
      parts.push(toBytes(data, encoding));
      return hash;
    },
    digest(encoding) {
      if (done) throw new Error(`crypto.${caller}: digest( ) called twice`);
      done = true;
      const out = finish(concat(parts));
      if (encoding === "hex")
        return [...out].map((x) => x.toString(16).padStart(2, "0")).join("");
      if (encoding === "base64") return btoa(String.fromCharCode(...out));
      return Buffer.from(out);
    },
  };
  return hash;
}

/** Node's `createHash(algorithm)`, for the six algorithms above. */
export function createHash(algorithm) {
  return collector("createHash", algorithmOf("createHash", algorithm).fn);
}

/** Node's `createHmac(algorithm, key)`, over the same six (RFC 2104). */
export function createHmac(algorithm, key) {
  const { fn, block } = algorithmOf("createHmac", algorithm);
  const given = toBytes(key);
  const padded = new Uint8Array(block);
  padded.set(given.length > block ? fn(given) : given);
  return collector("createHmac", (bytes) =>
    fn(concat([padded.map((x) => x ^ 0x5c), fn(concat([padded.map((x) => x ^ 0x36), bytes]))])),
  );
}

export default { randomUUID, randomBytes, createHash, createHmac };
