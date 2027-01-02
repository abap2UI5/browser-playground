// @ts-check
// Named drafts: the work of more than one sitting.
//
// The playground keeps one draft on its own - whatever was last in the
// editor, restored on the next visit (see remember( ) in main.mjs). One is
// enough for "carry on where I was" and not for "the three things I was
// trying last week": picking a sample, or opening a link, replaces it, and
// the previous draft is one Undo away and then gone - or, where Undo cannot
// reach it, kept here under a name of its own (keepReplaced( )). Share links are
// the way out of the browser; this is the way across days inside it - a
// list of file sets under names of the reader's choosing, in the samples
// browser, where everything that can be opened is listed.
//
// Kept in localStorage through storage.mjs, like everything else that is.
// Never in an embedded playground, which has no samples button either.
import { readStoredJson, writeStoredJson } from "../shell/storage.mjs";
import { holdsLinkedCode } from "./linked-code.mjs";

const KEY = "abap2ui5-playground:drafts";
const LIMIT = 50;

// The name the draft is kept under when something is opened over it and
// Undo cannot bring it back, and the names it moves on to with the picks
// after that. It was one slot: an hour's work went into it, one keystroke in
// the sample just opened made that a draft too, and the next pick put the
// keystroke where the hour had been - after the status line had said it was
// kept.
export const REPLACED_DRAFT = "Before the last pick";
const REPLACED = [REPLACED_DRAFT, ...[2, 3, 4, 5].map((n) => `${REPLACED_DRAFT} (${n})`)];
// What another tab of the playground had stored when this one stored its own
// work - one slot, because the other tab still holds what it is writing.
export const OTHER_TAB_DRAFT = "From another tab";
// The names the page gives by itself: not counted against the limit, so that
// keeping one never costs the reader a draft they named.
const automatic = new Set([...REPLACED, OTHER_TAB_DRAFT]);

// The list as stored, checked on the way in: a stored value in any other
// shape is treated as no drafts rather than trusted.
export function listDrafts() {
  const stored = readStoredJson(KEY);
  if (!Array.isArray(stored)) return [];
  return stored.filter(
    (d) =>
      typeof d?.name === "string" &&
      Number.isFinite(d.at) &&
      Array.isArray(d.files) &&
      d.files.every((f) => typeof f?.name === "string" && typeof f?.source === "string"),
  );
}

// Why a name cannot be used, or undefined when it can.
export function draftNameProblem(name) {
  const trimmed = (name ?? "").trim();
  if (trimmed === "") return "Give the draft a name.";
  if (trimmed.length > 60) return "A shorter name, please - sixty characters is plenty.";
  const others = listDrafts().filter((d) => d.name !== trimmed && !automatic.has(d.name));
  if (!automatic.has(trimmed) && others.length >= LIMIT) return `There are ${LIMIT} drafts already - delete one first.`;
  return undefined;
}

// Saves the files under the name, replacing a draft of that name. Newest
// first. The list is bounded - fifty drafts is a folder, not a list - by
// draftNameProblem( ) refusing the name: it used to be cut here, and the
// fifty-first draft silently deleted the oldest.
//
// With them, whether their code came by a link (linked-code.mjs): opened
// again it is still somebody else's, and runs as that.
export function saveDraft(name, files, linked = holdsLinkedCode()) {
  const trimmed = name.trim();
  const rest = listDrafts().filter((d) => d.name !== trimmed);
  const draft = { name: trimmed, at: Date.now(), linked, files: files.map(({ name, source }) => ({ name, source })) };
  return writeStoredJson(KEY, [draft, ...rest]);
}

export function deleteDraft(name) {
  return writeStoredJson(
    KEY,
    listDrafts().filter((d) => d.name !== name),
  );
}

// A draft deleted a moment ago, back as it was: its name, its date.
export function restoreDraft(draft) {
  const rest = listDrafts().filter((d) => d.name !== draft.name);
  return writeStoredJson(KEY, [...rest, draft].sort((a, b) => b.at - a.at));
}

// Whether a draft's code came by a link. One stored before drafts said so
// counts as such: it is not known, and all it costs is an app frame without
// the browser's cache, until the draft is saved again.
export const isLinkedDraft = (draft) => draft.linked !== false;

// The same files, name for name and character for character.
export const sameFiles = (a, b) =>
  a.length === b.length && a.every((f, i) => f.name === b[i].name && f.source === b[i].source);

// Keeps the reader's work that a pick in the samples browser is about to
// replace, where the status line can point at it: under the name it is
// already saved as, when it is one of the drafts unchanged, and as the first
// of the slots above otherwise, each of the others moving on by one. Answers the name, or undefined when storage refused
// - the stored draft of persistence.mjs is then the only copy, and the
// caller says so.
export function keepReplaced(files, linked = holdsLinkedCode()) {
  const own = files.map(({ name, source }) => ({ name, source }));
  const same = listDrafts().find((d) => sameFiles(d.files, own));
  if (same) return same.name;
  const list = listDrafts();
  // Up to the first slot that is free; where none is, the last one's work goes.
  const taken = REPLACED.findIndex((name) => !list.some((d) => d.name === name));
  const moving = REPLACED.slice(0, taken < 0 ? -1 : taken);
  const moved = list
    .filter((d) => taken >= 0 || d.name !== REPLACED[REPLACED.length - 1])
    .map((d) => (moving.includes(d.name) ? { ...d, name: REPLACED[REPLACED.indexOf(d.name) + 1] } : d));
  return writeStoredJson(KEY, [{ name: REPLACED_DRAFT, at: Date.now(), linked, files: own }, ...moved]) ? REPLACED_DRAFT : undefined;
}

// The same for a draft another tab stored, in the slot of its own.
export function keepOtherTabs(files, linked) {
  const same = listDrafts().find((d) => sameFiles(d.files, files));
  if (same) return same.name;
  return saveDraft(OTHER_TAB_DRAFT, files, linked) ? OTHER_TAB_DRAFT : undefined;
}
