import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { FieldDefinition } from '@kraftwizard/forms-core';
import { useBuilderStoreApi, useBuilderState } from '../store';
import { cn } from '../utils';
import { fieldDisplayName, typeLabel } from './fieldNames';
import { elementFor, removeKeepingFocus } from './focus';
import { useT } from '../i18n';
import { nameProblem } from '../store/paths';

/** A row on screen, with what the arrow keys need to know about it. */
interface Row {
  id: string;
  parentId: string | null;
  hasChildren: boolean;
  expanded: boolean;
}

function visibleRows(fields: FieldDefinition[], collapsed: Set<string>, parentId: string | null = null, rows: Row[] = []) {
  for (const field of fields) {
    const hasChildren = Boolean(field.children?.length);
    const expanded = hasChildren && !collapsed.has(field.id);
    rows.push({ id: field.id, parentId, hasChildren, expanded });
    if (expanded) visibleRows(field.children!, collapsed, field.id, rows);
  }
  return rows;
}

/**
 * TreeView - hierarchical outline of the form.
 *
 * This was a single flat `.map` over `schema.fields`: it did not recurse into
 * containers, so nested fields were invisible, and it offered no way to act on
 * a field. It is now a real tree with expand/collapse, rename, duplicate and
 * delete, which is the fastest way to work on a deeply nested form.
 *
 * It follows the ARIA tree pattern: one row is in the tab order — the last
 * one focused, else the selected field, else the first — and the keys move
 * from there. Up and Down move between rows, Home and End to the ends, Right
 * opens a row and then enters it, Left closes it and then goes to its parent;
 * Enter or Space selects, F2 renames and Delete removes the focused row. No
 * row was focusable until something was selected, and there were no arrow
 * keys at all.
 */
export function TreeView({ className }: { className?: string }) {
  const { schema, selectedFieldId, selectField } = useBuilderState('schema', 'selectedFieldId', 'selectField');
  const t = useT();
  const store = useBuilderStoreApi();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const treeRef = useRef<HTMLDivElement>(null);

  const toggle = useCallback(
    (fieldId: string) =>
      setCollapsed((prev) => {
        const next = new Set(prev);
        if (next.has(fieldId)) next.delete(fieldId);
        else next.add(fieldId);
        return next;
      }),
    []
  );

  const rows = useMemo(() => visibleRows(schema.fields, collapsed), [schema.fields, collapsed]);

  // A new selection — on the canvas, say — becomes where Tab enters the tree.
  useEffect(() => setFocusedId(null), [selectedFieldId]);

  const onScreen = (id: string | null) => id !== null && rows.some((row) => row.id === id);
  const tabStop = onScreen(focusedId) ? focusedId : onScreen(selectedFieldId) ? selectedFieldId : (rows[0]?.id ?? null);

  const focusRow = (id: string | null | undefined) => {
    if (!id) return;
    setFocusedId(id);
    elementFor(treeRef.current, 'data-tree-id', id)?.focus();
  };

  const handleRowKeyDown = (e: ReactKeyboardEvent, fieldId: string) => {
    const index = rows.findIndex((row) => row.id === fieldId);
    const row = rows[index];
    if (!row) return;
    const act = (action: () => void) => {
      e.preventDefault();
      // The designer's own shortcuts act on the selection; these keys belong
      // to the focused row.
      e.stopPropagation();
      action();
    };
    switch (e.key) {
      case 'ArrowDown':
        return act(() => focusRow(rows[index + 1]?.id));
      case 'ArrowUp':
        return act(() => focusRow(rows[index - 1]?.id));
      case 'Home':
        return act(() => focusRow(rows[0]?.id));
      case 'End':
        return act(() => focusRow(rows[rows.length - 1]?.id));
      // Right opens and Left closes, mirrored right to left.
      case t.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight':
        return act(() => {
          if (row.hasChildren && !row.expanded) toggle(fieldId);
          else if (row.expanded) focusRow(rows[index + 1]?.id);
        });
      case t.dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft':
        return act(() => {
          if (row.expanded) toggle(fieldId);
          else focusRow(row.parentId);
        });
      case 'Enter':
      case ' ':
        return act(() => selectField(fieldId));
      case 'Delete':
      case 'Backspace':
        return act(() => removeKeepingFocus(store, fieldId, treeRef.current, 'data-tree-id'));
    }
  };
  // One function for the tree's life, calling the latest handler: rows are
  // memoised, so a keystroke in one field's label re-renders its row only.
  const keyDownRef = useRef(handleRowKeyDown);
  keyDownRef.current = handleRowKeyDown;
  const onRowKeyDown = useCallback((e: ReactKeyboardEvent, fieldId: string) => keyDownRef.current(e, fieldId), []);

  return (
    // Takes focus when the row that had it is deleted and none is left.
    <div ref={treeRef} className={cn('kwf-builder-tree', className)} tabIndex={-1}>
      {schema.fields.length === 0 ? (
        <p className="p-4 text-xs text-[var(--kwfb-text-muted)]">
          {t('tree.empty')}
        </p>
      ) : (
        <ul className="kwf-tree-list" role="tree" aria-label={t('tree.label')}>
          {schema.fields.map((field) => (
            <TreeNode
              key={field.id}
              field={field}
              depth={0}
              collapsed={collapsed}
              onToggle={toggle}
              selectedFieldId={selectedFieldId}
              tabStop={tabStop}
              onSelect={selectField}
              onFocusRow={setFocusedId}
              onRowKeyDown={onRowKeyDown}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

const TreeNode = memo(function TreeNode({
  field,
  depth,
  collapsed,
  onToggle,
  selectedFieldId,
  tabStop,
  onSelect,
  onFocusRow,
  onRowKeyDown,
}: {
  field: FieldDefinition;
  depth: number;
  collapsed: Set<string>;
  onToggle: (id: string) => void;
  selectedFieldId: string | null;
  tabStop: string | null;
  onSelect: (id: string) => void;
  onFocusRow: (id: string) => void;
  onRowKeyDown: (e: ReactKeyboardEvent, fieldId: string) => void;
}) {
  const { duplicateField, renameField } = useBuilderState('duplicateField', 'renameField');
  const t = useT();
  const store = useBuilderStoreApi();
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(field.name ?? '');
  const [problem, setProblem] = useState<string | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const rowId = useId();
  // Leaving the name box blurs it, which must not commit a second time.
  const renamingRef = useRef(false);

  const children = field.children ?? [];
  const hasChildren = children.length > 0;
  const isCollapsed = collapsed.has(field.id);
  const isSelected = selectedFieldId === field.id;

  const name = fieldDisplayName(field, t);
  const type = typeLabel(field.type, t);

  const startRename = () => {
    renamingRef.current = true;
    setDraft(field.name ?? '');
    setRenaming(true);
  };

  /**
   * Close the name box, keeping the edit unless it was cancelled. Enter on a
   * name the field cannot take keeps the box open with the reason; leaving
   * the box drops the edit.
   */
  const finishRename = (keep: boolean, refocus: boolean) => {
    if (!renamingRef.current) return;
    const next = draft.trim();
    const refused =
      keep && next !== (field.name ?? '')
        ? (nameProblem(store.getState().schema, field.id, next, t) ?? renameField(field.id, next))
        : null;
    if (refused && refocus) {
      setProblem(refused);
      return;
    }
    renamingRef.current = false;
    setRenaming(false);
    setProblem(null);
    setDraft(field.name ?? '');
    // The name box is going away; focus goes back to its row.
    if (refocus) rowRef.current?.focus();
  };

  return (
    <li role="none">
      <div
        ref={rowRef}
        role="treeitem"
        aria-label={name === type ? type : `${name}, ${type}`}
        aria-selected={isSelected}
        aria-expanded={hasChildren ? !isCollapsed : undefined}
        aria-level={depth + 1}
        tabIndex={tabStop === field.id ? 0 : -1}
        data-tree-id={field.id}
        className={cn(
          'kwf-tree-item flex items-center gap-1 px-2 py-1 text-xs cursor-pointer rounded',
          isSelected
            ? ''
            : 'text-[var(--kwfb-text-secondary)] hover:bg-[var(--kwfb-bg-hover)]'
        )}
        style={{ paddingInlineStart: `${depth * 12 + 8}px` }}
        onClick={() => onSelect(field.id)}
        onFocus={(e) => {
          if (e.target === e.currentTarget) onFocusRow(field.id);
        }}
        onKeyDown={(e) => {
          // Keys typed into the name box are its own.
          if (e.target !== e.currentTarget) return;
          if (e.key === 'F2') {
            e.preventDefault();
            startRename();
            return;
          }
          onRowKeyDown(e, field.id);
        }}
      >
        {hasChildren ? (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              onToggle(field.id);
            }}
            aria-label={t(isCollapsed ? 'tree.expand' : 'tree.collapse', { name })}
            className="shrink-0 w-4 h-4 flex items-center justify-center"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className={cn('w-3 h-3 transition-transform', isCollapsed && '-rotate-90')}
              aria-hidden="true"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        ) : (
          <span className="shrink-0 w-4" />
        )}

        {renaming ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setProblem(null);
            }}
            onBlur={() => finishRename(true, false)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') finishRename(true, true);
              if (e.key === 'Escape') finishRename(false, true);
            }}
            onClick={(e) => e.stopPropagation()}
            className="flex-1 min-w-0 bg-[var(--kwfb-bg-primary)] px-1 rounded text-xs"
            aria-label={t('tree.nameBox')}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? `${rowId}-name-problem` : undefined}
          />
        ) : (
          <>
            <span className="flex-1 min-w-0 truncate">{name}</span>
            <span className="shrink-0 opacity-50">{type}</span>
          </>
        )}

        {/* Pointer shortcuts; from the keyboard, F2 renames, Delete removes and
            Ctrl+D duplicates the selection. */}
        {!renaming && (
          <span className="kwf-tree-item-actions shrink-0 flex items-center gap-0.5">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                startRename();
              }}
              title={t('tree.renameTip')}
              aria-label={t('tree.rename', { name })}
              className="p-0.5 hover:opacity-100 opacity-60"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3" aria-hidden="true">
                <path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />
              </svg>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                duplicateField(field.id);
              }}
              title={t('card.duplicateTip')}
              aria-label={t('card.duplicate', { name })}
              className="p-0.5 hover:opacity-100 opacity-60"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3" aria-hidden="true">
                <rect x="9" y="9" width="13" height="13" rx="2" />
                <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
              </svg>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                const tree = rowRef.current?.closest<HTMLElement>('.kwf-builder-tree') ?? null;
                removeKeepingFocus(store, field.id, tree, 'data-tree-id');
              }}
              title={t('card.deleteTip')}
              aria-label={t('card.delete', { name })}
              className="p-0.5 hover:opacity-100 opacity-60 hover:text-red-400"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3" aria-hidden="true">
                <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2" />
              </svg>
            </button>
          </span>
        )}
      </div>

      {problem && (
        <p
          id={`${rowId}-name-problem`}
          role="alert"
          className="px-2 py-0.5 text-[10px] text-[var(--kwfb-error)]"
          style={{ paddingInlineStart: `${depth * 12 + 28}px` }}
        >
          {problem}
        </p>
      )}

      {hasChildren && !isCollapsed && (
        <ul role="group" className="kwf-tree-children">
          {children.map((child) => (
            <TreeNode
              key={child.id}
              field={child}
              depth={depth + 1}
              collapsed={collapsed}
              onToggle={onToggle}
              selectedFieldId={selectedFieldId}
              tabStop={tabStop}
              onSelect={onSelect}
              onFocusRow={onFocusRow}
              onRowKeyDown={onRowKeyDown}
            />
          ))}
        </ul>
      )}
    </li>
  );
});

export default TreeView;
