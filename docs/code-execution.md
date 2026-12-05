# Browser execution and website preview

## Supported files

- JavaScript (`.js`, `.mjs`) executes as an asynchronous script in a browser worker. Await asynchronous operations that need to finish before the run ends. `prompt()` consumes one line from the Standard input field.
- TypeScript (`.ts`) uses the browser build of esbuild-wasm to transpile into JavaScript before starting the same worker/messaging flow. Use standalone scripts. This is syntax transpilation without dependency resolution or type checking.
- Python (`.py`) runs in a fresh Pyodide interpreter per execution. Standard input supplies lines to `input()`. The bundled standard library is available subject to browser constraints. The runtime does not install packages. The Pyodide `js` module receives an empty globals object.
- HTML and CSS use the Website preview. Choose an HTML document, `index.html`, or the first available HTML document. For CSS in a project without HTML, the panel applies the stylesheet to sample markup.
- Other extensions are editable with Run disabled.

## Execution lifecycle

Use **Run current file** or **Alt+Enter**. Output remains in the current browser workspace, with separate log, warning and error levels. Stop disposes the frame and its worker. Each run starts a fresh worker and preserves the source. The console shows elapsed time and up to ten runs for the current panel session.

Select an execution timeout of 2, 5 or 15 seconds. Runtime preparation has a separate 60-second ceiling and the asset fetches have 45-second timeouts. An in-flight trusted asset download can finish after Stop for reuse. A JavaScript run completes when its awaited entrypoint settles. Use `await` around timer-based promises to keep the run alive for their output.

## Isolation

The app creates an iframe with `sandbox="allow-scripts"` and an opaque origin. A trusted nonce-protected bootstrap creates a blob worker inside that frame. The worker inherits the frame CSP, which denies network connections and disallows ordinary remote scripts, frames, objects, forms, and resource loads. The parent checks message origin, iframe identity, a per-frame token, and message shape. The frame controls worker teardown and forwards bounded output. Start messages carry student code, optional typed input, and fixed pinned runtime assets. No Clerk tokens, database credentials or privileged handles are included.

Pyodide assets are downloaded by the trusted parent without credentials from fixed same-site paths and supplied as bytes. The worker serves the required runtime asset lookups from those bytes and relies on CSP to block all other network access. esbuild-wasm parses TypeScript in a separate trusted compiler worker, then sends the generated code to the opaque runtime worker for execution. The Next.js and collaboration servers only persist or serve source.

The preview rebuilds passive markup from an allowlist. CSS passes through the frame CSP. JavaScript uses a small worker-backed bridge for element lookups by ID, first tag or class, `textContent`, `click` listeners and `DOMContentLoaded`. The bridge only passes selector keys and text. Full browser DOM APIs, inline event attributes, URLs, form submission, navigation, browser storage, remote assets, modules and module imports are unsupported. Project JavaScript cannot run inside the frame's document context.

## Preview interaction

Use **Website preview** or Run from an HTML or CSS file. Relative stylesheet links and classic script references can resolve to saved project files. The currently open Monaco buffer overrides the saved copy, including newly received collaborative changes when the user refreshes. Other files use saved text from the project ZIP endpoint. Auto-refresh is opt-in and reacts to local edits only. It reuses the last saved project snapshot while the file tree is unchanged. Use **Refresh / reset** to load saved files again and re-create the preview.

Choose desktop, tablet, mobile, or custom frame dimensions. Fullscreen enlarges the panel without changing its selected viewport dimensions. Preview workers stop on close, reset, a five-second startup deadline or a two-minute preview session limit.

## Limits and checks

Each workspace panel permits one code run and one preview at a time. Limits include 128 KiB of runner source, 256 KiB of combined preview source, 8 KiB of input, bounded messages and preview mutations, and 1,500 rendered nodes with a depth limit. Nested workers are disabled in the runtime worker. Browser memory limits are implementation-dependent and hard per-worker heap quotas are unavailable here. Review additional browsers and deployment headers before enabling the feature for untrusted production workloads.

`npm run dev` and `npm run build` copy pinned assets from npm packages. JavaScript execution has no separate runtime download. TypeScript and Python assets load on demand. Python's fetched asset bytes are reused within the page, while each execution initializes a clean interpreter.

Run `npm test` for contracts and `npm run test:e2e` for browser checks. The runtime tests load the application runtime modules in a Playwright-only page and use the production server for runtime assets. Full signed-in collaboration tests separately require Clerk storage states and a test database.

## Phase 3C additions

This earlier description is extended by the runtime registry, project-module support, SQL workspace and private browser-local preset/test tools. Follow [advanced execution](advanced-execution.md), [SQLite workspace](sql-workspace.md), and [execution security](execution-security.md) for current behavior and limits.
