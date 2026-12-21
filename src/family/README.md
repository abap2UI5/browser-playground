# @abap2ui5/site-kit

What the four abap2UI5 browser tools - Playground, AI App Builder, AI Agent and
[browser-layout-editor](https://github.com/abap2UI5/browser-layout-editor) -
agree on, as one package instead of copies compared byte for byte by each
repository's CI.

| Module | What it holds |
| --- | --- |
| `family` | Data only: `PROJECTS`, `TOOLS`, the appearance key and states, the ABAP release key and `RELEASES`, `WORDS`, `EXPORT_ENTRIES`, `VSCODE_URI`, `KEYS` |
| `tool-switch` | Project navigation from the current tool’s name |
| `theme-boot` | The inline theme scripts every document carries before first paint |
| `help-keys` | The help dialog's key table |
| `palette` | The command palette (Ctrl+K) |
| `search-engine` | The site search's matcher |
| `search-terms` | The free-text filter of the samples dialog and catalogue |
| `sample-marks` | The `(A)`/`(C)` capability markers of a sample title, said in words |

The folder imports nothing outside itself (`tests/node/site-kit.test.mjs`
holds that), so it can be published as it is:

```sh
npm publish src/family --access public
```

Until it is published and the other repositories depend on it, the copies
stay as they are: `browser-layout-editor/src/family.js` (compared against
`family.mjs` here) and `search-engine.mjs` (compared here against
abap2UI5/docs' `scripts/lib/search-engine.js`). Once it is on npm, each of
them pins `@abap2ui5/site-kit` exactly, imports from it, and drops its copy
and its comparison test; `search-engine.mjs` is then written here and nowhere
else.
