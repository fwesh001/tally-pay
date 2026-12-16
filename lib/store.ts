import { randomInt, randomUUID } from 'node:crypto';

export interface Queryable {
  rows<T extends object>(text: string, params?: unknown[]): Promise<T[]>;
}
export interface Database extends Queryable {
  transaction<T>(run: (db: Queryable) => Promise<T>): Promise<T>;
}
export type Route = { id: string; origin: string; destination: string; fareMinor: number; currency: 'NGN'; isDemo: boolean };
type Attempt = { reference: string; routeId: string; fareMinor: number; currency: 'NGN'; mode: 'test'; status: 'pending' | 'failed' | 'verified' };
export type Ticket = { id: string; fareMinor: number; boardingCode: string | null; expiresAt: Date; redeemedAt: Date | null; origin: string; destination: string };

export type ScanResult =
  | { status: 'accepted'; origin: string; destination: string }
  | { status: 'invalid' | 'expired' | 'used' | 'throttled' | 'unavailable' };

const routeColumns = 'id, origin, destination, fare_minor AS "fareMinor", currency, is_demo AS "isDemo"';
const attemptColumns = 'reference, route_id AS "routeId", fare_minor AS "fareMinor", currency, provider_mode AS mode, status';
const codeAlphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const maxMisses = 8;

async function codesReady(db: Queryable) {
  const [row] = await db.rows<{ ready: boolean }>(`SELECT
    to_regclass('tally_pay.boarding_codes') IS NOT NULL
    AND to_regclass('tally_pay.boarding_code_guard') IS NOT NULL AS ready`);
  return row.ready;
}

async function withBoardingCode(db: Queryable, ticket: Omit<Ticket, 'boardingCode'>): Promise<Ticket> {
  if (ticket.redeemedAt || !await codesReady(db)) return { ...ticket, boardingCode: null };
  for (let tryNumber = 0; tryNumber < 8; tryNumber++) {
    const [existing] = await db.rows<{ code: string }>(
      'SELECT code FROM tally_pay.boarding_codes WHERE ticket_id = $1', [ticket.id]);
    if (existing) return { ...ticket, boardingCode: existing.code };
    const code = Array.from({ length: 6 }, () => codeAlphabet[randomInt(codeAlphabet.length)]).join('');
    const [saved] = await db.rows<{ code: string }>(`
      INSERT INTO tally_pay.boarding_codes (ticket_id, code)
      SELECT id, $2 FROM tally_pay.tickets
      WHERE id = $1 AND redeemed_at IS NULL AND expires_at > clock_timestamp()
      ON CONFLICT DO NOTHING RETURNING code`, [ticket.id, code]);
    if (saved) return { ...ticket, boardingCode: saved.code };
    const [active] = await db.rows<{ active: boolean }>(`SELECT
      redeemed_at IS NULL AND expires_at > clock_timestamp() AS active
      FROM tally_pay.tickets WHERE id = $1`, [ticket.id]);
    if (!active?.active) return { ...ticket, boardingCode: null };
  }
  // Even an extremely unlikely run of collisions must not block a paid QR ticket.
  return { ...ticket, boardingCode: null };
}

async function verifiedTicket(db: Queryable, reference: string, buyerHash: string) {
  const [ticket] = await db.rows<Omit<Ticket, 'boardingCode'>>(`SELECT t.id, t.expires_at AS "expiresAt", t.redeemed_at AS "redeemedAt", p.fare_minor AS "fareMinor", r.origin, r.destination
    FROM tally_pay.tickets t JOIN tally_pay.payment_attempts p ON p.reference = t.payment_reference
    JOIN tally_pay.routes r ON r.id = p.route_id
    WHERE p.reference = $1 AND p.buyer_hash = $2 AND p.status = 'verified'`, [reference, buyerHash]);
  return ticket ? withBoardingCode(db, ticket) : undefined;
}

export function createStore(db: Database) {
  return {
    routes: () => db.rows<Route>(`SELECT ${routeColumns} FROM tally_pay.routes WHERE active ORDER BY id`),
    async route(id: string) {
      return (await db.rows<Route>(`SELECT ${routeColumns} FROM tally_pay.routes WHERE active AND id = $1`, [id]))[0];
    },
    async createAttempt(reference: string, buyerHash: string, route: Route) {
      await db.rows(`INSERT INTO tally_pay.payment_attempts
        (reference, buyer_hash, route_id, fare_minor, currency, provider_mode) VALUES ($1, $2, $3, $4, $5, 'test')`,
        [reference, buyerHash, route.id, route.fareMinor, route.currency]);
    },
    async ownedAttempt(reference: string, buyerHash: string) {
      return (await db.rows<Attempt>(`SELECT ${attemptColumns} FROM tally_pay.payment_attempts
        WHERE reference = $1 AND buyer_hash = $2`, [reference, buyerHash]))[0];
    },
    async markFailed(reference: string, buyerHash: string) {
      await db.rows(`UPDATE tally_pay.payment_attempts SET status = 'failed'
        WHERE reference = $1 AND buyer_hash = $2 AND status = 'pending'`, [reference, buyerHash]);
    },
    ticket: (reference: string, buyerHash: string) => verifiedTicket(db, reference, buyerHash),
    async redeem(credential: string, scope?: { buyerHash: string }): Promise<ScanResult> {
      return db.transaction(async tx => {
        const byCode = credential.length === 6;
        if (byCode && !await codesReady(tx)) return { status: 'unavailable' };
        if (byCode && !scope) {
          // Lock before checking or incrementing the shared counter so parallel misses cannot bypass it.
          const [guard] = await tx.rows<{ misses: number }>(
            'SELECT misses FROM tally_pay.boarding_code_guard WHERE singleton FOR UPDATE');
          if (!guard) return { status: 'unavailable' };
          const [reset] = await tx.rows<{ misses: number }>(`
            UPDATE tally_pay.boarding_code_guard SET misses = 0, window_started_at = clock_timestamp()
            WHERE singleton AND window_started_at <= clock_timestamp() - interval '1 minute'
            RETURNING misses`);
          if ((reset ?? guard).misses >= maxMisses) return { status: 'throttled' };
        }
        // Either credential locks the same ticket row. Read the clock after taking the lock.
        const [ticket] = await tx.rows<{ id: string; used: boolean; origin: string; destination: string }>(`
          SELECT t.id, t.redeemed_at IS NOT NULL AS used, r.origin, r.destination
          FROM tally_pay.tickets t
          JOIN tally_pay.payment_attempts p ON p.reference = t.payment_reference
          JOIN tally_pay.routes r ON r.id = p.route_id
          WHERE ${byCode ? 't.id = (SELECT ticket_id FROM tally_pay.boarding_codes WHERE code = $1)' : 't.id = $1'}
            AND p.status = 'verified' AND p.provider_mode = 'test'
            ${scope ? 'AND p.buyer_hash = $2' : ''}
          FOR UPDATE OF t`, scope ? [credential, scope.buyerHash] : [credential]);
        if (!ticket) {
          if (byCode && !scope) await tx.rows('UPDATE tally_pay.boarding_code_guard SET misses = misses + 1 WHERE singleton');
          return { status: 'invalid' };
        }
        if (ticket.used) return { status: 'used' };
        const [saved] = await tx.rows<{ id: string }>(`
          WITH scan_time AS MATERIALIZED (SELECT clock_timestamp() AS at)
          UPDATE tally_pay.tickets t SET redeemed_at = scan_time.at
          FROM scan_time
          WHERE t.id = $1 AND t.redeemed_at IS NULL AND scan_time.at < t.expires_at
          RETURNING t.id`, [ticket.id]);
        return saved
          ? { status: 'accepted', origin: ticket.origin, destination: ticket.destination }
          : { status: 'expired' };
      });
    },
    async issue(reference: string, buyerHash: string) {
      return db.transaction(async tx => {
        const lock = await tx.rows<Attempt>(`SELECT ${attemptColumns} FROM tally_pay.payment_attempts
          WHERE reference = $1 AND buyer_hash = $2 FOR UPDATE`, [reference, buyerHash]);
        if (!lock.length) throw new Error('Payment attempt is unavailable');
        const existing = await verifiedTicket(tx, reference, buyerHash);
        if (existing) return existing;
        await tx.rows(`UPDATE tally_pay.payment_attempts SET status = 'verified', verified_at = now()
          WHERE reference = $1`, [reference]);
        await tx.rows(`INSERT INTO tally_pay.tickets (id, payment_reference, expires_at)
          VALUES ($1, $2, now() + interval '2 hours')`, [randomUUID(), reference]);
        const created = await verifiedTicket(tx, reference, buyerHash);
        if (!created) throw new Error('Ticket issuance failed');
        return created;
      });
    },
  };
}

export type Store = ReturnType<typeof createStore>;
