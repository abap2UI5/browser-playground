// @ts-check
// The AI Agent's compact toolbar and its mobile action sheets. The original
// controls still own the commands, including the selected provider and app.
export function setUpPhoneBar(el, setView, setSees) {
  const media = matchMedia("(max-width: 820px)");
  const { show, close, menu, actions } = phoneSheet(media, "AI Agent");
  const find = (selector) => /** @type {HTMLElement} */ (document.querySelector(selector));
  menu(find("#pilot-bar .tool-switch summary"), find("#pilot-bar .tool-menu"), "abap2UI5");
  menu(find("#pilot-export summary"), find("#pilot-export .export-list"), "Export");

  find("#pilot-bar .phone-more").onclick = () => {
    find("#sheet-app").textContent = find("#phone-app-name").title;
    find("#sheet-sees").textContent = el.sees.textContent;
    find(".sheet-theme").textContent = find("#pilot-theme").dataset.appearance || "system";
    for (const button of actions.querySelectorAll("button")) {
      const source = document.getElementById(button.dataset.action || "");
      button.disabled = source instanceof HTMLButtonElement && source.disabled;
    }
    show();
  };
  actions.addEventListener("click", (event) => {
    const action = event.target instanceof Element && event.target.closest("button")?.dataset.action;
    if (!action) return;
    if (action === "pilot-sees") {
      const wasOpen = !el.seesPanel.hidden;
      show(el.sees.textContent, el.seesPanel, () => setSees(wasOpen));
      setSees(true);
      return;
    }
    close();
    if (action === "pilot-key-button" || action === "pilot-new") setView("chat");
    if (action === "pilot-key-button" && !el.keyForm.hidden) {
      el.keyInput.focus();
      return;
    }
    document.getElementById(action === "theme" ? "pilot-theme" : action)?.click();
  });
}
// The sheet borrows live menus so their handlers, disabled states and
// keyboard shortcuts stay in sync with the desktop toolbar.
function phoneSheet(media, title) {
  const sheet = /** @type {HTMLDialogElement} */ (document.querySelector('.phone-sheet'));
  const actions = /** @type {HTMLElement} */ (sheet.querySelector('.sheet-actions'));
  const content = /** @type {HTMLElement} */ (sheet.querySelector('.sheet-content'));
  const heading = /** @type {HTMLElement} */ (sheet.querySelector('h2'));
  let restore = () => {};
  const reset = () => {
    restore();
    restore = () => {};
  };
  const close = () => {
    sheet.close();
    reset();
  };
  function show(label = title, panel = actions, onClose = () => {}) {
    reset();
    heading.textContent = label;
    actions.hidden = panel !== actions;
    if (panel !== actions) {
      const slot = document.createComment('sheet panel');
      panel.replaceWith(slot);
      const hidden = panel.hidden;
      panel.hidden = false;
      content.append(panel);
      restore = () => {
        slot.replaceWith(panel);
        panel.hidden = hidden;
        onClose();
      };
    }
    if (!sheet.open) sheet.showModal();
    else sheet.querySelector('button')?.focus();
    sheet.scrollTop = 0;
  }
  /** @param {HTMLElement} trigger @param {HTMLElement} panel @param {string} label */
  function menu(trigger, panel, label) {
    trigger.addEventListener('click', (event) => {
      if (!media.matches) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      show(label, panel);
    }, true);
    panel.addEventListener('click', (event) => {
      if (sheet.open && event.target instanceof Element && event.target.closest('button,a')) close();
    });
  }
  sheet.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  sheet.addEventListener('click', (event) => {
    if (event.target === sheet || (event.target instanceof Element && event.target.closest('[data-action="close"]'))) close();
  });
  media.addEventListener('change', close);
  return { show, close, menu, actions };
}
