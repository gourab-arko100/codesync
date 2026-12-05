# Gemini configuration

CodeSync uses the official Google Gen AI SDK for text generation. Installation is via npm ci. Web-server code uses a single operator-selected model and keeps the key out of browser bundles.

In the root `.env.local` for development or the Vercel web environment for deployment, set GEMINI_API_KEY, GEMINI_MODEL and AI_ENABLED=true. For example, evaluate gemini-3.8-flash in a disposable Google AI Studio project if it appears in your account's supported model list. Google lists a free standard tier for that model as of this phase. Model access, terms, regions, quotas and rates can change. Check the [Gemini model catalog](https://ai.google.dev/gemini-api/docs/models) and [provider pricing](https://ai.google.dev/gemini-api/docs/pricing). Leave billing off when validating a free-tier setup. CodeSync does not fall back to a paid model or enable billing.

Only the web service needs Gemini configuration. Keep AI_ENABLED=false to use the rest of CodeSync without provider credentials. A missing key, disabled deployment, provider outage, invalid configured model or exhausted quota gives a clear failure with no generated substitution. The SDK streams chunks under a 45-second application deadline. Viva requests collect the structured response before Zod validation. See Google's [structured output documentation](https://ai.google.dev/gemini-api/docs/structured-output).

Local tests inject explicit fixture providers into the service. Production routes always use the real SDK adapter. Fixture responses are never offered by a deployed UI. Verify real provider capability with a non-sensitive prompt and a short question set before deployment.

## Academic drafting

Academic exports do not call Gemini. The Documentation tab can open the existing Gemini-backed private assistant, subject to configuration, account limits and explicit context approval. Accept useful content by reviewing and copying it into a document or editable technical section.
