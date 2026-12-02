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


## Optional persistent retrieval and grounded selection

The next stage supports PostgreSQL pgvector storage and constrained LLM selection of retrieved offer IDs. Apply the SQL in `apps/api/prisma/optional/concierge-vector.sql` explicitly on staging with a role authorized to install the vector extension. This is deliberately outside automatic Prisma migrations. Verify the table and extension before enabling AI_CONCIERGE_PGVECTOR_ENABLED=true alongside semantic retrieval. Embeddings are generated lazily for the bounded candidate set, keyed by offer ID and model, and refreshed when the embedded text hash changes. User query vectors are not stored. No full-catalog backfill or approximate nearest-neighbor index is included. If storage fails, the API falls back to in-memory semantic retrieval.

Set AI_CONCIERGE_RAG_ENABLED=true to enable the grounded selection stage, with a chat model supporting JSON object output. The model receives the query and retrieved public records, and returns only up to five existing IDs. Unknown IDs or malformed output trigger ranked fallback. The API rechecks selected offers against live eligibility and returns factual database fields, not generated descriptions or prices. This is a constrained retrieval-augmented recommendation pipeline, not a free-text conversational answer generator.

Run from apps/api: `npx tsx --test tests/semanticOffers.test.ts tests/groundedRecommendations.test.ts`, then `npm run typecheck` and `npm run build`. Tests are authored, not executed. Staging integration checks must cover fresh and cached vectors, changed descriptions, missing extension, concurrent updates, expired offers, malformed model outputs, and provider timeouts. Verify Prisma migration drift implications before adopting the optional table permanently. All new modes default off; no live database changes have been applied.


## Web concierge interface

The active consumer homepage includes a responsive AI concierge section when GET /api/concierge/status reports enabled. The status endpoint exposes only a boolean; no credentials are returned. Login is required to submit queries. The interface shows actual offer cards with detail links, discount (if present), Baku-time expiry, provider fallback notices and limitations. It supports example prompts, cancellation, retry and clearing session-local history. Queries are independent; no conversation history is sent to the server. Native Expo UI is not included.

Staging checks: run the API and web typechecks/builds; verify that the section is hidden when disabled, login and return navigation work, a valid authenticated query returns links to approved offers, 401/429/503 and timeout states are legible, clearing cancels pending results, and mobile widths do not overflow. Browser and integration tests have not been executed for this change. Enable only after staging verification.
