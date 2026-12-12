import Link from 'next/link';
import { CheckoutForm } from './checkout-form';
export default function Home() {
  return <main>
    <small>BUILDERS JAM • NOVAC TEST MODE</small>
    <h1>Tally Pay</h1>
    <p>Choose a demo shuttle and test checkout. The route and fare are illustrative; no real fare is charged.</p>
    <CheckoutForm />
    <p><Link href="/driver">Driver scanner</Link></p>
  </main>;
}
