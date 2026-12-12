'use client';

import { useState } from 'react';
import QRCode from 'qrcode';

export function VerificationPanel({reference}: {reference: string}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [ticket, setTicket] = useState<{ id: string; expiresAt: string; redeemedAt: string | null }>();
  const [qr, setQr] = useState('');

  async function verify() {
    if (busy) return;
    setBusy(true);
    setMessage('Checking with Novac…');
    try {
      const response = await fetch(`/api/payment-attempts/${encodeURIComponent(reference)}/verify`, {method:'POST'});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not verify.');
      if (result.status === 'verified' && result.ticket) {
        setTicket(result.ticket);
        setMessage('Payment verified.');
        if (!result.ticket.redeemedAt && Date.parse(result.ticket.expiresAt) > Date.now()) {
          setQr(await QRCode.toDataURL(result.ticket.id, { width: 240, margin: 3 }));
        }
      } else setMessage(result.status === 'pending' ? 'Still pending. Check again in a moment.' : 'Payment not completed. No ticket issued.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not verify.'); }
    finally { setBusy(false); }
  }
  const usable = ticket && !ticket.redeemedAt && Date.parse(ticket.expiresAt) > Date.now();
  return <div>
    {!ticket && <button className="button primary wide" disabled={busy} onClick={verify}>Check payment status</button>}
    <p role="status">{message}</p>
    {ticket && <section className="boarding-pass" aria-label="Test boarding ticket">
      <h2>{ticket.redeemedAt ? 'Already used' : usable ? 'Test boarding ticket' : 'Ticket expired'}</h2>
      {usable && <p>Show this code to your driver at boarding.</p>}
      {usable && qr && <picture><img src={qr} width={240} height={240} alt="Boarding ticket QR code" /></picture>}
      {usable && <p>Ticket ID: <code>{ticket.id}</code></p>}
      <p>Expires: {new Date(ticket.expiresAt).toLocaleString()}</p>
    </section>}
  </div>;
}
