import type { Metadata } from 'next';
import { VerificationPanel } from './verification-panel';

export const metadata: Metadata = { title: 'Payment and ticket' };

export default async function ReturnPage({searchParams}: {searchParams: Promise<{reference?: string | string[]}>}) {
  const { reference } = await searchParams;
  const valid = typeof reference === 'string' && /^tp[a-f0-9]{32}$/.test(reference);
  return <VerificationPanel reference={valid ? reference : undefined} />;
}
