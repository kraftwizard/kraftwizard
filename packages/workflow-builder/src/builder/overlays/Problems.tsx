import { Icon } from '../../ui/Icon';
import { issueText } from '../../i18n';
import { useBuilder, useEditor } from '../context';
import type { EditorIssue } from '../../editor/store';
import { Pop } from './Pop';

/** Every problem in one list, each with Show jumping to the step and field. */
export function Problems() {
  const { t, actions } = useBuilder();
  const issues = useEditor((s) => s.issues);
  const nodes = useEditor((s) => s.definition.nodes);
  const name = (id: string) => nodes.find((n) => n.id === id)?.name ?? id;
  const errs = issues.filter((i) => i.level === 'error');
  const warns = issues.filter((i) => i.level === 'warning');
  const row = (i: EditorIssue, k: number) => (
    <li key={k} className={`kwwb-prob${i.level === 'warning' ? ' is-warning' : ''}`}>
      <Icon name={i.level === 'warning' ? 'info' : 'alert'} className="kw-i-sm" />
      <span>
        {i.nodeId ? <b>{name(i.nodeId)}</b> : null}
        {issueText(t, i)}
      </span>
      {i.nodeId ? (
        <button type="button" className="kw-btn kw-btn-sm" onClick={() => actions.showField(i.nodeId!, i.field)}>
          {t('problems.show')}
        </button>
      ) : null}
    </li>
  );
  return (
    <Pop title={t('problems.title')} icon="alert" width={380}>
      <div className="kwwb-pop-list kwwb-probs">
        {!issues.length ? (
          <div className="kwwb-ready">
            <Icon name="check-circle" className="kw-i-sm" />
            {t('problems.none')}
          </div>
        ) : null}
        {errs.length ? (
          <>
            <div className="kwwb-pop-group">
              {t('problems.errors')} · {errs.length}
            </div>
            <ul>{errs.map(row)}</ul>
          </>
        ) : null}
        {warns.length ? (
          <>
            <div className="kwwb-pop-group">
              {t('problems.warnings')} · {warns.length}
            </div>
            <ul>{warns.map(row)}</ul>
          </>
        ) : null}
      </div>
    </Pop>
  );
}
