import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { FieldDefinition } from '../types/schema';
import { shared } from '../utils/singleton';

/**
 * Render mode.
 *
 * The builder used to carry its own copies of the renderer — a static preview
 * switch on the canvas and a second, independent renderer in the preview panel.
 * Instead of forking, the one renderer takes a mode plus a decorator slot, so
 * design-time chrome wraps the *real* components rather than replacing them.
 *
 * - `runtime` — a live form; the default.
 * - `design`  — the builder canvas. Components render for real but are made
 *               inert via CSS so clicks reach the selection chrome.
 * - `preview` — an interactive preview inside the builder.
 */
export type RenderMode = 'runtime' | 'design' | 'preview';

export interface DecorateFieldArgs {
  /** The field being rendered */
  field: FieldDefinition;
  /** Index path from the schema root, e.g. `[2, 0]`. Enables nested edits. */
  path: number[];
  /** The rendered component, children included */
  rendered: ReactNode;
  /** Whether this field accepts child fields */
  isContainer: boolean;
}

export interface RenderModeContextValue {
  mode: RenderMode;
  /**
   * Wraps each rendered field. The builder supplies selection borders, drag
   * handles and drop zones here.
   */
  decorateField?: (args: DecorateFieldArgs) => ReactNode;
  /**
   * Sanitizer for field types that render raw HTML. When absent, those
   * components render escaped text instead — secure by default.
   */
  sanitize?: (html: string) => string;
}

const defaultValue: RenderModeContextValue = { mode: 'runtime' };

export const RenderModeContext = shared('context:render-mode', () =>
  createContext<RenderModeContextValue>(defaultValue)
);

export function useRenderMode(): RenderModeContextValue {
  return useContext(RenderModeContext);
}

/** True when rendering inside the builder canvas. */
export function useIsDesignMode(): boolean {
  return useContext(RenderModeContext).mode === 'design';
}

/**
 * Sanitizer from context, or `undefined` when none is configured.
 * Callers must fall back to escaping rather than injecting raw HTML.
 */
export function useSanitizer(): ((html: string) => string) | undefined {
  return useContext(RenderModeContext).sanitize;
}

export interface RenderModeProviderProps extends RenderModeContextValue {
  children?: ReactNode;
}

/**
 * Provide a render mode to the subtree.
 *
 * `sanitize` is inherited from an enclosing provider when not given. The
 * builder nests a design-mode provider inside the form's own provider, and the
 * inner one used to replace the whole value — silently dropping the sanitizer,
 * so HTML fields fell back to escaped text on the canvas even when the host
 * had configured one.
 */
export function RenderModeProvider({
  children,
  mode,
  decorateField,
  sanitize,
}: RenderModeProviderProps) {
  const parent = useContext(RenderModeContext);
  const inherited = sanitize ?? parent.sanitize;
  const value = useMemo(
    () => ({ mode, decorateField, sanitize: inherited }),
    [mode, decorateField, inherited]
  );
  return <RenderModeContext.Provider value={value}>{children}</RenderModeContext.Provider>;
}
