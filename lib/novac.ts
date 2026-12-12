const NOVAC_ORIGIN = 'https://api.novacpayment.com';
const CHECKOUT_HOSTS = new Set(['checkout.novacpayment.com', 'www.app.novacpayment.com', 'app.novacpayment.com']);

export type Buyer = { email: string; firstName: string; lastName: string };
type JsonObject = Record<string, unknown>;
const object = (value: unknown): JsonObject | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : null;

export class ProviderError extends Error {
  constructor() { super('Novac is not available for this request.'); }
}

export type CheckoutRequest = {
  reference: string; fareMinor: number; currency: 'NGN'; returnUrl: string; buyer: Buyer;
};
export type Verification = { status: string; reference: string; fareMinor: number; currency: string; domain: string };
export interface PaymentProvider {
  checkout(input: CheckoutRequest): Promise<string>;
  verify(reference: string): Promise<Verification>;
}

// Convert the documented amount (major units) to integer minor units.
// chargedAmount can include fees and is not a fare match.
function parseAmount(value: unknown): number {
  if (typeof value !== 'number' && typeof value !== 'string') throw new ProviderError();
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) throw new ProviderError();
  return Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
}

export function createNovacClient(keys: {publicKey: string; secretKey: string}, request = fetch): PaymentProvider {
  const { publicKey, secretKey } = keys;
  if (!publicKey.startsWith('nc_testpk_') || !secretKey.startsWith('nc_test') || secretKey.startsWith('nc_testpk_')) {
    throw new ProviderError();
  }

  async function call(path: string, key: string, body?: unknown) {
    try {
      const response = await request(NOVAC_ORIGIN + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { Authorization: key, Accept: 'application/json', ...(body === undefined ? {} : {'Content-Type': 'application/json'}) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(8_000),
        cache: 'no-store',
        redirect: 'error',
      });
      if (!response.ok) throw new ProviderError();
      const envelope = object(await response.json());
      const data = object(envelope?.data);
      if (envelope?.status !== true || !data) throw new ProviderError();
      return data;
    } catch { throw new ProviderError(); }
  }

  return {
    async checkout(input) {
      const data = await call('/api/v1/initiate', publicKey, {
        transactionReference: input.reference,
        amount: input.fareMinor / 100,
        currency: input.currency,
        redirectUrl: input.returnUrl,
        checkoutCustomerData: input.buyer,
        checkoutCustomizationData: { checkoutModalTitle: 'Tally Pay', paymentDescription: 'Demo shuttle fare' },
      });
      if (data.transactionReference !== input.reference || typeof data.paymentRedirectUrl !== 'string') throw new ProviderError();
      let url: URL;
      try { url = new URL(data.paymentRedirectUrl); } catch { throw new ProviderError(); }
      if (url.protocol !== 'https:' || url.username || url.password || url.port || !CHECKOUT_HOSTS.has(url.hostname)) {
        throw new ProviderError();
      }
      return url.href;
    },
    async verify(reference) {
      const data = await call('/api/v1/checkout/' + encodeURIComponent(reference) + '/verify', secretKey);
      if (typeof data.status !== 'string' || typeof data.transactionReference !== 'string' ||
          typeof data.currency !== 'string' || typeof data.domain !== 'string') throw new ProviderError();
      return {
        status: data.status, reference: data.transactionReference, fareMinor: parseAmount(data.amount),
        currency: data.currency, domain: data.domain,
      };
    },
  };
}
