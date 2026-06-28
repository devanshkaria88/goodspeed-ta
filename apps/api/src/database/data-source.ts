import 'reflect-metadata';
import { join } from 'node:path';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { SnakeNamingStrategy } from './snake-naming.strategy';

/**
 * Single source of TypeORM connection options, shared by:
 *  - the Nest TypeOrmModule (runtime)
 *  - the migration runner (apps/api/src/database/migrate.ts)
 *  - the TypeORM CLI used to GENERATE migrations (`migration:generate`)
 *
 * Per the project rule, we never hand-write migrations. We change entities and run
 * `pnpm --filter @goodspeed/api migration:generate src/database/migrations/<Name>`.
 */
export function buildDataSourceOptions(): DataSourceOptions {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env.');
  }

  // Supabase requires SSL. DATABASE_SSL=false is for a local Postgres used only
  // during development/testing without Supabase.
  const ssl = process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false };

  return {
    type: 'postgres',
    url,
    ssl,
    namingStrategy: new SnakeNamingStrategy(),
    // *.entity.{ts,js} anywhere under src (ts) / dist (js).
    entities: [join(__dirname, '..', '**', '*.entity.{ts,js}')],
    migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
    migrationsTableName: 'migrations',
    // Schema changes only ever come from committed migrations.
    synchronize: false,
    logging: process.env.TYPEORM_LOGGING === 'true',
  };
}

export const AppDataSource = new DataSource(buildDataSourceOptions());
