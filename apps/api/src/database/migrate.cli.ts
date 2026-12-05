// Applies migrations from a built app, needing no development packages:
//   node dist/database/migrate.cli.js [run|status|revert]
import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { databaseOptions } from './database.options.js';

const envFile = `${import.meta.dirname}/../../.env`;
if (existsSync(envFile)) process.loadEnvFile(envFile);

async function main(command = 'run') {
  if (!['run', 'status', 'revert'].includes(command)) {
    throw new Error('Use: migrate.cli.js [run|status|revert]');
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');

  const dataSource = await new DataSource(databaseOptions(url)).initialize();
  try {
    if (command === 'status') {
      const pending = await dataSource.showMigrations();
      console.log(pending ? 'Migrations are pending.' : 'Up to date.');
    } else if (command === 'revert') {
      await dataSource.undoLastMigration({ transaction: 'all' });
      console.log('Reverted the latest migration.');
    } else {
      const applied = await dataSource.runMigrations({ transaction: 'all' });
      console.log(
        applied.length
          ? `Applied: ${applied.map((migration) => migration.name).join(', ')}`
          : 'Nothing to apply.',
      );
    }
  } finally {
    await dataSource.destroy();
  }
}

await main(process.argv[2]).catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
