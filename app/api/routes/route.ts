import { faultResponse, jsonResponse, storeForApp } from '@/lib/runtime';
export const runtime = 'nodejs';

export async function GET() {
  try { return jsonResponse({ routes: await storeForApp().routes() }); }
  catch (error) { return faultResponse(error); }
}
