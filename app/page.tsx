import Link from 'next/link';
import { LandingRoute } from './landing-route';

const steps = [
  ['01', 'Choose your ride', 'Pick a shuttle route and see the fare before you continue.'],
  ['02', 'Pay with Novac', 'Complete test checkout, then return to Tally Pay to confirm.'],
  ['03', 'Show your ticket', 'Your driver scans it at boarding. Each ticket works once.'],
];

const riderFaq = [
  ['How much is my ride?', 'You’ll see the fare after choosing a route, before you pay.'],
  ['My payment is pending. Should I pay again?', 'No. Tap “Check again” to check the same payment.'],
  ['What do I show the driver?', 'Show your QR ticket. If it won’t scan, read out your six-character boarding code.'],
  ['Can I use my ticket without internet?', 'You can open a downloaded ticket offline. The driver still needs internet to verify it.'],
  ['Can I use my ticket twice?', 'No. Each ticket is valid for one boarding and expires at the time shown on it.'],
  ['Who can verify my ticket?', 'An authorized driver using the Tally Pay scanner.'],
] as const;

function TicketArtwork() {
  return <div className="hero-art" aria-hidden="true">
    <svg viewBox="0 0 440 365" fill="none" focusable="false">
      <path d="M8 285C68 268 73 94 158 93C236 92 194 231 264 240C322 247 310 91 429 73" stroke="#15251d" strokeWidth="3" strokeDasharray="5 8"/>
      <circle cx="23" cy="277" r="12" fill="#fc845f" stroke="#15251d" strokeWidth="3"/>
      <circle cx="419" cy="74" r="15" fill="#cdf575" stroke="#15251d" strokeWidth="3"/>
      <path d="M404 276v44m-22-22h44" stroke="#15251d" strokeWidth="3"/>
      <path d="M52 41v29M38 55h29" stroke="#15251d" strokeWidth="3"/>
      <g transform="translate(54 67) rotate(-8 162 110)" stroke="#15251d" strokeWidth="3">
        <rect x="7" y="8" width="320" height="219" rx="16" fill="#15251d"/>
        <rect width="320" height="219" rx="16" fill="#fff9e9"/>
        <path d="M0 158h320" strokeDasharray="5 7"/>
        <circle cx="0" cy="158" r="10" fill="#b6deff"/>
        <circle cx="320" cy="158" r="10" fill="#b6deff"/>
        <path d="M32 119h252M100 86v15m122-15v15" strokeDasharray="4 6"/>
        <circle cx="75" cy="119" r="8" fill="#fc845f"/>
        <circle cx="251" cy="119" r="8" fill="#cdf575"/>
        <rect x="103" y="47" width="113" height="51" rx="12" fill="#cdf575"/>
        <path d="M111 63h97m-63 0v21m33-21v21m-67 0h97"/>
        <circle cx="126" cy="94" r="10" fill="#15251d"/>
        <circle cx="191" cy="94" r="10" fill="#15251d"/>
        <path d="M221 178v22m6-22v22m6-22v22m10-22v22m6-22v22m9-22v22m5-22v22m9-22v22m6-22v22m9-22v22"/>
        <text x="30" y="42" fill="#15251d" stroke="none" fontFamily="monospace" fontSize="13" fontWeight="bold" letterSpacing="2">TALLY PAY</text>
        <text x="30" y="198" fill="#15251d" stroke="none" fontFamily="monospace" fontSize="15" fontWeight="bold">BOARDING PASS</text>
      </g>
    </svg>
    <span className="art-label">01 / CAMPUS SHUTTLES</span>
  </div>;
}

export default function Home() {
  return <main id="content" className="wrap landing">
    <LandingRoute />
    <section className="hero" aria-labelledby="home-title">
      <div className="hero-copy">
        <h1 id="home-title">Your ride.<br /> <span>Your ticket.</span></h1>
        <p>Pay for a campus shuttle on your phone and show a QR ticket when you’re ready to board.</p>
        <div className="hero-actions">
          <Link className="button primary" href="/rider">Get a ticket <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M5 3h8v8" fill="none" stroke="currentColor" strokeWidth="1.8"/></svg></Link>
          <Link className="button neutral" href="/driver">Driver scanner</Link>
        </div>
        <p className="demo-note"><b>DEMO MODE</b> · Sample route and fare. No real charges.</p>
      </div>
      <TicketArtwork />
    </section>
    <section className="how" id="how" aria-labelledby="how-title">
      <span className="tag">THE RIDER FLOW</span>
      <h2 id="how-title">From stop to seat.</h2>
      <ol className="steps">{steps.map(([n, title, desc]) => <li className="panel" key={n}>
        <span className="step-num">{n}</span><h3>{title}</h3><p>{desc}</p>
      </li>)}</ol>
    </section>
    <section className="rider-faq" id="faq" tabIndex={-1} aria-labelledby="faq-title">
      <span className="tag">RIDER FAQ</span>
      <h2 id="faq-title">Before you board.</h2>
      <div className="faq-list">
        {riderFaq.map(([question, answer], index) =>
          <details className="faq-item panel" name="rider-faq" key={question} open={index === 0}>
            <summary>{question}<span className="faq-icon" aria-hidden="true" /></summary>
            <p>{answer}</p>
          </details>
        )}
      </div>
    </section>
    <section className="driver-callout panel">
      <div><span className="tag">FOR OPERATORS</span><h2>Driving the shuttle?</h2>
      <p>Open the scanner with your driver access key, then scan the rider’s QR or enter their boarding code.</p></div>
      <Link className="button neutral" href="/driver">Open driver scanner <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M5 3h8v8" fill="none" stroke="currentColor" strokeWidth="1.8"/></svg></Link>
    </section>
  </main>;
}
