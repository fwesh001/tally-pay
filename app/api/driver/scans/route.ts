import { cookies } from 'next/headers';
import { DEMO_DRIVER_COOKIE, validDemoSession } from '@/lib/demo-driver';
import { authorizeDriver, parseTicketId } from '@/lib/driver';
import { faultResponse, jsonResponse, readSmallJson, storeForApp, validateOrigin } from '@/lib/runtime';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    validateOrigin(request);
    const key = process.env.TALLY_DRIVER_KEY;
    const header = request.headers.get('authorization');
    if (header || !validDemoSession((await cookies()).get(DEMO_DRIVER_COOKIE)?.value, key)) {
      authorizeDriver(header, key);
    }
    const id = parseTicketId(await readSmallJson(request));
    const result = await storeForApp().redeem(id);
    const statusCodes = { accepted: 200, used: 409, expired: 410, invalid: 404, throttled: 429, unavailable: 503 };
    return jsonResponse(result, statusCodes[result.status]);
  } catch (error) { return faultResponse(error); }
}
