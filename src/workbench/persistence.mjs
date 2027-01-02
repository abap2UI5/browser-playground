// @ts-check
// What the playground keeps of the editor between visits: the files that
// were open, and which of them was on screen.
//
// The draft - every open file - is written by remember( ) in main.mjs on the
// editor's own debounce (150 ms of quiet after a change, in
// src/editor/monaco-editor.mjs), so a reload a moment after the last
// keystroke still finds it. It is what the playground comes back on after a
// reload, under the one key tests/shell.spec.js and the studio's spec read
// by name. A link outranks it (startingFiles( ), starting-files.mjs) - a share
// link's fragment, a ?src= or a ?gist= - so the stored work is never opened
// over something somebody was sent, and it stays stored for the next plain
// visit. Beside it, the file that was shown, so a reload lands on the test
// include that was being written rather than on the class.
//
// Every read and write goes through storage.mjs: a private window, a
// blocked third-party storage or a full quota throws on access, and none of
// this is worth a broken page. A stored value that will not parse, or whose
// shape is not a file set, reads as nothing stored.
import { readSessionJson, readStored, readStoredJson, removeStored, writeSessionJson, writeStored } from "../shell/storage.mjs";

export const DRAFT_KEY = "abap2ui5-playground:files";
// Beside the draft: that its code came by a link (linked-code.mjs).
export const LINKED_KEY = `${DRAFT_KEY}-linked`;
/** The same draft in sessionStorage, where another tab cannot reach it. */
export const TAB_DRAFT_KEY = "abap2ui5-playground:tab-files";
/** LINKED_KEY for that one: another tab's own code is no answer about this tab's. */
export const TAB_LINKED_KEY = `${TAB_DRAFT_KEY}-linked`;
export const OPEN_FILE_KEY = "abap2ui5-playground:open-file";

/** Whether `files` is a file set: a non-empty list of { name, source } with
 *  a name and strings in both. No size limit of its own - a set the quota
 *  cannot hold is refused by the write, and the draft before it stays. */
export function isFileSet(files) {
  return Array.isArray(files) && files.length > 0 &&
    files.every((f) => typeof f?.name === "string" && f.name !== "" && typeof f?.source === "string");
}

const asFiles = (stored) =>
  isFileSet(stored) ? stored.map(({ name, source }) => ({ name, source })) : undefined;

// The stored text as this page last read or wrote it. Anything else under
// the key is work this page never showed: the draft a link was opened over,
// or what another tab stored since.
let known;

/** The stored draft - [{ name, source }] - or undefined. */
export function readDraft() {
  known = readStored(DRAFT_KEY) ?? undefined;
  return asFiles(readStoredJson(DRAFT_KEY));
}

/** The stored draft when the next writeDraft( ) would be the end of it: one
 *  this page neither restored nor wrote, and `linked` as readSession( ) has it. `otherTab` when this page had a draft
 *  of its own there before, so that another tab wrote over it. */
export function unseenDraft() {
  const raw = readStored(DRAFT_KEY);
  if (raw === null || raw === known) return undefined;
  const files = asFiles(readStoredJson(DRAFT_KEY));
  return files && { files, otherTab: known !== undefined, linked: readStored(LINKED_KEY) !== null };
}

/** Keeps the files, and whether they came by a link; answers whether they
 *  were kept. */
export function writeDraft(files, linked = false) {
  if (!isFileSet(files)) return false;
  const text = JSON.stringify(asFiles(files));
  if (!writeStored(DRAFT_KEY, text)) return false;
  known = text;
  if (linked) writeStored(LINKED_KEY, "1");
  else removeStored(LINKED_KEY);
  writeSessionJson(TAB_DRAFT_KEY, asFiles(files));
  writeSessionJson(TAB_LINKED_KEY, linked);
  return true;
}

/** The file that was on screen, if it is one of `files`. */
export function readOpenFile(files) {
  const name = readStored(OPEN_FILE_KEY);
  if (typeof name !== "string" || name === "") return undefined;
  return files.some((f) => f.name === name) ? name : undefined;
}

/** Keeps which file is on screen; the first file, where every load starts
 *  anyway, is forgotten rather than stored. */
export const writeOpenFile = (name, files) =>
  name && files?.[0]?.name !== name ? writeStored(OPEN_FILE_KEY, name) : removeStored(OPEN_FILE_KEY);

// Whether this page is the tab's own again - reloaded, or come back to -
// rather than a new visit, which opens on what was written last anywhere.
const sameTab = () => {
  const nav = /** @type {any} */ (globalThis.performance?.getEntriesByType?.("navigation")?.[0]);
  return nav?.type === "reload" || nav?.type === "back_forward";
};

/** The draft with the file to show first, and `linked` when its code came by
 *  a link: { files, openFile, linked } or undefined.
 *  A reload comes back on what THIS tab wrote, also where another tab has
 *  written over the one stored draft since. */
export function readSession({ again = sameTab() } = {}) {
  let files = readDraft();
  if (!files) return undefined;
  let linked = readStored(LINKED_KEY) !== null;
  const own = again ? asFiles(readSessionJson(TAB_DRAFT_KEY)) : undefined;
  if (own) {
    files = own;
    known = JSON.stringify(own);
    linked = readSessionJson(TAB_LINKED_KEY) === true;
  }
  return { files, openFile: readOpenFile(files), linked };
}
