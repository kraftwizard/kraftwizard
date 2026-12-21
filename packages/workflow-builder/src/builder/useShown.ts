import { useMemo } from 'react';
import { migrate, type StepRegistry, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { useBuilder, useEditor, useUi } from './context';
import type { VersionInfo } from './types';

const cache = new WeakMap<VersionInfo, WorkflowDefinition>();

/** A published version's definition in the current format, for showing it read-only. */
export function versionDefinition(v: VersionInfo, registry: StepRegistry): WorkflowDefinition {
  let d = cache.get(v);
  if (!d) {
    try {
      d = migrate(v.definition, registry).definition;
    } catch {
      // A version newer than this editor understands: show what it can.
      d = { ...v.definition, nodes: v.definition?.nodes ?? [], edges: v.definition?.edges ?? [] };
    }
    cache.set(v, d);
  }
  return d;
}

/**
 * The definition the canvas and outline show: a version opened from the
 * Versions panel while one is, otherwise the draft.
 */
export function useShownDefinition(): WorkflowDefinition {
  const { registry } = useBuilder();
  const draft = useEditor((s) => s.definition);
  const viewing = useUi((s) => s.viewing);
  return useMemo(() => (viewing ? versionDefinition(viewing, registry) : draft), [viewing, draft, registry]);
}
