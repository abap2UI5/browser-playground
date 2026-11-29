// @ts-check
// The five message channels of the playground, written down once.
//
// Every thread and window here talks to the others with postMessage, and a
// message is a plain object with a name in it. Until this module the names
// lived only in the two files at either end of each channel - a `type: "x"`
// posted in one, a `type === "x"` compared in the other - and nothing noticed
// when one end was renamed and the other was not: the message was simply
// never answered. This module is the list of what each channel may carry,
// data only, and `tests/node/channels.test.mjs` reads both ends of every
// channel against it: a name sent that is not here, a name here that nobody
// sends or nobody handles, an operation table that differs from its list -
// each fails there, without a build or a browser.
//
// The frame's end (src/shell/frontend-bridge.js) is a plain script injected
// into the UI5 page and imports nothing, which is why the lists are checked
// by reading the source rather than by importing them on both sides.

// ------------------------------------------------- the runtime worker
// src/workbench/runtime-client.mjs <-> src/runtime/worker.mjs (+ loaded.mjs,
// debug.mjs). Requests are RPC: {id, op, args} in, {id, ok, value | error}
// out. The worker also says, unasked, that it has arrived and that it is up;
// the debugger's commands go beside the queue as {debug: true, id, cmd, args}.

/** The operations the runtime worker answers (OPS in worker.mjs). */
export const RUNTIME_OPS = /** @type {const} */ (["roundtrip", "defineClasses", "resetDatabase", "abapVersion", "runUnitTests"]);

/** What the runtime worker says unasked. */
export const RUNTIME_EVENTS = /** @type {const} */ (["loaded", "ready", "debug"]);

// ------------------------------------------------ the registry worker
// src/editor/registry.mjs <-> src/editor/registry-worker.mjs: the same RPC
// shape, and three events of its own about the corpus.

/** The operations the registry worker answers (OPS in registry-worker.mjs). */
export const REGISTRY_OPS = /** @type {const} */ ([
  "build",
  "files",
  "analyse",
  "loadLinter",
  "lintSettings",
  "lintFix",
  "controlInfo",
  "applyFixes",
  "format",
  "symbols",
  "ls",
  "compile",
  "validateSettings",
  "applySettings",
]);

/** What the registry worker says unasked. */
export const REGISTRY_EVENTS = /** @type {const} */ (["corpus", "failed", "progress"]);

// ---------------------------------------------------- the app frame
// src/workbench/frame-link.mjs <-> src/shell/frontend-bridge.js. The page posts
// with `z2ui5Frame: 1`; the frame reports with the document it is (`doc`).

/** What the page sends the frame. */
export const PAGE_TO_FRAME = /** @type {const} */ (["answer", "hold", "settings", "theme", "call"]);

/** What the frame sends the page. */
export const FRAME_TO_PAGE = /** @type {const} */ (["roundtrip", "drop", "state", "reply", "height", "picked"]);

/** The calls the frame answers ({type: "call", op}, CALLS in frontend-bridge.js). */
export const FRAME_CALLS = /** @type {const} */ (["roundtrip", "frontend", "fill", "carry", "restart", "state", "pick"]);

// ------------------------------------------------- an embedding page
// src/share/embed.mjs <-> a documentation page (src/embed/abap2ui5-embed.js).
// A contract with abap2UI5/docs: a name here is not renamed, only added.

/** What an embedded playground tells the page around it. */
export const EMBED_OUT = /** @type {const} */ (["ready", "height", "status", "edited", "problems"]);

/** What the page around it may ask of an embedded playground. */
export const EMBED_IN = /** @type {const} */ (["reset"]);

/**
 * @typedef {typeof RUNTIME_OPS[number]} RuntimeOp
 * @typedef {typeof REGISTRY_OPS[number]} RegistryOp
 * @typedef {typeof FRAME_CALLS[number]} FrameCall
 * @typedef {typeof PAGE_TO_FRAME[number]} PageToFrame
 * @typedef {typeof FRAME_TO_PAGE[number]} FrameToPage
 * @typedef {typeof EMBED_OUT[number]} EmbedOut
 */

/**
 * A request to either worker.
 * @template {string} Op
 * @typedef {{ id: number, op: Op, args?: unknown[] }} RpcRequest
 */

/**
 * An error as it crosses a thread: an Error does not survive structured
 * cloning intact in every browser, so its fields travel as plain values.
 * @typedef {{ name?: string, message: string, stack?: string, [more: string]: unknown }} WireError
 */

/**
 * The answer to an RpcRequest.
 * @typedef {{ id: number, ok: true, value: unknown } | { id: number, ok: false, error: WireError }} RpcReply
 */

/**
 * A message from a worker: an answer, or one of its events.
 * @typedef {RpcReply | { type: string, [field: string]: unknown }} WorkerMessage
 */
