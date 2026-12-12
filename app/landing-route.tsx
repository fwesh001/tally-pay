'use client';

import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';

const road = 'M24 28 C24 64 12 68 12 108 S36 146 36 185 S16 231 16 263 S24 288 24 332';
const start = 28 / 360;
const end = 332 / 360;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const scrollRange = (page: Element) => Math.max(0, page.scrollHeight - page.clientHeight);

export function LandingRoute() {
  const rail = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const trace = useRef<SVGPathElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; offset: number } | null>(null);

  useEffect(() => {
    const box = rail.current, route = path.current, trail = trace.current, shuttle = thumb.current;
    if (!box || !route || !trail || !shuttle) return;
    const length = route.getTotalLength();
    const root = document.documentElement;
    let frame: number | null = null;

    const paint = () => {
      frame = null;
      const page = document.scrollingElement;
      const range = page ? scrollRange(page) : 0;
      box.toggleAttribute('data-ready', range > 0);
      root.classList.toggle('landing-scroll-ready', range > 0);
      box.tabIndex = range > 0 ? 0 : -1;
      const progress = page && range ? clamp(page.scrollTop / range) : 0;
      const y = (start + (end - start) * progress) * 360;

      // Find the position along the road at this vertical coordinate.
      // The road is monotonic in y, so the thumb tracks the pointer even on curves.
      let low = 0, high = length;
      for (let i = 0; i < 12; i++) {
        const middle = (low + high) / 2;
        if (route.getPointAtLength(middle).y < y) low = middle;
        else high = middle;
      }
      const distance = progress === 0 ? 0 : progress === 1 ? length : (low + high) / 2;
      const point = route.getPointAtLength(distance);
      trail.setAttribute('stroke-dashoffset', String(1 - distance / length));
      shuttle.style.left = (point.x + 5) / 58 * 100 + '%';
      shuttle.style.top = y / 360 * 100 + '%';
      box.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
    };

    const requestPaint = () => {
      if (frame === null) frame = requestAnimationFrame(paint);
    };
    const resize = new ResizeObserver(requestPaint);
    resize.observe(document.body);
    window.addEventListener('scroll', requestPaint, { passive: true });
    window.addEventListener('resize', requestPaint);
    paint();

    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener('resize', requestPaint);
      window.removeEventListener('scroll', requestPaint);
      root.classList.remove('landing-scroll-ready');
    };
  }, []);

  function seek(clientY: number, box: HTMLDivElement) {
    const page = document.scrollingElement;
    if (!page) return;
    const bounds = box.getBoundingClientRect();
    const progress = clamp(((clientY - bounds.top) / bounds.height - start) / (end - start));
    window.scrollTo({ top: progress * scrollRange(page), behavior: 'instant' });
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    const box = event.currentTarget;
    const target = thumb.current;
    if (!target) return;
    const onThumb = target.contains(event.target as Node);
    const marker = target.getBoundingClientRect();
    if (document.activeElement === box) box.blur();
    drag.current = { id: event.pointerId, offset: onThumb ? event.clientY - marker.top - marker.height / 2 : 0 };
    box.setPointerCapture(event.pointerId);
    box.toggleAttribute('data-dragging', true);
    if (!onThumb) seek(event.clientY, box);
    event.preventDefault();
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) seek(event.clientY - drag.current.offset, event.currentTarget);
  }

  function stopDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    event.currentTarget.removeAttribute('data-dragging');
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const page = document.scrollingElement;
    if (!page || event.ctrlKey || event.metaKey || event.altKey) return;
    let top: number;
    switch (event.key) {
      case 'ArrowUp': top = page.scrollTop - 40; break;
      case 'ArrowDown': top = page.scrollTop + 40; break;
      case 'PageUp': top = page.scrollTop - page.clientHeight * .9; break;
      case 'PageDown': top = page.scrollTop + page.clientHeight * .9; break;
      case 'Home': top = 0; break;
      case 'End': top = scrollRange(page); break;
      default: return;
    }
    event.preventDefault();
    window.scrollTo({ top, behavior: 'instant' });
  }

  return <div className="landing-scrollbar" ref={rail} role="scrollbar" aria-label="Page scroll"
    aria-controls="page-body" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} tabIndex={-1}
    onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={stopDrag}
    onPointerCancel={stopDrag} onLostPointerCapture={stopDrag} onKeyDown={onKeyDown}>
    <svg className="landing-route" viewBox="-5 0 58 360" preserveAspectRatio="none" fill="none" aria-hidden="true" focusable="false">
      <path ref={path} className="route-bed" d={road} vectorEffect="non-scaling-stroke" />
      <path className="route-marks" d={road} vectorEffect="non-scaling-stroke" />
      <path ref={trace} className="route-trace" d={road} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1} />
    </svg>
    <span ref={thumb} className="route-shuttle" aria-hidden="true">
      <svg viewBox="0 0 34 38" fill="none" focusable="false" data-shuttle-art="campus-bus">
        <path d="M7 28h5v7H7zM22 28h5v7h-5z" fill="#15251d" strokeLinejoin="round" />
        <rect x="3" y="3" width="28" height="29" rx="7" fill="#cdf575" />
        <path d="M11 7h12" strokeWidth="2.4" />
        <rect x="7" y="11" width="20" height="10" rx="2" fill="#b6deff" />
        <path d="M17 12v8m-3 7h6" strokeWidth="1.8" />
        <path d="M8 15l4-3m9 8 4-3" stroke="#fffdf5" strokeWidth="1.4" />
        <circle cx="9.5" cy="26" r="2.3" fill="#fffdf5" strokeWidth="1.3" />
        <circle cx="24.5" cy="26" r="2.3" fill="#fffdf5" strokeWidth="1.3" />
      </svg>
    </span>
  </div>;
}
