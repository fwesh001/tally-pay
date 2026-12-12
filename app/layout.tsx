import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import logo from './icon.png';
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
      <Link className="brand" href="/"><Image className="brand-mark" src={logo} width={34} height={34} alt="" unoptimized />Tally Pay</Link>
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
