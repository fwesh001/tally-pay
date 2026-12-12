import 'server-only';
import { Pool, type PoolClient } from 'pg';
import { createStore, type Database, type Queryable } from './store';
import { createNovacClient, ProviderError } from './novac';
import { createPaymentService, PaymentFault } from './payments';

export const BUYER_COOKIE = 'tally_buyer';
let pool: Pool | undefined;

class ConfigError extends Error {}
export function appOrigin() {
  const raw = process.env.TALLY_APP_ORIGIN;
  let url: URL;
  try { url = new URL(raw || ''); } catch { throw new ConfigError('Set TALLY_APP_ORIGIN.'); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new ConfigError('Invalid TALLY_APP_ORIGIN.');
  }
  return url.origin;
}

function getPool() {
  if (pool) return pool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new ConfigError('Set DATABASE_URL.');
  pool = new Pool({ connectionString, max: 5, connectionTimeoutMillis: 4_000,
    idleTimeoutMillis: 10_000, statement_timeout: 6_000 });
  pool.on('error', () => console.error('Tally Pay: idle database connection failed.'));
  return pool;
}
function queryable(client: Pool | PoolClient): Queryable {
  return { async rows<T extends object>(text: string, params?: unknown[]) {
    return (await client.query<T>(text, params)).rows;
  } };
}
export function storeForApp() {
  const pool = getPool();
  const db: Database = {
    ...queryable(pool),
    async transaction(run) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await run(queryable(client));
        await client.query('COMMIT');
        return result;
      } catch (error) {
        try { await client.query('ROLLBACK'); } catch { /* preserve original error */ }
        throw error;
      } finally { client.release(); }
    },
  };
  return createStore(db);
}

export function paymentServiceForApp() {
  const publicKey = process.env.NOVAC_TEST_PUBLIC_KEY?.trim();
  const secretKey = process.env.NOVAC_TEST_SECRET_KEY?.trim();
  if (!publicKey || !secretKey || !publicKey.startsWith('nc_testpk_') ||
      !secretKey.startsWith('nc_test') || secretKey.startsWith('nc_testpk_')) {
    throw new ConfigError('Configure Novac test keys only.');
  }
  return createPaymentService(storeForApp(), createNovacClient({ publicKey, secretKey }), appOrigin());
}

export function validateOrigin(request: Request) {
  if (request.headers.get('origin') !== appOrigin()) throw new PaymentFault(403, 'Open Tally Pay directly to continue.');
}
export async function readSmallJson(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new PaymentFault(415, 'Send a JSON request.');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new PaymentFault(400, 'Request body is required.');
  let count = 0;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let body = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      count += value.length;
      if (count > 4096) {
        await reader.cancel();
        throw new PaymentFault(413, 'Request is too large.');
      }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode()) as unknown;
  } catch (error) {
    if (error instanceof PaymentFault) throw error;
    throw new PaymentFault(400, 'Invalid JSON request.');
  } finally { reader.releaseLock(); }
}

export function jsonResponse(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}
export function faultResponse(error: unknown) {
  if (error instanceof PaymentFault) return jsonResponse({ error: error.message }, error.status);
  if (error instanceof ConfigError) return jsonResponse({ error: 'The test environment is not configured yet.' }, 503);
  if (error instanceof ProviderError) return jsonResponse({ error: error.message }, 502);
  console.error('Tally Pay: internal request failed.');
  return jsonResponse({ error: 'Tally Pay is temporarily unavailable.' }, 503);
}
