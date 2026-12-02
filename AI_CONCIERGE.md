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

The optional semantic retrieval stage adds OpenAI embeddings (1536 dimensions), cosine similarity ranking of up to 64 eligible candidates, and a bounded in-memory document cache keyed by model and text hash. It returns up to ten offers, rechecking their eligibility after provider calls. Set AI_CONCIERGE_SEMANTIC_ENABLED=true and AI_CONCIERGE_EMBEDDING_MODEL to a compatible embedding model (e.g. text-embedding-3-small) on staging only. Both the base concierge and semantic feature must be enabled. Public offer descriptions and the user query are sent to the embedding provider. Provider failure falls back to structured ranking and retrievalMode indicates the result.

This is a bounded semantic retrieval prototype, not a persistent pgvector index or full generative RAG pipeline. Candidate selection is discount-first before semantic ranking; it is not exhaustive across the catalog. There is no chat UI, conversation memory, menu-price or distance filtering. The cache is per process and nonpersistent.

Run the helper tests from apps/api: `npx tsx --test tests/semanticOffers.test.ts`. Run `npm run typecheck` and `npm run build` as well. Tests have been authored but not executed in this change. Validate ranking with real multilingual queries, provider failures, expired offers and edited offer descriptions in staging before enabling. Future work: pgvector persistence and backfill, retrieval quality evaluation, grounded answer generation, distributed limits and web/mobile UI.
