import Link from 'next/link';
import { Scanner } from './scanner';

export default function DriverPage() {
  return <main>
    <small>BUILDERS JAM • NOVAC TEST MODE</small>
    <h1>Boarding scanner</h1>
    <p>Scan a rider’s QR code or paste their ticket ID. Only accept boarding when the screen says “Boarding accepted”.</p>
    <Scanner />
    <p><Link href="/">Back to rider checkout</Link></p>
  </main>;
}
