'use client';

import type { MutableRefObject } from 'react';
import { RunInspector, RunList, WorkflowBuilder, type RunInspectorProps, type RunListHandle, type RunListProps, type WorkflowBuilderHandle, type WorkflowBuilderProps } from '@kraftwizard/workflow-builder';
// The editor's stylesheet, as `@kraftwizard/workflow-builder/styles.css` ships
// it: `npm run styles` builds it from the sources before `dev` and `build`.
import '../../../../workflow-builder/dist/styles.css';

/**
 * The real components, loaded on the pages that show them (lazy.tsx). A
 * page reaches each one's handle through `handle`, a plain prop, because a
 * lazily loaded component can't take a `ref`.
 */
export function Editor({ handle, ...props }: WorkflowBuilderProps & { handle?: MutableRefObject<WorkflowBuilderHandle | null> }) {
  return (
    <WorkflowBuilder
      ref={(h) => {
        if (handle) handle.current = h;
      }}
      {...props}
    />
  );
}

export function Runs({ handle, ...props }: RunListProps & { handle?: MutableRefObject<RunListHandle | null> }) {
  return (
    <RunList
      ref={(h) => {
        if (handle) handle.current = h;
      }}
      {...props}
    />
  );
}

export function Inspector(props: RunInspectorProps) {
  return <RunInspector {...props} />;
}
