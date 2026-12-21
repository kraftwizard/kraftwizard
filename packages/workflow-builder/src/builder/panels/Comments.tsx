/**
 * Comments: threads on the selected step, or on the workflow, that
 * everyone in the session sees as they're posted. Loaded when first opened.
 */
import { useId, useState } from 'react';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor, useUi } from '../context';
import type { WorkflowComment } from '../types';
import { relTime, utc } from '../run/format';
import { PanelHead } from './PanelHead';
import { addMessages } from '../../i18n';
import { commentsMessages } from './Comments.messages';
import { colorFor, initials } from '../../collab/people';

addMessages(commentsMessages);

function Compose({ label, onPost }: { label: string; onPost: (text: string) => void }) {
  const { t } = useBuilder();
  const id = useId();
  const [text, setText] = useState('');
  return (
    <div className="kwwb-cm-compose">
      <label className="kw-sr-only" htmlFor={id}>
        {label}
      </label>
      <textarea id={id} className="kw-input kw-textarea" rows={2} placeholder={t('cm.ph')} value={text} onChange={(e) => setText(e.target.value)} />
      <button
        type="button"
        className="kw-btn kw-btn-sm kw-btn-primary"
        disabled={!text.trim()}
        onClick={() => {
          onPost(text);
          setText('');
        }}
      >
        {t('cm.post')}
      </button>
    </div>
  );
}

export function Comments() {
  const { t, actions, props } = useBuilder();
  const comments = useUi((s) => s.comments);
  const selected = useEditor((s) => s.selection[0] ?? null);
  const nodes = useEditor((s) => s.definition.nodes);
  const [all, setAll] = useState(false);
  const [replying, setReplying] = useState<string | null>(null);
  const locale = props.locale ?? 'en';
  const name = (id: string | null) => (id ? (nodes.find((n) => n.id === id)?.name ?? id) : t('cm.onWorkflow'));
  const threads = comments.filter((c) => !c.replyTo && (all || c.nodeId === selected));
  const replies = (c: WorkflowComment) => comments.filter((r) => r.replyTo === c.id);
  const one = (c: WorkflowComment) => (
    <div className="kwwb-cm" key={c.id}>
      <div className="kwwb-cm-meta">
        <span className="kwwb-avatar" style={{ ['--c' as string]: colorFor(c.author) }} aria-hidden="true">
          {initials(c.author.name)}
        </span>
        <b>{c.author.name}</b>
        <time dateTime={c.at} title={utc(c.at)}>
          {relTime(c.at, locale)}
        </time>
      </div>
      <p>{c.text}</p>
    </div>
  );
  return (
    <>
      <PanelHead title={t('cm.title')} />
      <div className="kwwb-panel-body kwwb-pad" data-role="comments">
        <div className="kw-seg" role="radiogroup" aria-label={t('cm.title')}>
          <button type="button" role="radio" aria-checked={!all} onClick={() => setAll(false)}>
            {selected ? t('cm.on', { name: name(selected) }) : t('cm.onWorkflow')}
          </button>
          <button type="button" role="radio" aria-checked={all} onClick={() => setAll(true)}>
            {t('cm.all')}
          </button>
        </div>
        {!all ? <Compose label={t('cm.add')} onPost={(text) => actions.postComment(selected, text)} /> : null}
        {!threads.length ? <p className="kwwb-lib-empty">{t('cm.none')}</p> : null}
        {threads.map((c) => (
          <section key={c.id} className={`kwwb-cm-thread${c.resolved ? ' is-resolved' : ''}`} aria-label={`${c.author.name}: ${c.text}`}>
            {all ? <small className="kwwb-panel-sub">{t('cm.on', { name: name(c.nodeId) })}</small> : null}
            {one(c)}
            {replies(c).map(one)}
            <div className="kwwb-cm-acts">
              {c.resolved ? <span className="kw-badge kw-success">{t('cm.resolved')}</span> : null}
              <button type="button" className="kwwb-linkbtn" onClick={() => setReplying(replying === c.id ? null : c.id)}>
                {t('cm.reply')}
              </button>
              <button type="button" className="kwwb-linkbtn" onClick={() => actions.resolveComment(c.id, !c.resolved)}>
                <Icon name={c.resolved ? 'undo' : 'check'} className="kw-i-xs" />
                {c.resolved ? t('cm.reopen') : t('cm.resolve')}
              </button>
            </div>
            {replying === c.id ? (
              <Compose
                label={t('cm.replyTo', { name: c.author.name })}
                onPost={(text) => {
                  actions.postComment(c.nodeId, text, c.id);
                  setReplying(null);
                }}
              />
            ) : null}
          </section>
        ))}
      </div>
    </>
  );
}

