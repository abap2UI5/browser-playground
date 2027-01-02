import { test, beforeEach, afterEach } from "node:test";
import { expect } from "./expect.mjs";
import {
  deleteDraft,
  draftNameProblem,
  isLinkedDraft,
  keepOtherTabs,
  keepReplaced,
  listDrafts,
  OTHER_TAB_DRAFT,
  REPLACED_DRAFT,
  restoreDraft,
  saveDraft,
} from "../../src/workbench/drafts.mjs";
import { holdLinkedCode } from "../../src/workbench/linked-code.mjs";

// The Drafts list (src/workbench/drafts.mjs): what it keeps when something is
// opened over the reader's work, and that it never drops a draft by itself.
// The dialog over it is held by tests/drafts.spec.js.

beforeEach(() => {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
});
afterEach(() => {
  delete globalThis.localStorage;
});

const files = (source) => [{ name: "zcl_app.clas.abap", source }];
const kept = () => Object.fromEntries(listDrafts().map((d) => [d.name, d.files[0].source]));

test("the pick after next does not take the work the last one kept", () => {
  expect(keepReplaced(files("an hour's work"))).toBe(REPLACED_DRAFT);
  expect(keepReplaced(files("one keystroke in a sample"))).toBe(REPLACED_DRAFT);
  expect(kept()).toEqual({
    [REPLACED_DRAFT]: "one keystroke in a sample",
    [`${REPLACED_DRAFT} (2)`]: "an hour's work",
  });
});

test("five picks back is as far as it goes, and a slot that was deleted is filled first", () => {
  for (const n of [1, 2, 3, 4, 5, 6]) keepReplaced(files(`work ${n}`));
  expect(listDrafts().map((d) => d.files[0].source)).toEqual(["work 6", "work 5", "work 4", "work 3", "work 2"]);
  deleteDraft(`${REPLACED_DRAFT} (2)`);
  keepReplaced(files("work 7"));
  expect(listDrafts().map((d) => d.files[0].source)).toEqual(["work 7", "work 6", "work 4", "work 3", "work 2"]);
  expect(new Set(listDrafts().map((d) => d.name)).size).toBe(5);
});

test("work that is in the list unchanged is not kept twice", () => {
  saveDraft("mine", files("the same"));
  expect(keepReplaced(files("the same"))).toBe("mine");
  expect(keepOtherTabs(files("the same"))).toBe("mine");
  expect(listDrafts().length).toBe(1);
});

test("the fifty-first draft is refused instead of deleting the oldest", () => {
  for (let n = 1; n <= 50; n++) {
    expect(draftNameProblem(`draft ${n}`)).toBeUndefined();
    saveDraft(`draft ${n}`, files(`${n}`));
  }
  expect(draftNameProblem("one more")).toMatch(/50 drafts/);
  // The same name again replaces itself, and what the page keeps by itself
  // neither counts nor costs a named one.
  expect(draftNameProblem("draft 1")).toBeUndefined();
  keepReplaced(files("replaced"));
  keepOtherTabs(files("the other tab's"));
  expect(listDrafts().length).toBe(52);
  expect(kept()["draft 1"]).toBe("1");
  expect(kept()[OTHER_TAB_DRAFT]).toBe("the other tab's");
});

test("a deleted draft goes back to where it was", () => {
  const at = Date.now();
  localStorage.setItem("abap2ui5-playground:drafts", JSON.stringify(["c", "b", "a"].map((name, i) => ({ name, at: at - i, files: files(name) }))));
  const b = listDrafts()[1];
  deleteDraft("b");
  restoreDraft(b);
  expect(listDrafts().map((d) => d.name)).toEqual(["c", "b", "a"]);
});

test("a draft says whether its code came by a link, also once it moved on, and one that does not say counts as one", () => {
  const linked = () => Object.fromEntries(listDrafts().map((d) => [d.name, isLinkedDraft(d)]));
  try {
    holdLinkedCode(true);
    saveDraft("theirs", files("a link's"));
    keepReplaced(files("a link's, edited"));
    holdLinkedCode(false);
    saveDraft("mine", files("my own"));
    keepReplaced(files("mine, replaced"));
    // What another tab stored says for itself, whatever is open here.
    keepOtherTabs(files("another tab's"), true);
    expect(linked()).toEqual({
      theirs: true,
      mine: false,
      [REPLACED_DRAFT]: false,
      [`${REPLACED_DRAFT} (2)`]: true,
      [OTHER_TAB_DRAFT]: true,
    });
  } finally {
    holdLinkedCode(false);
  }
  localStorage.setItem("abap2ui5-playground:drafts", JSON.stringify([{ name: "old", at: 1, files: files("before") }]));
  expect(linked()).toEqual({ old: true });
});
