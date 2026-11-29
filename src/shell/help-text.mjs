// @ts-check
// The help dialog's prose: what each of the three pages does, the headings
// over its key table, and the credits. A chunk, written into the dialog the
// first time it opens (openHelp( ) in help.mjs) - it was 140 lines of the
// document every visit parsed, and few visits open the help. Static markup
// of this repository's own, no value from anywhere else goes into it.
export const HELP_BODY = `
    <h3 class="help-head" id="help-about-head">What this tool does</h3>
    <div class="help-about" data-tool="playground">
    <p>
      ABAP on the left, the app it produces on the right, and nothing in between
      but the browser. No server, no SAP system, no backend of any kind — the
      page you are looking at is a static file, and everything below happens in
      this tab. What the framework underneath it can do is in the
      <a href="https://abap2ui5.github.io/docs/" target="_blank" rel="noopener">documentation</a>
      — which is also where the bar's Documentation goes, on a window wide
      enough to carry the nav.
    </p>

    <h3>How it works</h3>
    <ol>
      <li>The abap2UI5 sources are downported and translated to JavaScript at
        build time, and bundled with the ABAP standard library into one module
        this page loads.</li>
      <li>An in-memory SQLite, compiled to WebAssembly, takes the place of the
        database abap2UI5 keeps its drafts in.</li>
      <li>abaplint parses the real framework sources so the editor can check
        your class against them, and compiles only your classes when you press
        Run — about twenty milliseconds. The
        <a href="https://github.com/abap2UI5/linter" target="_blank" rel="noopener">abap2UI5 linter</a>
        checks the view your builder chain produces against a UI5 release, which
        is how an icon that does not exist gets reported at all.</li>
      <li>The abap2UI5 frontend runs in an iframe and talks to its backend over
        a plain <code>fetch</code>. The playground answers that one request from
        the framework running in this page, so from the framework's point of
        view nothing changed.</li>
    </ol>

    <h3>Where the apps come from</h3>
    <p>
      <b>Samples</b> above carries a handful of built-in samples to start
      from and browses, without leaving this page, the samples of all three
      sibling repositories - the same list the
      <a href="https://abap2ui5.github.io/samples-site/">sample catalog</a> holds, which is where to go when
      a search is worth linking to. What needs a real system is listed there
      too, and stays where the system is:
    </p>
    <!-- NOT .about-credits: that list is other people's work, and a test holds
         it to naming none of ours. This one names ours on purpose. -->
    <ul class="about-where">
      <li><a href="https://github.com/abap2UI5/samples" target="_blank" rel="noopener">Learn</a>
        — the path through abap2UI5 itself, one idea per sample: bindings,
        events, popups, navigation, whole apps.</li>
      <li><a href="https://github.com/abap2UI5/samples-controls" target="_blank" rel="noopener">Controls</a>
        — the UI5 demo kit rebuilt in ABAP, searchable by control, by library
        and by the release a sample needs.</li>
      <li><a href="https://github.com/abap2UI5/samples-stack" target="_blank" rel="noopener">Stack</a>
        — abap2UI5 with OData, RAP, WebSockets or the launchpad. Those are the
        one set that will <em>not</em> run here: they need a real system, which
        is the whole point of them.</li>
    </ul>

    <h3>Where it stops</h3>
    <p>
      A few classes, not a package: no tables of your own, no message classes,
      no CDS. Nothing reaches outside the browser — no RFC, no files. Only what
      the transpiler implements, and only the UI5 libraries built in. Your code
      is kept in this browser; the app's data is not.
    </p>

    </div>
    <div class="help-about" data-tool="ai" hidden>
      <p>
        Describe the app you need, in a sentence or with a specification, a
        screenshot or an Excel sheet attached. Claude writes it as one abap2UI5
        class, runs it here in the browser - no SAP system - and fixes what the
        syntax check and the abap2UI5 linter find. Ask for changes until it
        fits, then take it out with Export: a zip for abapGit, or the code
        in another tool.
      </p>
      <p>
        Your API key stays in this tab's memory for the visit and is sent only
        to the server it was typed for. The release select in the bar is your
        SAP system: the code is checked against it.
      </p>
    </div>
    <div class="help-about" data-tool="pilot" hidden>
      <p>
        An abap2UI5 app runs on the right; Claude operates it while you watch.
        Say what should happen - fill a form, check values, go through an
        order list - and Claude reads the screen, fills the fields and presses
        the buttons, in your browser. Take the controls yourself any time.
      </p>
      <p>
        Change app opens another sample or a class of your own, Restart starts
        it again on a fresh database, and What Claude sees shows the screen as
        the model reads it. Your API key stays in this tab's memory for the
        visit.
      </p>
    </div>
    <h3 class="help-head" id="help-keys-head">Keyboard shortcuts</h3>
    <table class="keys help-keys" aria-labelledby="help-keys-head"></table>

    <h3>Credits</h3>
    <p>
      The playground is mostly wiring. Kudos goes to the projects it is wired
      out of — and they are worth a look on their own:
    </p>
    <ul class="about-credits">
      <li><a href="https://github.com/abaplint/transpiler" target="_blank" rel="noopener">abaplint transpiler</a>
        — ABAP to JavaScript. The playground exists because this does.</li>
      <li><a href="https://github.com/abaplint/abaplint" target="_blank" rel="noopener">abaplint</a>
        — the parser, the syntax check and the language server behind the
        editor's diagnostics, hover, rename and pretty printer.</li>
      <li><a href="https://github.com/open-abap/open-abap-core" target="_blank" rel="noopener">open-abap-core</a>
        — the ABAP standard library, written in ABAP and transpiled with
        everything else. Every <code>CL_ABAP_*</code> and <code>CX_*</code> you
        use comes from here.</li>
      <li><a href="https://github.com/SAP/openui5" target="_blank" rel="noopener">OpenUI5</a>
        — the frontend, built into this site rather than linked from a CDN, so
        the playground carries its own and works when nothing else does.</li>
      <li><a href="https://github.com/microsoft/monaco-editor" target="_blank" rel="noopener">Monaco</a>
        — the editor from VS Code.</li>
      <li><a href="https://github.com/sql-js/sql.js" target="_blank" rel="noopener">sql.js</a>
        — SQLite as WebAssembly, standing in for the database.</li>
    </ul>
    <p class="about-thanks">
      Read their code, star them, open the issue you ran into, send the pull
      request. That is the thanks that reaches an open source project. Thank you.
    </p>
`;
