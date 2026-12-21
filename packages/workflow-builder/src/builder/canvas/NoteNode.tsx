/**
 * A sticky note on the canvas: plain text the team leaves for each
 * other, never HTML. It moves like a step but has no connections and no run.
 */
import { memo } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import type { CanvasColor, CanvasNote } from '@kraftwizard/workflow-core';
import { Icon } from '../../ui/Icon';
import { useBuilder, useUi } from '../context';

export type NoteFlowNode = Node<{ note: CanvasNote }, 'note'>;

/** The prefix a note's ID takes on the canvas, so it can't clash with a step's. */
export const NOTE_PREFIX = 'note:';

const COLORS: CanvasColor[] = ['yellow', 'blue', 'green', 'pink', 'gray'];

export const NoteNode = memo(function NoteNode({ data }: NodeProps<NoteFlowNode>) {
  const { t, actions, readOnly, dir, ui } = useBuilder();
  const running = useUi((s) => s.run.running);
  const moving = useUi((s) => s.moving === `${NOTE_PREFIX}${data.note.id}`);
  const n = data.note;
  const editable = !readOnly && !running;
  return (
    <div className={`kwwb-note is-${n.color ?? 'yellow'}`} style={{ width: n.width ?? 220, height: n.height ?? 120 }} role="group" aria-label={t('note.aria')} dir={dir}>
      <textarea
        className="kwwb-note-text nodrag"
        aria-label={t('note.text')}
        placeholder={t('note.ph')}
        value={n.text}
        readOnly={!editable}
        onChange={(e) => actions.updateNote(n.id, { text: e.target.value }, 'text')}
      />
      {editable ? (
        <div className="kwwb-note-bar nodrag">
          {COLORS.map((c) => (
            <button key={c} type="button" className={`kwwb-note-dot is-${c}`} aria-pressed={(n.color ?? 'yellow') === c} aria-label={t(`color.${c}`, null, c)} onClick={() => actions.updateNote(n.id, { color: c })} />
          ))}
          <button type="button" className="kwwb-note-del" aria-pressed={moving} aria-label={t('note.move')} onClick={() => ui.set({ moving: moving ? null : `${NOTE_PREFIX}${n.id}` })}>
            <Icon name="grip" className="kw-i-xs" />
          </button>
          <button type="button" className="kwwb-note-del" aria-label={t('note.delete')} onClick={() => actions.deleteNote(n.id)}>
            <Icon name="trash" className="kw-i-xs" />
          </button>
        </div>
      ) : null}
    </div>
  );
});
