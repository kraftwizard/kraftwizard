/**
 * The address the host gives a webhook trigger, read-only and
 * copyable, in place of its path. Loaded only when the host passes
 * `webhookUrl`, so other editors never download it.
 */
import { useBuilder } from '../context';

export function HookUrl({ id, url }: { id: string; url: string }) {
  const { t, actions } = useBuilder();
  const copy = () => {
    try {
      void navigator.clipboard?.writeText(url).catch(() => undefined);
    } catch {
      // Copying is a convenience; the address is on screen either way.
    }
    actions.toast(t('insp.copied', { id: url }, 'Copied {id}'));
  };
  return (
    <div className="kwwb-hookurl">
      <label htmlFor={id}>{t('wh.url')}</label>
      <div className="kwwb-connf-row">
        <input id={id} className="kwf-input" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="kw-btn kw-btn-sm" onClick={copy}>
          {t('wh.copy')}
        </button>
      </div>
    </div>
  );
}
