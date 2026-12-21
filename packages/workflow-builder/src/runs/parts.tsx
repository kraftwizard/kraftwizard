/** Small pieces both run components draw: a time with UTC on hover, a status badge, the no-access note, an error in the screen's language. */
import type { Translate } from '../i18n/translate';
import { errorText } from '../i18n/errorText';
import { Icon } from '../ui/Icon';
import { STATUS_BADGE, formatTime, relTime } from './format';

/** A time in the viewer's zone, UTC on hover; or relative, with the absolute time on hover. */
export function Time({ iso, t, rel = false, seconds }: { iso: string | undefined; t: Translate; rel?: boolean; seconds?: boolean }) {
  if (!iso) return <span>—</span>;
  const { local, utc } = formatTime(iso, t, { seconds: rel ? false : seconds });
  return (
    <time dateTime={iso} title={rel ? `${local} · ${utc}` : utc}>
      {rel ? relTime(iso, t) : local}
    </time>
  );
}

const FALLBACK: Record<string, string> = { queued: 'Queued' };

export function StatusBadge({ status, t }: { status: string; t: Translate }) {
  const cls = STATUS_BADGE[status] ?? '';
  return <span className={`kw-badge kw-dot${cls ? ` ${cls}` : ''}`}>{t(`st.${status}`, null, FALLBACK[status] ?? status)}</span>;
}

/** What a run screen shows instead of runs when the host's permissions don't allow seeing them. */
export function NoAccess({ t, className }: { t: Translate; className: string }) {
  return (
    <div className={className} role="status">
      <Icon name="lock" className="kw-i-sm" />
      {t('ins.noAccess', null, 'You don’t have access to runs.')}
    </div>
  );
}

/**
 * A run or step error in the screen's language, by its code, with
 * the message as written on hover; `details` adds it as a line of its own
 * when it says more than the translation.
 */
export function ErrorText({ t, error, details }: { t: Translate; error: { code?: string; message?: string } | null | undefined; details?: boolean }) {
  const { text, detail } = errorText(t, error);
  return (
    <span className="kwwb-errtext" title={error?.message && error.message !== text ? error.message : undefined}>
      {text}
      {details && detail ? <small className="kwwb-errtext-detail">{detail}</small> : null}
    </span>
  );
}

