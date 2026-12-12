'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type { Route } from '@/lib/store';

const formatFare = (fare: number) => new Intl.NumberFormat('en-NG', {style:'currency', currency:'NGN'}).format(fare / 100);

export function CheckoutForm() {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [message, setMessage] = useState('Loading demo routes…');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/routes', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('The demo route is not configured yet.');
      const result = await response.json();
      setRoutes(result.routes);
      setMessage(result.routes.length ? '' : 'No routes are available.');
    }).catch(error => { if (!controller.signal.aborted) setMessage(error.message); });
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('Opening Novac test checkout…');
    const fields = new FormData(event.currentTarget);
    try {
      const response = await fetch('/api/payment-attempts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routeId: fields.get('routeId'), buyer: {
          email: fields.get('email'), firstName: fields.get('firstName'), lastName: fields.get('lastName'),
        } }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Checkout could not start.');
      window.location.assign(result.checkoutUrl);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Checkout could not start.');
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="checkout-form">
    <label>Ride<select name="routeId" required disabled={!routes.length}>
      {routes.map(route => <option key={route.id} value={route.id}>
        {route.origin} → {route.destination} · {formatFare(route.fareMinor)}{route.isDemo ? ' (demo)' : ''}
      </option>)}
    </select></label>
    <div className="field-pair"><label>First name<input name="firstName" maxLength={60} required autoComplete="given-name" /></label>
    <label>Last name<input name="lastName" maxLength={60} required autoComplete="family-name" /></label></div>
    <label>Test email<input type="email" name="email" maxLength={254} required autoComplete="email" /></label>
    <button className="button primary wide" disabled={busy || !routes.length}>Continue to test checkout</button>
    <p role="status">{message}</p>
  </form>;
}
