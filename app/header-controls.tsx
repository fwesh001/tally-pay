'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { THEME_KEY } from '../lib/theme';

type Preference = 'system' | 'light' | 'dark';
const darkQuery = '(prefers-color-scheme: dark)';

function savedPreference(): Preference {
  const setting = document.documentElement.dataset.theme;
  return setting === 'dark' || setting === 'light' ? setting : 'system';
}

function ThemeControls({ dark, automatic, toggle, reset }: {
  dark: boolean; automatic: boolean; toggle: () => void; reset: () => void;
}) {
  return <div className="theme-controls" role="group" aria-label="Appearance">
    <button className="theme-switch" type="button" role="switch" aria-checked={dark} aria-label="Dark mode" onClick={toggle}>
      <span className="theme-knob" aria-hidden="true" />
      <svg className="theme-light-icon" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
      </svg>
      <svg className="theme-dark-icon" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.6 15a8.6 8.6 0 0 1-11.6-11.6A8.7 8.7 0 1 0 20.6 15Z" />
      </svg>
    </button>
    <button className="theme-auto" type="button" aria-label="Use system theme" aria-pressed={automatic} onClick={reset}>Auto</button>
  </div>;
}

export function HeaderControls() {
  const [preference, setPreference] = useState<Preference>('system');
  const [systemDark, setSystemDark] = useState(false);
  const [open, setOpen] = useState(false);
  const mobile = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const media = window.matchMedia(darkQuery);
    const sync = () => setSystemDark(media.matches);
    const storage = (event: StorageEvent) => {
      if (event.key !== THEME_KEY && event.key !== null) return;
      const value = event.newValue;
      const next = value === 'light' || value === 'dark' ? value : 'system';
      if (next === 'system') delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = next;
      setPreference(next);
    };
    setPreference(savedPreference());
    sync();
    media.addEventListener('change', sync);
    window.addEventListener('storage', storage);
    return () => { media.removeEventListener('change', sync); window.removeEventListener('storage', storage); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !mobile.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); }
    };
    const desktop = window.matchMedia('(min-width: 641px)');
    const closeOnResize = () => { if (desktop.matches) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    desktop.addEventListener('change', closeOnResize);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      desktop.removeEventListener('change', closeOnResize);
    };
  }, [open]);

  const dark = preference === 'dark' || (preference === 'system' && systemDark);
  function choose(next: Preference) {
    if (next === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = next;
    setPreference(next);
    try {
      if (next === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next);
    } catch { /* switching still works for the current page */ }
  }
  const theme = { dark, automatic: preference === 'system', toggle: () => choose(dark ? 'light' : 'dark'), reset: () => choose('system') };
  const rider = pathname === '/rider' || pathname.startsWith('/payment/');
  const driver = pathname === '/driver';
  return <>
    <div className="desktop-controls">
      <nav aria-label="Main navigation">
        <Link href="/rider" aria-current={rider ? 'page' : undefined}>Rider</Link>
        <Link href="/driver" aria-current={driver ? 'page' : undefined}>Driver</Link>
      </nav>
      <ThemeControls {...theme} />
    </div>
    <div className="mobile-controls" ref={mobile}>
      <button ref={trigger} className="button neutral menu-trigger" type="button" aria-expanded={open}
        aria-controls="mobile-navigation" onClick={() => setOpen(value => !value)}>
        Menu <svg width="19" height="19" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d={open ? 'M5 5l10 10M15 5 5 15' : 'M3 6h14M3 10h14M3 14h14'} />
        </svg>
      </button>
      <div className="mobile-drop" id="mobile-navigation" hidden={!open}>
        <div className="mobile-drop-banner"><span>ON THE MOVE</span><span aria-hidden="true">01 / TP</span></div>
        <nav aria-label="Mobile navigation">
          <Link className="drop-link" href="/" aria-current={pathname === '/' ? 'page' : undefined} onClick={() => setOpen(false)}><span className="drop-index" aria-hidden="true">00</span>Home</Link>
          <Link className="drop-link" href="/rider" aria-current={rider ? 'page' : undefined} onClick={() => setOpen(false)}><span className="drop-index" aria-hidden="true">01</span>Rider</Link>
          <Link className="drop-link" href="/driver" aria-current={driver ? 'page' : undefined} onClick={() => setOpen(false)}><span className="drop-index" aria-hidden="true">02</span>Driver</Link>
        </nav>
        <div className="drop-footer"><span>Appearance</span><ThemeControls {...theme} /></div>
      </div>
    </div>
  </>;
}
