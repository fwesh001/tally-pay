import { cookies } from 'next/headers';
import { BUYER_COOKIE, faultResponse, jsonResponse, paymentServiceForApp, validateOrigin } from '@/lib/runtime';

export const runtime = 'nodejs';
export async function POST(request: Request, context: { params: Promise<{ reference: string }> }) {
  try {
    validateOrigin(request);
    const { reference } = await context.params;
    const token = (await cookies()).get(BUYER_COOKIE)?.value;
    return jsonResponse(await paymentServiceForApp().verify(reference, token));
  } catch (error) { return faultResponse(error); }
}
