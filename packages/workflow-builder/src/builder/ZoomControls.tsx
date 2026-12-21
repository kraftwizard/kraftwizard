import { Icon } from '../ui/Icon';
import { useBuilder, useUi } from './context';

/** The toolbar's zoom buttons, in the editor and the run inspector. */
export function ZoomControls() {
  const { t, actions } = useBuilder();
  const zoom = useUi((s) => s.zoom);
  return (
    <div className="kw-seg kwwb-zoom" role="group" aria-label={t('aria.zoom')}>
      <button type="button" onClick={() => actions.zoomBy(1 / 1.2)} aria-label={t('tb.zoomOut')} title={`${t('tb.zoomOut')}  −`} aria-keyshortcuts="-">
        <Icon name="zoom-out" className="kw-i-sm" />
      </button>
      <button type="button" className="kwwb-zoom-pct" onClick={() => actions.zoomTo(1)} aria-label={t('tb.zoomReset')} title={`${t('tb.zoomReset')}  0`} aria-keyshortcuts="0">
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" onClick={() => actions.zoomBy(1.2)} aria-label={t('tb.zoomIn')} title={`${t('tb.zoomIn')}  +`} aria-keyshortcuts="+">
        <Icon name="zoom-in" className="kw-i-sm" />
      </button>
      <button type="button" data-act="fit" onClick={actions.fit} aria-label={t('tb.fit')} title={`${t('tb.fit')}  ⇧1`} aria-keyshortcuts="Shift+1">
        <Icon name="fit" className="kw-i-sm" />
      </button>
    </div>
  );
}
