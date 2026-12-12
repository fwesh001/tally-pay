import QRCode from 'qrcode';
import logo from '../../icon.png';

export type Ticket = {
  id: string;
  expiresAt: string;
  redeemedAt: string | null;
  origin: string;
  destination: string;
};

export const passWidth = 640;
export const passHeight = 760;

export function formatExpiry(expiresAt: string) {
  return new Date(expiresAt).toLocaleString('en-NG', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos',
  }) + ' WAT';
}

async function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** One image for both the visible boarding pass and the download. */
export async function renderTicket(ticket: Ticket) {
  const qr = await loadImage(await QRCode.toDataURL(ticket.id, { scale: 10, margin: 4 }));
  const mark = await loadImage(logo.src).catch(() => null);
  const canvas = document.createElement('canvas');
  canvas.width = passWidth;
  canvas.height = passHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not draw your ticket. Try checking payment again.');

  const ink = '#15251d';
  const paper = '#f8f5e8';
  const lime = '#cefa79';
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, passWidth, passHeight);
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, passWidth, 186);
  if (mark) ctx.drawImage(mark, 38, 32, 48, 48);
  ctx.fillStyle = paper;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('Tally Pay', mark ? 102 : 38, 70);
  ctx.fillStyle = lime;
  ctx.fillRect(422, 37, 180, 39);
  ctx.fillStyle = ink;
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('TEST TICKET', 512, 63);
  ctx.textAlign = 'left';
  ctx.fillStyle = lime;
  ctx.font = 'bold 17px monospace';
  ctx.fillText('SHUTTLE ROUTE', 38, 121);
  ctx.fillStyle = paper;
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(ticket.origin + ' → ' + ticket.destination, 38, 163, 564);

  ctx.drawImage(qr, Math.floor((passWidth - qr.width) / 2), 204);
  const tearY = 598;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(15, tearY);
  ctx.lineTo(passWidth - 15, tearY);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const x of [0, passWidth]) {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(x, tearY, 14, 0, 2 * Math.PI);
    ctx.fill();
  }

  ctx.fillStyle = ink;
  ctx.font = 'bold 23px system-ui, sans-serif';
  ctx.fillText('Valid until ' + formatExpiry(ticket.expiresAt), 38, 640, 564);
  ctx.font = 'bold 18px monospace';
  ctx.fillText('SINGLE USE  /  TICKET ID', 38, 686);
  ctx.font = '23px monospace';
  ctx.fillText(ticket.id, 38, 722, 564);
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, passWidth - 4, passHeight - 4);
  return canvas.toDataURL('image/png');
}
