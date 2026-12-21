import { useId, useState } from 'react';
import type { ComputedSpec, FieldDefinition } from '@kraftwizard/forms-core';
import { componentRegistry } from '@kraftwizard/forms-core';
import { useBuilderStore } from '../store';
import { useWorksheetT } from '../i18n/worksheet';
import { ExpressionInput, schemaPathOf } from './ExpressionInput';

/** Sensitive by their type: core treats them so whatever `sensitive` says. */
const SENSITIVE_TYPES = new Set(['password', 'signature']);

/**
 * A field's calculation and whether it holds personal data: `computed`, with
 * its formula and `blankWhen`, `displayOnly`, and `sensitive`. The schema had
 * them and the designer had no control for any, so a calculated field could
 * only be written by hand. A chunk of its own, loaded with the Main tab.
 */
export function CalculationEditor({
  field,
  onUpdate,
  onPropsUpdate,
}: {
  field: FieldDefinition;
  onUpdate: (updates: Partial<FieldDefinition>) => void;
  onPropsUpdate: (updates: Record<string, unknown>) => void;
}) {
  const t = useWorksheetT();
  const id = useId();
  const fields = useBuilderStore((state) => state.schema.fields);
  const computed = field.computed;
  const declaresDisplay = componentRegistry.get(field.type)?.properties?.some((spec) => spec.key === 'displayOnly');
  const set = (updates: Partial<ComputedSpec>) => onUpdate({ computed: { ...computed, ...updates } as ComputedSpec });

  return (
    <div className="kwf-properties-section">
      <div className="kwf-properties-section-header">{t('calc.title')}</div>
      <div className="kwf-properties-field">
        <label className="kwf-properties-checkbox">
          <input type="checkbox" checked={Boolean(computed)} onChange={(e) => onUpdate({ computed: e.target.checked ? { expression: '' } : undefined })} />
          <span>{t('calc.on')}</span>
        </label>
      </div>
      {computed ? (
        <>
          <div className="kwf-properties-field">
            <label htmlFor={`${id}formula`} className="kwf-properties-label">
              {t('calc.formula')}
            </label>
            {typeof computed.expression === 'string' ? (
              <ExpressionInput
                id={`${id}formula`}
                value={computed.expression}
                onChange={(expression) => set({ expression })}
                path={`${schemaPathOf(fields, field.id)}.computed.expression`}
                placeholder={t('calc.formulaPh')}
              />
            ) : (
              <p className="text-xs text-[var(--kwfb-text-muted)]">{t('calc.inCode')}</p>
            )}
          </div>
          <BlankWhen items={computed.blankWhen ?? []} onChange={(items) => set({ blankWhen: items.length ? items : undefined })} />
          {declaresDisplay ? (
            <div className="kwf-properties-field">
              <label className="kwf-properties-checkbox">
                <input
                  type="checkbox"
                  checked={Boolean(field.props?.displayOnly)}
                  onChange={(e) => onPropsUpdate({ displayOnly: e.target.checked || undefined })}
                />
                <span>{t('calc.display')}</span>
              </label>
            </div>
          ) : null}
        </>
      ) : null}
      <div className="kwf-properties-field">
        <label className="kwf-properties-checkbox">
          <input
            type="checkbox"
            checked={Boolean(field.sensitive) || SENSITIVE_TYPES.has(field.type)}
            disabled={SENSITIVE_TYPES.has(field.type)}
            onChange={(e) => onUpdate({ sensitive: e.target.checked || undefined })}
          />
          <span>{t('calc.sensitive')}</span>
        </label>
        <p className="kwf-properties-hint text-xs text-[var(--kwfb-text-muted)] mt-1">{t('calc.sensitiveHint')}</p>
      </div>
    </div>
  );
}

/** `blankWhen`, as a list in one box: kept as typed, and written as a list. */
function BlankWhen({ items, onChange }: { items: string[]; onChange: (items: string[]) => void }) {
  const t = useWorksheetT();
  const id = useId();
  const written = items.join(', ');
  const [draft, setDraft] = useState(written);
  const parse = (text: string) => text.split(',').map((item) => item.trim()).filter(Boolean);
  // Changed elsewhere, by an undo say: what the box says follows.
  if (parse(draft).join(', ') !== written) setDraft(written);
  return (
    <div className="kwf-properties-field">
      <label htmlFor={id} className="kwf-properties-label">
        {t('calc.blankWhen')}
      </label>
      <input
        id={id}
        type="text"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          onChange(parse(e.target.value));
        }}
        placeholder={t('calc.blankPh')}
        spellCheck={false}
        className="kwf-properties-input"
      />
      <p className="kwf-properties-hint text-xs text-[var(--kwfb-text-muted)] mt-1">{t('calc.blankHint')}</p>
    </div>
  );
}
