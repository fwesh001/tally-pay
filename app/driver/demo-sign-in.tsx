'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

export function DemoSignIn({ signedIn, account }: { signedIn: boolean; account: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    try {
      const data = new FormData(form);
      const response = await fetch('/api/driver/demo-session', signedIn ? { method: 'DELETE' } : {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account, accessKey: String(data.get('accessKey') ?? '').trim() }),
      });
      if (!response.ok) {
        const result = await response.json();
        setError(result.error || 'Could not change driver sign-in.');
        return;
      }
      form.reset();
      router.refresh();
    } catch { setError('Could not reach Tally Pay. Try again.'); }
    finally { setBusy(false); }
  }
  return <form className="driver-ticket-form" onSubmit={submit}>
    {!signedIn && <label className="driver-access-key">Demo access key
      <input name="accessKey" type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} required maxLength={64} />
    </label>}
    <button className={'button ' + (signedIn ? 'neutral' : 'primary')} type="submit" disabled={busy}>
      {busy ? 'Please wait…' : signedIn ? 'Sign out' : 'Sign in as Demo Driver'}
    </button>
    {error && <p role="alert">{error}</p>}
  </form>;
}
