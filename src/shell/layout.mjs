// @ts-check
// The things the page does with its own shape: a draggable split at desk
// width, and tabs when there is not enough of it - and the toolbar's menu,
// which holds what its one row on a phone has no room for.
import { readStored, writeStored } from "./storage.mjs";

const STORAGE_KEY = "abap2ui5-playground:split";
const MIN = 20;
const MAX = 80;

export function setUpSplitter() {
  const panes = /** @type {HTMLElement} */ (document.getElementById("panes"));
  const splitter = /** @type {HTMLElement} */ (document.getElementById("splitter"));

  const apply = (percent) => {
    const clamped = Math.min(MAX, Math.max(MIN, percent));
    panes.style.setProperty("--left", `${clamped}%`);
    // A focusable separator owes a screen reader its value.
    splitter.setAttribute("aria-valuenow", String(Math.round(clamped)));
    return clamped;
  };

  const stored = Number(readStored(STORAGE_KEY));
  if (Number.isFinite(stored) && stored > 0) apply(stored);

  const percentFromEvent = (e) => {
    const box = panes.getBoundingClientRect();
    return ((e.clientX - box.left) / box.width) * 100;
  };

  splitter.addEventListener("pointerdown", (e) => {
    /* The primary button only: a right click opens the context menu, whose
       pointerup never arrives here, and the page stayed in its dragging state
       - no selection, the resize cursor - until the splitter was touched again. */
    if (e.button !== 0 || !e.isPrimary) return;
    splitter.setPointerCapture(e.pointerId);
    splitter.classList.add("is-dragging");
    panes.classList.add("is-dragging");
  });

  splitter.addEventListener("pointermove", (e) => {
    if (!splitter.hasPointerCapture(e.pointerId)) return;
    apply(percentFromEvent(e));
  });

  const stop = (e) => {
    if (!splitter.hasPointerCapture?.(e.pointerId)) return;
    splitter.releasePointerCapture(e.pointerId);
    splitter.classList.remove("is-dragging");
    panes.classList.remove("is-dragging");
    // A cancelled pointer carries no position worth trusting (often 0, 0):
    // what the last move applied is what is kept.
    const percent = e.type === "pointercancel"
      ? parseFloat(getComputedStyle(panes).getPropertyValue("--left"))
      : apply(percentFromEvent(e));
    if (Number.isFinite(percent)) writeStored(STORAGE_KEY, String(percent));
  };
  splitter.addEventListener("pointerup", stop);
  splitter.addEventListener("pointercancel", stop);

  // The split is a control, so it answers the keyboard as one.
  splitter.addEventListener("keydown", (e) => {
    // Alt+Left (on a Mac Cmd+Left) is the browser's Back, not a narrower editor.
    if (e.altKey || e.metaKey) return;
    const current = parseFloat(getComputedStyle(panes).getPropertyValue("--left")) || 50;
    const to = { ArrowLeft: current - 2, ArrowRight: current + 2, Home: MIN, End: MAX }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    writeStored(STORAGE_KEY, String(apply(to)));
  });
}

// On a narrow screen the two panes share the space instead of splitting it.
// The tab strip is invisible at desk width, so this is wired unconditionally
// and simply never used there.
//
// `appOnly` is not an optimisation. ?view=app has ONE pane, and the narrow
// layout's job is to bring one of two to the front - it brought the editor,
// which app-only mode has hidden in CSS, and hid the app behind it. The result
// was an empty box: no editor because the mode says so, no app because a tab
// nobody can see says so. And 820px is not an edge case here, it is the normal
// case - the reading column of a documentation page is narrower than that, so
// every embedded demo on every page was blank.
export function setUpTabs(appOnly = false) {
  if (appOnly) return { show: () => {} };

  const tabs = /** @type {HTMLElement[]} */ ([...document.querySelectorAll(".tab")]);
  // The one query the stylesheet and the panel use (max-width: 820px), negated,
  // rather than a min-width one pixel up: a fractional viewport - 125% zoom
  // puts 1026 device pixels at 820.8 - matched neither, and the CSS drew the
  // desk split while this hid a pane as if the page were narrow.
  const narrow = window.matchMedia("(max-width: 820px)");

  // Brings one pane to the front. At desk width both are on screen side by
  // side, so this only records which tab would be active and leaves the panes
  // alone - hiding the editor because somebody picked a sample would be a
  // strange thing for a wide window to do.
  const show = (which) => {
    for (const tab of tabs) {
      const active = tab.dataset.pane === which;
      tab.classList.toggle("is-active", active);
      // The class is what it looks like; this is what it is. Without it a
      // screen reader reads two tabs and cannot say which one is open.
      tab.setAttribute("aria-selected", String(active));
    }
    if (!narrow.matches) return;
    /** @type {HTMLElement} */ (document.getElementById("pane-left")).hidden = which !== "left";
    /** @type {HTMLElement} */ (document.getElementById("pane-right")).hidden = which !== "right";
  };

  for (const tab of tabs) {
    tab.addEventListener("click", () => show(tab.dataset.pane));
    // The keys a tablist is used with; of two tabs, either arrow is the other.
    tab.addEventListener("keydown", (e) => {
      if (e.altKey || e.metaKey || !/^Arrow[LR]/.test(e.key)) return;
      e.preventDefault();
      const other = tabs.find((t) => t !== tab);
      other?.focus();
      other?.click();
    });
  }

  // Leaving the narrow layout must not leave a pane hidden behind it.
  const reset = () => {
    if (!narrow.matches) {
      /** @type {HTMLElement} */ (document.getElementById("pane-left")).hidden = false;
      /** @type {HTMLElement} */ (document.getElementById("pane-right")).hidden = false;
    } else {
      show(tabs.find((t) => t.classList.contains("is-active"))?.dataset.pane ?? "left");
    }
  };
  narrow.addEventListener("change", reset);
  reset();

  return { show };
}

// The toolbar: one row of what every visit uses, the rest one tap away.
//
// The row keeps Undo, Redo, Samples, Run, Auto, the status line and Export.
// The controls marked `data-overflow="menu"` in index.html - Format, the two
// checker selects, Source, Compare, Reset, App in new tab, the palette, Help,
// full screen and the appearance switch - live in the menu behind the row's
// last button at every width: twenty controls on one row, most of them a
// single glyph, was a bar nobody could read at a glance, and every one of
// them is a command in the palette too. Below 820px, where the split turns
// into tabs, the controls marked a bare `data-overflow` (Auto, Export, the
// way back to the catalogue) join them. MOVED, not copied: the same elements
// with the same ids and listeners, so nothing else on the page knows where
// they are. Until this runs the stylesheet keeps them off the row, so the
// row does not first show them and then snap back. A menu with nothing on
// screen in it has no button.
export function setUpToolbarMenu() {
  const toggle = document.getElementById("toolbar-more");
  const menu = document.getElementById("toolbar-menu");
  if (!toggle || !menu) return;
  const narrow = window.matchMedia("(max-width: 820px)");
  // Each control's place in the row, held by an empty comment before it, so
  // it goes back exactly where it was.
  const places = [...document.querySelectorAll(".toolbar > [data-overflow]")].map((control) => {
    const mark = document.createComment("");
    control.before(mark);
    return { control, mark };
  });

  const close = ({ focus = false } = {}) => {
    if (menu.hidden) return;
    menu.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (focus) toggle.focus();
  };
  // data-overflow="menu" is in the menu at every width; a bare
  // data-overflow only on a phone.
  const inMenu = (control) => narrow.matches || control.dataset.overflow === "menu";
  const place = () => {
    close();
    for (const { control, mark } of places) {
      if (inMenu(control)) menu.append(control);
      else mark.after(control);
    }
    // The button names what is behind it, which is not the same list at the
    // two widths.
    const shown = [...menu.children].filter((c) => getComputedStyle(c).display !== "none");
    const names = shown.map(menuName).filter(Boolean);
    const label = `More: ${names.join(", ")}`;
    toggle.title = label;
    toggle.setAttribute("aria-label", label);
    toggle.hidden = shown.length === 0;
  };
  narrow.addEventListener("change", place);
  place();

  toggle.addEventListener("click", () => {
    const opening = menu.hidden;
    menu.hidden = !opening;
    toggle.setAttribute("aria-expanded", String(opening));
  });
  // Closed the ways a menu is expected to close: a click anywhere else, a
  // click into the app frame (no click in this document - the window losing
  // the focus to a frame of its own is what it looks like from here), and
  // Escape, which hands the focus back to the button.
  document.addEventListener("click", (e) => {
    if (!toggle.contains(/** @type {Node | null} */ (e.target)) && !menu.contains(/** @type {Node | null} */ (e.target))) close();
  });
  addEventListener("blur", () => {
    if (document.activeElement?.tagName === "IFRAME") close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close({ focus: menu.contains(document.activeElement) });
  });
  // The focus goes back to the button before what was chosen acts: closed with
  // the focus in it, the menu dropped the focus to <body>, and a dialog opened
  // from it had a hidden control to give the focus back to.
  const closes = (e) => e.target.closest("button:not(#autorun, #theme), a");
  menu.addEventListener("click", (e) => {
    if (closes(e) && menu.contains(document.activeElement)) toggle.focus();
  }, true);
  // And once something in it is chosen - a dialog, a new tab, the status line
  // saying what Format did, which the open menu would cover. Not after Auto
  // or the appearance switch: switches whose new state is the thing worth
  // seeing, and the appearance takes three presses to go round.
  menu.addEventListener("click", (e) => {
    if (closes(e)) close();
  });
}

// A control's short name in the menu button's label: the word it shows in
// the menu where it has one, else its own text.
function menuName(control) {
  // The words alone - not the key a <kbd> beside them names (Command palette).
  const wordEl = control.querySelector(".menu-word");
  const word = wordEl && [...wordEl.childNodes].filter((n) => n.nodeName !== "KBD").map((n) => n.textContent).join("").trim();
  if (word) return word.replace(/ with original| to original/, "");
  return control.textContent.trim().split("\n")[0];
}
