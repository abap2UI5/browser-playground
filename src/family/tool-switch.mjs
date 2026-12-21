// @ts-check
// The project menu in each workspace. The Layout Editor shares the data
// via its copy of family.mjs. Export uses only the four tools.
//
// The links are relative where the tool is on this deployment: ai/index.html
// and pilot/index.html carry `<base href="../">`, so "ai/" resolves to the
// same address from all three documents.

import { TOOLS } from "./family.mjs";

// The list is family.mjs's, the one file the layout editor carries a byte-equal
// copy of; re-exported for the modules that have always imported it from here.
export { TOOLS };

/** Fills every `details.tool-switch` on the page with the list, and closes
 *  them the two ways a menu is expected to close and a <details> does not: a
 *  click anywhere outside it (or into the app frame) and Escape. */
export function setUpToolSwitch() {
  const switches = /** @type {HTMLDetailsElement[]} */ ([...document.querySelectorAll("details.tool-switch")]);
  if (!switches.length) return;
  const template = /** @type {HTMLTemplateElement} */ (document.getElementById("project-menu"));
  for (const sw of switches) {
    sw.append(template.content.cloneNode(true));
    const current = sw.querySelector(`a[data-tool="${sw.dataset.tool}"]`);
    current?.setAttribute("aria-current", "page");
    // Selecting this workspace should leave its contents intact.
    current?.addEventListener("click", (e) => {
      e.preventDefault();
      sw.open = false;
    });
  }
  const closeAll = (/** @type {EventTarget | null} */ target) => {
    for (const sw of switches) if (sw.open && !(target instanceof Node && sw.contains(target))) sw.open = false;
  };
  document.addEventListener("click", (e) => closeAll(e.target));
  addEventListener("blur", () => {
    if (document.activeElement?.tagName === "IFRAME") closeAll(null);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const open = switches.find((sw) => sw.open);
    if (!open) return;
    open.open = false;
    open.querySelector("summary")?.focus();
  });
}
