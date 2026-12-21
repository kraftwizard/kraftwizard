import { act } from 'react';
import { waitFor } from '@testing-library/react';

/** Lets a panel or dialog the editor loads lazily (src/builder/lazy.tsx) arrive before the test looks for it. */
export async function loaded(): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  await waitFor(() => {
    if (document.querySelector('.kwwb-loading')) throw new Error('still loading');
  });
}
