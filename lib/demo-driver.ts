import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const DEMO_DRIVER_ID = 'demo-driver';
export const DEMO_DRIVER_NAME = 'Demo Driver';
export const DEMO_DRIVER_COOKIE = 'tally_demo_driver';
export const DEMO_DRIVER_TTL = 45 * 60;

function driverSecret(key?: string) { return key && /^[a-f0-9]{64}$/.test(key) ? Buffer.from(key, 'hex') : null; }
function signature(key: Buffer, session: string) {
  return createHmac('sha256', key).update('tally-pay:demo-driver:v1:' + session).digest('hex');
}

export function createDemoSession(key?: string, now = Date.now()) {
  const secret = driverSecret(key);
  if (!secret) return null;
  const payload = (Math.floor(now / 1000) + DEMO_DRIVER_TTL) + '.' + randomBytes(16).toString('hex');
  return payload + '.' + signature(secret, payload);
}

export function validDemoSession(token?: string, key?: string, now = Date.now()) {
  const secret = driverSecret(key);
  const match = /^(\d{1,12})\.([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(token ?? '');
  if (!secret || !match) return false;
  const remaining = Number(match[1]) - Math.floor(now / 1000);
  if (remaining <= 0 || remaining > DEMO_DRIVER_TTL) return false;
  return timingSafeEqual(Buffer.from(match[3], 'hex'), Buffer.from(signature(secret, match[1] + '.' + match[2]), 'hex'));
}
