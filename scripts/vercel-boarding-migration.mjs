import { readFile } from 'node:fs/promises';
import pg from 'pg';

async function migrate() {
  // Fail closed if Vercel does not expose its deployment environment.
  const environment = process.env.VERCEL_ENV;
  if (environment === 'preview' || environment === 'development') return;
  if (environment !== 'production' || !process.env.DATABASE_URL) {
    throw new Error('Production migration environment is unavailable.');
  }

  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 8000,
    query_timeout: 16000,
  });
  try {
    await client.connect();
    const { rows: [schema] } = await client.query(`SELECT
      to_regclass('tally_pay.tickets') IS NOT NULL
      AND to_regclass('tally_pay.payment_attempts') IS NOT NULL AS ready`);
    if (!schema.ready) throw new Error('Tally Pay base tables are missing.');

    const sql = await readFile(new URL('../db/002_boarding_codes.sql', import.meta.url), 'utf8');
    if (!sql.startsWith('BEGIN;')) throw new Error('Migration must be transactional.');
    await client.query(sql.replace('BEGIN;', `BEGIN;
      SET LOCAL lock_timeout = '3s';
      SET LOCAL statement_timeout = '10s';
      SELECT pg_advisory_xact_lock(231014, 2);
    `));
    const { rows: [result] } = await client.query(`SELECT
      to_regclass('tally_pay.boarding_codes') IS NOT NULL
      AND EXISTS (SELECT 1 FROM tally_pay.boarding_code_guard WHERE singleton) AS ready`);
    if (!result.ready) throw new Error('Boarding-code migration did not verify.');
    console.log('Verified: Tally Pay boarding-code migration is applied.');
  } finally {
    await client.end();
  }
}

try {
  await migrate();
} catch (error) {
  const code = typeof error?.code === 'string' && /^[A-Z0-9]{1,15}$/.test(error.code) ? ' (' + error.code + ')' : '';
  console.error('Tally Pay boarding-code migration could not be verified' + code + '.');
  process.exitCode = 1;
}
