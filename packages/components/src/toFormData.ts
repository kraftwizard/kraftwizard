import type { FileInfo } from './fields/FileUploadField';

const isFileInfo = (value: unknown): value is FileInfo =>
  typeof value === 'object' &&
  value !== null &&
  typeof Blob !== 'undefined' &&
  (value as { file?: unknown }).file instanceof Blob;

const isFileList = (value: unknown): value is FileInfo[] =>
  Array.isArray(value) && value.length > 0 && value.every(isFileInfo);

/**
 * `value` as JSON would write it — each file's details without the File —
 * with every file collected under its path: `lines.0.doc` for a file field
 * inside the first item of a repeater.
 */
function withoutFiles(value: unknown, path: string, files: Array<[string, File]>): unknown {
  if (isFileList(value)) {
    for (const info of value) files.push([path, info.file]);
    return value.map(({ name, size, type }) => ({ name, size, type }));
  }
  if (Array.isArray(value)) return value.map((item, index) => withoutFiles(item, `${path}.${index}`, files));
  if (value && typeof value === 'object' && !(typeof Blob !== 'undefined' && value instanceof Blob)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, withoutFiles(item, `${path}.${key}`, files)])
    );
  }
  return value;
}

/**
 * A form's submitted values as `FormData`, with the files themselves in it.
 *
 * A file field's value holds the browser's File objects, which
 * `JSON.stringify` writes as `{}`: posting the values as JSON drops every
 * file. Here a file field's files go under its name; a value that is text,
 * a number or true/false goes as text; anything else — a range, a list, a
 * repeater's items, with their files' details — as JSON, and a file inside a
 * repeater item under its item path (`lines.0.doc`). Empty values are left
 * out.
 *
 * ```ts
 * onSubmit: (values) => fetch('/api/apply', { method: 'POST', body: toFormData(values) })
 * ```
 */
export function toFormData(values: Record<string, unknown>, form: FormData = new FormData()): FormData {
  for (const [key, value] of Object.entries(values)) {
    if (value === null || value === undefined) continue;
    const files: Array<[string, File]> = [];
    const data = withoutFiles(value, key, files);
    if (!isFileList(value)) {
      form.append(key, typeof data === 'string' ? data : typeof data === 'object' ? JSON.stringify(data) : String(data));
    }
    for (const [path, file] of files) form.append(path, file);
  }
  return form;
}
