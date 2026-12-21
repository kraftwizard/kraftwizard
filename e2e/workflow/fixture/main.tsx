/**
 * The page the workflow specs drive: the editor alone, with a small workflow
 * and an `onSave` the specs control through `window.fixture`. `?theme=dark`
 * opens it dark, `?publish=1` adds the toolbar's Publish, and `?locale=es`
 * opens it in that language. `?inspector=1` shows the run inspector on a
 * failed run instead, with every action in its header.
 */
import { StrictMode, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { RunInspector, WorkflowBuilder } from '@kraftwizard/workflow-builder';
import type { SaveConflict } from '@kraftwizard/workflow-builder';
import '@kraftwizard/workflow-builder/styles.css';
import './fixture.css';
import { failedRun, smallWorkflow, type FixtureControl } from './control';

declare global {
  interface Window {
    fixture: FixtureControl;
  }
}

const query = new URLSearchParams(location.search);
const theme = query.get('theme') === 'dark' ? 'dark' : 'light';
const locale = (query.get('locale') ?? 'en') as 'en' | 'es';
document.documentElement.dataset.theme = theme;

const fixture: FixtureControl = { nextSave: 'ok', saves: [], release: () => undefined, publishes: [] };
window.fixture = fixture;

function Inspector() {
  return (
    <main>
      <h1>Run</h1>
      <RunInspector
        run={failedRun()}
        definition={smallWorkflow()}
        theme={theme}
        locale={locale}
        height="calc(100vh - 96px)"
        onRetry={() => undefined}
        onRerun={() => undefined}
        onUseInput={() => undefined}
      />
    </main>
  );
}

function Page() {
  const revision = useRef(1);
  return (
    <main>
      <h1>Automations</h1>
      {/* The editor's panel headings are h3s, under the host's own h1 and h2. */}
      <h2>Greet a lead</h2>
      <WorkflowBuilder
        definition={smallWorkflow()}
        revision={revision.current}
        chrome="full"
        theme={theme}
        locale={locale}
        height="calc(100vh - 96px)"
        sampleInput={{}}
        {...(query.has('publish') ? { onPublish: async (_: unknown, { note }: { note?: string }) => void fixture.publishes.push(note ?? '') } : {})}
        onSave={(definition, { baseRevision, force }) => {
          fixture.saves.push({ definition: structuredClone(definition), baseRevision, force });
          const mode = force ? 'ok' : fixture.nextSave;
          fixture.nextSave = 'ok';
          if (mode === 'conflict') {
            const theirs = { ...smallWorkflow(), name: 'Their version' };
            return Promise.reject({ conflict: true, theirs, revision: revision.current + 1, by: 'Grace', at: new Date().toISOString() } satisfies SaveConflict);
          }
          const answer = () => ({ revision: ++revision.current });
          if (mode === 'hold') return new Promise((resolve) => (fixture.release = () => resolve(answer())));
          return Promise.resolve(answer());
        }}
      />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {query.has('inspector') ? <Inspector /> : <Page />}
  </StrictMode>
);
