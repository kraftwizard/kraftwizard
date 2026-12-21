'use client';

import { usePathname } from 'next/navigation';
import { useReveal } from './useReveal';

/** Runs the scroll reveal for whichever page is showing. */
export function Reveal() {
  useReveal([usePathname()]);
  return null;
}
