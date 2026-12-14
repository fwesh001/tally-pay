import { pendingDestinations } from '@/lib/oau-destinations';
import { faultResponse, jsonResponse, storeForApp } from '@/lib/runtime';
export const runtime = 'nodejs';

export async function GET() {
  try {
    const routes = await storeForApp().routes();
    return jsonResponse({ routes, pendingDestinations: routes.some(route => !route.isDemo) ? pendingDestinations(routes) : [] });
  }
  catch (error) { return faultResponse(error); }
}
