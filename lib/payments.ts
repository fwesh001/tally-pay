import { createHash, randomBytes } from 'node:crypto';
import type { Buyer, PaymentProvider } from './novac';
import { ProviderError } from './novac';
import type { Store } from './store';

export class PaymentFault extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const newBuyerToken = () => randomBytes(32).toString('hex');
export const isBuyerToken = (token: unknown): token is string => typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
export const buyerHash = (token: string) => createHash('sha256').update(token).digest('hex');
export const validReference = (value: unknown): value is string => typeof value === 'string' && /^tp[a-f0-9]{32}$/.test(value);

export function createPaymentService(store: Store, provider: PaymentProvider, origin: string) {
  return {
    async start(routeId: string, buyer: Buyer, token: string) {
      if (!isBuyerToken(token)) throw new PaymentFault(400, 'Checkout session is unavailable.');
      const route = await store.route(routeId);
      if (!route) throw new PaymentFault(404, 'That route is not available.');
      const reference = 'tp' + randomBytes(16).toString('hex');
      await store.createAttempt(reference, buyerHash(token), route);
      // Keep a pending row if initialization is interrupted; don't report a payment outcome we haven't seen.
      const checkoutUrl = await provider.checkout({ reference, fareMinor: route.fareMinor, currency: route.currency,
        returnUrl: new URL('/payment/return', origin).href, buyer });
      return { reference, checkoutUrl, fareMinor: route.fareMinor, currency: route.currency, mode: 'test' as const };
    },
    async verify(reference: string, token: unknown) {
      if (!validReference(reference) || !isBuyerToken(token)) throw new PaymentFault(404, 'Payment attempt not found.');
      const hash = buyerHash(token);
      const attempt = await store.ownedAttempt(reference, hash);
      if (!attempt) throw new PaymentFault(404, 'Payment attempt not found.');
      if (attempt.status === 'verified') {
        const ticket = await store.ticket(reference, hash);
        if (!ticket) throw new Error('Verified payment has no ticket');
        return { status: 'verified' as const, ticket };
      }
      const actual = await provider.verify(reference);
      if (actual.reference !== attempt.reference || actual.fareMinor !== attempt.fareMinor ||
          actual.currency !== attempt.currency || actual.domain !== attempt.mode) {
        throw new PaymentFault(409, 'Payment details do not match this ride. No ticket has been issued.');
      }
      if (actual.status === 'successful') {
        const ticket = await store.issue(reference, hash);
        return { status: 'verified' as const, ticket };
      }
      if (['pending', 'verification_pending'].includes(actual.status)) return { status: 'pending' as const };
      if (['failed', 'abandoned', 'reversed'].includes(actual.status)) {
        await store.markFailed(reference, hash);
        const ticket = await store.ticket(reference, hash);
        return ticket ? { status: 'verified' as const, ticket } : { status: 'failed' as const };
      }
      throw new ProviderError();
    },
  };
}

export function parseCheckoutBody(body: unknown) {
  const data = body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : {};
  const routeId = typeof data.routeId === 'string' ? data.routeId.trim() : '';
  const raw = data.buyer && typeof data.buyer === 'object' && !Array.isArray(data.buyer) ? data.buyer as Record<string, unknown> : {};
  const email = typeof raw.email === 'string' ? raw.email.trim() : '';
  const firstName = typeof raw.firstName === 'string' ? raw.firstName.trim() : '';
  const lastName = typeof raw.lastName === 'string' ? raw.lastName.trim() : '';
  if (!/^[a-z0-9-]{1,64}$/.test(routeId) || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !firstName || firstName.length > 60 || !lastName || lastName.length > 60) {
    throw new PaymentFault(400, 'Provide a route, first name, last name, and email.');
  }
  return { routeId, buyer: { email, firstName, lastName } };
}
