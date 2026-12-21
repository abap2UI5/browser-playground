// @ts-check
// The project menu in each workspace. The Layout Editor shares the data
// via its copy of family.mjs. Export uses only the four tools.
//
// The links are relative where the tool is on this deployment: ai/index.html
// and pilot/index.html carry `<base href="../">`, so "ai/" resolves to the
// same address from all three documents.

import { PROJECTS, TOOLS } from "./family.mjs";

// The list is family.mjs's, the one file the layout editor carries a byte-equal
// copy of; re-exported for the modules that have always imported it from here.
export { TOOLS };

/** Fills every `details.tool-switch` on the page with the list, and closes
 *  them the two ways a menu is expected to close and a <details> does not: a
 *  click anywhere outside it (or into the app frame) and Escape. */
export function setUpToolSwitch() {
  const switches = /** @type {HTMLDetailsElement[]} */ ([...document.querySelectorAll("details.tool-switch")]);
  if (!switches.length) return;
  for (const sw of switches) {
    const here = sw.dataset.tool;
    const menu = document.createElement("nav");
    menu.className = "tool-menu";
    menu.setAttribute("aria-label", "abap2UI5 projects");
    for (const tool of PROJECTS) {
      const a = document.createElement("a");
      a.href = tool.href;
      a.target = "_self";
      if (tool.id) {
        a.dataset.tool = tool.id;
        if (tool.id !== here) {
          a.target = "_blank";
          a.rel = "noopener";
          a.addEventListener("click", () => { sw.open = false; });
        }
      }
      const name = document.createElement("b");
      name.textContent = tool.name;
      a.append(projectIcon(tool.icon), name);
      if (tool.id === here) {
        a.setAttribute("aria-current", "page");
        // The tool on screen: going to it again would only reload the page
        // and throw away what is on it.
        a.addEventListener("click", (e) => {
          e.preventDefault();
          sw.open = false;
        });
      }
      menu.append(a);
    }
    sw.append(menu);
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

/** @param {string} d */
function projectIcon(d) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", d);
  svg.append(path);
  return svg;
}
