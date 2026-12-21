/**
 * Where an email's Approve and Reject links land. Opening the page decides
 * nothing — mail scanners follow links — it shows the request and its
 * decision form, and the approver confirms. The token is in the address's
 * fragment, so it never reaches a server log, and is sent once, in a body.
 */
import { useEffect, useState } from 'react';
import { api, ApiError, type LinkView } from './api';
import { DecisionForm } from './DecisionForm';

const token = decodeURIComponent(location.hash.slice(1));
const asked = new URLSearchParams(location.search).get('decision') === 'rejected' ? 'rejected' : 'approved';

export function Decide() {
  const [view, setView] = useState<LinkView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    api.lookupLink(token).then(setView, (err: Error) => setError(err.message));
  }, []);

  return (
    <main className="decide">
      <h1>Expense claim</h1>
      {error && <p className="error">{error}</p>}
      {!error && !view && <p className="muted">Loading the request…</p>}
      {view && (
        <>
          <p className="message">{view.message}</p>
          <p className="muted">
            For {view.approver}
            {view.deadline ? ` · decide by ${view.deadline.slice(0, 16).replace('T', ' ')} UTC` : ''}
          </p>
          {done ? (
            <p className="notice" role="status">
              {done}
            </p>
          ) : view.status !== 'pending' ? (
            <p className="notice">This request was already {view.status === 'expired' ? 'left to expire' : `${view.status}${view.decidedBy ? ` by ${view.decidedBy}` : ''}`}.</p>
          ) : (
            <DecisionForm
              form={view.form}
              decisions={[asked]}
              labels={{ approved: 'Confirm approval', rejected: 'Confirm rejection' }}
              onDecide={async (decision, values) => {
                try {
                  await api.decideByLink(token, decision, values);
                  setDone(decision === 'approved' ? 'Approved. You can close this page.' : 'Rejected. You can close this page.');
                } catch (err) {
                  // A used or expired link can't be tried again.
                  if (err instanceof ApiError && err.status === 410) setDone(err.message);
                  else throw err;
                }
              }}
            />
          )}
          <p>
            {!done && view.status === 'pending' && (
              <>
                <a href={`/decide?decision=${asked === 'approved' ? 'rejected' : 'approved'}${location.hash}`}>{asked === 'approved' ? 'Reject instead' : 'Approve instead'}</a> ·{' '}
              </>
            )}
            <a href="/">Open the inbox</a>
          </p>
        </>
      )}
    </main>
  );
}
