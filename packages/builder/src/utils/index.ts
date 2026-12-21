import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Utility function for merging Tailwind CSS classes
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// PDF export is deliberately NOT re-exported here.
//
// This is the package's shared-utils barrel, imported by nearly every
// component, so a static re-export pulled jsPDF (~350 kB) into the builder's
// initial chunk for every consumer — including the ones who never export. It
// is reachable two ways instead: `@kraftwizard/forms-builder/pdf-export` for direct
// use, and a dynamic `import()` inside the toolbar's click handler.
