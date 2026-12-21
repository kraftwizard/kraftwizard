'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * A box that scrolls sideways when what it holds is wider than it is: a table
 * or the install line, on a phone. While it scrolls, the keyboard can reach
 * it. It takes focus, so the arrow keys scroll it, it shows a focus ring
 * (`.kw-scroll-area`, site.css), and it is a region named `label`, which is
 * what a screen reader announces on focus. While everything fits it is a
 * plain box, so a desktop gets no extra tab stops.
 */
export function ScrollArea({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    // A pixel of rounding is not a scroll.
    const measure = () => setScrolls(box.scrollWidth > box.clientWidth + 1);
    measure();
    // The box changes with the window, and what it holds changes with it and
    // when the web fonts arrive.
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    for (const child of Array.from(box.children)) observer.observe(child);
    let live = true;
    void document.fonts?.ready.then(() => live && measure());
    return () => {
      live = false;
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={ref} className={`kw-scroll-area ${className}`} {...(scrolls ? { tabIndex: 0, role: 'region', 'aria-label': label } : {})}>
      {children}
    </div>
  );
}
