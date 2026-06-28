import 'reflect-metadata';
import { AppDataSource } from './data-source';

/**
 * Applies committed migrations, then exits. Run on container start before the API
 * serves traffic (see docker/api.Dockerfile). Connects as the non-superuser app role.
 */
async function runMigrations(): Promise<void> {
  const dataSource = await AppDataSource.initialize();
  try {
    const executed = await dataSource.runMigrations();
    if (executed.length === 0) {
      console.log('[migrate] schema up to date, nothing to apply');
    } else {
      console.log(
        `[migrate] applied ${executed.length} migration(s): ${executed
          .map((m) => m.name)
          .join(', ')}`,
      );
    }
  } finally {
    await dataSource.destroy();
  }
}

runMigrations().catch((error) => {
  console.error('[migrate] failed:', error);
  process.exit(1);
});
