import { createRoot } from 'react-dom/client';
import { useRef, useState } from 'react';
import { WorkflowBuilder, type WorkflowBuilderHandle } from '@kraftwizard/workflow-builder';
import '@kraftwizard/workflow-builder/styles.css';
import { leadRouting } from '../src/test/fixtures';

function App() {
  const ref = useRef<WorkflowBuilderHandle>(null);
  const [revision, setRevision] = useState(1);
  const params = new URLSearchParams(location.search);
  return (
    <WorkflowBuilder
      ref={ref}
      definition={params.has('empty') ? undefined : leadRouting()}
      chrome="full"
      height="calc(100vh - 32px)"
      locale={params.get('locale') === 'es' ? 'es' : 'en'}
      theme={(params.get('theme') as 'light' | 'dark') ?? 'inherit'}
      sampleInput={{ name: 'Ada Lovelace', email: 'ada@acme.com', company: 'Acme' }}
      revision={revision}
      onSave={async () => {
        setRevision((r) => r + 1);
        return { revision: revision + 1 };
      }}
      onPublish={async () => ({ version: 2 })}
    />
  );
}

createRoot(document.getElementById('root')!).render(<App />);
