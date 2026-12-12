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

function drawShuttleRoad(ctx: CanvasRenderingContext2D, y: number) {
  ctx.save();
  ctx.translate(passWidth / 2, y);

  // Keep the whole divider below the QR so its white margin stays clean.
  ctx.save();
  // Uneven chips at the margins, softened so the road dissolves into the paper.
  const chipped: [number, number][] = [
    [-256, -9], [256, -9], [270, -7], [278, -9], [287, -5], [304, -5],
    [295, -1], [309, 1], [296, 4], [300, 7], [282, 7], [273, 9],
    [-257, 9], [-270, 7], [-283, 9], [-291, 5], [-305, 6], [-296, 2],
    [-309, -1], [-296, -3], [-301, -7], [-284, -6], [-274, -9],
  ];
  ctx.beginPath();
  ctx.moveTo(...chipped[0]);
  for (const [x, edgeY] of chipped.slice(1)) ctx.lineTo(x, edgeY);
  ctx.closePath();
  ctx.clip();

  const edgeFade = (color: string) => {
    const gradient = ctx.createLinearGradient(-passWidth / 2, 0, passWidth / 2, 0);
    gradient.addColorStop(0, color + '00');
    gradient.addColorStop(.10, color);
    gradient.addColorStop(.90, color);
    gradient.addColorStop(1, color + '00');
    return gradient;
  };
  ctx.fillStyle = edgeFade('#25332c');
  ctx.fillRect(-passWidth / 2, -9, passWidth, 18);
  ctx.strokeStyle = edgeFade('#f8f5e8');
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(-passWidth / 2 + 14, 0);
  ctx.lineTo(passWidth / 2 - 14, 0);
  ctx.stroke();
  ctx.restore();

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
  drawShuttleRoad(ctx, 598);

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
