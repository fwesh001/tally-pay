import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckoutForm } from '../checkout-form';
import { PassengerProgress } from './passenger-progress';

export const metadata: Metadata = { title: 'Passenger checkout' };

export default function RiderPage() {
  return <main id="content" className="wrap work-page passenger-page">
    <Link className="back" href="/">Back to home</Link>
    <div className="work-grid">
      <div className="work-intro">
        <span className="tag">PASSENGER / 01</span>
        <h1>Get a ticket.</h1>
        <p>Choose a ride, pay with Novac, and show your QR when you board.</p>
        <PassengerProgress current={1} />
      </div>
      <section className="panel work-panel" aria-labelledby="checkout-title">
        <h2 id="checkout-title">Your ride details</h2>
        <p>Choose your stops to see the fare.</p>
        <CheckoutForm />
      </section>
    </div>
  </main>;
}
