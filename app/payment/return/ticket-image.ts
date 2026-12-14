import QRCode from 'qrcode';
import logo from '../../icon.png';

export type Ticket = {
  id: string;
  fareMinor: number;
  boardingCode?: string | null;
  expiresAt: string;
  redeemedAt: string | null;
  origin: string;
  destination: string;
};

export const passWidth = 640;
export const passHeight = 760;

export function formatTicketFare(minor: number) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(minor / 100);
}

export function formatBoardingCode(code: Ticket['boardingCode']) {
  return code ? code.slice(0, 3) + '-' + code.slice(3) : null;
}

export function formatExpiry(expiresAt: string) {
  return new Intl.DateTimeFormat('en-NG', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos', hourCycle: 'h12',
  }).formatToParts(new Date(expiresAt))
    .map(part => part.type === 'dayPeriod' ? part.value.toUpperCase() : part.value)
    .join('');
}

async function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

const roadY = 598;

function boardingPassOutline() {
  const outline = new Path2D();
  const left = 2, right = passWidth - 2;
  outline.moveTo(left, 2);
  outline.lineTo(right, 2);
  outline.lineTo(right, roadY - 24);
  outline.lineTo(right - 9, roadY - 18);
  outline.lineTo(right - 14, roadY - 18);
  outline.lineTo(right - 18, roadY - 10);
  outline.lineTo(right - 32, roadY - 3);
  outline.lineTo(right - 27, roadY + 3);
  outline.lineTo(right - 24, roadY + 12);
  outline.lineTo(right - 9, roadY + 17);
  outline.lineTo(right, roadY + 25);
  outline.lineTo(right, passHeight - 2);
  outline.lineTo(left, passHeight - 2);
  outline.lineTo(left, roadY + 26);
  outline.lineTo(left + 9, roadY + 18);
  outline.lineTo(left + 24, roadY + 14);
  outline.lineTo(left + 25, roadY + 7);
  outline.lineTo(left + 33, roadY);
  outline.lineTo(left + 27, roadY - 8);
  outline.lineTo(left + 17, roadY - 10);
  outline.lineTo(left + 10, roadY - 19);
  outline.lineTo(left, roadY - 24);
  outline.closePath();
  return outline;
}

function drawShuttleRoad(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(passWidth / 2, roadY);

  // The pass outline trims the road at the two chipped card edges.
  const asphalt = ctx.createLinearGradient(-passWidth / 2, 0, passWidth / 2, 0);
  asphalt.addColorStop(.04, '#15251d');
  asphalt.addColorStop(.10, '#25332c');
  asphalt.addColorStop(.90, '#25332c');
  asphalt.addColorStop(.96, '#15251d');
  ctx.fillStyle = asphalt;
  ctx.fillRect(-passWidth / 2, -9, passWidth, 18);
  const markings = ctx.createLinearGradient(-passWidth / 2, 0, passWidth / 2, 0);
  markings.addColorStop(.05, '#f8f5e800');
  markings.addColorStop(.14, '#f8f5e8');
  markings.addColorStop(.86, '#f8f5e8');
  markings.addColorStop(.95, '#f8f5e800');
  ctx.strokeStyle = markings;
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(-passWidth / 2, 0);
  ctx.lineTo(passWidth / 2, 0);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#cefa79';
  ctx.strokeStyle = '#15251d';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-39, 9);
  ctx.lineTo(-39, -13);
  ctx.quadraticCurveTo(-39, -20, -32, -20);
  ctx.lineTo(22, -20);
  ctx.quadraticCurveTo(36, -20, 41, -8);
  ctx.lineTo(44, 0);
  ctx.quadraticCurveTo(46, 9, 39, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#b6deff';
  ctx.fillRect(-31, -14, 14, 10);
  ctx.fillRect(-13, -14, 14, 10);
  ctx.fillRect(5, -14, 14, 10);
  ctx.beginPath();
  ctx.moveTo(23, -14);
  ctx.quadraticCurveTo(32, -13, 36, -4);
  ctx.lineTo(23, -4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fffdf5';
  ctx.fillRect(36, 1, 6, 4);

  for (const x of [-23, 26]) {
    ctx.fillStyle = '#15251d';
    ctx.beginPath();
    ctx.arc(x, 10, 7, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#f8f5e8';
    ctx.beginPath();
    ctx.arc(x, 10, 2.5, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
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
  const outline = boardingPassOutline();
  ctx.save();
  ctx.clip(outline);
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
  if (Number.isInteger(ticket.fareMinor)) {
    ctx.textAlign = 'right';
    ctx.fillText('TEST FARE ' + formatTicketFare(ticket.fareMinor), 602, 121, 300);
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = paper;
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(ticket.origin + ' → ' + ticket.destination, 38, 163, 564);

  ctx.drawImage(qr, Math.floor((passWidth - qr.width) / 2), 204);
  drawShuttleRoad(ctx);

  ctx.fillStyle = ink;
  ctx.font = 'bold 23px system-ui, sans-serif';
  ctx.fillText('Valid until ' + formatExpiry(ticket.expiresAt), 38, 640, 564);
  const code = formatBoardingCode(ticket.boardingCode);
  ctx.font = 'bold 18px monospace';
  ctx.fillText(code ? 'BOARDING CODE' : 'SHOW THIS QR TO BOARD', 38, 679);
  if (code) {
    ctx.font = 'bold 36px monospace';
    ctx.fillText(code, 38, 723, 564);
  }
  ctx.restore();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.stroke(outline);
  return canvas.toDataURL('image/png');
}
