import { forwardRef, useEffect, useState } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { useEditable, useT } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { FieldWrapper } from '../internal/FieldWrapper';
import { CloseIcon } from '../internal/icons';

/**
 * One chosen file. `file` is the browser's File, for uploading: `JSON.stringify`
 * writes it as `{}`, so post files with `toFormData(values)` (or upload them
 * yourself) rather than as JSON.
 */
export interface FileInfo {
  name: string;
  size: number;
  type: string;
  file: File;
}

const UNITS: Record<string, number> = { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3 };

/**
 * A size limit in bytes: a number of bytes, or text with a unit ("5MB",
 * "500 KB"). `maxSize: "5MB"` used to be read as `Number("5MB")`, NaN, which
 * no file is larger than — so the limit never applied.
 */
export function parseByteSize(value: unknown, fallback: number): number {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : fallback;
  const match = typeof value === 'string' ? /^\s*(\d+(?:\.\d+)?)\s*(b|kb|mb|gb)?\s*$/i.exec(value) : null;
  if (!match) return fallback;
  const bytes = Number(match[1]) * UNITS[(match[2] ?? 'b').toLowerCase()];
  return bytes > 0 ? bytes : fallback;
}

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/** Whether `file` matches an `accept` list (`.pdf`, `image/*`, `application/pdf`). */
export function acceptsFile(file: { name: string; type: string }, accept?: string): boolean {
  if (!accept) return true;
  return accept
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .some((type) =>
      type.startsWith('.')
        ? file.name.toLowerCase().endsWith(type)
        : type.endsWith('/*')
          ? file.type.toLowerCase().startsWith(type.slice(0, -1))
          : file.type.toLowerCase() === type
    );
}

/**
 * Object URLs for image previews, revoked when no longer shown. Made and
 * revoked in one effect: made during render and revoked in an effect's
 * cleanup, they were revoked by StrictMode's extra cleanup in development
 * and the previews broke.
 */
/** The files of a field holding none. */
const NO_FILES: FileInfo[] = [];

function usePreviews(files: FileInfo[], enabled: boolean) {
  const [urls, setUrls] = useState<Array<string | null>>([]);
  useEffect(() => {
    const made = files.map((f) =>
      enabled && f.file instanceof Blob && f.type.startsWith('image/') && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(f.file)
        : null
    );
    // No new state when nothing changed: setting an equal-but-new array
    // re-rendered, and with a `files` that was new on every render the two
    // chased each other for ever and froze the page.
    setUrls((current) => (current.length === made.length && current.every((u, i) => u === made[i]) ? current : made));
    return () => made.forEach((u) => u && URL.revokeObjectURL(u));
  }, [files, enabled]);
  return urls;
}

/**
 * FileUploadField — pick or drop files; the value is `FileInfo[]`.
 *
 * `accept` and `maxSize` are checked in the browser only; check uploads on
 * the server too.
 *
 * - Keyboard-operable: the file input stays in the tab order (visually
 *   hidden) inside a `<label>` drop zone. It was `display: none` under a
 *   click-only `div`, so there was no way to upload without a mouse.
 * - Rejected files (too large, wrong type, over `maxFiles`) are listed with
 *   the reason. They were dropped with only a console warning.
 * - `showPreview` shows image thumbnails.
 */
export const FileUploadField = /* @__PURE__ */ forwardRef<HTMLInputElement, FieldComponentProps<FileInfo[]>>(
  function FileUploadField({ field, value, onChange, onBlur, error, disabled, readOnly }, ref) {
    // One empty list, not a new one each render: a value that is not a list
    // (`null` from a database record) re-ran the preview effect on every
    // render, which never stopped.
    const files = Array.isArray(value) ? value : NO_FILES;
    const [isDragging, setIsDragging] = useState(false);
    const [rejected, setRejected] = useState<string[]>([]);
    const { canEdit } = useEditable({ disabled, readOnly });
    const t = useT();
    const { accept, multiple = false, maxSize: maxSizeProp, maxFiles = 5, showPreview = false } = field.props || {};
    const maxSize = parseByteSize(maxSizeProp, 10 * 1024 * 1024);
    const limit = multiple ? Math.max(1, Number(maxFiles) || 1) : 1;
    const previews = usePreviews(files, Boolean(showPreview));

    const handleFiles = (list: FileList | null) => {
      if (!canEdit || !list || list.length === 0) return;
      const accepted: FileInfo[] = [];
      const problems: string[] = [];
      for (const file of Array.from(list)) {
        if (file.size > maxSize) problems.push(`${file.name}: larger than ${formatFileSize(maxSize)}`);
        else if (!acceptsFile(file, accept as string | undefined)) problems.push(`${file.name}: file type not allowed`);
        else accepted.push({ name: file.name, size: file.size, type: file.type, file });
      }
      const combined = multiple ? [...files, ...accepted] : accepted.slice(0, 1);
      if (combined.length > limit) {
        combined.slice(limit).forEach((f) => problems.push(`${f.name}: more than ${limit} files`));
      }
      setRejected(problems);
      onChange(combined.slice(0, limit));
    };

    return (
      <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly}>
        {(a11y) => (
          <div>
            <label
              htmlFor={a11y.inputId}
              onDragOver={(e) => {
                e.preventDefault();
                if (canEdit) setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
              className={cn(
                'kwf-dropzone block border-2 border-dashed rounded-lg p-6 text-center transition-colors focus-within:ring-2 focus-within:ring-kwf-primary',
                canEdit ? 'cursor-pointer' : 'cursor-not-allowed',
                isDragging ? 'border-kwf-primary bg-kwf-primary/5' : 'border-kwf-border hover:border-kwf-primary/50',
                disabled && 'opacity-50',
                error && 'border-kwf-error'
              )}
            >
              <input
                ref={ref}
                type="file"
                {...a11y.inputProps}
                accept={accept as string | undefined}
                multiple={Boolean(multiple)}
                disabled={!canEdit}
                onChange={(e) => {
                  handleFiles(e.target.files);
                  // Allow choosing the same file again after removing it.
                  e.target.value = '';
                }}
                onBlur={onBlur}
                className="kwf-sr-only"
              />
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-10 h-10 mx-auto mb-3 text-kwf-text-secondary" aria-hidden="true">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />
              </svg>
              <p className="text-sm text-kwf-text mb-1">{t('ui.chooseFile', 'Click to upload or drag and drop')}</p>
              <p className="text-xs text-kwf-text-secondary">
                {accept ? `${accept}` : t('ui.anyFileType', 'Any file type')} •{' '}
                {t('ui.maxFileSize', `Max ${formatFileSize(maxSize)}`, { size: formatFileSize(maxSize) })}
                {multiple ? ` • ${t('ui.maxFiles', `${limit} files`, { count: limit })}` : ''}
              </p>
            </label>

            {rejected.length ? (
              <ul className="mt-2 text-xs text-kwf-error-text space-y-0.5" role="alert">
                {rejected.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            ) : null}

            {files.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {files.map((file, index) => (
                  <li key={`${file.name}-${index}`} className="flex items-center gap-3 p-2 bg-kwf-surface rounded-lg">
                    {previews[index] ? (
                      <img src={previews[index]!} alt="" className="w-10 h-10 object-cover rounded" />
                    ) : (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5 text-kwf-text-secondary flex-shrink-0" aria-hidden="true">
                        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                      </svg>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-kwf-text truncate">{file.name}</p>
                      <p className="text-xs text-kwf-text-secondary">{formatFileSize(file.size)}</p>
                    </div>
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() => onChange(files.filter((_, i) => i !== index))}
                        className="kwf-icon-btn text-kwf-text-secondary hover:text-kwf-error-text transition-colors"
                        aria-label={`${t('ui.remove', 'Remove')} ${file.name}`}
                      >
                        <CloseIcon className="w-4 h-4" />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
      </FieldWrapper>
    );
  }
);

export default FileUploadField;
