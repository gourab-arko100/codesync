# AI usage and limits

The web service reserves capacity before contacting Gemini. UTC defaults are 12 requests per user per day, 100 per user per month, and 100 per deployment per day. An additional three per minute applies per user. Each user can have one active reservation, and the deployment can have five. PostgreSQL serializes reservations with an advisory transaction lock. Nonce uniqueness prevents reusing an admitted request. Stale reservations stop blocking concurrency after 90 seconds, and still count toward the request budget.

AI_MAX_CONTEXT_CHARACTERS defaults to 16,000 serialized request characters. AI_MAX_OUTPUT_TOKENS defaults to 1,800 provider tokens. An additional 48,000-character response ceiling protects the application. The server caps selected files and checks serialized context again. A 45-second application timeout bounds network work. Cancelling locally cannot guarantee that a provider will stop processing or waive usage.

Failures and cancellations count toward admitted limits. Rate-limited attempts are aggregated from at most one recorded rejection per user per minute. Successful and failed provider calls can record actual input and output token metadata when returned. Canceled or rejected streams can lack token counts. CodeSync reports neither billing nor a fabricated token estimate.

Administrators can lower the deployment ceilings, disable AI, and restrict individual lower-role accounts. These changes require an audited reason. The web environment is an upper bound. Monitoring shows only usage aggregates and configuration status. Operators should review current Google quotas for the configured account and model.
