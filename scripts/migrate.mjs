import { readFile } from 'node:fs/promises';
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Add DATABASE_URL to .env.local or the environment before running the migration.');
  process.exitCode = 1;
} else {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 8000 });
  try {
    await client.connect();
    await client.query(await readFile(new URL('../db/001_init.sql', import.meta.url), 'utf8'));
    console.log('Tally Pay schema and demo route are ready.');
  } catch {
    console.error('Migration did not complete. Check the database connection and schema-creation permissions.');
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}
