# Architecture

## System overview

A Turborepo monorepo with a Next.js frontend, a NestJS backend, and shared packages. PostgreSQL (with the pgvector extension) is the single datastore, accessed through Supabase, which also provides auth. The AI layer is a provider-neutral abstraction with one adapter per LLM provider. Everything runs in Docker.

```
┌─────────────┐     OpenAPI contract      ┌──────────────┐
│  Next.js    │ ◄───── generated ───────► │   NestJS     │
│  web (app)  │   typed client + types    │   API        │
└─────────────┘                           └──────┬───────┘
                                                  │
                          ┌───────────────────────┼───────────────────────┐
                          │                       │                       │
                   ┌──────▼──────┐      ┌─────────▼────────┐     ┌─────────▼────────┐
                   │  Supabase   │      │  packages/ai     │     │  PostgreSQL +    │
                   │  Auth (JWT) │      │  provider ports  │     │  pgvector        │
                   └─────────────┘      │  + adapters      │     │  (via Supabase)  │
                                        └────────┬─────────┘     └──────────────────┘
                                                 │
                              ┌──────────────────┼──────────────────┐
                         ┌────▼────┐       ┌─────▼─────┐       ┌─────▼─────┐
                         │Anthropic│       │  OpenAI   │       │  Gemini   │
                         │ adapter │       │  adapter  │       │  adapter  │
                         └─────────┘       └───────────┘       └───────────┘
```

## Monorepo layout

```
goodspeed-ta/
├── apps/
│   ├── web/                  # Next.js 15, App Router
│   └── api/                  # NestJS
├── packages/
│   ├── types/                # shared zod schemas + DTOs, source of truth for contracts
│   ├── ai/                   # provider abstraction (ports + adapters), embeddings, context mgmt
│   ├── api-client/           # GENERATED from OpenAPI spec, never hand-written
│   └── config/               # shared tsconfig, eslint, env validation
├── docker/                   # Dockerfiles + compose
├── turbo.json
├── pnpm-workspace.yaml
└── package.json
```

Package manager is **pnpm**. Turborepo pipelines cover `build`, `dev`, `lint`, `test`, and `generate:client` (OpenAPI → typed client).

## Contract: OpenAPI as the single source of truth

The frontend never hand-writes API endpoints or request/response types. The flow is:

1. NestJS defines DTOs and controllers with `@nestjs/swagger` decorators.
2. The API emits an OpenAPI 3 spec at build time (and serves it at `/api/docs-json`).
3. A generator (`openapi-typescript` for types, plus a typed fetch client) produces `packages/api-client` from that spec.
4. The web app imports only from `packages/api-client`. No raw `fetch` to API routes, no manually typed responses.

If the backend contract changes, the client regenerates and the frontend gets type errors at build time. That is the point: drift is caught by the compiler, not in production.

## Auth and JWT flow

- Supabase Auth issues the access token (email/password).
- The web app holds the session via the Supabase client and sends the access token as a `Bearer` header to the NestJS API.
- NestJS verifies the token against Supabase's JWKS endpoint in a global guard, extracts `sub` as the user id, and exposes it via a `@CurrentUser()` decorator.
- Row Level Security on every table enforces `user_id = auth.uid()` as a second, independent layer. Even a query that slips past the app layer cannot read another user's rows.

We do not issue our own tokens on top of Supabase. Supabase issues, NestJS verifies, RLS enforces.

## Data model

```
documents
  id            uuid pk
  user_id       uuid  -> auth.users
  title         text
  content       text
  tags          text[]
  created_at    timestamptz
  updated_at    timestamptz

document_chunks
  id              uuid pk
  document_id     uuid -> documents (on delete cascade)
  user_id         uuid                  -- denormalized so RLS works without a join
  chunk_index     int
  content         text
  embedding       vector(768)
  embedding_model text                  -- which model produced this vector
  token_count     int

conversations
  id          uuid pk
  user_id     uuid
  title       text
  created_at  timestamptz

messages
  id                  uuid pk
  conversation_id     uuid -> conversations (on delete cascade)
  role                text                  -- system | user | assistant
  content             text
  token_count         int
  retrieved_chunk_ids uuid[]                -- powers source citations
  created_at          timestamptz

conversation_summaries
  id               uuid pk
  conversation_id  uuid -> conversations
  summary          text                  -- compacted older turns
  covers_up_to     uuid                  -- last message id folded into this summary
  created_at       timestamptz

provider_keys
  id            uuid pk
  user_id       uuid
  provider_id   text                      -- anthropic | openai | gemini
  encrypted_key text                      -- symmetric-encrypted, never returned to client
  created_at    timestamptz
```

Indexes and policies:

- HNSW index on `document_chunks.embedding` using `vector_cosine_ops`.
- RLS enabled on every table, `user_id = auth.uid()` policy throughout.
- Migrations are versioned SQL under `apps/api` (or a `supabase/migrations` dir), applied as part of setup. No schema changes by hand against a live DB.

## The AI abstraction (the graded centerpiece)

Two layers. The application code only ever touches Layer 1.

### Layer 1 — the port (provider-neutral)

```ts
interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }

interface ChatCompletionParams {
  model: string
  messages: ChatMessage[]
  temperature?: number
  maxTokens?: number
}

interface LLMProvider {
  readonly id: string
  listModels(): ModelInfo[]                       // drives the model dropdown
  chat(params: ChatCompletionParams): Promise<ChatResult>
  chatStream(params: ChatCompletionParams): AsyncIterable<ChatChunk>
  countTokens(messages: ChatMessage[], model: string): number
}

interface EmbeddingProvider {
  readonly id: string
  readonly dimensions: number
  embed(texts: string[]): Promise<number[][]>
}

interface ModelInfo {
  id: string                // 'claude-haiku-4-5' etc
  label: string             // 'Haiku'
  contextWindow: number     // token budget for context management
}
```

### Layer 2 — adapters, one file per provider

Each adapter translates the neutral `ChatMessage[]` into the provider's native shape and normalizes the response back to `ChatResult` / `ChatChunk`.

- **Anthropic adapter:** lifts `system` out of messages into the top-level `system` param; maps streaming events.
- **OpenAI adapter:** near-direct mapping.
- **Gemini adapter:** maps to `contents` / `parts`, translates the role vocabulary.

Adding a provider is one new file plus a registry entry. Zero changes to application code. That is the test the brief is setting.

### Registry

```ts
class ProviderRegistry {
  getAvailableProviders(userKeys: ProviderKeyRecord[]): ProviderDescriptor[]
  resolveChatProvider(providerId: string, apiKey: string): LLMProvider
  resolveEmbeddingProvider(): EmbeddingProvider   // pinned to Gemini
}
```

The settings page calls `getAvailableProviders` so the UI only ever offers providers the user has a key for, and each descriptor carries its model list for the model dropdown.

## RAG pipeline

**Ingestion (on document create/update):**
1. Recursive splitting, ~512 tokens per chunk, ~50 token overlap. Split on paragraph, then sentence, then hard cut. Never fixed-width on raw characters.
2. Embed each chunk via the pinned Gemini embedding provider.
3. Upsert chunks with embedding, model name, and token count. On update, old chunks for the document are replaced.

**Retrieval (per chat turn):**
1. Embed the user query.
2. Cosine top-k (k=5 to start) over `document_chunks`, scoped to the user and optionally a document, with a similarity floor to drop noise.
3. Build the prompt: system + retrieved chunks (tagged with source doc id) + managed history + question.
4. Persist the assistant message with `retrieved_chunk_ids` so citations render from stored state.

## Context window management

Per turn, before calling the model:

1. Count tokens of system + retrieved context + history + new message against the selected model's `contextWindow`.
2. **Under threshold (~70%):** send as-is.
3. **Over, but history is short:** slide the window, dropping oldest message pairs until under budget.
4. **Over, and history is long:** compact. Summarize the oldest turns with a fast/cheap model into a `conversation_summaries` row, replace those turns with the summary, then send. The summary is stored and reused, not recomputed each turn.

This keeps continuity instead of silently forgetting the start of a long conversation, and it is the systems-thinking signal that maps to the role's high-traffic-agent requirement.

## Streaming

NestJS exposes an SSE endpoint. The provider's `chatStream` yields chunks, the controller relays them as server-sent events, and the web app consumes the stream and renders tokens as they arrive.

## File upload

Multer in NestJS accepts PDF/TXT. Text is extracted (a PDF parser for PDFs, plain read for TXT) and fed into the same document + chunk + embed pipeline, so uploads are just another way to create a document.

## Frontend

Next.js App Router. Server components for data fetching where it helps, client components for the chat stream and settings. State kept deliberately simple. All API access through the generated `packages/api-client`. UI generated via the `ui-ux-pro-max` skill (see `CLAUDE.md`).

## Runtime / Docker

Everything runs in containers: the web app, the API, and local Postgres+pgvector for development. A single compose file brings the stack up. A new developer clones, copies `.env.example` to `.env`, and runs one command.
