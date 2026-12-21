import React, { forwardRef, useCallback, useState, useRef, useEffect, type ReactNode } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { safeImageSrc, safeUrl, useEditable, useSanitizer, useT } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { sanitizeRichText } from '../internal/richTextSanitizer';
import { htmlToText } from '../internal/html';

type ToolId =
  | 'bold' | 'italic' | 'underline' | 'strike' | 'heading' | 'list' | 'orderedList'
  | 'link' | 'quote' | 'code' | 'image' | 'undo' | 'redo';

/**
 * What each tool does: the command it runs, the state that shows it pressed,
 * or the address it asks for.
 */
const TOOLS: Record<ToolId, { label: string; command?: [string, string?]; toggle?: string; asks?: 'link' | 'image' }> = {
  bold: { label: 'Bold (Ctrl+B)', command: ['bold'], toggle: 'bold' },
  italic: { label: 'Italic (Ctrl+I)', command: ['italic'], toggle: 'italic' },
  underline: { label: 'Underline (Ctrl+U)', command: ['underline'], toggle: 'underline' },
  strike: { label: 'Strikethrough', command: ['strikeThrough'], toggle: 'strikeThrough' },
  heading: { label: 'Heading', command: ['formatBlock', 'h2'] },
  list: { label: 'Bullet List', command: ['insertUnorderedList'], toggle: 'insertUnorderedList' },
  orderedList: { label: 'Numbered List', command: ['insertOrderedList'], toggle: 'insertOrderedList' },
  link: { label: 'Insert Link', asks: 'link' },
  quote: { label: 'Quote', command: ['formatBlock', 'blockquote'] },
  code: { label: 'Code Block', command: ['formatBlock', 'pre'] },
  image: { label: 'Insert Image', asks: 'image' },
  undo: { label: 'Undo', command: ['undo'] },
  redo: { label: 'Redo', command: ['redo'] },
};

const isTool = (id: string): id is ToolId => Object.prototype.hasOwnProperty.call(TOOLS, id);

/** A tool's icon. A function rather than a table of elements, so nothing renders until a toolbar does. */
function toolIcon(id: ToolId): ReactNode {
  const frame = (children: ReactNode) => (
    <svg className="kwf-richtext-toolbar-icon" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
  switch (id) {
    case 'bold':
      return frame(<><path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" /><path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" /></>);
    case 'italic':
      return frame(<><line x1="19" y1="4" x2="10" y2="4" /><line x1="14" y1="20" x2="5" y2="20" /><line x1="15" y1="4" x2="9" y2="20" /></>);
    case 'underline':
      return frame(<><path d="M6 3v7a6 6 0 0 0 12 0V3" /><line x1="4" y1="21" x2="20" y2="21" /></>);
    case 'strike':
      return frame(<><path d="M16 4H9a3 3 0 0 0-2.83 4" /><path d="M14 12a4 4 0 0 1 0 8H6" /><line x1="4" y1="12" x2="20" y2="12" /></>);
    case 'heading':
      return frame(<><path d="M4 12h8" /><path d="M4 18V6" /><path d="M12 6v12" /><path d="M15 6h5l-2 6 2 6h-5" /></>);
    case 'list':
      return frame(<><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></>);
    case 'orderedList':
      return frame(<><line x1="10" y1="6" x2="21" y2="6" /><line x1="10" y1="12" x2="21" y2="12" /><line x1="10" y1="18" x2="21" y2="18" /><path d="M4 6h1v4" /><path d="M4 10h2" /><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" /></>);
    case 'link':
      return frame(<><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>);
    case 'quote':
      return frame(<><path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2z" /><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2z" /></>);
    case 'code':
      return frame(<><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></>);
    case 'image':
      return frame(<><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></>);
    case 'undo':
      return frame(<><path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" /></>);
    case 'redo':
      return frame(<><path d="M21 7v6h-6" /><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7" /></>);
  }
}

/**
 * One toolbar button, defined once here. Defined inside the editor's render,
 * it was a new component type every render: React replaced every button
 * whenever the editor re-rendered — when it gained or lost focus — and the
 * button that had focus went with it. It acts on click, so Enter and Space
 * work; it used to act on mouse-down only.
 */
const ToolbarButton = /* @__PURE__ */ forwardRef<
  HTMLButtonElement,
  { label: string; pressed?: boolean; disabled: boolean; tabIndex: number; onRun: () => void; onFocus: () => void; children: ReactNode }
>(function ToolbarButton({ label, pressed, disabled, tabIndex, onRun, onFocus, children }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      tabIndex={tabIndex}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      className="kwf-richtext-toolbar-btn"
      // A mouse press would move the selection out of the editor.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onRun}
      onFocus={onFocus}
    >
      {children}
    </button>
  );
});

/**
 * RichTextField - Simple rich text editor using contentEditable
 * Note: For production, consider integrating Tiptap, Slate, or Quill
 *
 * Options come from `field.props` (see `RichTextProps` in @kraftwizard/forms-core).
 */
export function RichTextField({
  field,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  readOnly,
}: FieldComponentProps<string, 'richtext'>) {
  const {
    placeholder,
    minHeight = 150,
    maxHeight = 400,
    toolbar = ['bold', 'italic', 'underline', 'heading', 'list', 'orderedList', 'link', 'quote'],
  } = field.props ?? {};
  const editorRef = useRef<HTMLDivElement>(null);
  const [isFocused, setIsFocused] = useState(false);
  const { canEdit, editableProps } = useEditable({ disabled, readOnly });
  const t = useT();
  const appSanitize = useSanitizer();
  // Never trust stored or pasted HTML: the app's sanitizer when configured,
  // otherwise the built-in allow-list.
  const clean = (html: string) => sanitizeRichText(appSanitize ? appSanitize(html) : html);

  // Sync the editor from the form value, but never while the user is typing —
  // writing innerHTML mid-edit destroys the caret position.
  //
  // This was previously mount-only, so a form reset, a conditional setValue,
  // or loading a saved draft left the editor showing stale content.
  useEffect(() => {
    if (isFocused) return;
    const editor = editorRef.current;
    const next = clean((value as string) || '');
    if (editor && next !== editor.innerHTML) {
      editor.innerHTML = next;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, isFocused]);

  // Where the editor's selection was when it last had focus. A toolbar
  // reached by keyboard takes focus — and the selection with it — so each
  // command puts the selection back first.
  const savedRange = useRef<Range | null>(null);
  const saveSelection = () => {
    const selection = typeof window !== 'undefined' ? window.getSelection() : null;
    if (selection?.rangeCount && editorRef.current?.contains(selection.anchorNode)) {
      savedRange.current = selection.getRangeAt(0).cloneRange();
    }
  };

  // Which toggles the selection is in, for each button's aria-pressed.
  const [pressed, setPressed] = useState<Record<string, boolean>>({});
  const updatePressed = useCallback(() => {
    const next: Record<string, boolean> = {};
    for (const tool of Object.values(TOOLS)) {
      if (!tool.toggle) continue;
      try {
        next[tool.toggle] = document.queryCommandState(tool.toggle);
      } catch {
        next[tool.toggle] = false;
      }
    }
    setPressed((prev) => (Object.keys(next).every((k) => prev[k] === next[k]) ? prev : next));
  }, []);
  useEffect(() => {
    const onSelectionChange = () => {
      const selection = window.getSelection();
      if (selection?.anchorNode && editorRef.current?.contains(selection.anchorNode)) updatePressed();
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [updatePressed]);

  const execCommand = (command: string, value?: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const range = savedRange.current;
    const selection = window.getSelection();
    if (range && selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
    document.execCommand(command, false, value);
    handleInput();
    updatePressed();
  };

  const handleInput = () => {
    if (editorRef.current && canEdit) {
      const html = clean(editorRef.current.innerHTML);
      // Typing and deleting leaves `<br>` or `<p><br></p>` behind, which is
      // not blank, so a required editor that looked empty passed. Markup with
      // no text (and no image or rule) is stored as empty.
      onChange?.(htmlToText(html) || /<(img|hr)\b/i.test(html) ? html : '');
    }
  };

  /** Pasted HTML is cleaned before it enters the document. */
  const handlePaste = (e: React.ClipboardEvent) => {
    if (!canEdit) return;
    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    if (html) document.execCommand('insertHTML', false, clean(html));
    else document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
    handleInput();
  };

  // Tab is left alone: capturing it to insert spaces trapped keyboard users
  // inside the editor with no way to leave (WCAG 2.1.2).
  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Keyboard shortcuts
    if (e.ctrlKey || e.metaKey) {
      switch (e.key) {
        case 'b':
          e.preventDefault();
          execCommand('bold');
          break;
        case 'i':
          e.preventDefault();
          execCommand('italic');
          break;
        case 'u':
          e.preventDefault();
          execCommand('underline');
          break;
      }
    }
  };

  // The toolbar is one tab stop; the arrow keys, Home and End move along it.
  const tools = (toolbar as string[]).filter((id) => id === 'divider' || isTool(id));
  const buttonIds = tools.filter(isTool);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [current, setCurrent] = useState(0);
  const moveAlongToolbar = (e: React.KeyboardEvent) => {
    const index = buttonRefs.current.findIndex((button) => button === e.target);
    if (index < 0) return;
    const last = buttonIds.length - 1;
    const next =
      e.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : e.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : null;
    if (next === null) return;
    e.preventDefault();
    setCurrent(next);
    buttonRefs.current[next]?.focus();
  };

  // Addresses are asked for in the toolbar. `window.prompt` blocked the page,
  // could not be styled or translated, and is unavailable in some embeds.
  const [asking, setAsking] = useState<null | 'link' | 'image'>(null);
  const [address, setAddress] = useState('');
  const [addressProblem, setAddressProblem] = useState(false);
  const closeAsking = (refocus: boolean) => {
    setAsking(null);
    setAddress('');
    setAddressProblem(false);
    if (refocus) buttonRefs.current[current]?.focus();
  };
  const applyAddress = () => {
    const safe = asking === 'image' ? safeImageSrc(address.trim()) : safeUrl(address.trim());
    if (!safe) {
      setAddressProblem(true);
      return;
    }
    const kind = asking;
    closeAsking(false);
    execCommand(kind === 'image' ? 'insertImage' : 'createLink', safe);
  };

  const runTool = (id: ToolId) => {
    if (!canEdit) return;
    const tool = TOOLS[id];
    if (tool.asks) {
      saveSelection();
      setAddressProblem(false);
      setAsking(tool.asks);
    } else if (tool.command) {
      execCommand(tool.command[0], tool.command[1]);
    }
  };

  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} className="kwf-richtext-field" asGroup>
      {(a11y) => (
        <div
          className={cn(
            'kwf-richtext-container',
            isFocused && 'kwf-richtext-focused',
            disabled && 'kwf-disabled',
            error && 'kwf-error'
          )}
        >
          <div
            className="kwf-richtext-toolbar"
            role="toolbar"
            aria-label={t('richText.formatting', 'Formatting')}
            aria-controls={a11y.inputId}
            onKeyDown={moveAlongToolbar}
          >
            {tools.map((id, idx) => {
              if (!isTool(id)) return <span key={idx} className="kwf-richtext-toolbar-divider" />;
              const index = buttonIds.indexOf(id);
              const toggle = TOOLS[id].toggle;
              return (
                <ToolbarButton
                  key={idx}
                  ref={(el) => {
                    buttonRefs.current[index] = el;
                  }}
                  label={t(`richText.${id}`, TOOLS[id].label)}
                  pressed={toggle ? Boolean(pressed[toggle]) : undefined}
                  disabled={!canEdit}
                  tabIndex={index === current ? 0 : -1}
                  onRun={() => runTool(id)}
                  onFocus={() => setCurrent(index)}
                >
                  {toolIcon(id)}
                </ToolbarButton>
              );
            })}
          </div>
          {asking ? (
            <div className="kwf-richtext-ask" role="group" aria-label={asking === 'image' ? t('richText.insertImage', 'Insert image') : t('richText.insertLink', 'Insert link')}>
              <input
                autoFocus
                type="url"
                className={cn('kwf-input', addressProblem && 'kwf-input-error')}
                aria-label={asking === 'image' ? t('richText.imageAddress', 'Image address') : t('richText.linkAddress', 'Link address')}
                aria-invalid={addressProblem || undefined}
                placeholder="https://"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setAddressProblem(false);
                }}
                onKeyDown={(e) => {
                  // Enter must not submit the form around the editor, nor
                  // Escape close a dialog around it.
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyAddress();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    closeAsking(true);
                  }
                }}
              />
              <button type="button" className="kwf-button kwf-button-primary text-xs px-2 py-1" onClick={applyAddress}>
                Add
              </button>
              <button type="button" className="kwf-button kwf-button-secondary text-xs px-2 py-1" onClick={() => closeAsking(true)}>
                Cancel
              </button>
              {addressProblem ? (
                <span className="kwf-error-message" role="alert">
                  Use a web address, such as https://example.com
                </span>
              ) : null}
            </div>
          ) : null}
          <div
            ref={editorRef}
            id={a11y.inputId}
            contentEditable={canEdit}
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-labelledby={a11y.labelId}
            aria-required={a11y.inputProps['aria-required']}
            aria-invalid={a11y.inputProps['aria-invalid']}
            aria-errormessage={a11y.inputProps['aria-errormessage']}
            aria-describedby={a11y.inputProps['aria-describedby']}
            {...editableProps}
            tabIndex={disabled ? -1 : 0}
            className="kwf-richtext-editor"
            style={{ minHeight, maxHeight }}
            onInput={handleInput}
            onPaste={handlePaste}
            onFocus={() => setIsFocused(true)}
            onBlur={() => {
              saveSelection();
              setIsFocused(false);
              onBlur?.();
            }}
            onKeyUp={saveSelection}
            onMouseUp={saveSelection}
            onKeyDown={handleKeyDown}
            data-placeholder={placeholder}
          />
        </div>
      )}
    </FieldWrapper>
  );
}

export default RichTextField;

