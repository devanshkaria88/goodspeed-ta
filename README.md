# Goodspeed

An AI knowledge base. Write or upload documents, then chat with them. Answers are
grounded in your own content using retrieval-augmented generation, with inline
citations back to the source.

Every user sees only their own data, enforced by Postgres row-level security, not
by application code. The chat provider is yours to choose (Anthropic, OpenAI, or
Gemini) with your own API key. Replies stream token by token.

## What it does

- **Documents** — create, edit, tag, delete. Upload PDF or TXT files. Each
  document is chunked and embedded for retrieval the moment it is saved.
- **Chat** — ask questions and get answers grounded in your documents. Sources
  are cited inline as `[n]` and expand to only the chunks the answer actually
  cited. Replies stream over Server-Sent Events. You can switch provider and
  model mid-conversation; each reply records the model that produced it.
- **Providers** — bring your own key for Anthropic, Gemini, or any OpenAI-compatible
  provider (OpenAI, Groq, Together AI, OpenRouter, a local Ollama). You can also add
  your own provider at runtime from Settings by giving a base URL, models, and an
  optional key, so any OpenAI-spec endpoint (a self-hosted model, a gateway) works
  without a code change. Keys are encrypted at rest and never returned to the
  browser. The model list comes from the provider, never hardcoded in the frontend.
- **Context management** — every turn is counted against the model's context
  window. Long conversations are compacted into a reusable running summary
  instead of being truncated.
- **Usage** — token and request usage across your conversations, broken down by
  model.

## Architecture

A pnpm + Turborepo monorepo.

```
apps/
  api/          NestJS API. Source of truth for the OpenAPI contract.
  web/          Next.js 16 App Router frontend.
packages/
  ai/           Provider-neutral AI layer (ports, registry, adapters, RAG utils).
  api-client/   Typed client generated FROM the API's OpenAPI spec.
  types/        Shared domain primitives.
  config/       Shared TypeScript config.
docker/         Dockerfiles and an optional local-Postgres dev stack.
```

A few decisions shape the whole thing:

**The backend owns the API contract.** NestJS controllers and DTOs are decorated
with `@nestjs/swagger` and emit an OpenAPI 3 spec. The typed client in
`packages/api-client` is generated from that spec. The web app imports only from
the generated client. There are no hand-written endpoints or response types in
the frontend, so a contract change surfaces as a frontend type error.
Regenerating is a Turborepo task (`pnpm generate:client`).

**Supabase issues auth, Postgres enforces ownership.** Supabase signs the JWT.
The API verifies it against Supabase's JWKS (with an HS256 fallback for legacy
projects). For each authenticated request, the API opens a transaction, sets the
`authenticated` role and the request's JWT claims, and runs the handler inside
it. Supabase's native `auth.uid()` plus a row-level-security policy on every
table then enforce that you only ever touch your own rows. `document_chunks` and
`messages` carry a denormalized `user_id` so the policies need no join.

**One provider-neutral port, one adapter per API shape.** Application code depends
on `LLMProvider` and `EmbeddingProvider` interfaces, never a vendor SDK. The key
move is that the adapter is per protocol, not per vendor. OpenAI, Groq, Together,
OpenRouter, and Ollama all speak the same `/v1/chat/completions` protocol and
differ only by base URL and key, so they share one `OpenAICompatibleProvider`.
Adding any of them is a config entry in `packages/ai/src/providers/openai-compatible/catalog.ts`
(an id, a label, a base URL, its models), with no new code, no new type, and no
application-code change. Anthropic and Gemini have genuinely different APIs, so
they each get their own adapter. Provider ids are validated against the registry
at runtime, not a fixed enum, so the catalog is the single source of truth.
Embeddings are pinned to one model so the `vector(768)` column stays consistent.

Users can go one step further and register their own provider at runtime. A custom
provider is a per-user row (base URL, models, an encrypted optional key) reused
through the same `OpenAICompatibleProvider`. A `ProviderResolver` dispatches by id:
built-in ids go through the static registry, `custom:<uuid>` ids are looked up in
the RLS-scoped `custom_providers` table. Custom providers are never registered into
the process-global registry, which would leak one user's providers to everyone, so
resolution stays a per-request DB lookup and the chat layer stays oblivious to the
distinction.

**RAG pipeline.** On write, a document is split by a recursive, token-aware
chunker (paragraph → sentence → clause → word, with overlap), each chunk is
embedded with Gemini, and the chunks are stored with their vectors. On read, the
question is embedded and matched by cosine distance over an HNSW index, then
filtered by a relevance floor so unrelated chunks never enter the prompt. The
kept chunks are numbered in the system prompt; the model cites them as `[n]`. The
stored message keeps only the chunks the answer actually cited (renumbered to stay
aligned), so the citation list shows real sources rather than everything retrieved.

## Tech stack

TypeScript everywhere. NestJS 11, TypeORM (migrations generated from entities),
Postgres with pgvector, Supabase auth. Next.js 16 (App Router), React 19, Tailwind
v4. Gemini for embeddings; Anthropic, OpenAI, and Gemini for chat. Everything runs
in Docker.

## Setup

You need Docker and a Supabase project. That is it.

```bash
git clone <repo> && cd goodspeed-ta
cp .env.example .env
# fill in .env (see below)
docker compose up
```

The web app is at http://localhost:3000 and the API at http://localhost:3001
(API docs at http://localhost:3001/api/docs). The API applies database migrations
on startup.

### Filling in `.env`

Create a Supabase project, then from its dashboard:

- `SUPABASE_URL` — Project Settings → API.
- `SUPABASE_PUBLISHABLE_KEY` — the publishable key (new projects) or anon key
  (legacy). It is browser-safe.
- `SUPABASE_JWKS_URL` — `https://YOUR-REF.supabase.co/auth/v1/.well-known/jwks.json`.
- `DATABASE_URL` — Project Settings → Database → Connection string, the **session
  pooler** URI (port 5432). The session pooler is required because each request
  sets per-session config for RLS.
- `ENCRYPTION_KEY` — `openssl rand -base64 32`. Encrypts provider keys at rest.
- `GEMINI_API_KEY` — from https://aistudio.google.com/apikey. Used for embeddings
  (and available as a chat provider).

Enable the `vector` extension is not a manual step; the migrations create it.

Once running, sign up in the web app, add a chat provider key under Settings,
create or upload a document, and start a chat.

## How key flows work

**Ingestion (on document write).** `DocumentsService.create/update` saves the row
then calls `IngestionService`, which deletes old chunks, chunks the text, embeds
in batches, and inserts chunks with their vectors. All of this runs in the
request's RLS transaction, so chunks are owned by the writer automatically.

**A chat turn.** `ChatService` resolves the conversation's provider and decrypts
the key, retrieves the top chunks for the question, persists the user turn,
assembles a budgeted prompt (system context + summary + recent turns), calls the
provider through the neutral port, and persists the assistant turn with its token
usage and cited chunk ids. The streaming endpoint does the same but yields tokens
over SSE and persists at the end.

**Context window.** `ContextManagerService` counts tokens against the model's
window. Under budget, it sends everything. Over budget, it slides the window,
always keeping the latest turn. When enough old turns fall out, they are folded
into a `conversation_summaries` row via the provider's cheap model and reused on
later turns rather than recomputed.

## Development

Run on the host without Docker (still needs a `.env` with a reachable database):

```bash
pnpm install
pnpm dev              # all apps in watch mode
pnpm build            # build everything
pnpm typecheck        # tsc across the workspace
pnpm lint
pnpm test             # unit tests (chunker, context manager)
pnpm generate:client  # regenerate the typed client from the OpenAPI spec
```

Migrations are generated by TypeORM from the entities, never hand-written:

```bash
cd apps/api
pnpm migration:generate src/database/migrations/<Name>
```

The only hand-authored SQL is in companion migrations for things TypeORM cannot
model: the pgvector column and HNSW index, the RLS policies, and a few cascade
foreign keys. See `apps/api/src/database/migrations`.

For fully offline work, `docker-compose.dev.yml` brings up a local Postgres that
mimics Supabase (the `authenticated` role and `auth.uid()`), so the auth and RLS
path is testable without a Supabase project.

## What I'd improve

- **Embedding dimension is locked to 768.** The `vector(768)` column means the
  whole corpus must use one embedding model. Switching models would require a
  re-embed and a migration. A production system would version embeddings per
  chunk and support multiple dimensions (separate columns or tables).
- **The pinned embedding model changed under us.** The brief specified Gemini
  `text-embedding-004`, which has since been retired on the platform. The build
  pins `gemini-embedding-001` at 768 dims to preserve the locked decision (one
  model, fixed dimension). The substitution is the kind of thing that should be
  config, not code.
- **pgvector and TypeORM don't fully cohabit.** TypeORM can't model the `vector`
  type, so generated migrations propose dropping the embedding column, its index,
  and the raw-SQL FKs as phantom drift. Those lines are trimmed from each
  generated migration by hand (and the trim is documented in the migration). A
  cleaner setup would use a TypeORM custom type or keep chunk storage outside the
  ORM entirely.
- **Ingestion is synchronous.** Embedding happens inside the write request, which
  holds the transaction open during a network call. Fine at this scale; a queue
  and background worker would be better for large uploads.
- **Retrieval filtering vs. the HNSW index.** RLS filters the vector scan after
  the index returns neighbors. For large multi-tenant corpora this can under-fill
  results; pgvector's iterative index scans would address it.
- **Citations resolve live.** If a document is edited after an answer, its old
  chunk ids are gone and those citations won't resolve. Snapshotting the cited
  text on the message would make citations durable.
- **Model lists are curated config, not discovered.** Each provider's models live
  in config (the OpenAI-compatible catalog, or the Anthropic/Gemini adapter), so
  swapping a model is a config edit. The natural next step is to read each
  provider's `GET /v1/models` at runtime, which matters most for Ollama, where the
  available models depend on what the user has pulled locally.
- **OpenAI-compatible quirks aren't all normalized.** A few providers deviate from
  the spec in small ways (OpenRouter wants attribution headers, some reject
  certain sampling params, Ollama is keyless). The adapter handles the keyless
  case; a production version would carry per-provider request tweaks in the same
  catalog entry.
- **Custom providers are an intentional, authenticated egress primitive.** A
  user-supplied base URL means the server makes outbound calls to wherever they
  point. Because local Ollama and self-hosted endpoints are a core use case, we
  deliberately allow localhost and private ranges and block only cloud-metadata
  hosts, alongside requiring http(s), rejecting embedded credentials, capping
  sizes, and a request timeout. What is not built and would matter in production:
  DNS-rebinding protection (resolve-then-pin), an egress allowlist or proxy,
  redirect re-validation, and a per-user rate limit on custom-provider calls.
- **Custom model context windows are user-declared.** A custom provider's context
  window comes from the form (default 128k) rather than being discovered, so a
  wrong value would mis-size the context budget. `GET /v1/models` discovery would
  fix both this and the static built-in lists.
