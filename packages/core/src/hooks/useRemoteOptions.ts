import { useEffect, useState } from 'react';
import type { FieldOption } from '../types/schema';
import { normalizeOptions } from '../utils/options';
import { useKraftFormContext } from '../context/KraftFormContext';

export interface RemoteOptionsMapping {
  /** Property holding each item's value. Default `value`. */
  valueField?: string;
  /** Property holding each item's label. Default `label`. */
  labelField?: string;
  /** Dot path to the array inside the response, e.g. `data.items`. */
  itemsPath?: string;
}

interface RemoteState {
  options: FieldOption[] | null;
  loading: boolean;
  error: string | null;
}

function readPath(data: unknown, path?: string): unknown {
  if (!path) return data;
  return path.split('.').reduce<unknown>(
    (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
    data
  );
}

export function mapRemoteOptions(data: unknown, mapping: RemoteOptionsMapping = {}): FieldOption[] {
  const list = readPath(data, mapping.itemsPath);
  if (!Array.isArray(list)) return [];
  const valueField = mapping.valueField || 'value';
  const labelField = mapping.labelField || 'label';
  return normalizeOptions(
    list.map((item) =>
      item && typeof item === 'object'
        ? {
            value: (item as Record<string, unknown>)[valueField] as FieldOption['value'],
            label: String((item as Record<string, unknown>)[labelField] ?? (item as Record<string, unknown>)[valueField] ?? ''),
          }
        : item
    )
  );
}

/**
 * Options loaded from `optionsUrl`, mapped with `optionsMapping`.
 *
 * The designer offered "External Data URL" and a field mapping for every
 * choice field, and nothing ever fetched them. When no URL is set this
 * returns the static options unchanged.
 *
 * The URL goes through the form's fetch policy (see `security/fetch`): the
 * page's own origin, or a host in `allowedApiHosts`; never `javascript:` or
 * `data:`. Fields sharing a list (a country select in billing and shipping)
 * fetch it once while the response is fresh.
 */
export function useRemoteOptions(
  staticOptions: unknown,
  optionsUrl?: unknown,
  mapping?: RemoteOptionsMapping
): { options: FieldOption[]; loading: boolean; error: string | null } {
  const { schemaFetch } = useKraftFormContext();
  const { url, refused } = schemaFetch.check(optionsUrl);
  const [state, setState] = useState<RemoteState>({ options: null, loading: Boolean(url), error: null });
  const { valueField, labelField, itemsPath } = mapping ?? {};

  useEffect(() => {
    if (!url) {
      setState({ options: null, loading: false, error: null });
      return;
    }
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    schemaFetch
      .json(url)
      .then((data) => {
        if (!cancelled) {
          setState({ options: mapRemoteOptions(data, { valueField, labelField, itemsPath }), loading: false, error: null });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setState({ options: null, loading: false, error: err instanceof Error ? err.message : 'Could not load options' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [url, valueField, labelField, itemsPath, schemaFetch]);

  return {
    options: state.options ?? normalizeOptions(staticOptions),
    loading: state.loading,
    // A URL the policy refuses says so rather than quietly showing the static list.
    error: refused ?? state.error,
  };
}
