'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { formatExpiry, passHeight, passWidth, renderTicket, type Ticket } from './ticket-image';

export function VerificationPanel({reference}: {reference?: string}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [ticket, setTicket] = useState<Ticket>();
  const [pass, setPass] = useState('');
  const [showTicket, setShowTicket] = useState(false);
  const [expired, setExpired] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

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
          setPass(await renderTicket(next));
        }
        setExpired(hasExpired);
        setTicket(next);
        setMessage('Payment verified.');
      } else setMessage(result.status === 'pending' ? 'Still pending. Check again in a moment.' : 'Payment not completed. No ticket issued.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not verify.'); }
    finally { setBusy(false); }
  }

  const usable = Boolean(ticket && !ticket.redeemedAt && !expired);
  const expires = ticket ? formatExpiry(ticket.expiresAt) : '';

  return <main id="content" className={'wrap work-page rider-page' + (showTicket && usable ? ' ticket-view' : '')}>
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
      {showTicket && usable && ticket ? <section className="ticket-display" aria-label="Your boarding ticket">
        <figure className="ticket-art">
          <picture><img src={pass} width={passWidth} height={passHeight} alt="Boarding ticket QR code" /></picture>
          <figcaption className="ticket-caption">
            Tally Pay test ticket. {ticket.origin} → {ticket.destination}. Single use.
            Valid until {expires}. Ticket ID: <code>{ticket.id}</code>
          </figcaption>
        </figure>
        <a className="button primary wide ticket-action" href={pass} download="tally-pay-ticket.png">Download ticket</a>
      </section> : <section className="panel work-panel" aria-labelledby="ticket-title">
        <span className="tag">NOVAC TEST MODE</span>
        <h2 id="ticket-title">{showTicket ? 'Your boarding ticket' : 'Payment status'}</h2>
        {!reference && <Link className="button primary" href="/rider">Go to rider checkout</Link>}
        {reference && !ticket && <button className="button primary wide" disabled={busy} onClick={verify}>Check payment status</button>}
        {reference && <p role="status">{message}</p>}
        {ticket && usable && <button className="button primary wide ticket-action" onClick={() => setShowTicket(true)}>Show your ticket</button>}
        {ticket && !usable && <section className="boarding-pass" aria-label="Test boarding ticket">
          <h3>{ticket.redeemedAt ? 'Already used' : 'Ticket expired'}</h3>
          <p>Expires: {expires}</p>
        </section>}
      </section>}
    </div>
  </main>;
}
