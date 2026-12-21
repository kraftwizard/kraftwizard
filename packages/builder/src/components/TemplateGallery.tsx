import { useEffect, useId, useRef, useState, type JSX } from 'react';
import { useBuilderState } from '../store';
import { templates, type FormTemplate, type HostTemplate, type TemplatesSource } from '../templates';
import { cn } from '../utils';
import { ConfirmDialog } from './Dialog';
import { useT, type MessageKey } from '../i18n';

/**
 * Starter templates.
 *
 * This panel is what the "Forms" tab used to be: a nav item that fell through
 * to the palette, so clicking it appeared to do nothing. An empty canvas is
 * also the worst first impression a builder can make — the user has to find
 * the palette, the properties panel, validation and conditions all at once
 * before seeing anything work.
 *
 * Loading replaces the canvas, so it asks first when there is work to lose.
 */

const ICONS: Record<string, JSX.Element> = {
  mail: <path d="M4 4h16v16H4z M22 6l-10 7L2 6" />,
  chart: <path d="M3 3v18h18M7 16v-5M12 16V8M17 16v-9" />,
  steps: <path d="M4 20h4v-4H4zM10 16h4v-5h-4zM16 11h4V6h-4z" />,
  briefcase: <path d="M3 7h18v13H3zM8 7V4h8v3" />,
  calendar: <path d="M3 5h18v16H3zM3 9h18M8 3v4M16 3v4" />,
};

/** The host's templates, once there are any to show. */
type Loaded = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; list: HostTemplate[] };

/**
 * The host's templates: the list it gave, or what its function fetches, the
 * first time the gallery opens and again on Try again.
 */
function useHostTemplates(source: TemplatesSource | undefined): [Loaded, () => void] {
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const [loaded, setLoaded] = useState<Loaded>(() =>
    typeof source === 'function' ? { state: 'loading' } : { state: 'ready', list: source ?? [] }
  );
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const current = sourceRef.current;
    if (typeof current !== 'function') return setLoaded({ state: 'ready', list: current ?? [] });
    let live = true;
    setLoaded({ state: 'loading' });
    Promise.resolve()
      .then(current)
      .then(
        (list) => live && setLoaded({ state: 'ready', list: Array.isArray(list) ? list : [] }),
        () => live && setLoaded({ state: 'failed' })
      );
    return () => {
      live = false;
    };
    // A list given anew on each render is the same list: what it holds counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, typeof source === 'function' ? 'fn' : JSON.stringify(source ?? [])]);
  return [loaded, () => setAttempt((n) => n + 1)];
}

export function TemplateGallery({
  className,
  source,
  builtIn = true,
}: {
  className?: string;
  /** The host's templates, from `<FormBuilder templates>`. */
  source?: TemplatesSource;
  /** Whether the built-in templates are offered too. */
  builtIn?: boolean;
}) {
  const { schema, replaceSchema } = useBuilderState('schema', 'replaceSchema');
  const [confirming, setConfirming] = useState<FormTemplate | HostTemplate | null>(null);
  const [hosts, retry] = useHostTemplates(source);
  const t = useT();
  /**
   * A template's name, description or lesson: a built-in one's in the
   * designer's language, English for one added later; a host's as given.
   */
  const about = (template: FormTemplate | HostTemplate, part: 'name' | 'description' | 'teaches') =>
    'teaches' in template ? t(`tpl.${template.id}.${part}` as MessageKey, null, template[part]) : part === 'teaches' ? '' : (template[part] ?? '');

  const canvasHasWork = schema.fields.length > 0;

  const load = (template: FormTemplate | HostTemplate) => {
    // A fresh id per load, so the store rebuilds rather than carrying values
    // from whatever was on the canvas before. The template replaces the form
    // outright: merged into it, it kept the old form's description, theme
    // and language. Still one undoable step, as the confirmation promises.
    replaceSchema({ ...template.schema, id: `${template.schema.id}-${template.id}` });
    setConfirming(null);
  };

  const choose = (template: FormTemplate | HostTemplate) => {
    if (canvasHasWork) setConfirming(template);
    else load(template);
  };

  const card = (template: FormTemplate | HostTemplate) => (
        <button
          key={template.id}
          type="button"
          onClick={() => choose(template)}
          className="w-full text-start p-3 rounded-md border border-[var(--kwfb-border)] bg-[var(--kwfb-bg-surface)] hover:border-[var(--kwfb-accent)] transition-colors group"
        >
          <div className="flex items-start gap-2.5">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              className="w-4 h-4 mt-0.5 shrink-0 text-[var(--kwfb-text-muted)] group-hover:text-[var(--kwfb-accent)]"
              aria-hidden="true"
            >
              {ICONS['icon' in template ? template.icon : 'briefcase']}
            </svg>
            <div className="min-w-0">
              <div className="text-xs font-medium text-[var(--kwfb-text-primary)]">
                {about(template, 'name')}
              </div>
              <p className="mt-0.5 text-[10px] leading-snug text-[var(--kwfb-text-secondary)]">
                {about(template, 'description')}
              </p>
              {/* Why this template is here, not just what it contains. */}
              {'teaches' in template ? <p className="mt-1 text-[10px] text-[var(--kwfb-accent)]">{about(template, 'teaches')}</p> : null}
            </div>
          </div>
        </button>
  );

  const headingId = useId();

  return (
    <div className={cn('kwf-builder-palette', className)}>
      <div className="kwf-palette-search">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--kwfb-text-muted)]">
          {t('tpl.title')}
        </span>
        <p className="mt-1 text-[10px] text-[var(--kwfb-text-muted)]">
          {t('tpl.intro')}
        </p>
      </div>

      <div className="kwf-palette-content px-3 py-2 space-y-2">
        {source ? (
          <section aria-labelledby={builtIn ? `${headingId}host` : undefined} className="space-y-2">
            {builtIn ? (
              <h3 id={`${headingId}host`} className="kwf-tpl-heading">
                {t('tpl.yours')}
              </h3>
            ) : null}
            {hosts.state === 'loading' ? (
              <p role="status" className="text-xs text-[var(--kwfb-text-muted)]">{t('tpl.loading')}</p>
            ) : hosts.state === 'failed' ? (
              <div role="alert" className="text-xs text-[var(--kwfb-error)]">
                {t('tpl.loadFailed')}{' '}
                <button type="button" className="underline" onClick={retry}>
                  {t('tpl.retry')}
                </button>
              </div>
            ) : hosts.list.length === 0 && !builtIn ? (
              <p className="text-xs text-[var(--kwfb-text-muted)]">{t('tpl.none')}</p>
            ) : (
              hosts.list.map((template) => card(template))
            )}
          </section>
        ) : null}
        {builtIn ? (
          <>
            {source ? (
              <h3 className="kwf-tpl-heading">
                {t('tpl.starters')}
              </h3>
            ) : null}
            {templates.map((template) => card(template))}
          </>
        ) : null}
      </div>

      <ConfirmDialog
        open={Boolean(confirming)}
        title={t('tpl.confirmTitle')}
        confirmLabel={t('tpl.confirm')}
        onConfirm={() => confirming && load(confirming)}
        onCancel={() => setConfirming(null)}
      >
        {/* The template's name in bold, wherever the language puts it. */}
        {t.n('tpl.confirmText', schema.fields.length, { name: '\u0000' })
          .split('\u0000')
          .flatMap((part, i) => (i === 0 ? [part] : [<strong key={i}>{confirming ? about(confirming, 'name') : ''}</strong>, part]))}
      </ConfirmDialog>
    </div>
  );
}

export default TemplateGallery;
