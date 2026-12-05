# Supported languages

| Language | Runtime | Notes |
| --- | --- | --- |
| JavaScript | Browser engine | Relative JS/TS source bundling, async functions and line-based prompt input. |
| TypeScript | esbuild WASM 0.28.2 | Transpilation and relative bundling. Full TypeScript type checking and npm module resolution are outside the runtime. |
| Python | Pyodide 0.29.3 with Python 3.13.2 | Standard library, selected project modules and line-based stdin. |
| SQL | SQLite 3.54.1 using sql.js 1.17.0 | Fresh in-memory SQLite for each run. |
| HTML and CSS | Sandboxed browser preview | Select a local page, relative styles and classic scripts, viewport controls and a limited DOM facade. |
| C, C++, Java, PHP, Rust and Go | Editing only | A verified compatible compiler and isolation environment are required before enabling execution. |

The runtime pack is served by Next from its static assets. Uncompressed payloads are about 13.3 MiB for esbuild WASM, 11.7 MiB for Pyodide runtime files and 0.72 MiB for the SQLite loader plus WASM. Test on low-memory devices. Microsoft Edge was used for local browser verification.

## Phase 4A verification

The browser runtime matrix remains JavaScript, TypeScript, Python and SQLite, with HTML/CSS preview. Private test cases may specify a deadline of 2, 5 or 15 seconds. Additional languages remain editing-only pending safe execution infrastructure.
