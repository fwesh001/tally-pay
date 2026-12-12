import { VerificationPanel } from './verification-panel';

export default async function ReturnPage({searchParams}: {searchParams: Promise<{reference?: string | string[]}>}) {
  const { reference } = await searchParams;
  if (typeof reference !== 'string' || !/^tp[a-f0-9]{32}$/.test(reference)) {
    return <main><h1>Payment return</h1><p>No matching payment reference was supplied.</p><a href="/">Back to Tally Pay</a></main>;
  }
  return <main><small>NOVAC TEST MODE</small><h1>Confirm payment</h1>
    <p>Only a verified payment can issue a ticket.</p>
    <VerificationPanel reference={reference} />
    <p><a href="/">Back to Tally Pay</a></p>
  </main>;
}
