'use client';

import dynamic from 'next/dynamic';
import { Icon } from '@kraftwizard/site-kit';

function Loading({ text }: { text: string }) {
  return (
    <div className="site-placeholder" role="status">
      <div>
        <Icon name="workflow" />
        <b>{text}</b>
      </div>
    </div>
  );
}

// Loaded in the browser only, on the pages that show them, so the others
// don't carry the editor; its test runs load the runtime on the first run.
export const Editor = dynamic(() => import('./Editor').then((m) => ({ default: m.Editor })), {
  ssr: false,
  loading: () => <Loading text="Loading the editor…" />,
});

export const Runs = dynamic(() => import('./Editor').then((m) => ({ default: m.Runs })), {
  ssr: false,
  loading: () => <Loading text="Loading the run list…" />,
});

export const Inspector = dynamic(() => import('./Editor').then((m) => ({ default: m.Inspector })), {
  ssr: false,
  loading: () => <Loading text="Loading the run inspector…" />,
});
