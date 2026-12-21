import { lazy, Suspense, type ComponentType } from 'react';

/**
 * A panel whose code loads the first time it is shown, as a chunk of its
 * own, with nothing in its place meanwhile: what most sessions never open
 * stays out of what every page that embeds the designer downloads.
 */
export function lazyPanel<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  const Lazy = lazy(() => load().then((component) => ({ default: component }))) as unknown as ComponentType<P>;
  return function LazyPanel(props: P) {
    return (
      <Suspense fallback={null}>
        <Lazy {...props} />
      </Suspense>
    );
  };
}
