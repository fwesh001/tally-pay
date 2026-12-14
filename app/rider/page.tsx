import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckoutForm } from '../checkout-form';

export const metadata: Metadata = { title: 'Rider checkout' };

export default function RiderPage() {
  return <main id="content" className="wrap work-page rider-page">
    <Link className="back" href="/">Back to home</Link>
    <div className="work-grid">
      <div className="work-intro">
        <span className="tag">RIDER / 01</span>
        <h1>Get a ticket.</h1>
        <p>Choose a ride, pay with Novac, and show your QR when you board.</p>
        <ol className="progress-list" aria-label="Rider steps">
          <li aria-current="step"><b>01</b> Choose your ride</li><li><b>02</b> Confirm payment</li><li><b>03</b> Show your ticket</li>
        </ol>
      </div>
      <section className="panel work-panel" aria-labelledby="checkout-title">
        <span className="tag">TEST CHECKOUT</span>
        <h2 id="checkout-title">Your ride details</h2>
        <p>Choose your stops to see the fare. This is Novac test mode, so no real charge will be made.</p>
        <CheckoutForm />
      </section>
    </div>
  </main>;
}
