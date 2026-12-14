'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type { PendingDestination } from '@/lib/oau-destinations';
import type { Route } from '@/lib/store';
import { PaymentWait } from './payment-wait';
import { StopPicker } from './passenger/stop-picker';

const formatFare = (fare: number) => new Intl.NumberFormat('en-NG', {style:'currency', currency:'NGN'}).format(fare / 100);

export function CheckoutForm() {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [pending, setPending] = useState<PendingDestination[]>([]);
  const [routeStatus, setRouteStatus] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');
  const [origin, setOrigin] = useState('');
  const [routeId, setRouteId] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/routes', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Route request failed');
      const result = await response.json();
      if (!Array.isArray(result.routes)) throw new Error('Invalid route response');
      setRoutes(result.routes);
      setPending(Array.isArray(result.pendingDestinations) ? result.pendingDestinations : []);
      setRouteStatus(result.routes.length ? 'ready' : 'empty');
    }).catch(() => { if (!controller.signal.aborted) setRouteStatus('error'); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const onReturn = (event: PageTransitionEvent) => {
      if (event.persisted) setBusy(false);
    };
    window.addEventListener('pageshow', onReturn);
    return () => window.removeEventListener('pageshow', onReturn);
  }, []);

  const origins = [...new Set([...routes, ...pending].map(route => route.origin))].sort();
  const destinations = routes.filter(route => route.origin === origin);
  const destinationOptions = [
    ...destinations.map(route => ({
      value: route.id, label: route.destination + (route.isDemo ? ' (sample)' : ''),
      detail: formatFare(route.fareMinor),
    })),
    ...pending.filter(route => route.origin === origin).map(route => ({
      value: 'pending:' + route.destination, label: route.destination,
      detail: 'Fare pending', disabled: true,
    })),
  ].sort((a, b) => a.label.localeCompare(b.label));
  const selectedRoute = destinations.find(route => route.id === routeId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selectedRoute) return;
    setBusy(true);
    setMessage('');
    const fields = new FormData(event.currentTarget);
    try {
      const response = await fetch('/api/payment-attempts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routeId: selectedRoute.id, buyer: {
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

  const routeHint = {
    loading: 'Loading rides…',
    ready: '',
    empty: 'No rides available',
    error: 'Couldn’t load rides',
  }[routeStatus];

  return <form onSubmit={submit} className="checkout-form">
    <div className="field-pair">
      <StopPicker label="From" title="Choose a departure" placeholder="Choose a departure"
        options={origins.map(stop => ({ value: stop, label: stop }))} value={origin}
        onChange={stop => {
          if (stop === origin) return;
          setOrigin(stop);
          setRouteId('');
          setMessage('');
        }} />
      <StopPicker label="To" title="Choose a destination" placeholder="Choose a destination"
        options={destinationOptions} value={routeId}
        onChange={route => { setRouteId(route); setMessage(''); }} />
    </div>
    <p className="ride-status" role="status">
      {routeStatus === 'error' ? routeHint + '. Refresh the page to try again.' : routeHint}
    </p>
    <div className="field-pair"><label>First name<input name="firstName" maxLength={60} required autoComplete="given-name" /></label>
    <label>Last name<input name="lastName" maxLength={60} required autoComplete="family-name" /></label></div>
    <label>Email<input type="email" name="email" maxLength={254} required autoComplete="email" /></label>
    <div className="fare-card" role="status" aria-atomic="true" data-selected={Boolean(selectedRoute)}>
      <div className="fare-card-total">
        <span className="fare-card-label">Shuttle fare</span>{' '}
        {selectedRoute ? <strong className="fare-card-amount">{formatFare(selectedRoute.fareMinor)}</strong>
          : <span className="fare-card-placeholder" aria-hidden="true">—</span>}
      </div>
      <span className="fare-card-route">{selectedRoute
        ? `${selectedRoute.origin} → ${selectedRoute.destination}${selectedRoute.isDemo ? ' (sample)' : ''}`
        : 'Choose a route to see the fare.'}</span>
    </div>
    <p className="checkout-disclosure" id="checkout-disclosure">Novac test mode. No real money will be charged.</p>
    <button className="button primary wide" aria-describedby="checkout-disclosure" disabled={busy || !selectedRoute}>
      {busy ? 'Opening Novac checkout…' : message ? 'Try again' : 'Continue to checkout'}
    </button>
    {busy && <PaymentWait />}
    <p role="status">{busy ? <span className="sr-only">Opening Novac checkout…</span> : message}</p>
  </form>;
}
