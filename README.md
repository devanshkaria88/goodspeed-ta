# Goodspeed

An AI knowledge base. Write or upload documents, then chat with them. Answers are
grounded in your own content using retrieval-augmented generation, with inline
citations back to the source.

Every user sees only their own data, enforced by Postgres row-level security
rather than by application code. The chat provider is yours to choose, with your
own API key, and replies stream token by token.

<p align="center">
  <img src="docs/images/chat.png" alt="Chat grounded in your documents, with inline citations and a relevant-only source list" width="900">
</p>

## What it does

- **Documents.** Create, edit, tag, delete. Upload PDF or TXT files. Each document
  is chunked and embedded for retrieval the moment it is saved.
- **Chat.** Ask questions and get answers grounded in your documents. Sources are
  cited inline as `[n]` and expand to show only the chunks the answer actually
  cited. Replies stream over Server-Sent Events. You can switch provider and model
  mid-conversation, and each reply records the model that produced it.
- **Providers.** Bring your own key for Anthropic, Gemini, or any OpenAI-compatible
  provider such as OpenAI, Groq, Together AI, OpenRouter, or a local Ollama. You can
  also add your own provider at runtime from Settings by giving a base URL, models,
  and an optional key, so any OpenAI-spec endpoint works without a code change. Keys
  are encrypted at rest and never returned to the browser. The model list comes from
  the provider, never hardcoded in the frontend.
- **Context management.** Every turn is counted against the model's context window.
  Long conversations are compacted into a reusable running summary instead of being
  truncated.
- **Usage.** Token and request usage across your conversations, broken down by model.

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

The web app talks to the API only through a typed client that is generated from
the API's OpenAPI spec. The API verifies a Supabase JWT, then runs every query
inside a transaction that Postgres row-level security uses to scope data to the
caller. Chat and embeddings go out through one provider-neutral port.

```mermaid
flowchart LR
  Web["Next.js web app<br/>imports @goodspeed/api-client"]
  API["NestJS API<br/>OpenAPI source of truth"]
  Auth["Supabase Auth / JWKS"]
  DB[("Postgres + pgvector<br/>RLS on every table")]
  Prov["Chat + embedding providers<br/>Anthropic · OpenAI · Gemini · OpenAI-compatible"]

  Web -->|"typed client + JWT"| API
  Web -->|"sign in"| Auth
  API -->|"verify JWT vs JWKS"| Auth
  API -->|"role + claims, auth.uid() + RLS"| DB
  API -->|"neutral port"| Prov
```

A few decisions shape the whole thing.

### The backend owns the API contract

NestJS controllers and DTOs are decorated with `@nestjs/swagger` and emit an
OpenAPI 3 spec. The typed client in `packages/api-client` is generated from that
spec, and the web app imports only the generated client. There are no hand-written
endpoints or response types in the frontend, so a contract change surfaces as a
frontend type error at build time. Regenerating is a Turborepo task
(`pnpm generate:client`).

### Supabase issues auth, Postgres enforces ownership

Supabase signs the JWT. The API verifies it against Supabase's JWKS, with an HS256
fallback for legacy projects. For each authenticated request the API opens a
transaction, sets the `authenticated` role and the request's JWT claims, and runs
the handler inside it. Supabase's native `auth.uid()` plus a row-level-security
policy on every table then enforce that you only ever touch your own rows. The
ownership check lives in the database, so a missed `WHERE user_id = ...` in
application code cannot leak another user's data. `document_chunks` and `messages`
carry a denormalized `user_id` so the policies need no join.

```mermaid
sequenceDiagram
  participant W as Web app
  participant A as NestJS API
  participant J as Supabase JWKS
  participant P as Postgres + RLS
  W->>A: request + Bearer JWT
  A->>J: fetch signing keys (cached)
  A->>A: verify signature + claims
  A->>P: BEGIN
  A->>P: SET LOCAL ROLE authenticated
  A->>P: SET LOCAL request.jwt.claims = '...'
  A->>P: run query
  P-->>A: only rows where user_id = auth.uid()
  A->>P: COMMIT
  A-->>W: response
```

### One provider-neutral port, one adapter per API shape

Application code depends on `LLMProvider` and `EmbeddingProvider` interfaces, never
a vendor SDK. The key move is that an adapter is per protocol, not per vendor.
OpenAI, Groq, Together, OpenRouter, and Ollama all speak the same
`/v1/chat/completions` protocol and differ only by base URL and key, so they share
one `OpenAICompatibleProvider`. Adding any of them is a config entry in
`packages/ai/src/providers/openai-compatible/catalog.ts` (an id, a label, a base
URL, its models), with no new code, no new type, and no application-code change.
Anthropic and Gemini have genuinely different APIs, so they each get their own
adapter. Provider ids are validated against the registry at runtime, not a fixed
enum, so the catalog is the single source of truth.

Users can go one step further and register their own provider at runtime. A custom
provider is a per-user row holding a base URL, models, and an encrypted optional
key, reused through the same `OpenAICompatibleProvider`. A `ProviderResolver` is
the one dispatch seam: built-in ids go through the static registry, and
`custom:<uuid>` ids resolve against the RLS-scoped `custom_providers` table. Custom
providers are never registered into the process-global registry, which would leak
one user's providers to everyone, so resolution stays a per-request lookup and the
chat layer stays oblivious to which kind of provider it got.

```mermaid
flowchart TB
  App["Application code<br/>ChatService · RetrievalService"]
  App --> Resolver["ProviderResolver"]
  Resolver -->|"built-in id"| Registry["Static registry"]
  Resolver -->|"custom: uuid"| Custom[("custom_providers<br/>RLS-scoped, per user")]
  Registry --> AdA["Anthropic adapter"]
  Registry --> AdG["Gemini adapter"]
  Registry --> AdO["OpenAICompatible adapter<br/>OpenAI · Groq · Together · OpenRouter · Ollama"]
  Custom --> AdO
  AdA -. implements .-> Port["LLMProvider port"]
  AdG -. implements .-> Port
  AdO -. implements .-> Port
```

## RAG: how documents become grounded answers

The retrieval pipeline is the core of the product, so the choices behind it are
worth spelling out.

### Chunking: recursive and token-aware

When a document is saved, it is split into chunks before embedding. A naive
fixed-width cut every N characters would slice sentences in half and scatter a
single idea across two chunks, which wrecks retrieval. Goodspeed splits on the
largest natural boundary that keeps a piece under the target size and falls back to
finer boundaries only when it has to: paragraph, then line, then sentence, then
clause, then word. A raw character cut is the last resort, used only when a single
run has no usable boundary at all.

Chunks target **512 tokens** with a **50-token overlap**. The size is a balance.
Smaller chunks match more precisely because each one is about a single thing, but
go too small and a chunk loses the surrounding context that makes it meaningful.
512 tokens keeps a chunk focused while still self-contained, and it is small enough
that several relevant chunks fit comfortably in the prompt. The overlap carries the
tail of one chunk into the start of the next, so a fact that straddles a boundary
still appears whole in at least one chunk and retrieval does not miss it.

Token counts come from a local GPT BPE tokenizer (`cl100k_base`) rather than a
per-call API. It is exact for OpenAI and close enough for Anthropic and Gemini to
drive chunk sizing and budgeting, both of which run under a safety margin. It is
synchronous and free, so no network round-trip is needed to size a chunk or budget
a turn.

```mermaid
flowchart LR
  Doc["Document saved"] --> Norm["Normalize<br/>strip null bytes, CRLF"]
  Norm --> Split["Recursive split<br/>paragraph → line → sentence → clause → word"]
  Split --> Pack["Greedy pack to ~512 tokens<br/>+ 50-token overlap"]
  Pack --> Embed["Embed in batches of 96<br/>Gemini, 768-dim"]
  Embed --> Store[("document_chunks<br/>content + vector(768) + user_id")]
```

### Embeddings are pinned to one model

Every chunk is embedded with Gemini at **768 dimensions**, and the pgvector column
is `vector(768)`. Embeddings are deliberately not swappable. A vector column has one
fixed width, and mixing models of different dimensions in the same column is
impossible, so pinning the model keeps the whole corpus comparable. Each row still
stores its `embedding_model` so a future migration to a different model is a known,
explicit step rather than a silent drift. The single-dimension limitation is called
out in "What I'd improve" below.

### Retrieval, the relevance floor, and citations

A question is embedded with the same model, then matched by cosine distance against
the user's chunks over an HNSW index (`vector_cosine_ops`, the same operator the
query uses). RLS scopes the scan to the caller, so retrieval can never surface
another user's content.

The top neighbours are then passed through a **relevance floor** of cosine
similarity `0.52`. Gemini's normalized embeddings put unrelated English text around
`0.5`, so without a floor an off-topic question would still pull back its six
nearest chunks and present them as sources. The floor drops that noise from both
the prompt and the citation list, so an unrelated question retrieves nothing
instead of six confident-looking but irrelevant matches.

Retrieved chunks are numbered in the system prompt, and the model cites them inline
as `[n]`. After the reply, the stored message keeps only the chunks the answer
actually cited, renumbered to stay aligned, so the source list shows real sources
rather than everything that was retrieved.

```mermaid
sequenceDiagram
  participant U as User
  participant C as ChatService
  participant R as Retrieval + pgvector
  participant X as ContextManager
  participant L as LLM provider
  U->>C: question
  C->>R: embed question, cosine search over HNSW, top 6
  R-->>C: chunks + similarity, floor 0.52 applied
  C->>X: build system prompt (preamble + summary + numbered context)
  C->>X: slide history to the token budget
  X-->>C: messages within budget
  C->>L: chat completion (streamed)
  L-->>U: answer with [n] citations over SSE
  C->>C: keep only cited chunks, persist turn + token usage
```

### Context window management

Every turn is budgeted against the selected model's context window before the call.
The budget is `floor(window × 0.7) − 1024 − systemTokens`: a safety fraction so we
never ride the exact limit, a reserve for the reply, and the measured size of the
system prompt (preamble, running summary, retrieved context). History is then
filled in newest-first up to that budget, and the latest turn is always kept even
if it alone is large.

What happens to the turns that do not fit depends on how many there are. A short
overflow just slides the window and sends the most recent turns. Once at least two
old turns fall out, they are folded into a running summary via the provider's cheap
model (Haiku, GPT-4o, or Gemini Flash). That summary is persisted on the
conversation and reused on later turns, so compaction happens once rather than being
recomputed every turn. Sliding keeps recent exchanges verbatim; summarizing
preserves the gist of older ones without paying for their full token cost again.

```mermaid
flowchart TD
  Start["New turn"] --> Count["Count tokens vs model window<br/>budget = window×0.7 − 1024 − system"]
  Count --> Fits{"History fits the budget?"}
  Fits -->|"yes"| Send["Send all recent turns"]
  Fits -->|"no"| Slide["Slide the window<br/>keep newest turns, always the latest"]
  Slide --> Many{"At least 2 old turns dropped?"}
  Many -->|"no"| Send2["Send the kept window"]
  Many -->|"yes"| Compact["Fold dropped turns into a<br/>persisted summary via a cheap model"]
  Compact --> Reuse["Summary reused on later turns,<br/>not recomputed"]
```

## Screens

| Documents | Settings and custom providers |
| --- | --- |
| ![Documents](docs/images/documents.png) | ![Custom providers](docs/images/custom-providers.png) |

| Usage | Sign in |
| --- | --- |
| ![Usage by model](docs/images/usage.png) | ![Sign in](docs/images/login.png) |

## Tech stack

TypeScript everywhere. NestJS 11, TypeORM with migrations generated from entities,
Postgres with pgvector, Supabase auth. Next.js 16 (App Router), React 19, Tailwind
v4. Gemini for embeddings. Anthropic, OpenAI, Gemini, and any OpenAI-compatible or
user-defined endpoint for chat. Everything runs in Docker.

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

- `SUPABASE_URL` from Project Settings, API.
- `SUPABASE_PUBLISHABLE_KEY`, the publishable key on new projects or the anon key on
  legacy ones. It is browser-safe.
- `SUPABASE_JWKS_URL`, which is `https://YOUR-REF.supabase.co/auth/v1/.well-known/jwks.json`.
- `DATABASE_URL` from Project Settings, Database, the **session pooler** URI on port
  5432. The session pooler is required because each request sets per-session config
  for RLS.
- `ENCRYPTION_KEY` from `openssl rand -base64 32`. Encrypts provider keys at rest.
- `GEMINI_API_KEY` from https://aistudio.google.com/apikey. Used for embeddings, and
  available as a chat provider.

Enabling the `vector` extension is not a manual step; the migrations create it.

Once running, sign up in the web app, add a chat provider key under Settings, create
or upload a document, and start a chat.

## How key flows work

**Ingestion, on document write.** `DocumentsService.create/update` saves the row,
then calls `IngestionService`, which deletes old chunks, chunks the text, embeds in
batches, and inserts chunks with their vectors. All of this runs in the request's
RLS transaction, so chunks are owned by the writer automatically.

**A chat turn.** `ChatService` resolves the conversation's provider and decrypts the
key, retrieves the top chunks for the question, persists the user turn, assembles a
budgeted prompt of system context plus summary plus recent turns, calls the provider
through the neutral port, and persists the assistant turn with its token usage and
cited chunk ids. The streaming endpoint does the same but yields tokens over SSE and
persists at the end.

**Context window.** `ContextManagerService` counts tokens against the model's
window. Under budget it sends everything. Over budget it slides the window, always
keeping the latest turn. When enough old turns fall out, they are folded into a
`conversation_summaries` row via the provider's cheap model and reused on later
turns rather than recomputed.

## Development

Run on the host without Docker (still needs a `.env` with a reachable database):

```bash
pnpm install
pnpm dev              # all apps in watch mode
pnpm build            # build everything
pnpm typecheck        # tsc across the workspace
pnpm lint
pnpm test             # unit tests (chunker, context manager, citation filter, URL guard)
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

- **Embedding dimension is locked to 768.** The `vector(768)` column means the whole
  corpus must use one embedding model. Switching models would require a re-embed and
  a migration. A production system would version embeddings per chunk and support
  multiple dimensions, with separate columns or tables.
- **The pinned embedding model changed under us.** The brief specified Gemini
  `text-embedding-004`, which has since been retired on the platform. The build pins
  `gemini-embedding-001` at 768 dims to preserve the locked decision of one model at
  a fixed dimension. The substitution is the kind of thing that should be config, not
  code.
- **pgvector and TypeORM don't fully cohabit.** TypeORM can't model the `vector`
  type, so generated migrations propose dropping the embedding column, its index, and
  the raw-SQL FKs as phantom drift. Those lines are trimmed from each generated
  migration by hand, and the trim is documented in the migration. A cleaner setup
  would use a TypeORM custom type or keep chunk storage outside the ORM entirely.
- **Ingestion is synchronous.** Embedding happens inside the write request, which
  holds the transaction open during a network call. Fine at this scale; a queue and
  background worker would be better for large uploads.
- **Retrieval filtering vs. the HNSW index.** RLS filters the vector scan after the
  index returns neighbours. For large multi-tenant corpora this can under-fill
  results; pgvector's iterative index scans would address it.
- **Citations resolve live.** If a document is edited after an answer, its old chunk
  ids are gone and those citations won't resolve. Snapshotting the cited text on the
  message would make citations durable.
- **Model lists are curated config, not discovered.** Each provider's models live in
  config, the OpenAI-compatible catalog or the Anthropic/Gemini adapter, so swapping a
  model is a config edit. The natural next step is to read each provider's
  `GET /v1/models` at runtime, which matters most for Ollama, where the available
  models depend on what the user has pulled locally.
- **OpenAI-compatible quirks aren't all normalized.** A few providers deviate from the
  spec in small ways: OpenRouter wants attribution headers, some reject certain
  sampling params, Ollama is keyless. The adapter handles the keyless case; a
  production version would carry per-provider request tweaks in the same catalog entry.
- **Custom providers are an intentional, authenticated egress primitive.** A
  user-supplied base URL means the server makes outbound calls to wherever they point.
  Because local Ollama and self-hosted endpoints are a core use case, we deliberately
  allow localhost and private ranges and block only cloud-metadata hosts, including
  IPv4-mapped IPv6 encodings of those addresses. We also require http(s), reject
  embedded credentials, cap sizes, and time out requests. What is not built and would
  matter in production: DNS-rebinding protection (resolve-then-pin), an egress
  allowlist or proxy, redirect re-validation, and a per-user rate limit on
  custom-provider calls.
- **Custom model context windows are user-declared.** A custom provider's context
  window comes from the form, defaulting to 128k, rather than being discovered, so a
  wrong value would mis-size the context budget. `GET /v1/models` discovery would fix
  both this and the static built-in lists.
