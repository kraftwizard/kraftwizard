/**
 * How a step behaves when something goes wrong, and whether it runs at all:
 * retries and backoff, a timeout, stop or continue on
 * error, turning the step off and notes. Saved on the node,
 * not in its settings; each control is one undo step.
 */
import { useId, useState } from 'react';
import type { WorkflowNode } from '@kraftwizard/workflow-core';
import { Icon } from '../../ui/Icon';
import { useBuilder } from '../context';
import { Later, later } from '../lazy';

// The controls load when the section is first opened: most steps never need them up front.
const Body = later(() => import('./StepOptionsBody').then(m => m.StepOptionsBody));

export function StepOptions({ node }: { node: WorkflowNode }) {
  const { t, manifestOf } = useBuilder();
  const [open, setOpen] = useState(
    () => !!(node.options && Object.keys(node.options).length) || !!node.disabled
  );
  const id = useId().replace(/:/g, '');
  if (manifestOf(node.type)?.trigger) return null;
  return (
    <section className="kwwb-opts" aria-labelledby={`${id}-h`}>
      <button
        type="button"
        className="kwwb-opts-toggle"
        aria-expanded={open}
        aria-controls={`${id}-body`}
        id={`${id}-h`}
        onClick={() => setOpen(o => !o)}
      >
        <Icon name={open ? 'chev-down' : 'chev-right'} className="kw-i-sm" />
        {t('insp.options', null, 'Options')}
      </button>
      {open ? (
        <Later>
          <Body node={node} id={id} />
        </Later>
      ) : null}
    </section>
  );
}
