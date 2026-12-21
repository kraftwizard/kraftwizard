import { Icon } from '../ui/Icon';
import { migrate, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { useBuilder, useEditor, useUi } from './context';
import { versionDefinition } from './useShown';
import { Later, SaveError } from './lazy';

const migrateFor = (d: WorkflowDefinition): WorkflowDefinition => migrate(d).definition;

const relTime = (iso: string, locale: string) => {
  const s = (Date.parse(iso) - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const abs = Math.abs(s);
  if (abs < 60) return rtf.format(Math.round(s), 'second');
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  return rtf.format(Math.round(s / 86400), 'day');
};

/** Save conflict, a version opened for viewing, read-only, or what migrating the definition changed. */
export function Banner() {
  const { t, ui, store, actions, props, permissions, readOnly, registry } = useBuilder();
  const overlay = useUi((s) => s.overlay);
  const viewing = useUi((s) => s.viewing);
  const migrated = useEditor((s) => s.migrated);
  const saveError = useUi((s) => !!s.saveError);
  const locale = props.locale ?? 'en';

  if (overlay?.kind === 'conflict') {
    const c = overlay;
    return (
      <div className="kwwb-banner">
        <div className="kwwb-bar is-warn" role="alert">
          <Icon name="alert" />
          <span>{t('conflict.text', { by: c.by ?? t('conflict.someone'), when: c.at ? relTime(c.at, locale) : '' })}</span>
          <span className="kwwb-bar-acts">
            {c.theirs ? (
              <button
                type="button"
                className="kw-btn kw-btn-sm"
                onClick={() => {
                  // Undoable, so the person's own changes are one undo away.
                  store.apply(migrateFor(c.theirs!), { select: [] });
                  store.setRevision(c.revision ?? null);
                  store.markSaved(c.revision ?? null);
                  ui.set({ overlay: null });
                  actions.toast(t('conflict.reloaded', { by: c.by ?? t('conflict.someone') }), { action: { label: t('tb.undo'), run: () => store.undo() } });
                }}
              >
                {t('conflict.reload')}
              </button>
            ) : null}
            <button
              type="button"
              className="kw-btn kw-btn-sm kw-btn-primary"
              onClick={() => {
                ui.set({ overlay: null });
                void actions.save(true);
              }}
            >
              {t('conflict.overwrite')}
            </button>
          </span>
        </div>
      </div>
    );
  }
  if (saveError) {
    return (
      <Later>
        <SaveError />
      </Later>
    );
  }
  if (viewing) {
    return (
      <div className="kwwb-banner">
        <div className="kwwb-bar is-info" role="status">
          <Icon name="history" />
          <span>{t('ver.viewing', { v: viewing.version, by: viewing.by ?? '—', when: viewing.at ? relTime(viewing.at, locale) : '' })}</span>
          <span className="kwwb-bar-acts">
            {permissions.edit && !props.readOnly ? (
              <button
                type="button"
                className="kw-btn kw-btn-sm"
                onClick={() => {
                  const cur = store.getState().definition;
                  // The draft keeps its own ID, version and meta; the steps come from the version.
                  store.apply(
                    { ...versionDefinition(viewing, registry), id: cur.id, ...(cur.version !== undefined ? { version: cur.version } : {}), ...(cur.meta !== undefined ? { meta: cur.meta } : {}) },
                    { select: [] }
                  );
                  actions.call('onRestoreVersion', props.onRestoreVersion, viewing);
                  ui.set({ viewing: null });
                }}
              >
                {t('ver.restore')}
              </button>
            ) : null}
            <button type="button" className="kw-btn kw-btn-sm kw-btn-primary" onClick={() => ui.set({ viewing: null })}>
              {t('ver.back')}
            </button>
          </span>
        </div>
      </div>
    );
  }
  if (readOnly) {
    return (
      <div className="kwwb-banner">
        <div className="kwwb-bar" role="status">
          <Icon name="eye" />
          <span>{t('ro.banner')}</span>
        </div>
      </div>
    );
  }
  if (migrated.length) {
    return (
      <div className="kwwb-banner">
        <div className="kwwb-bar is-info" role="status">
          <Icon name="info" />
          <span>{t('migrate.text', { changes: migrated.join(' ') })}</span>
          <span className="kwwb-bar-acts">
            <button type="button" className="kw-btn kw-btn-sm" onClick={() => store.dismissMigrated()}>
              {t('shared.close')}
            </button>
          </span>
        </div>
      </div>
    );
  }
  return null;
}
