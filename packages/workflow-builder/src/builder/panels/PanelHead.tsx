import type { ReactNode } from 'react';
import { Icon } from '../../ui/Icon';
import { useBuilder, useUi } from '../context';

export function PanelHead({ title, children }: { title: string; children?: ReactNode }) {
  const { t, actions } = useBuilder();
  const size = useUi((s) => s.size);
  return (
    <div className="kwwb-panel-head">
      <div className="kwwb-panel-title">
        <h3>{title}</h3>
        <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" onClick={() => actions.openPanel(null)} aria-label={t('shared.closePanel')}>
          <Icon name={size === 'xl' ? 'chev-left' : 'x'} className="kw-i-sm" />
        </button>
      </div>
      {children}
    </div>
  );
}
