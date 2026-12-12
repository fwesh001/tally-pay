'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';

type Ticket = { id: string; expiresAt: string; redeemedAt: string | null };

export function VerificationPanel({reference}: {reference?: string}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [ticket, setTicket] = useState<Ticket>();
  const [qr, setQr] = useState('');
  const [showTicket, setShowTicket] = useState(false);
  const [expired, setExpired] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const qrImage = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!ticket) return;
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, Date.parse(ticket.expiresAt) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [ticket]);

  useEffect(() => {
    if (showTicket) heading.current?.focus();
  }, [showTicket]);

  async function verify() {
    if (!reference || busy) return;
    setBusy(true);
    setMessage('Checking with Novac…');
    try {
      const response = await fetch(`/api/payment-attempts/${encodeURIComponent(reference)}/verify`, {method:'POST'});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not verify.');
      if (result.status === 'verified' && result.ticket) {
        const next: Ticket = result.ticket;
        const hasExpired = Date.parse(next.expiresAt) <= Date.now();
        if (!next.redeemedAt && !hasExpired) {
          setQr(await QRCode.toDataURL(next.id, {scale: 10, margin: 4}));
        }
        setExpired(hasExpired);
        setTicket(next);
        setMessage('Payment verified.');
      } else setMessage(result.status === 'pending' ? 'Still pending. Check again in a moment.' : 'Payment not completed. No ticket issued.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not verify.'); }
    finally { setBusy(false); }
  }

  const usable = Boolean(ticket && !ticket.redeemedAt && !expired);
  const expires = ticket ? new Date(ticket.expiresAt).toLocaleString(undefined, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos',
  }) + ' WAT' : '';

  function downloadTicket() {
    if (!ticket || !usable || Date.parse(ticket.expiresAt) <= Date.now()) return;
    setDownloadError('');
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 704;
    const ctx = canvas.getContext('2d');
    const image = qrImage.current;
    if (!ctx || !image?.complete || !image.naturalWidth) {
      setDownloadError('Could not save the image. You can still show the QR on this screen.');
      return;
    }
    ctx.fillStyle = '#f8f5e8';
    ctx.fillRect(0, 0, 640, 704);
    ctx.fillStyle = '#15251d';
    ctx.fillRect(0, 0, 640, 138);
    ctx.fillStyle = '#cefa79';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.fillText('Tally Pay', 40, 63);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillText('TEST BOARDING TICKET', 40, 107);
    ctx.drawImage(image, Math.floor((640 - image.naturalWidth) / 2), 155);
    ctx.fillStyle = '#15251d';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Show this ticket to your driver', 40, 585);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Single use · Expires ' + expires, 40, 621, 560);
    ctx.font = '19px monospace';
    ctx.fillText(ticket.id, 40, 665);
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = 'tally-pay-ticket.png';
    document.body.append(link);
    link.click();
    link.remove();
  }

  return <main id="content" className="wrap work-page rider-page">
    <Link className="back" href="/rider">Back to rider checkout</Link>
    <div className="work-grid">
      <div className="work-intro">
        <span className="tag">RIDER / {showTicket ? '03' : '02'}</span>
        <h1 tabIndex={-1} ref={heading}>{showTicket ? 'Show your ticket' : reference ? 'Confirm payment.' : 'Payment return.'}</h1>
        <p>{showTicket ? 'Show the ticket to your driver at boarding.' : reference ? 'Check that Novac has verified your test payment.' : 'No matching payment reference was supplied.'}</p>
        <ol className="progress-list" aria-label="Rider steps">
          <li><b>01</b> Choose your ride</li>
          <li aria-current={showTicket ? undefined : 'step'}><b>02</b> Confirm payment</li>
          <li aria-current={showTicket ? 'step' : undefined}><b>03</b> Show your ticket</li>
        </ol>
      </div>
      <section className="panel work-panel" aria-labelledby="ticket-title">
        <span className="tag">NOVAC TEST MODE</span>
        <h2 id="ticket-title">{showTicket ? 'Your boarding ticket' : 'Payment status'}</h2>
        {!reference && <Link className="button primary" href="/rider">Go to rider checkout</Link>}
        {reference && !ticket && <button className="button primary wide" disabled={busy} onClick={verify}>Check payment status</button>}
        {reference && <p role="status">{message}</p>}
        {ticket && usable && !showTicket && <button className="button primary wide ticket-action" onClick={() => setShowTicket(true)}>Show your ticket</button>}
        {ticket && (showTicket || !usable) && <section className="boarding-pass" aria-label="Test boarding ticket">
          <h3>{ticket.redeemedAt ? 'Already used' : usable ? 'Test boarding ticket' : 'Ticket expired'}</h3>
          {usable && <>
            <p>Each ticket can only be used once.</p>
            <picture><img ref={qrImage} src={qr} width={240} height={240} alt="Boarding ticket QR code" /></picture>
            <p>Ticket ID: <code>{ticket.id}</code></p>
          </>}
          <p>Expires: {expires}</p>
          {usable && <>
            <button className="button primary wide ticket-action" onClick={downloadTicket}>Download ticket (PNG)</button>
            {downloadError && <p role="status">{downloadError}</p>}
          </>}
        </section>}
      </section>
    </div>
  </main>;
}
