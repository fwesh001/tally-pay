'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

export function Scanner() {
  const [key, setKey] = useState('');
  const [ticket, setTicket] = useState('');
  const [camera, setCamera] = useState<'off' | 'starting' | 'on'>('off');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; ok?: boolean }>();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const frame = useRef(0);
  const generation = useRef(0);
  const submitting = useRef(false);
  const keyValid = /^[a-f0-9]{64}$/.test(key);

  const releaseCamera = useCallback(() => {
    generation.current++;
    cancelAnimationFrame(frame.current);
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  useEffect(() => {
    const stopWhenHidden = () => {
      if (document.hidden) { releaseCamera(); setCamera('off'); }
    };
    document.addEventListener('visibilitychange', stopWhenHidden);
    return () => { document.removeEventListener('visibilitychange', stopWhenHidden); releaseCamera(); };
  }, [releaseCamera]);

  async function redeem(raw: string) {
    if (!keyValid || submitting.current) return;
    submitting.current = true;
    releaseCamera();
    setCamera('off');
    setBusy(true);
    setNotice({ message: 'Checking ticket…' });
    try {
      const response = await fetch('/api/driver/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({ ticketId: raw }),
      });
      const result = await response.json();
      if (response.ok && result.status === 'accepted') {
        setNotice({ ok: true, message: 'Boarding accepted: ' + result.origin + ' → ' + result.destination });
        setTicket('');
      } else {
        const messages: Record<string, string> = { used: 'Already used.', expired: 'Ticket expired.', invalid: 'No verified ticket found.' };
        setNotice({ ok: false, message: messages[result.status] ?? result.error ?? 'Could not check the ticket.' });
      }
    } catch {
      setNotice({ ok: false, message: 'Could not reach Tally Pay. Check the connection and try again.' });
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function startCamera() {
    if (camera !== 'off' || !keyValid || submitting.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice({ ok: false, message: 'Camera requires HTTPS or localhost. Paste the ticket ID instead.' });
      return;
    }
    setNotice(undefined);
    setCamera('starting');
    const run = ++generation.current;
    try {
      const { default: decodeQr } = await import('jsqr');
      if (generation.current !== run) return;
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (generation.current !== run || !video.current) {
        media.getTracks().forEach(track => track.stop());
        return;
      }
      const feed = video.current;
      stream.current = media;
      feed.srcObject = media;
      await feed.play();
      if (generation.current !== run) return;
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Camera decoding unavailable');
      setCamera('on');
      let last = -Infinity;
      const next = (now: number) => {
        if (generation.current !== run) return;
        if (now - last >= 150 && feed.videoWidth && feed.readyState >= 2) {
          last = now;
          const scale = Math.min(1, 640 / Math.max(feed.videoWidth, feed.videoHeight));
          const width = Math.max(1, Math.round(feed.videoWidth * scale));
          const height = Math.max(1, Math.round(feed.videoHeight * scale));
          if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
          context.drawImage(feed, 0, 0, width, height);
          const qr = decodeQr(context.getImageData(0, 0, width, height).data, width, height, { inversionAttempts: 'dontInvert' });
          if (qr) { setTicket(qr.data.slice(0, 64)); void redeem(qr.data.slice(0, 65)); return; }
        }
        frame.current = requestAnimationFrame(next);
      };
      frame.current = requestAnimationFrame(next);
    } catch {
      if (generation.current === run) {
        releaseCamera();
        setCamera('off');
        setNotice({ ok: false, message: 'Camera unavailable. Check permission or paste the ticket ID.' });
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void redeem(ticket);
  }

  return <>
    <form onSubmit={submit}>
      <label>Driver access key
        <input type="password" autoComplete="off" spellCheck={false} maxLength={64}
          value={key} disabled={busy || camera !== 'off'} onChange={event => setKey(event.target.value.trim())} />
      </label>
      <label>Ticket ID
        <input value={ticket} onChange={event => setTicket(event.target.value)} disabled={busy}
          autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={64} />
      </label>
      <div className="scan-actions">
        <button className="button neutral" disabled={!keyValid || !ticket.trim() || busy} type="submit">Redeem ticket</button>
        {camera === 'off'
          ? <button className="button primary" type="button" disabled={!keyValid || busy} onClick={startCamera}>Scan QR</button>
          : <button className="button neutral" type="button" onClick={() => { releaseCamera(); setCamera('off'); }}>Stop camera</button>}
      </div>
    </form>
    <video ref={video} playsInline muted hidden={camera !== 'on'} className="scan-video" aria-label="Scanner camera preview" />
    {camera === 'starting' && <p role="status">Waiting for camera permission…</p>}
    <p role="status" className={notice?.ok ? 'scan-valid' : notice?.ok === false ? 'scan-invalid' : ''}>{notice?.message}</p>
  </>;
}
