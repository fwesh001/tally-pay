import type { Metadata } from 'next';
import Link from 'next/link';
import { Scanner } from './scanner';

export const metadata: Metadata = { title: 'Driver scanner' };

export default function DriverPage() {
  return <main id="content" className="wrap work-page driver-page">
    <Link className="back" href="/">Back to home</Link>
    <div className="work-grid">
      <div className="work-intro">
        <span className="tag">DRIVER / OPERATORS ONLY</span>
        <h1>Boarding scanner.</h1>
        <p>Check a rider’s QR before they board. Only admit them when the screen says <strong>Boarding accepted</strong>.</p>
        <div className="driver-tip"><strong>Camera not available?</strong><p>Ask the rider for the six-character boarding code under their QR. Older tickets may show a full ticket ID instead.</p></div>
      </div>
      <section className="panel work-panel" aria-labelledby="scan-title">
        <span className="tag">TEST TICKETS</span>
        <h2 id="scan-title">Validate a ticket</h2>
        <p>Enter your driver access key first, then scan the QR or enter the boarding code.</p>
        <Scanner />
      </section>
    </div>
  </main>;
}
