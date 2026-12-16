import { cookies } from 'next/headers';
import { DEMO_DRIVER_COOKIE, validDemoSession } from '@/lib/demo-driver';
import { authorizeDriver, parseTicketId } from '@/lib/driver';
import { buyerHash, isBuyerToken, PaymentFault } from '@/lib/payments';
import { BUYER_COOKIE, faultResponse, jsonResponse, readSmallJson, storeForApp, validateOrigin } from '@/lib/runtime';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    validateOrigin(request);
    const key = process.env.TALLY_DRIVER_KEY;
    const header = request.headers.get('authorization');
    const jar = await cookies();
    if (header) authorizeDriver(header, key);
    const id = parseTicketId(await readSmallJson(request));
    const operator = Boolean(header) || validDemoSession(jar.get(DEMO_DRIVER_COOKIE)?.value, key);
    let scope: { buyerHash: string } | undefined;
    if (!operator && id.length === 6) {
      const token = jar.get(BUYER_COOKIE)?.value;
      if (!isBuyerToken(token)) {
        throw new PaymentFault(401, 'Use the browser you checked out in to enter the code, or scan the ticket QR.');
      }
      scope = { buyerHash: buyerHash(token) };
    }
    // Only verified test payments are redeemable. A full QR ID is a high-entropy ticket
    // credential; a public short-code lookup also requires the buyer's checkout cookie.
    const result = await storeForApp().redeem(id, scope);
    const statusCodes = { accepted: 200, used: 409, expired: 410, invalid: 404, throttled: 429, unavailable: 503 };
    return jsonResponse(result, statusCodes[result.status]);
  } catch (error) { return faultResponse(error); }
}
