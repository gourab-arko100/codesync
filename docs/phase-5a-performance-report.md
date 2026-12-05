# Phase 5A performance report

Realtime health now shares one in-process database check across requests arriving within a three-second window. Health responses are still marked no-store. Render uses the database-aware health endpoint. Chat memoizes rendered code snippets so typing or unrelated panel updates do not repeat syntax splitting for unchanged snippets.

Measure per-frame database authorization throughput, runtime download latency, font and editor loading, report/ZIP peak memory, and reconnect behavior on isolated staging. Treat the single-instance health cache and local browser measurements as separate from hosted capacity.


## Measured public page

Edge Resource Timing on two local production builds, fresh browser context for each width. This test used signed-out landing pages with no configured Clerk provider.

| Width | Baseline navigation | Phase 5A navigation | Script encoded body bytes | Monaco/runtime requests |
| --- | --- | --- | --- | --- |
| 360px | Hidden | Visible | 187,332 before and after | 0 before and after |
| 1440px | Visible | Visible | 187,332 before and after | 0 before and after |

The measured page had no horizontal page overflow. These results do not establish authenticated route performance or hosted latency.
