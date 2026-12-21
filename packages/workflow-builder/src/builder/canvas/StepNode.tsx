import { memo, useEffect } from 'react';
import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import { portsOf, type StepPort, type StepRecord, type WorkflowNode } from '@kraftwizard/workflow-core';
import { colorFor } from '../../collab/people';
import { Icon } from '../../ui/Icon';
import { errorsByStep, useBuilder, useEditor, usedPorts, useUi } from '../context';
import { colorOf, summaryOf } from '../steps';
import { NODE_W } from '../../editor/operations';
import { connectionsOf, connectionsUsed, reauthOf, useCache } from '../inspector/state';

export type StepNodeData = { node: WorkflowNode };
export type StepFlowNode = Node<StepNodeData, 'step'>;

const PIP: Record<string, string> = { running: 'loader', success: 'check-circle', warning: 'alert', error: 'alert-circle' };

const fmtMs = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`);

function durationOf(r: StepRecord): number | null {
  const a = r.attempts[r.attempts.length - 1];
  if (!a?.startedAt || !a.endedAt) return null;
  return Date.parse(a.endedAt) - Date.parse(a.startedAt);
}

function StepNodeView({ id, data, selected }: NodeProps<StepFlowNode>) {
  const { t, manifestOf, actions, readOnly, permissions, features, ui, dir, store, props, registry } = useBuilder();
  const n = data.node;
  const m = manifestOf(n.type);
  // A connection that needs re-authorising is flagged on every step that uses it (LIB-08): their lists load with the canvas.
  const conns = connectionsOf(store);
  useCache(conns);
  const adapter = props.connections;
  // Every connection the step's settings hold, as `connectionUses` finds them (TEN-04).
  useEffect(() => {
    if (adapter) for (const u of connectionsUsed(n, registry)) conns.load(u.type, () => adapter.list(u.type, props.context), (e) => actions.report(`connections:${u.type}`, e));
  }, [adapter, conns, registry, n, actions, props]);
  const reauth = adapter ? reauthOf(n, registry, conns) : null;
  const issues = useEditor((s) => errorsByStep(s.issues).get(id)?.length ?? 0);
  const multi = useEditor((s) => s.selection.length > 1 && s.selection.includes(id));
  // A version being viewed didn't make the draft's last run.
  const r = useUi((s) => (s.viewing ? undefined : s.run.record?.steps[id]));
  const running = useUi((s) => s.run.running);
  const pinned = useUi((s) => id in s.pins);
  const breakpoint = useUi((s) => s.breakpoints.includes(id));
  // Co-editing (CNV-20): who else has this step selected, and its open comments.
  const here = useUi((s) => s.peers.find((p) => p.selection.includes(id))?.user);
  const notes = useUi((s) => s.comments.filter((c) => c.nodeId === id && !c.resolved && !c.replyTo).length);
  const diffed = useUi((s) => (s.diff?.added.includes(id) ? 'is-diff-added' : s.diff?.changed.includes(id) ? 'is-diff-changed' : ''));
  const pausedHere = useUi((s) => s.run.pausedAt === id);
  const moving = useUi((s) => s.moving === id);
  // The ports its connections use, as `|out|error|` (G-19).
  const used = useEditor((s) => usedPorts(s.definition.edges).get(id) ?? '');
  const hasErrorBranch = used.includes('|error|');

  const trig = !!m?.trigger;
  // A type the registry doesn't have (G-38): the ports its connections use, so they still draw.
  const ports: StepPort[] = m ? portsOf(m, n.settings) : [...new Set(used.split('|'))].filter((p) => p && p !== 'error').map((id) => ({ id, label: id === 'out' ? '' : id }));
  const status = r
    ? r.status === 'running'
      ? 'running'
      : r.status === 'succeeded'
        ? r.warning
          ? 'warning'
          : 'success'
        : r.status === 'failed'
          ? 'error'
          : r.status === 'skipped'
            ? 'skipped'
            : r.status === 'waiting'
              ? 'running'
              : 'idle'
    : issues
      ? 'issue'
      : 'idle';
  const name = n.name ?? m?.label ?? n.id;
  const freePort = ports.find((p) => !used.includes(`|${p.id}|`))?.id;
  const ms = r ? durationOf(r) : null;

  let chip = null;
  if (r?.status === 'skipped') chip = <span className="kwwb-ms is-skipped">{r.skipReason === 'disabled' ? t('node.disabled') : t('node.skipped')}</span>;
  else if (r?.status === 'waiting')
    chip = (
      <span className="kwwb-ms is-waiting">
        <Icon name="hourglass" className="kw-i-xs" />
        {t('node.waiting')}
      </span>
    );
  else if (r && ms != null && r.status !== 'running')
    chip = (
      <span className={`kwwb-ms is-${status}`}>
        {r.attempts.length > 1 ? <Icon name="retry" className="kw-i-xs" /> : null}
        {r.pinned ? <Icon name="flag" className="kw-i-xs" /> : null}
        {fmtMs(ms)}
      </span>
    );

  const cls = [here ? 'has-peer' : '', 'kwwb-node', m ? '' : 'is-unknown', `is-${status}`, selected ? 'is-sel' : '', multi ? 'is-multi' : '', n.disabled ? 'is-disabled' : '', diffed].filter(Boolean).join(' ');
  const editable = !readOnly && !running;
  const portX = (i: number) => (ports.length === 1 ? NODE_W / 2 : ((i + 1) * NODE_W) / (ports.length + 1));

  return (
    <div className={cls} style={{ ['--c' as string]: colorOf(m), ...(here ? { ['--peer' as string]: colorFor(here) } : {}) }} data-id={id} dir={dir}>
      {trig ? (
        <span className="kwwb-node-kicker">
          <Icon name="zap" />
          {t('node.trigger')}
        </span>
      ) : (
        <Handle type="target" position={Position.Top} className="kwwb-port kwwb-port-in" isConnectable={editable} />
      )}
      <span className="kwwb-node-tile" aria-hidden="true">
        <Icon name={m?.icon ?? 'help'} />
      </span>
      <span className="kwwb-node-text">
        <b>{name}</b>
        <span>{m ? summaryOf(n, m, t) : t('node.unknown', { type: n.type })}</span>
      </span>
      <span className="kwwb-pip" aria-hidden="true">
        {PIP[status] ? <Icon name={PIP[status]} /> : null}
      </span>
      {chip}
      {here ? (
        <span className="kwwb-peer" style={{ ['--peer' as string]: colorFor(here) }}>
          {here.name}
        </span>
      ) : null}
      {notes ? (
        <button type="button" className="kwwb-cm-count nodrag" onClick={() => (actions.select(id), ui.set({ panel: 'comments' }))} aria-label={t.n('cm.count', notes, { name })}>
          <Icon name="edit" className="kw-i-xs" />
          {notes}
        </button>
      ) : null}
      {breakpoint && features.breakpoints ? <span className={`kwwb-bp${pausedHere ? ' is-here' : ''}`} title={pausedHere ? t('bp.here') : t('bp.set')} /> : null}
      {pinned ? (
        <span className="kwwb-pin" title={t('io.pinned')}>
          <Icon name="flag" className="kw-i-xs" />
          {t('pin.badge')}
        </span>
      ) : null}
      {reauth ? (
        <span className="kwwb-reauth" title={t('node.ariaReauth', { name: reauth })}>
          <Icon name="alert" className="kw-i-xs" />
          {t('connf.reconnect')}
        </span>
      ) : null}
      {editable ? (
        <div className="kwwb-node-tools nodrag" role="toolbar" aria-label={t('node.tools', { name })}>
          {permissions.test && features.testRuns ? (
            <button type="button" onClick={() => void actions.testRun('dry', { only: id })} aria-label={t('node.test', { name })} title={t('insp.testTip')}>
              <Icon name="play" />
            </button>
          ) : null}
          {permissions.test && features.testRuns && features.breakpoints && !trig ? (
            <button type="button" data-node-act="break" aria-pressed={breakpoint} onClick={() => actions.toggleBreakpoint(id)} aria-label={t('bp.toggle', { name })} title={t('bp.tip')}>
              <Icon name="pause" />
            </button>
          ) : null}
          <button type="button" data-node-act="move" aria-pressed={moving} onClick={() => ui.set({ moving: moving ? null : id })} aria-label={t('node.move', { name })} title={t('node.moveTip')}>
            <Icon name="grip" />
          </button>
          {ports.length ? (
            <button type="button" onClick={() => ui.set({ overlay: { kind: 'connectTo', from: id, port: freePort ?? ports[0].id } })} data-act="connect" aria-label={t('node.connect', { name })} title={t('insp.connect')}>
              <Icon name="link" />
            </button>
          ) : null}
          {features.duplicate && !trig ? (
            <button type="button" onClick={() => actions.duplicate(id)} aria-label={t('node.dup', { name })} title={t('insp.dupTip')}>
              <Icon name="copy" />
            </button>
          ) : null}
          {features.delete ? (
            <button type="button" data-node-act="del" onClick={() => actions.deleteSteps([id])} aria-label={t('node.del', { name })} title={t('insp.delTip')}>
              <Icon name="trash" />
            </button>
          ) : null}
        </div>
      ) : null}
      {ports.map((p, i) => (
        <Handle
          key={p.id}
          id={p.id}
          type="source"
          position={Position.Bottom}
          className="kwwb-port kwwb-port-out"
          style={{ left: portX(i) }}
          isConnectable={editable}
          title={editable ? t('port.drag') : undefined}
        >
          {p.label ? <i className={`kwwb-port-label is-${p.id}`}>{t(`port.${n.type}.${p.id}`, null, t(`port.${p.id}`, null, p.label))}</i> : null}
        </Handle>
      ))}
      {!trig ? (
        // Every step but a trigger can take a branch of its own when it fails for good (RUN-30).
        <Handle
          id="error"
          type="source"
          position={Position.Right}
          className={`kwwb-port kwwb-port-err${hasErrorBranch ? ' is-used' : ''}`}
          isConnectable={editable}
          title={editable ? t('port.errorTip') : undefined}
        >
          {hasErrorBranch ? <i className="kwwb-port-label is-error">{t('port.error')}</i> : null}
        </Handle>
      ) : null}
    </div>
  );
}

export const StepNode = memo(StepNodeView);
