import { randomUUID } from 'node:crypto';

export interface Queryable {
  rows<T extends object>(text: string, params?: unknown[]): Promise<T[]>;
}
export interface Database extends Queryable {
  transaction<T>(run: (db: Queryable) => Promise<T>): Promise<T>;
}
export type Route = { id: string; origin: string; destination: string; fareMinor: number; currency: 'NGN'; isDemo: boolean };
type Attempt = { reference: string; routeId: string; fareMinor: number; currency: 'NGN'; mode: 'test'; status: 'pending' | 'failed' | 'verified' };
export type Ticket = { id: string; expiresAt: Date; redeemedAt: Date | null; origin: string; destination: string };

export type ScanResult =
  | { status: 'accepted'; origin: string; destination: string }
  | { status: 'invalid' | 'expired' | 'used' };

const routeColumns = 'id, origin, destination, fare_minor AS "fareMinor", currency, is_demo AS "isDemo"';
const attemptColumns = 'reference, route_id AS "routeId", fare_minor AS "fareMinor", currency, provider_mode AS mode, status';
async function verifiedTicket(db: Queryable, reference: string, buyerHash: string) {
  return (await db.rows<Ticket>(`SELECT t.id, t.expires_at AS "expiresAt", t.redeemed_at AS "redeemedAt", r.origin, r.destination
    FROM tally_pay.tickets t JOIN tally_pay.payment_attempts p ON p.reference = t.payment_reference
    JOIN tally_pay.routes r ON r.id = p.route_id
    WHERE p.reference = $1 AND p.buyer_hash = $2 AND p.status = 'verified'`, [reference, buyerHash]))[0];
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
    async redeem(id: string): Promise<ScanResult> {
      return db.transaction(async tx => {
        // Serialize two drivers scanning the same QR. Read the clock after acquiring the lock.
        const [ticket] = await tx.rows<{ used: boolean; origin: string; destination: string }>(`
          SELECT t.redeemed_at IS NOT NULL AS used, r.origin, r.destination
          FROM tally_pay.tickets t
          JOIN tally_pay.payment_attempts p ON p.reference = t.payment_reference
          JOIN tally_pay.routes r ON r.id = p.route_id
          WHERE t.id = $1 AND p.status = 'verified' AND p.provider_mode = 'test'
          FOR UPDATE OF t`, [id]);
        if (!ticket) return { status: 'invalid' };
        if (ticket.used) return { status: 'used' };
        const [saved] = await tx.rows<{ id: string }>(`
          WITH scan_time AS MATERIALIZED (SELECT clock_timestamp() AS at)
          UPDATE tally_pay.tickets t SET redeemed_at = scan_time.at
          FROM scan_time
          WHERE t.id = $1 AND t.redeemed_at IS NULL AND scan_time.at < t.expires_at
          RETURNING t.id`, [id]);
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
