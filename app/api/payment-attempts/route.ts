import { cookies } from 'next/headers';
import { appOrigin, BUYER_COOKIE, faultResponse, jsonResponse, paymentServiceForApp, readSmallJson, validateOrigin } from '@/lib/runtime';
import { isBuyerToken, newBuyerToken, parseCheckoutBody } from '@/lib/payments';

export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    validateOrigin(request);
    const { routeId, buyer } = parseCheckoutBody(await readSmallJson(request));
    const jar = await cookies();
    const existing = jar.get(BUYER_COOKIE)?.value;
    const token = isBuyerToken(existing) ? existing : newBuyerToken();
    const started = await paymentServiceForApp().start(routeId, buyer, token);
    jar.set(BUYER_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: appOrigin().startsWith('https:'),
      path: '/', maxAge: 60 * 60 * 24 });
    return jsonResponse(started, 201);
  } catch (error) { return faultResponse(error); }
}
