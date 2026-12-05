# Test case runner

Open the console for JS, TS or Python. Private tests support one case or a sequential batch of at most eight. Define stdin, expected stdout and a comparison mode. Exact preserves text, normalized line endings translate CRLF and CR to LF, and trailing-whitespace mode ignores trailing whitespace. Console lines are joined with newline delimiters. Failed, cancelled, timed-out or truncated runs cannot pass.

Edit, duplicate, reorder, remove or export the test cases. Import validates JSON shape and limits before replacing the saved cases. Tests are stored in this browser under the current account and project, with no project-wide visibility. Treat shared-device storage accordingly. These cases are development aids and are outside official evaluation.

## Per-test deadlines

A private test can use a specific deadline of 2, 5 or 15 seconds or inherit the current run timeout. Optional deadlines round-trip in JSON. Unsupported deadline values are rejected during import.
