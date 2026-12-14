import { cookies } from 'next/headers';
import { authorizeDriver } from '@/lib/driver';
import { PaymentFault } from '@/lib/payments';
import { appOrigin, faultResponse, jsonResponse, readSmallJson, validateOrigin } from '@/lib/runtime';
import { createDemoSession, DEMO_DRIVER_COOKIE, DEMO_DRIVER_ID, DEMO_DRIVER_TTL } from '@/lib/demo-driver';

export const runtime = 'nodejs';

function cookieOptions() {
  return { httpOnly: true, secure: appOrigin().startsWith('https:'), sameSite: 'strict' as const, path: '/' };
}

export async function POST(request: Request) {
  try {
    validateOrigin(request);
    const body = await readSmallJson(request);
    const payload = body && typeof body === 'object' ? body as Record<string, unknown> : {};
    const key = process.env.TALLY_DRIVER_KEY;
    if (payload.account !== DEMO_DRIVER_ID || typeof payload.accessKey !== 'string') {
      throw new PaymentFault(401, 'This demo driver or access key was not recognized.');
    }
    authorizeDriver('Bearer ' + payload.accessKey, key);
    const session = createDemoSession(key);
    if (!session) throw new PaymentFault(503, 'Demo driver sign-in is not configured.');
    (await cookies()).set(DEMO_DRIVER_COOKIE, session, { ...cookieOptions(), maxAge: DEMO_DRIVER_TTL });
    return jsonResponse({ signedIn: true });
  } catch (error) { return faultResponse(error); }
}

export async function DELETE(request: Request) {
  try {
    validateOrigin(request);
    (await cookies()).set(DEMO_DRIVER_COOKIE, '', { ...cookieOptions(), maxAge: 0 });
    return jsonResponse({ signedIn: false });
  } catch (error) { return faultResponse(error); }
}
