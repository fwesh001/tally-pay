import { timingSafeEqual } from 'node:crypto';
import { PaymentFault } from './payments';

const keyPattern = /^[a-f0-9]{64}$/;
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export function authorizeDriver(header: string | null, configuredKey: string | undefined) {
  if (!configuredKey || !keyPattern.test(configuredKey)) {
    throw new PaymentFault(503, 'Driver scanning is not configured.');
  }
  const supplied = /^Bearer ([a-f0-9]{64})$/.exec(header ?? '')?.[1];
  if (!supplied || !timingSafeEqual(Buffer.from(supplied, 'hex'), Buffer.from(configuredKey, 'hex'))) {
    throw new PaymentFault(401, 'Enter the correct driver access key.');
  }
}

export function parseTicketId(body: unknown) {
  const id = body && typeof body === 'object' && 'ticketId' in body && typeof body.ticketId === 'string'
    ? body.ticketId.trim().toLowerCase() : '';
  if (uuidPattern.test(id)) return id;
  if (/^[23456789abcdefghjklmnpqrstuvwxyz]{3}[- ]?[23456789abcdefghjklmnpqrstuvwxyz]{3}$/.test(id)) {
    return id.replace(/[- ]/g, '').toUpperCase();
  }
  throw new PaymentFault(400, 'Enter a valid boarding code or scan the passenger’s QR.');
}
