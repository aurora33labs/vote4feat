import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { appSettings } from './schema';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL no está configurada.');
}

const migrationClient = postgres(connectionString, { max: 1 });

async function main() {
  const db = drizzle(migrationClient, { schema: { appSettings } });
  await migrate(db, { migrationsFolder: './migrations' });
  console.log('Migraciones aplicadas.');

  await db.insert(appSettings).values({ id: 1 }).onConflictDoNothing({ target: appSettings.id });
  console.log('app_settings verificada.');

  await migrationClient.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
