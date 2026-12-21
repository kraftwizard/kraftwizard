import { memo } from 'react';
import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type Edge, type EdgeProps } from '@xyflow/react';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor, useUi } from '../context';

export type StepEdgeData = { port: string; taken?: boolean; dim?: boolean };
export type StepFlowEdge = Edge<StepEdgeData, 'step'>;

/** A connection, with "+" to insert a step into it and "×" to remove it when selected. */
function StepEdgeView({ id, source, target, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, selected, data, markerEnd }: EdgeProps<StepFlowEdge>) {
  const { t, readOnly, ui, actions } = useBuilder();
  const running = useUi((s) => s.run.running);
  const a = useEditor((s) => s.definition.nodes.find((n) => n.id === source)?.name ?? source);
  const b = useEditor((s) => s.definition.nodes.find((n) => n.id === target)?.name ?? target);
  const [path, x, y] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 14, offset: 18 });
  const cls = ['kwwb-edge', selected ? 'is-sel' : '', data?.taken ? 'is-taken' : '', data?.dim ? 'is-dim' : '', data?.port === 'error' ? 'is-error' : ''].filter(Boolean).join(' ');
  return (
    <>
      <g className={cls}>
        <BaseEdge id={id} path={path} className="kwwb-edge-line" markerEnd={markerEnd} interactionWidth={16} />
      </g>
      {!readOnly && !running ? (
        <EdgeLabelRenderer>
          <div className="kwwb-edge-tools nodrag nopan" style={{ transform: `translate(${x}px, ${y}px)` }}>
            {selected ? (
              <button type="button" className="kwwb-edge-del" aria-label={t('edge.delete', { a, b })} title={t('edge.delete', { a, b })} onClick={() => actions.deleteEdge(id)}>
                <Icon name="x" className="kw-i-xs" />
              </button>
            ) : (
              <button
                type="button"
                className="kwwb-edge-add"
                aria-label={t('edge.insert', { a, b })}
                title={t('edge.insert', { a, b })}
                onClick={() => ui.set({ overlay: { kind: 'quickAdd', edgeId: id } })}
              >
                <Icon name="plus" className="kw-i-xs" />
              </button>
            )}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

export const StepEdge = memo(StepEdgeView);
