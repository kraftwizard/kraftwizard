import { useId } from 'react';
import type { FormDocument } from '@kraftwizard/forms-core';
import { useBuilderState } from '../store';
import { useWorksheetT, type WorksheetKey } from '../i18n/worksheet';

const PARTS: Array<[keyof FormDocument, WorksheetKey]> = [
  ['number', 'doc.number'],
  ['revision', 'doc.revision'],
  ['issued', 'doc.issued'],
  ['header', 'doc.header'],
  ['footer', 'doc.footer'],
];

/**
 * A controlled document's details, in the form's own settings: `document`
 * on the schema, its number, revision, issue, and a line above and below the
 * form. An emptied value takes its key away, and with none left so does
 * `document`. A chunk of its own, loaded when the form's settings show.
 */
export function DocumentEditor() {
  const { schema, updateSchema } = useBuilderState('schema', 'updateSchema');
  const t = useWorksheetT();
  const id = useId();
  const document: FormDocument = schema.document ?? {};
  const set = (key: keyof FormDocument, value: string) => {
    const next = { ...document };
    if (value) next[key] = value;
    else delete next[key];
    updateSchema({ document: Object.keys(next).length ? next : undefined }, `document:${key}`);
  };
  return (
    <div className="kwf-properties-section">
      <div className="kwf-properties-section-header">{t('doc.title')}</div>
      {PARTS.map(([key, label]) => (
        <div key={key} className="kwf-properties-field">
          <label htmlFor={`${id}${key}`} className="kwf-properties-label">
            {t(label)}
          </label>
          <input id={`${id}${key}`} type="text" value={document[key] ?? ''} onChange={(e) => set(key, e.target.value)} className="kwf-properties-input" />
        </div>
      ))}
    </div>
  );
}
