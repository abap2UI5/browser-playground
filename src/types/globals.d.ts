// What the type check has to be told about the realms these modules run in,
// and cannot read off a module: the names the build writes into a file, the
// globals another script on the page defines, and the one Node name the
// bundler injects. Nothing here is emitted or shipped - `npm run typecheck`
// is the only reader.

// UI5's namespace in the app frame (src/shell/frontend-bridge.js). Untyped on
// purpose: the bridge reaches into a handful of private corners of it.
declare const sap: any;

interface Window {
  sap: any;
  /** The embed loader's two functions (src/embed/abap2ui5-embed.js). */
  abap2ui5Embed?: { setUp: (root?: ParentNode) => void; url: (options: any) => Promise<string> };
  /** Set by the frame's bridge: restart the app in place, and the AI Agent's hooks. */
  __z2ui5PlaygroundRestart?: (...args: any[]) => any;
  __z2ui5PlaygroundPilot?: any;
}

// The literals tools/service-worker.mjs writes into src/shell/sw.js.
declare const __CHUNKS__: string[];
declare const __CORE__: Record<string, string>;
declare const __DOCS__: Record<string, string>;
declare const __APP_FIRST_LOAD__: string[];
declare const __ASSET_HASHES__: Record<string, string>;

// Node's Buffer, which esbuild injects into the runtime bundle
// (src/runtime/buffer-shim.mjs) - only what the crypto shim uses of it.
declare const Buffer: {
  from(data: any, encoding?: string): Uint8Array & { toString(encoding?: string): string };
  isBuffer(value: any): boolean;
};
