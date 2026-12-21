/** The frame every ops screen sits in: the scoped root, theme, strings and the licence watermark. */
import { useMemo, type ReactNode } from 'react';
import { dirOf, translateWith, type Locale, type Messages, type Translate } from '../i18n/translate';
import { LicenseWatermark, useLicense } from '../license';
import { opsMessages } from './ops.messages';

/** Props every ops screen takes. */
export interface OpsProps {
  /** Commercial licence key (Workflow or Suite); without one the screen shows an evaluation badge off localhost. */
  licenseKey?: string;
  locale?: Locale;
  /** Strings to override, or a whole language pack from `@kraftwizard/workflow-builder/locales/<code>`. */
  messages?: Messages;
  /** Text direction. Defaults to right to left for Arabic and Hebrew, left to right otherwise. */
  dir?: 'ltr' | 'rtl';
  theme?: 'inherit' | 'light' | 'dark';
  className?: string;
}

export function useT(p: OpsProps): Translate {
  return useMemo(() => translateWith(opsMessages, p.locale ?? 'en', p.messages), [p.locale, p.messages]);
}

export function OpsShell({ p, t, label, children }: { p: OpsProps; t: Translate; label: string; children: ReactNode }) {
  const license = useLicense(p.licenseKey);
  return (
    <section className={`kw-root kwops${p.className ? ` ${p.className}` : ''}`} dir={p.dir ?? dirOf(t.locale)} lang={t.locale} data-kw-theme={p.theme && p.theme !== 'inherit' ? p.theme : undefined} aria-label={label}>
      {children}
      <LicenseWatermark status={license} label={t('shared.unlicensed')} />
    </section>
  );
}

/** Saves text as a file in the browser. */
export function download(name: string, type: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
