# CLAUDE.md

Non-negotiables for the builder agent. These are hard rules, not preferences. Read `context.md` for why this project exists and `architecture.md` for the system design. This file is what you do not get to violate.

## Phasing

You own the build phasing and execution order. The architecture and the rules below are fixed; how you sequence the work to get there is your call. Get a vertical slice working end to end before adding breadth, and keep the repo runnable at the end of every phase.

## OpenAPI contract (hard rule)

- The backend is the single source of truth for the API contract. NestJS controllers and DTOs are decorated with `@nestjs/swagger`, and the app emits an OpenAPI 3 spec.
- The frontend **never** hand-writes API endpoints, request shapes, or response types. The typed client and all API types are **generated** from the OpenAPI spec into `packages/api-client`.
- The web app imports only from `packages/api-client`. No ad-hoc `fetch` to backend routes, no manually typed responses anywhere in `apps/web`.
- Regenerating the client must be a Turborepo task (`generate:client`) wired so a contract change surfaces as a frontend type error at build time.

## Docker (hard rule)

- The web app and the API run in Docker containers. A single `docker compose` file brings them up.
- **The database is Supabase's managed Postgres + pgvector** (deliberate change from the original brief: Supabase is now both auth and database). There is no local Postgres container. pgvector is enabled in Supabase by the first migration.
- Setup is: clone, copy `.env.example` to `.env`, fill in the Supabase connection string + keys, run one command. The API applies migrations to Supabase on startup.
- No "works on my machine" host dependencies beyond Docker and the package manager.

## Package selection (hard rule)

- Before any package is added to any `package.json`, run a **DepShield MCP audit** on it.
- DepShield verifies the package exists, is not hallucinated, and is not flagged in CVE databases. A package that fails the audit does not get added. Find an alternative or justify the exception explicitly in the README.
- This applies to every dependency across `apps/*` and `packages/*`.

## UI generation (hard rule)

- All UI is generated using the **`ui-ux-pro-max`** skill. Do not hand-roll component styling outside that skill's output.
- Components are structured, state management stays simple, and the result must be genuinely usable, not just rendered.

## Embeddings (locked decision)

- Embeddings are pinned to **one provider: Gemini `text-embedding-004` (768 dims)**. Users do not swap embedding models.
- The pgvector column is `vector(768)`. Store `embedding_model` on every chunk row regardless.
- Document the multi-dimension limitation in the README "what I'd improve" section. Do not silently hide it.

## Provider abstraction (locked design)

- Two layers: a provider-neutral port (`LLMProvider`, `EmbeddingProvider`) and one adapter per provider under `packages/ai/src/providers`.
- Application code touches only the port. Adding a provider is one new adapter file plus a registry entry, with zero changes to application code. If adding a provider would require touching app code, the abstraction is wrong.
- Do not use a vendor SDK's request shape as the abstraction. The neutral port is the abstraction.
- Chat providers (Anthropic, OpenAI, Gemini) are user-configurable via API keys on a settings page. The provider dropdown shows only providers with a stored key. The model dropdown is driven by each provider's `listModels()`, never hardcoded in the frontend.

## Auth and security (hard rules)

- Supabase issues the JWT, NestJS verifies it against Supabase JWKS, RLS enforces ownership. Do not roll your own token issuing on top of Supabase.
- RLS is enabled on every table with a `user_id = auth.uid()` policy. The `document_chunks` table carries a denormalized `user_id` so RLS works without a join.
- Provider API keys are encrypted at rest and never returned to the frontend.

## Context window management (locked design)

- Per turn, count tokens against the selected model's context window before calling it.
- Under threshold: send as-is. Over with short history: slide the window. Over with long history: compact older turns into a stored summary via a cheap model, then send.
- Summaries are persisted in `conversation_summaries` and reused, not recomputed each turn.

## Stretch goals (all in scope)

Streaming (SSE), persistent conversation history, source citations (from stored `retrieved_chunk_ids`), file upload (PDF/TXT) into the document pipeline, and a token/usage tracking view. These are part of the build, not optional extras.

## Database and migrations (hard rule)

- The API uses **TypeORM**. Entities are the single source of truth for the schema.
- **Never hand-write or hand-edit migrations.** Change the entity, then run `typeorm migration:generate`. TypeORM authors the migration; we review and commit it. We do not author migration SQL by hand and we do not build a custom migration runner.
- The only exception is DDL TypeORM cannot derive from entities: the `vector` extension, the `vector(768)` column type, the HNSW index, RLS enable + policies, and the `auth.uid()` claims shim. These live as explicit raw SQL inside a TypeORM migration and are justified in the README. Everything else is generated.
- Runtime applies committed migrations with `migration:run`. No schema changes by hand against a live database.

## Auth + database runtime (locked decision)

- **Supabase is both auth and the database** (hosted project). It issues the JWT, exposes JWKS, and stores all app data in its Postgres (pgvector enabled).
- NestJS verifies the JWT against Supabase JWKS. Per request, it opens a transaction and runs `SET LOCAL ROLE authenticated` + `SET LOCAL request.jwt.claims = '<claims>'` so Supabase's **native** `auth.uid()` and RLS enforce ownership over the direct TypeORM connection. No local `auth.uid()` shim.
- RLS policies are applied as raw SQL inside TypeORM migrations (the sanctioned exception), since Supabase does not grant the superuser needed for the event-trigger approach. `documents.user_id` can reference `auth.users`.

## Code quality bar

- Clean separation of concerns, consistent patterns, real error handling. Another engineer should want to work in this repo.
- Versioned SQL migrations. No hand edits against a live schema.
- The repo runs from a clean clone. If it does not run, nothing else counts.

## Writing style for any prose (README, comments, docs)

Direct and human. No em dashes. No "it's not X, it's Y" constructions. No forced three-part lists. Concise. Vary sentence length. Say the thing plainly.
