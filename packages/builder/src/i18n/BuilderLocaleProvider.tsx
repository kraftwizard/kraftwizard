import type { ReactNode } from 'react';
import { I18nProvider, useTranslate, type Messages } from './index';

export interface BuilderLocaleProviderProps {
  /** The designer's language, as on `<FormBuilder locale>`. English by default. */
  locale?: string;
  /** The designer's strings over the shipped ones, as on `<FormBuilder messages>`. */
  messages?: Messages;
  children?: ReactNode;
}

/**
 * The designer's language for panels laid out by hand — `<Palette>`,
 * `<Canvas>`, `<PropertiesPanel>` and the rest inside a
 * `<BuilderStoreProvider>`. `<FormBuilder>` sets its own from its props.
 * Set `dir` on your layout too for a right-to-left language.
 */
export function BuilderLocaleProvider({ locale, messages, children }: BuilderLocaleProviderProps) {
  return <I18nProvider value={useTranslate(locale, messages)}>{children}</I18nProvider>;
}
