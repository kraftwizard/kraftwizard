import type { KeyboardEvent } from 'react';
import { rowStep } from '../../ui/dir';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor, useUi } from '../context';
import { outcomeSteps } from '../run/testRun';
import { Pop } from './Pop';

const ON: React.CSSProperties = { background: 'var(--kw-surface)', color: 'var(--kw-text)', boxShadow: 'var(--kw-shadow-sm)' };

/** The outcome each approval or wait takes in test runs. */
export function Outcomes() {
  const { t, ui, manifestOf } = useBuilder();
  const def = useEditor((s) => s.definition);
  const outcomes = useUi((s) => s.outcomes);
  const steps = outcomeSteps(def, manifestOf);

  const choose = (nodeId: string, port: string) => ui.set((s) => ({ outcomes: { ...s.outcomes, [nodeId]: port } }));

  // Arrow keys move the choice within a group, as in a native radio group.
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, nodeId: string, ports: string[], i: number) => {
    const d = rowStep(e, true);
    if (!d) return;
    e.preventDefault();
    const next = (i + d + ports.length) % ports.length;
    choose(nodeId, ports[next]);
    const buttons = (e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? []) as ArrayLike<HTMLButtonElement>;
    buttons[next]?.focus();
  };

  return (
    <Pop title={t('outcomes.title')} icon="shuffle" width={360}>
      <div className="kwwb-pop-body">
        <p>{t('outcomes.sub')}</p>
        {!steps.length ? <p>{t('outcomes.none')}</p> : null}
        {steps.map(({ node, manifest, ports }, gi) => {
          const cur = outcomes[node.id] ?? ports[0].id;
          const name = node.name ?? node.id;
          return (
            <fieldset key={node.id} className="kwwb-outcome">
              <legend>
                <Icon name={manifest.icon} className="kw-i-sm" />
                {name}
              </legend>
              <div className="kw-seg" role="radiogroup" aria-label={name}>
                {ports.map((p, i) => {
                  const on = p.id === cur;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      tabIndex={on ? 0 : -1}
                      data-autofocus={on && gi === 0 ? '' : undefined}
                      style={on ? ON : undefined}
                      onClick={() => choose(node.id, p.id)}
                      onKeyDown={(e) =>
                        onKey(
                          e,
                          node.id,
                          ports.map((x) => x.id),
                          i
                        )
                      }
                    >
                      {t(`port.${p.id}`, null, p.label ?? p.id)}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </div>
    </Pop>
  );
}
