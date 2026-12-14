import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckoutForm } from '../checkout-form';
import { RiderProgress } from './rider-progress';

export const metadata: Metadata = { title: 'Rider checkout' };

export default function RiderPage() {
  return <main id="content" className="wrap work-page rider-page">
    <Link className="back" href="/">Back to home</Link>
    <div className="work-grid">
      <div className="work-intro">
        <span className="tag">RIDER / 01</span>
        <h1>Get a ticket.</h1>
        <p>Choose a ride, pay with Novac, and show your QR when you board.</p>
        <RiderProgress current={1} />
      </div>
      <section className="panel work-panel" aria-labelledby="checkout-title">
        <h2 id="checkout-title">Your ride details</h2>
        <p>Choose your stops to see the fare.</p>
        <CheckoutForm />
      </section>
    </div>
  </main>;
}
