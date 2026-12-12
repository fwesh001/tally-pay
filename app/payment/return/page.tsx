import type { Metadata } from 'next';
import Link from 'next/link';
import { VerificationPanel } from './verification-panel';

export const metadata: Metadata = { title: 'Confirm payment' };

export default async function ReturnPage({searchParams}: {searchParams: Promise<{reference?: string | string[]}>}) {
  const { reference } = await searchParams;
  const valid = typeof reference === 'string' && /^tp[a-f0-9]{32}$/.test(reference);
  return <main id="content" className="wrap work-page rider-page">
    <Link className="back" href="/rider">Back to rider checkout</Link>
    <div className="work-grid">
      <div className="work-intro">
        <span className="tag">RIDER / 02</span>
        <h1>{valid ? 'Confirm payment.' : 'Payment return.'}</h1>
        <p>{valid ? 'Once Novac verifies your test payment, your boarding QR appears here.' : 'No matching payment reference was supplied.'}</p>
        <ol className="progress-list" aria-label="Rider steps">
          <li><b>01</b> Choose your ride</li><li aria-current="step"><b>02</b> Confirm payment</li><li><b>03</b> Show your QR</li>
        </ol>
      </div>
      <section className="panel work-panel" aria-labelledby="ticket-title">
        <span className="tag">NOVAC TEST MODE</span>
        <h2 id="ticket-title">Your boarding ticket</h2>
        {valid ? <VerificationPanel reference={reference} /> : <Link className="button primary" href="/rider">Go to rider checkout</Link>}
      </section>
    </div>
  </main>;
}
