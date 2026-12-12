'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

const rejected = {
  used: ['Already used', 'This pass has already been redeemed.'],
  expired: ['Ticket expired', 'Ask the rider for a current ticket.'],
  invalid: ['Ticket not found', 'Check the boarding code or scan the rider’s QR again.'],
} as const;

const fullId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const codeText = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');

type Notice = { heading: string; detail?: string; tone: 'waiting' | 'accepted' | 'rejected'; nextScan?: boolean };

export function Scanner() {
  const [key, setKey] = useState('');
  const [canMaskText, setCanMaskText] = useState<boolean | null>(null);
  const [ticket, setTicket] = useState('');
  const [useFullId, setUseFullId] = useState(false);
  const [cursorSlot, setCursorSlot] = useState(0);
  const [camera, setCamera] = useState<'off' | 'starting' | 'on'>('off');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>();
  const manualInput = useRef<HTMLInputElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const frame = useRef(0);
  const generation = useRef(0);
  const submitting = useRef(false);
  const keyValid = /^[a-f0-9]{64}$/.test(key);
  const manualReady = useFullId ? fullId.test(ticket.trim()) : ticket.length === 6;

  const releaseCamera = useCallback(() => {
    generation.current++;
    cancelAnimationFrame(frame.current);
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  useEffect(() => {
    setCanMaskText(window.CSS?.supports('-webkit-text-security', 'disc') ?? false);
  }, []);

  useEffect(() => {
    const stopWhenHidden = () => {
      if (document.hidden) { releaseCamera(); setCamera('off'); }
    };
    document.addEventListener('visibilitychange', stopWhenHidden);
    return () => { document.removeEventListener('visibilitychange', stopWhenHidden); releaseCamera(); };
  }, [releaseCamera]);

  useEffect(() => {
    if (notice && notice.tone !== 'waiting') resultHeading.current?.focus();
  }, [notice]);

  async function redeem(raw: string) {
    if (!keyValid || submitting.current) return;
    submitting.current = true;
    releaseCamera();
    setCamera('off');
    setBusy(true);
    setNotice({ tone: 'waiting', heading: 'Checking ticket…' });
    try {
      const response = await fetch('/api/driver/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({ ticketId: raw }),
      });
      const result = await response.json();
      if (response.ok && result.status === 'accepted') {
        setNotice({ tone: 'accepted', heading: 'Boarding accepted', detail: result.origin + ' → ' + result.destination, nextScan: true });
        setTicket('');
        setCursorSlot(0);
      } else if (result.status === 'throttled' || result.status === 'unavailable') {
        setNotice({ tone: 'rejected', heading: result.status === 'throttled' ? 'Too many incorrect codes' : 'Boarding codes are unavailable',
          detail: result.status === 'throttled' ? 'Wait a minute or scan the QR instead.' : 'Scan the QR or enter the full ticket ID if shown.' });
      } else {
        const status: unknown = result.status;
        const outcome = status === 'used' || status === 'expired' || status === 'invalid' ? rejected[status] : undefined;
        setNotice({ tone: 'rejected', heading: outcome?.[0] ?? 'Could not check ticket',
          detail: outcome?.[1] ?? result.error ?? 'Try again in a moment.', nextScan: Boolean(outcome) });
      }
    } catch {
      setNotice({ tone: 'rejected', heading: 'Connection unavailable', detail: 'Could not reach Tally Pay. Check the connection and try again.' });
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function startCamera() {
    if (camera !== 'off' || !keyValid || submitting.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice({ tone: 'rejected', heading: 'Camera unavailable', detail: 'Enter the boarding code to check it manually.' });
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
          if (qr) { void redeem(qr.data.slice(0, 65)); return; }
        }
        frame.current = requestAnimationFrame(next);
      };
      frame.current = requestAnimationFrame(next);
    } catch {
      if (generation.current === run) {
        releaseCamera();
        setCamera('off');
        setNotice({ tone: 'rejected', heading: 'Camera unavailable', detail: 'Check camera permissions or enter the boarding code.' });
      }
    }
  }

  function switchEntry(enterFullId: boolean, value = '') {
    setUseFullId(enterFullId);
    setTicket(value);
    setCursorSlot(0);
    requestAnimationFrame(() => manualInput.current?.focus());
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (manualReady) void redeem(ticket);
  }

  return <>
    {/* The access key is a request token, not a password in the ticket form. */}
    <label className="driver-access-key">Driver access key
      <input type={canMaskText === false ? 'password' : 'text'} autoComplete="off"
        autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={64}
        value={key} disabled={canMaskText === null || busy || camera !== 'off'} onChange={event => setKey(event.target.value.trim())} />
    </label>
    <form className="driver-ticket-form" autoComplete="off" onSubmit={submit}>
      {useFullId ? <label>Full ticket ID
        <input ref={manualInput} value={ticket} onChange={event => setTicket(event.target.value)} disabled={busy}
          autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={64} />
      </label> : <label className="boarding-code-label">Boarding code
        <span className="boarding-code-entry">
          <input ref={manualInput} value={ticket} disabled={busy} aria-describedby="boarding-code-hint" dir="ltr"
            inputMode="text" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
            onChange={event => {
              const input = event.currentTarget;
              const value = codeText(input.value).slice(0, 6);
              const position = Math.min(codeText(input.value.slice(0, input.selectionStart ?? input.value.length)).length, value.length);
              setTicket(value);
              setCursorSlot(Math.min(position, 5));
              if (input.value !== value) {
                requestAnimationFrame(() => {
                  if (input === manualInput.current && input.value === value) input.setSelectionRange(position, position);
                });
              }
            }}
            onSelect={event => setCursorSlot(Math.min(event.currentTarget.selectionEnd ?? ticket.length, 5))}
            onPaste={event => {
              const clipboard = event.clipboardData.getData('text').trim();
              if (fullId.test(clipboard)) {
                event.preventDefault();
                switchEntry(true, clipboard);
              } else if (/^[A-Za-z0-9]{3}[- ]?[A-Za-z0-9]{3}$/.test(clipboard)) {
                event.preventDefault();
                setTicket(codeText(clipboard));
                setCursorSlot(5);
                const input = event.currentTarget;
                requestAnimationFrame(() => {
                  if (input === manualInput.current) input.setSelectionRange(6, 6);
                });
              }
            }} />
          <span className="boarding-code-slots" aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) =>
              <span className="boarding-code-slot" key={index} data-active={index === cursorSlot ? '' : undefined}>{ticket[index] ?? ''}</span>)}
          </span>
        </span>
      </label>}
      {!useFullId && <p className="boarding-code-hint" id="boarding-code-hint">Type or paste the 6 characters below the QR.</p>}
      <button className="scan-entry-switch" type="button" disabled={busy} onClick={() => switchEntry(!useFullId)}>
        {useFullId ? 'Use boarding code instead' : 'Use full ticket ID instead'}
      </button>
      <div className="scan-actions">
        <button className="button neutral" disabled={!keyValid || !manualReady || busy} type="submit">Redeem ticket</button>
        {camera !== 'off'
          ? <button className="button neutral" type="button" onClick={() => { releaseCamera(); setCamera('off'); }}>Stop camera</button>
          : !notice?.nextScan && <button className="button primary" type="button" disabled={!keyValid || busy} onClick={startCamera}>Scan QR</button>}
      </div>
    </form>
    <video ref={video} playsInline muted hidden={camera !== 'on'} className="scan-video" aria-label="Scanner camera preview" />
    {camera === 'starting' && <p role="status">Waiting for camera permission…</p>}
    <div role="status" aria-atomic="true">
      {notice && <div className={'scan-result scan-result-' + notice.tone}>
        <h3 ref={resultHeading} tabIndex={-1}>{notice.heading}</h3>
        {notice.detail && <p>{notice.detail}</p>}
      </div>}
    </div>
    {notice?.nextScan && <button className="button primary wide scan-next" type="button" disabled={!keyValid || busy}
      onClick={() => { setTicket(''); setCursorSlot(0); void startCamera(); }}>Scan next ticket</button>}
  </>;
}
