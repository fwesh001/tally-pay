'use client';

import { useEffect, useRef } from 'react';

const road = 'M24 28 C24 64 10 68 10 108 S38 146 38 185 S16 231 16 263 S24 288 24 332';

export function LandingRoute() {
  const path = useRef<SVGPathElement>(null);
  const trace = useRef<SVGPathElement>(null);
  const bus = useRef<SVGGElement>(null);

  useEffect(() => {
    const route = path.current, trail = trace.current, shuttle = bus.current;
    if (!route || !trail || !shuttle) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const length = route.getTotalLength();
    let frame: number | null = null;

    function paint() {
      frame = null;
      const page = document.scrollingElement;
      const maxScroll = page ? page.scrollHeight - page.clientHeight : 0;
      const progress = preference.matches || !page || maxScroll <= 0
        ? 0 : Math.max(0, Math.min(1, page.scrollTop / maxScroll));
      const point = route!.getPointAtLength(length * progress);
      trail!.setAttribute('stroke-dashoffset', String(1 - progress));
      shuttle!.setAttribute('transform', `translate(${point.x} ${point.y})`);
    }

    function requestPaint() {
      if (!preference.matches && frame === null) frame = window.requestAnimationFrame(paint);
    }

    const resize = new ResizeObserver(requestPaint);
    resize.observe(document.body);
    window.addEventListener('scroll', requestPaint, { passive: true });
    window.addEventListener('resize', requestPaint);
    preference.addEventListener('change', reset);
    function reset() {
      if (frame !== null) window.cancelAnimationFrame(frame);
      paint();
    }
    reset();

    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      resize.disconnect();
      preference.removeEventListener('change', reset);
      window.removeEventListener('resize', requestPaint);
      window.removeEventListener('scroll', requestPaint);
    };
  }, []);

  return <svg className="landing-route" viewBox="-5 0 58 360" fill="none" aria-hidden="true" focusable="false">
    <path ref={path} className="route-bed" d={road} />
    <path className="route-marks" d={road} />
    <path ref={trace} className="route-trace" d={road} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1} />
    <circle className="route-stop" cx="24" cy="28" r="5" />
    <circle className="route-stop" cx="24" cy="332" r="5" />
    <g ref={bus} className="route-shuttle" transform="translate(24 28)">
      <rect x="-13" y="-15" width="26" height="30" rx="7" />
      <path d="M-8 -6H8M-8 3H8M-7 9h2m10 0h2" />
      <path d="M-8 14v3m16-3v3" />
    </g>
  </svg>;
}
