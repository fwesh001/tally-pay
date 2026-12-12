import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Tally Pay | Campus shuttle tickets', template: '%s | Tally Pay' },
  description: 'Get a campus shuttle ticket or scan one at boarding. An OAU Builders Jam prototype.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>
    <a className="skip" href="#content">Skip to content</a>
    <header className="site-header"><div className="wrap header-inner">
      <Link className="brand" href="/"><span className="brand-mark" aria-hidden="true">T</span>Tally Pay</Link>
      <nav aria-label="Main navigation">
        <Link href="/rider">Rider</Link><Link href="/driver">Driver</Link>
      </nav>
    </div></header>
    {children}
    <footer className="site-footer"><div className="wrap footer-inner">
      <Link className="brand" href="/">Tally Pay</Link>
      <span>OAU Builders Jam prototype · Novac test mode</span>
    </div></footer>
  </body></html>;
}
