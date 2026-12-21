import { Icon } from '../ui/Icon';
import { addMessages } from '../i18n';
import { useBuilder, useUi } from './context';
import { saveErrorMessages } from './SaveError.messages';

addMessages(saveErrorMessages);

/** A save that failed or timed out, shown until one goes through, with Retry. Loaded the first time a save fails. */
export function SaveError() {
  const { t, actions } = useBuilder();
  const error = useUi((s) => s.saveError);
  const saving = useUi((s) => s.saving);
  if (!error) return null;
  return (
    <div className="kwwb-banner">
      <div className="kwwb-bar is-warn" role="alert">
        <Icon name="alert" />
        <span>{error.timedOut ? t('save.timedOut') : t('save.error')}</span>
        <span className="kwwb-bar-acts">
          <button type="button" className="kw-btn kw-btn-sm kw-btn-primary" disabled={saving} onClick={() => void actions.save()}>
            {t('err.retry')}
          </button>
        </span>
      </div>
    </div>
  );
}
