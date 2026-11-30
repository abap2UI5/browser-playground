// @ts-check
// The provider half of the two key forms (chat.mjs, pilot.mjs): which API
// answers, and for an OpenAI-compatible server its base URL and model. The
// markup is in index.html twice, once per room, with the room's prefix on
// every id; this reads and writes it for both. The key itself is not this
// module's: the rooms hold it in memory (see chat.mjs for why it is never
// stored), and only the provider, the base URL and the model are kept
// between visits (llm-provider.mjs).
import { BASE_URL_EXAMPLES, PROVIDERS, keyHost, readProviderSettings, refusedBaseUrl, writeProviderSettings } from "./llm-provider.mjs";

/** The server a key belongs to: Anthropic, or one base URL. A key held in
 *  memory is sent to that server and no other (chat.mjs, pilot.mjs). */
export const keyTarget = (settings) =>
  settings.provider === "openai" ? `openai ${settings.baseUrl}` : "anthropic";

export function setUpProviderForm(prefix) {
  const el = {
    provider: /** @type {HTMLSelectElement} */ (document.getElementById(`${prefix}-provider`)),
    openai: /** @type {HTMLElement} */ (document.getElementById(`${prefix}-openai`)),
    baseUrl: /** @type {HTMLInputElement} */ (document.getElementById(`${prefix}-base-url`)),
    baseUrls: /** @type {HTMLDataListElement} */ (document.getElementById(`${prefix}-base-urls`)),
    model: /** @type {HTMLInputElement} */ (document.getElementById(`${prefix}-model`)),
    keyLabel: /** @type {HTMLElement} */ (document.getElementById(`${prefix}-key-label`)),
    keyInput: /** @type {HTMLInputElement} */ (document.getElementById(`${prefix}-key-input`)),
    workspace: /** @type {HTMLElement} */ (document.getElementById(`${prefix}-workspace`)),
    noteAnthropic: /** @type {HTMLElement} */ (document.getElementById(`${prefix}-key-note`)),
    noteOpenai: /** @type {HTMLElement} */ (document.getElementById(`${prefix}-key-note-openai`)),
    target: document.getElementById(`${prefix}-key-target`),
  };
  for (const { url, label } of BASE_URL_EXAMPLES) {
    const option = document.createElement("option");
    option.value = url;
    option.label = label;
    el.baseUrls.append(option);
  }

  // The fields that belong to the provider picked, and the words on the key.
  function reflect() {
    const provider = PROVIDERS[el.provider.value] ? el.provider.value : "anthropic";
    const openai = provider === "openai";
    el.openai.hidden = !openai;
    el.workspace.hidden = openai;
    el.noteAnthropic.hidden = openai;
    el.noteOpenai.hidden = !openai;
    el.keyLabel.textContent = PROVIDERS[provider].keyLabel;
    el.keyInput.placeholder = PROVIDERS[provider].keyPlaceholder;
    sayWhereTheKeyGoes();
  }
  el.provider.addEventListener("change", reflect);

  // Where the key goes, said beside the key field before it is typed,
  // whenever that is not the provider's own server. The base URL is
  // remembered (llm-provider.mjs) and a link's ABAP can write what is
  // remembered (linked-code.mjs): a base URL put there by somebody else was
  // the next key typed here, sent to their server with nothing on the form
  // to say so. Said from the fields as they stand, so a URL being typed is
  // said as it is typed - and over plain http to another machine, said too.
  function sayWhereTheKeyGoes() {
    if (!el.target) return;
    // Something typed that is no http(s) address: the default server takes
    // its place (readProviderSettings), and that is said, not left to be
    // found out by where the key went.
    if (el.provider.value === "openai" && refusedBaseUrl(el.baseUrl.value)) {
      el.target.hidden = false;
      const host = document.createElement("strong");
      host.textContent = new URL(PROVIDERS.openai.baseUrl).host;
      el.target.replaceChildren("That base URL is not an http(s) address - your key would be sent to ", host, " instead.");
      return;
    }
    const where = keyHost(read());
    el.target.hidden = !where;
    if (!where) return;
    const host = document.createElement("strong");
    host.textContent = where.host;
    el.target.replaceChildren(
      "Your key will be sent to ",
      host,
      where.plain ? " - over plain http, readable on the way." : ".",
    );
  }
  el.baseUrl.addEventListener("input", sayWhereTheKeyGoes);

  /** The fields as they stand, completed with the defaults. */
  const read = () =>
    readProviderSettings({ provider: el.provider.value, baseUrl: el.baseUrl.value, model: el.model.value });

  /** Puts what is stored into the fields - on every open, so a field left
   *  half edited goes back to what counts. */
  function fill(settings = readProviderSettings()) {
    el.provider.value = settings.provider;
    el.baseUrl.value = settings.baseUrl ?? "";
    el.model.value = settings.model ?? "";
    reflect();
  }

  /** Keeps the fields and answers them. */
  function save() {
    const settings = read();
    writeProviderSettings(settings);
    fill(settings);
    return settings;
  }

  /** A server of the reader's own with no model named: there is no default
   *  for it - "gpt-5" was stored for an Ollama that has never heard of it,
   *  without a word. Said beside the key, the caret in the field. */
  function modelMissing() {
    if (el.provider.value !== "openai" || el.model.value.trim() !== "") return false;
    if (read().baseUrl === PROVIDERS.openai.baseUrl) return false;
    if (el.target) {
      el.target.hidden = false;
      el.target.replaceChildren("Name the model this server runs - there is no default for it.");
    }
    el.model.focus();
    return true;
  }
  el.model.addEventListener("input", sayWhereTheKeyGoes);

  fill();
  return {
    fill,
    save,
    read,
    modelMissing,
    /** Whether a key is needed at all - a local server takes none. */
    keyRequired: () => !PROVIDERS[read().provider].keyOptional,
  };
}
