import type { FieldDefinition, TableColumn } from '@kraftwizard/forms-core';
import { useBuilderStore } from '../store';
import { useT } from '../i18n';
import { useWorksheetT, type WorksheetKey } from '../i18n/worksheet';
import { DuplicateNote, nextFree } from './editorParts';
import { ExpressionInput, schemaPathOf } from './ExpressionInput';

/**
 * A table's settings in the inspector: its columns, with who fills each and
 * how, its fixed rows and the headers above its columns. A chunk of its own,
 * loaded when a table is selected.
 *
 * What is left at its default isn't written: a column stays as it was until
 * the author changes it, and no empty key is left behind.
 */

const KINDS: Array<['entry' | 'readOnly' | 'computed', WorksheetKey]> = [
  ['entry', 'col.kind.entry'],
  ['readOnly', 'col.kind.readOnly'],
  ['computed', 'col.kind.computed'],
];
const TOTALS: Array<[string, WorksheetKey]> = [
  ['', 'col.total.none'],
  ['sum', 'col.total.sum'],
  ['avg', 'col.total.avg'],
  ['min', 'col.total.min'],
  ['max', 'col.total.max'],
  ['count', 'col.total.count'],
];

const RemoveIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3" aria-hidden="true">
    <path d="M18 6L6 18M6 6l12 12" />
  </svg>
);

/** A number box's value: `0` stays 0; nothing, or not a number, is no value. */
const numberFrom = (raw: string) => (raw === '' || Number.isNaN(Number(raw)) ? undefined : Number(raw));

export function TableColumnsEditor({
  columns,
  onChange,
  field,
}: {
  columns: TableColumn[];
  onChange: (columns: TableColumn[]) => void;
  field: FieldDefinition;
}) {
  const t = useWorksheetT();
  const shared = useT();
  const fields = useBuilderStore((state) => state.schema.fields);
  const at = schemaPathOf(fields, field.id);

  const addColumn = () => {
    const n = nextFree((i) => `col${i}`, columns.map((c) => c.id), columns.length + 1);
    onChange([...columns, { id: `col${n}`, header: t('col.new', { n }), type: 'text' }]);
  };

  /** Set a column's keys; a value at its default takes the key away. */
  const updateColumn = (index: number, updates: Partial<TableColumn>) => {
    const next: Record<string, unknown> = { ...columns[index], ...updates };
    for (const [key, value] of Object.entries(updates)) if (value === undefined || value === '' || value === false) delete next[key];
    onChange(columns.map((column, i) => (i === index ? (next as unknown as TableColumn) : column)));
  };

  const setKind = (index: number, kind: string) =>
    updateColumn(index, {
      kind: kind === 'entry' ? undefined : (kind as TableColumn['kind']),
      ...(kind !== 'computed' && { expression: undefined }),
      ...(kind !== 'entry' && { required: undefined }),
    });

  const ids = columns.map((c) => c.id).join(', ');

  return (
    <fieldset className="kwf-properties-list px-4 py-2 space-y-2">
      <legend className="kwf-properties-label">{t('col.legend')}</legend>
      {columns.map((col, index) => {
        const n = index + 1;
        const kind = col.kind ?? 'entry';
        const shownAsNumber = col.type === 'number' || kind === 'computed';
        return (
          <div key={index} className="p-2 bg-[var(--kwfb-bg-surface)] rounded space-y-1">
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={col.header}
                onChange={(e) => updateColumn(index, { header: e.target.value })}
                className="kwf-properties-input flex-1 text-xs"
                placeholder={t('col.headerPh')}
                aria-label={t('col.header', { n })}
              />
              <select
                value={col.type}
                onChange={(e) => updateColumn(index, { type: e.target.value as TableColumn['type'] })}
                className="kwf-properties-input w-20 text-xs"
                aria-label={t('col.type', { n })}
              >
                <option value="text">{t('col.text')}</option>
                <option value="number">{t('col.number')}</option>
                <option value="select">{t('col.select')}</option>
                <option value="checkbox">{t('col.checkbox')}</option>
                <option value="date">{t('col.date')}</option>
              </select>
              <button
                type="button"
                onClick={() => onChange(columns.filter((_, i) => i !== index))}
                className="p-1 text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-error)]"
                aria-label={shared('col.remove', { n })}
              >
                <RemoveIcon />
              </button>
            </div>
            <select value={kind} onChange={(e) => setKind(index, e.target.value)} className="kwf-properties-input text-xs" aria-label={t('col.kind', { n })}>
              {KINDS.map(([value, label]) => (
                <option key={value} value={value}>
                  {t(label)}
                </option>
              ))}
            </select>
            {kind === 'computed' ? (
              <ExpressionInput
                value={col.expression ?? ''}
                onChange={(expression) => updateColumn(index, { expression })}
                path={`${at}.props.columns[${index}].expression`}
                label={t('col.expression', { n })}
                placeholder={t('col.expressionPh')}
                hint={t('col.scope', { ids })}
              />
            ) : null}
            {kind === 'entry' ? (
              <label className="kwf-properties-checkbox text-xs">
                <input type="checkbox" checked={Boolean(col.required)} onChange={(e) => updateColumn(index, { required: e.target.checked })} />
                <span>{t('col.required', { n })}</span>
              </label>
            ) : null}
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={col.unit ?? ''}
                onChange={(e) => updateColumn(index, { unit: e.target.value })}
                className="kwf-properties-input flex-1 min-w-0 text-xs"
                placeholder={t('col.unitPh')}
                aria-label={t('col.unit', { n })}
              />
              {shownAsNumber ? (
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={col.decimals ?? ''}
                  onChange={(e) => updateColumn(index, { decimals: numberFrom(e.target.value) })}
                  className="kwf-properties-input w-20 text-xs"
                  placeholder={t('col.decimalsPh')}
                  aria-label={t('col.decimals', { n })}
                />
              ) : null}
              <select
                value={col.total ?? ''}
                onChange={(e) => updateColumn(index, { total: (e.target.value || undefined) as TableColumn['total'] })}
                className="kwf-properties-input flex-1 min-w-0 text-xs"
                aria-label={t('col.total', { n })}
              >
                {TOTALS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        );
      })}
      <button
        type="button"
        onClick={addColumn}
        className="w-full py-1.5 text-xs rounded border border-dashed border-[var(--kwfb-border)] text-[var(--kwfb-text-secondary)] hover:border-[var(--kwfb-accent)] hover:text-[var(--kwfb-accent)]"
      >
        {shared('col.add')}
      </button>
      <DuplicateNote what="columns" values={columns.map((c) => c.id)} />
    </fieldset>
  );
}

type Row = Record<string, unknown>;

/**
 * A table's fixed rows: a grid of rows by column, its cells the presets.
 * Computed columns have none to set. With no rows left the setting goes,
 * and the table takes rows as a person adds them again.
 */
export function TableRowsEditor({
  rows,
  columns,
  onChange,
}: {
  rows: Row[] | undefined;
  columns: TableColumn[];
  onChange: (rows: Row[] | undefined) => void;
}) {
  const t = useWorksheetT();
  const list = rows ?? [];
  const setCell = (index: number, column: TableColumn, value: unknown) => {
    const row: Row = { ...list[index] };
    if (value === undefined || value === '' || value === false) delete row[column.id];
    else row[column.id] = value;
    onChange(list.map((each, i) => (i === index ? row : each)));
  };

  return (
    <fieldset className="kwf-properties-list px-4 py-2 space-y-2">
      <legend className="kwf-properties-label">{t('rows.legend')}</legend>
      <p className="text-xs text-[var(--kwfb-text-muted)]">{t('rows.hint')}</p>
      {columns.length === 0 ? (
        <p className="text-xs text-[var(--kwfb-text-muted)]">{t('rows.noColumns')}</p>
      ) : (
        <>
          {list.length ? (
            <div className="kwf-table-grid">
              <table>
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="sr-only">{t('rows.rowHeader')}</span>
                    </th>
                    {columns.map((column) => (
                      <th key={column.id} scope="col">
                        {column.header}
                        {column.kind === 'readOnly' ? <small>{t('rows.readOnly')}</small> : null}
                        {column.kind === 'computed' ? <small>{t('rows.computed')}</small> : null}
                      </th>
                    ))}
                    <th scope="col">
                      <span className="sr-only">{t('rows.actions')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((row, index) => {
                    const n = index + 1;
                    return (
                      <tr key={index}>
                        <th scope="row">{n}</th>
                        {columns.map((column) => {
                          const label = t('rows.cell', { n, column: column.header });
                          const value = row[column.id];
                          return (
                            <td key={column.id}>
                              {column.kind === 'computed' ? (
                                <span aria-label={label}>{'—'}</span>
                              ) : column.type === 'checkbox' ? (
                                <input type="checkbox" checked={Boolean(value)} aria-label={label} onChange={(e) => setCell(index, column, e.target.checked)} />
                              ) : (
                                <input
                                  type={column.type === 'number' ? 'number' : 'text'}
                                  value={value === undefined || value === null ? '' : String(value)}
                                  aria-label={label}
                                  onChange={(e) => setCell(index, column, column.type === 'number' ? numberFrom(e.target.value) : e.target.value)}
                                  className="kwf-properties-input text-xs"
                                />
                              )}
                            </td>
                          );
                        })}
                        <td>
                          <button
                            type="button"
                            onClick={() => {
                              const rest = list.filter((_, i) => i !== index);
                              onChange(rest.length ? rest : undefined);
                            }}
                            className="p-1 text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-error)]"
                            aria-label={t('rows.remove', { n })}
                          >
                            <RemoveIcon />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => onChange([...list, {}])}
            className="w-full py-1.5 text-xs rounded border border-dashed border-[var(--kwfb-border)] text-[var(--kwfb-text-secondary)] hover:border-[var(--kwfb-accent)] hover:text-[var(--kwfb-accent)]"
          >
            {t('rows.add')}
          </button>
        </>
      )}
    </fieldset>
  );
}

interface Group {
  header: string;
  span?: number;
  rowSpan?: number;
}
type Groups = Group[] | Group[][];

/** One row of headers or several, always as a list of rows here. */
const levelsOf = (groups: Groups | undefined): Group[][] => {
  if (!Array.isArray(groups) || groups.length === 0) return [];
  return Array.isArray(groups[0]) ? (groups as Group[][]) : [groups as Group[]];
};

/**
 * The headers above a table's columns: a row of them, or several. One row is
 * written as a plain list, as a hand-written schema has it, and with none
 * the setting goes.
 */
export function TableGroupsEditor({
  groups,
  columns,
  onChange,
}: {
  groups: Groups | undefined;
  columns: TableColumn[];
  onChange: (groups: Groups | undefined) => void;
}) {
  const t = useWorksheetT();
  const levels = levelsOf(groups);
  const write = (next: Group[][]) => {
    const kept = next.filter((level) => level.length);
    onChange(kept.length === 0 ? undefined : kept.length === 1 ? kept[0] : kept);
  };
  const setGroup = (level: number, index: number, updates: Partial<Group>) => {
    const group: Group = { ...levels[level][index], ...updates };
    if (!group.span || group.span <= 1) delete group.span;
    if (!group.rowSpan || group.rowSpan <= 1) delete group.rowSpan;
    write(levels.map((each, l) => (l === level ? each.map((g, i) => (i === index ? group : g)) : each)));
  };

  return (
    <fieldset className="kwf-properties-list px-4 py-2 space-y-2">
      <legend className="kwf-properties-label">{t('groups.legend')}</legend>
      <p className="text-xs text-[var(--kwfb-text-muted)]">{t('groups.hint')}</p>
      {levels.map((level, l) => {
        const spans = level.reduce((sum, group) => sum + Math.max(1, group.span ?? 1), 0);
        return (
          <div key={l} role="group" aria-label={t('groups.level', { n: l + 1 })} className="p-2 bg-[var(--kwfb-bg-surface)] rounded space-y-1">
            {level.map((group, index) => {
              const name = t('groups.group', { level: l + 1, n: index + 1 });
              return (
                <div key={index} className="flex items-center gap-1">
                  <input
                    type="text"
                    value={group.header}
                    onChange={(e) => setGroup(l, index, { header: e.target.value })}
                    className="kwf-properties-input flex-1 min-w-0 text-xs"
                    placeholder={t('col.headerPh')}
                    aria-label={t('groups.header', { name })}
                  />
                  <input
                    type="number"
                    min={1}
                    value={group.span ?? 1}
                    onChange={(e) => setGroup(l, index, { span: numberFrom(e.target.value) })}
                    className="kwf-properties-input w-14 text-xs"
                    title={t('groups.span', { name })}
                    aria-label={t('groups.span', { name })}
                  />
                  <input
                    type="number"
                    min={1}
                    value={group.rowSpan ?? 1}
                    onChange={(e) => setGroup(l, index, { rowSpan: numberFrom(e.target.value) })}
                    className="kwf-properties-input w-14 text-xs"
                    title={t('groups.rowSpan', { name })}
                    aria-label={t('groups.rowSpan', { name })}
                  />
                  <button
                    type="button"
                    onClick={() => write(levels.map((each, i) => (i === l ? each.filter((_, g) => g !== index) : each)))}
                    className="p-1 text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-error)]"
                    aria-label={t('groups.remove', { name })}
                  >
                    <RemoveIcon />
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => write(levels.map((each, i) => (i === l ? [...each, { header: t('groups.new') }] : each)))}
              className="kwf-cond-add"
            >
              {t('groups.add')}
            </button>
            {spans > columns.length ? <p className="kwf-tr-flag">{t('groups.over', { n: spans, m: columns.length })}</p> : null}
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => write([...levels, [{ header: t('groups.new') }]])}
        className="w-full py-1.5 text-xs rounded border border-dashed border-[var(--kwfb-border)] text-[var(--kwfb-text-secondary)] hover:border-[var(--kwfb-accent)] hover:text-[var(--kwfb-accent)]"
      >
        {t('groups.addLevel')}
      </button>
    </fieldset>
  );
}
