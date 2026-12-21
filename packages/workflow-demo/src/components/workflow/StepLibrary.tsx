import { BUILT_IN_STEPS, type StepGroup } from '@kraftwizard/workflow-core';
import { Icon, type IconName } from '@kraftwizard/site-kit';

/** The library's group colours, as the editor draws them. */
const COLORS: Record<string, string> = { Triggers: '#5b4cf0', Logic: '#c27c0e', Actions: '#0d8a6e', AI: '#b5179e', Utilities: '#5a6475' };

/** The built-in steps, straight from workflow-core's manifests, by group. */
export function StepLibrary() {
  const groups = [...new Set(BUILT_IN_STEPS.map((s) => s.group))] as StepGroup[];
  return (
    <div className="site-reveal">
      {groups.map((group) => {
        const steps = BUILT_IN_STEPS.filter((s) => s.group === group);
        return (
          <div className="ws-steps-group" key={group}>
            <h3>
              <i style={{ background: COLORS[group] ?? 'var(--kw-text-3)' }} />
              {group}{' '}
              <span className="kw-mono" style={{ letterSpacing: 0 }}>
                {steps.length}
              </span>
            </h3>
            <div className="ws-steps-grid">
              {steps.map((s) => (
                <div className="ws-step" key={s.type}>
                  <span className="ws-step-ico" style={{ background: COLORS[group] ?? '#5a6475' }}>
                    <Icon name={(s.icon ?? 'zap') as IconName} />
                  </span>
                  <div>
                    <b>{s.label}</b>
                    {s.description ? <p>{s.description}</p> : null}
                    <code>{s.type}</code>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
