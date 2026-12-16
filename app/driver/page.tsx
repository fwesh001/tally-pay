import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { DEMO_DRIVER_COOKIE, DEMO_DRIVER_ID, DEMO_DRIVER_NAME, validDemoSession } from '@/lib/demo-driver';
import { DemoSignIn } from './demo-sign-in';
import Link from 'next/link';
import { Scanner } from './scanner';

export const metadata: Metadata = { title: 'Driver scanner' };

export default async function DriverPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const { mode } = await searchParams;
  const accountMode = mode === 'account';
  const keyMode = mode === 'key';
  const signedIn = accountMode && validDemoSession((await cookies()).get(DEMO_DRIVER_COOKIE)?.value, process.env.TALLY_DRIVER_KEY);
  return <main id="content" className="wrap work-page driver-page">
    <Link className="back" href="/">Back to home</Link>
    <div className="work-grid">
      <div className="work-intro">
        <span className="tag">DRIVER / SANDBOX</span>
        <h1>Boarding scanner.</h1>
        <p>Check a passenger’s QR before they board. Only admit them when the screen says <strong>Boarding accepted</strong>.</p>
        <div className="driver-tip"><strong>Camera not available?</strong><p>Ask the passenger for the six-character boarding code under their QR.</p></div>
      </div>
      <section className="panel work-panel" aria-labelledby="scan-title">
        <span className="tag">TEST TICKETS</span>
        <h2 id="scan-title">Validate a ticket</h2>
        {accountMode ? <>
          <h3>{signedIn ? `Signed in as ${DEMO_DRIVER_NAME}` : DEMO_DRIVER_NAME}</h3>
          <p><strong>Approved by the Tally Pay team for test tickets only.</strong> This is a demo account, not OAU driver approval.</p>
          <DemoSignIn key={String(signedIn)} signedIn={signedIn} account={DEMO_DRIVER_ID} />
          {signedIn && <Scanner accountSession />}
          <p><Link className="back" href="/driver">Back to the sandbox scanner</Link></p>
        </> : <>
          <p>{keyMode
            ? 'Enter your driver access key first, then scan the QR or enter the boarding code.'
            : 'No login needed for Novac sandbox tickets. Scan the ticket QR, or enter the boarding code in the same browser you used to pay.'}</p>
          <Scanner sandbox={!keyMode} />
          <p><Link className="back" href={keyMode ? '/driver' : '/driver?mode=key'}>{keyMode ? 'Back to the sandbox scanner' : 'Use an operator key'}</Link></p>
          <p><Link className="back" href="/driver?mode=account">Try demo driver sign-in</Link></p>
        </>}
      </section>
    </div>
  </main>;
}
