import { useEffect, useRef } from 'react';
import { useBuilder } from '../context';
import { Pop } from './Pop';

/**
 * Asked once before the first live test run (Q3): it runs on the host, for
 * real, in test mode. Closing it any other way counts as Cancel.
 */
export function LiveConfirm({ resolve }: { resolve: (ok: boolean) => void }) {
  const { t, ui } = useBuilder();
  const done = useRef(false);
  const answer = (ok: boolean) => {
    if (done.current) return;
    done.current = true;
    resolve(ok);
  };
  useEffect(
    () => () => {
      // Closed with Escape or the close button. React's StrictMode remount
      // leaves the overlay in place, so it doesn't count.
      const o = ui.get().overlay;
      if (!(o?.kind === 'liveConfirm' && o.resolve === resolve)) answer(false);
    },
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );
  return (
    <Pop title={t('run.liveWarnTitle')} icon="alert" place="center" width={360}>
      <div className="kwwb-pop-body">
        <p>{t('run.liveWarnText')}</p>
        <p>{t('run.liveHint')}</p>
        <div className="kwwb-pop-actions">
          <button type="button" className="kw-btn kw-btn-sm" onClick={() => answer(false)}>
            {t('shared.cancel')}
          </button>
          <button type="button" className="kw-btn kw-btn-primary kw-btn-sm" onClick={() => answer(true)}>
            {t('run.liveWarnOk')}
          </button>
        </div>
      </div>
    </Pop>
  );
}
