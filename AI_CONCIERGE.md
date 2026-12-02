# AI restaurant concierge (initial API implementation)

This opt-in API uses OpenAI function calling to translate natural-language requests into validated cuisine and minimum discount filters. It retrieves currently active, approved offers from PostgreSQL via Prisma. Responses contain database records rather than model-generated venue names or prices.

## Setup

Set server-side environment variables AI_CONCIERGE_ENABLED=true, OPENAI_API_KEY, and AI_CONCIERGE_MODEL (a model supporting Chat Completions function calling). Never put the key in a client build or commit it. The feature defaults to disabled. Use a local or staging database first.

POST /api/concierge with an authenticated session and JSON such as {"message":"Find Italian restaurants with at least 20% discount"}.

The response contains extracted filters, up to ten matching offers, and explicit limitations. Requests are capped at five per user per minute and four concurrent provider calls per API process; these limits are not distributed. Provider calls have a twelve-second timeout. Only public offer and restaurant fields are returned. No write tools are exposed. The user's message is sent to the model provider; avoid including personal information.

## Acceptance checks (manual, not executed)

- Run the existing API typecheck and build commands.
- Unauthenticated request: 401.
- Disabled feature or absent credentials: 503.
- Empty message or more than 500 characters: 400.
- Valid cuisine/discount query: only active approved matching offers, with real IDs.
- Future, expired, rejected, and inactive offers must never appear.
- Provider failure or invalid tool arguments: 503.
- More than five requests in a minute from one account: 429.
- Prompt injection cannot introduce additional tools or database write operations.
- No match: empty offers array.

## Scope and next steps

This is structured retrieval and function calling, not vector RAG. No embedding index, semantic ranking, chat UI, conversation memory, menu-price or distance filtering is implemented yet. Next steps include automated mocked-provider tests, staging verification, a distributed rate limiter, vector retrieval with evaluation, and web/mobile UI. Do not enable on production until reviewed and tested.
