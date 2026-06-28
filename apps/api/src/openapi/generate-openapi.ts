import 'reflect-metadata';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Emits apps/api/openapi.json without a database.
 *
 * Preview mode builds the module graph from decorators but does NOT instantiate
 * providers, so TypeORM never connects. We still set a placeholder DATABASE_URL
 * because the DataSource is constructed at import time; the placeholder is never
 * dialed. This makes `generate:client` runnable anywhere (CI, a fresh clone) with
 * no Postgres standing by.
 */
process.env.DATABASE_URL ??= 'postgres://placeholder:placeholder@localhost:5432/placeholder';

async function generate(): Promise<void> {
  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('../app.module');
  const { buildOpenApiDocument } = await import('./openapi.config');

  const app = await NestFactory.create(AppModule, { preview: true, logger: false });
  const document = buildOpenApiDocument(app);
  const outPath = join(process.cwd(), 'openapi.json');
  writeFileSync(outPath, `${JSON.stringify(document, null, 2)}\n`);
  await app.close();
  console.log(`OpenAPI spec written to ${outPath}`);
}

generate().catch((error) => {
  console.error('Failed to generate OpenAPI spec:', error);
  process.exit(1);
});
