/**
 * The inbox: requests waiting on the person signed in, decided with their
 * decision form; their own claims; and the emails the workflow sent them,
 * with the links an approver would get. Everything comes from server/routes.ts.
 */
import { useCallback, useEffect, useState } from 'react';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { claimForm } from '../server/workflow';
import { api, type ClaimRow, type Mail, type Pending, type Person } from './api';
import { DecisionForm } from './DecisionForm';
import { useFormTheme } from './scheme';

type Tab = 'inbox' | 'claims' | 'mail';

export function App() {
  const [me, setMe] = useState<{ person: Person; people: Person[] } | null>(null);
  const [tab, setTab] = useState<Tab>('inbox');
  const [pending, setPending] = useState<Pending[]>([]);
  const [claims, setClaims] = useState<ClaimRow[]>([]);
  const [mail, setMail] = useState<Mail[]>([]);
  const [notes, setNotes] = useState<Array<{ id: string; message: string }>>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const formTheme = useFormTheme();

  const refresh = useCallback(async () => {
    const [m, p, c, e, n] = await Promise.all([api.me(), api.inbox(), api.claims(), api.mail(), api.notifications()]);
    setMe(m);
    setPending(p);
    setClaims(c);
    setMail(e);
    setNotes(n);
  }, []);

  useEffect(() => {
    void refresh();
    // Polling keeps the example short; server-sent events work the same way.
    const timer = setInterval(() => void refresh().catch(() => undefined), 2000);
    return () => clearInterval(timer);
  }, [refresh]);

  const selected = pending.find((p) => p.id === open) ?? pending[0];

  return (
    <>
      <header>
        <h1>Acme expenses</h1>
        <nav aria-label="Views">
          {(['inbox', 'claims', 'mail'] as const).map((t) => (
            <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t === 'inbox' ? `Inbox (${pending.length})` : t === 'claims' ? 'Claims' : `Mail (${mail.length})`}
            </button>
          ))}
        </nav>
        {me && (
          <label>
            Signed in as{' '}
            <select value={me.person.id} onChange={(e) => void api.signInAs(e.target.value).then(refresh)}>
              {me.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>

      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}

      <main hidden={tab !== 'inbox'} className="inbox">
        <ul className="list" aria-label="Waiting on you">
          {pending.length === 0 && <li className="muted">Nothing waits on you.</li>}
          {pending.map((p) => (
            <li key={p.id}>
              <button type="button" aria-pressed={selected?.id === p.id} onClick={() => setOpen(p.id)}>
                {p.message}
                {p.onBehalf && <span className="badge">for {p.approvers.join(' or ')}</span>}
              </button>
            </li>
          ))}
        </ul>
        {selected && (
          <section className="detail" aria-label="Request">
            <h2>{selected.message}</h2>
            <p className="muted">
              Asked of {selected.approvers.join(' or ')}
              {selected.deadline ? ` · decide by ${selected.deadline.slice(0, 16).replace('T', ' ')} UTC` : ''}
            </p>
            {selected.onBehalf && <p className="warning">You aren’t an approver: deciding records an override on their behalf.</p>}
            <DecisionForm
              key={selected.id}
              form={selected.form}
              onDecide={async (decision, values) => {
                const res = await api.decide(selected.id, decision, values);
                setNotice(`${decision === 'approved' ? 'Approved' : 'Rejected'}${res.override ? ' on the approver’s behalf' : ''}.`);
                await refresh();
              }}
            />
          </section>
        )}
      </main>

      <main hidden={tab !== 'claims'} className="claims">
        {me?.person.submit && (
          <section aria-label="New claim">
            <h2>New claim</h2>
            <KraftForm
              schema={claimForm as FormSchema}
              submitLabel="Submit claim"
              {...formTheme}
              onSubmit={async (values) => {
                const claim = await api.submit(values);
                setNotice(`Submitted ${claim.id}: it waits for a manager.`);
                await refresh();
              }}
            />
          </section>
        )}
        <section aria-label="Claims">
          <h2>{me?.person.decideForOthers ? 'Every claim' : 'Your claims'}</h2>
          <table>
            <tbody>
              {claims.map((c) => (
                <tr key={c.id}>
                  <td>{c.id}</td>
                  <td>{c.requester}</td>
                  <td>€{c.amount}</td>
                  <td>{c.description}</td>
                  <td>
                    {c.decision}
                    {c.decidedBy ? ` by ${c.decidedBy}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {notes.length > 0 && (
            <>
              <h2>Notifications</h2>
              <ul>
                {notes.map((n) => (
                  <li key={n.id}>{n.message}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      </main>

      <main hidden={tab !== 'mail'} className="mail">
        <p className="muted">What the fake mail transport sent you. Each approver gets a link of their own, so a decision made with it is theirs.</p>
        {mail.length === 0 && <p className="muted">No mail.</p>}
        {mail.map((m) => (
          <article key={m.id}>
            <h3>{m.subject}</h3>
            <p className="muted">To {m.to.join(', ')}</p>
            <p>{m.text.split('\n\n')[0]}</p>
            {m.links && (
              <p>
                <a href={m.links.approve} target="_blank" rel="noreferrer">
                  Approve
                </a>{' '}
                ·{' '}
                <a href={m.links.reject} target="_blank" rel="noreferrer">
                  Reject
                </a>
              </p>
            )}
          </article>
        ))}
      </main>
    </>
  );
}
