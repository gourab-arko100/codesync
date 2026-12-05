# Runtime architecture

The execution panel chooses capabilities using the file extension registry. JavaScript runs in a dedicated worker. TypeScript and JavaScript project modules use esbuild WebAssembly for compilation, then run in a separate worker. Python uses Pyodide and an isolated virtual filesystem. SQLite uses sql.js WebAssembly and creates an in-memory database for each run. HTML and CSS render through an allowlisted preview.

The worker runs inside an opaque sandbox frame under a restrictive Content Security Policy. The parent loads only version-pinned deployment assets. Runtime assets are lazy-loaded and reusable as immutable bytes. Each run receives a fresh worker, and the panel disposes it on completion, timeout, cancellation or teardown. No execution endpoint runs student code on the web or realtime service.
