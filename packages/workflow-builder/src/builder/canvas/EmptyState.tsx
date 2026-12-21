import { Icon } from '../../ui/Icon';
import { useBuilder } from '../context';
import { StepButton } from '../panels/StepButton';

/** No steps yet: pick what starts the workflow. */
export function EmptyState() {
  const { t, registry, allowed, readOnly, actions } = useBuilder();
  const triggers = registry.list().filter((m) => m.trigger && (!allowed || allowed.has(m.type)));
  return (
    <div className="kwwb-empty">
      <div className="kwwb-empty-card">
        <div className="kwwb-empty-ico">
          <Icon name="zap" className="kw-i-lg" />
        </div>
        <h3>{t('empty.title')}</h3>
        <p>{t('empty.text')}</p>
        <div className="kwwb-empty-list">
          {triggers.map((m) => (
            <StepButton key={m.type} manifest={m} disabled={readOnly} reason={t('ro.blocked')} onPick={() => actions.addStep(m.type)} />
          ))}
        </div>
      </div>
    </div>
  );
}
