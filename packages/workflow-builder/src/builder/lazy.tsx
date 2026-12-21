/**
 * Panels and dialogs that aren't needed on first paint, loaded when first
 * opened. The build splits them into their own chunks (tsup.config.ts), so an
 * editor that only edits never downloads them.
 */
import { createElement, lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { ChunkError } from './Guard';

/**
 * `lazy`, but a chunk that fails to load (a network blip, a deploy that
 * removed it) is tried once more, then left to the nearest `Guard`, whose
 * Retry imports it again.
 */
export function later<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  const make = () =>
    lazy(() =>
      load()
        .catch(load)
        .then(
          (C) => ({ default: C }),
          (e) => {
            throw new ChunkError(e, () => (L = make()));
          }
        )
    );
  let L = make();
  return function Loaded(props: P) {
    return createElement(L as unknown as ComponentType<P>, props);
  };
}

export const Templates = later(() => import('./panels/Templates').then((m) => m.Templates));
export const Versions = later(() => import('./panels/Versions').then((m) => m.Versions));
export const SettingsPanel = later(() => import('./panels/Settings').then((m) => m.SettingsPanel));
export const HostOverlays = later(() => import('./overlays/HostOverlays').then((m) => m.HostOverlays));
export const TestCases = later(() => import('./panels/TestCases').then((m) => m.TestCases));
export const Comments = later(() => import('./panels/Comments').then((m) => m.Comments));
export const Copilot = later(() => import('./panels/Copilot').then((m) => m.Copilot));
export const Shortcuts = later(() => import('./overlays/Shortcuts').then((m) => m.Shortcuts));
export const SaveError = later(() => import('./SaveError').then((m) => m.SaveError));
export const Outline = later(() => import('./panels/Outline').then((m) => m.Outline));
// Opened from a key, a button or the toolbar, never on first paint. Pop focuses into them once they arrive.
export const QuickAdd = later(() => import('./overlays/QuickAdd').then((m) => m.QuickAdd));
export const ConnectTo = later(() => import('./overlays/QuickAdd').then((m) => m.ConnectTo));
export const Problems = later(() => import('./overlays/Problems').then((m) => m.Problems));
export const Palette = later(() => import('./overlays/Palette').then((m) => m.Palette));
export const SaveSnippet = later(() => import('./overlays/Palette').then((m) => m.SaveSnippet));
// Opened from Insert variable in the inspector (MAP-05).
export const VariablePicker = later(() => import('./inspector/VariablePicker').then((m) => m.VariablePicker));

/** Shows nothing while a lazy part loads: it is a click away and loads in a moment. */
export const Later = ({ children }: { children: ReactNode }) => <Suspense fallback={<div className="kwwb-loading" aria-busy="true" />}>{children}</Suspense>;
