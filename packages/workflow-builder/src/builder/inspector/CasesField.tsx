/**
 * A Switch's cases when it matches by conditions: each case a
 * label, whether every condition or any one must match, and its condition
 * rows. The first case that matches wins; each becomes an output, and Other
 * always follows. Loaded when a Switch that matches by conditions opens.
 */
import { useEffect, useRef } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { FieldWrapper } from '@kraftwizard/forms-components';
import type { Condition } from '@kraftwizard/workflow-core';
import { addMessages } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { useBuilder } from '../context';
import { blank, ConditionRows } from './fields';
import { casesMessages } from './CasesField.messages';

addMessages(casesMessages);

/** One case, as `logic.switch` keeps it in `rules`. */
interface Case {
  label?: string;
  logic?: 'all' | 'any';
  conditions?: Condition[];
}

const fresh = (): Case => ({ label: '', logic: 'all', conditions: [blank()] });

export function CasesField({ field, value, onChange, onBlur, error, disabled, readOnly }: FieldComponentProps) {
  const { t } = useBuilder();
  const cases: Case[] = Array.isArray(value) && value.length ? (value as Case[]) : [fresh()];
  const off = disabled || readOnly;
  const box = useRef<HTMLDivElement>(null);
  const focusCase = useRef<number | null>(null);

  useEffect(() => {
    const i = focusCase.current;
    if (i == null || !box.current) return;
    focusCase.current = null;
    box.current.querySelectorAll<HTMLElement>('[data-case-label]')[i]?.focus();
  });

  const set = (next: Case[]) => onChange(next);
  const patch = (i: number, p: Partial<Case>) => set(cases.map((c, k) => (k === i ? { ...c, ...p } : c)));

  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} asGroup>
      {(a11y) => (
        <div className="kwwb-cases" role="group" aria-labelledby={a11y.labelId} aria-describedby={a11y.inputProps['aria-describedby']} id={a11y.inputId} ref={box}>
          {cases.map((c, i) => {
            const name = t('cases.case', { n: i + 1 });
            return (
              <div key={i} className="kwwb-case" role="group" aria-label={c.label?.trim() || name}>
                <div className="kwwb-case-head">
                  <input
                    className="kwf-input kwwb-cond-input"
                    data-case-label=""
                    value={c.label ?? ''}
                    placeholder={name}
                    aria-label={t('cases.name', { n: i + 1 })}
                    disabled={off}
                    onChange={(e) => patch(i, { label: e.target.value })}
                    onBlur={onBlur}
                  />
                  <select
                    className="kwf-input kwwb-cond-input"
                    value={c.logic === 'any' ? 'any' : 'all'}
                    aria-label={t('cases.match', { n: i + 1 })}
                    disabled={off}
                    onChange={(e) => patch(i, { logic: e.target.value === 'any' ? 'any' : 'all' })}
                    onBlur={onBlur}
                  >
                    <option value="all">{t('cases.all')}</option>
                    <option value="any">{t('cases.any')}</option>
                  </select>
                  <button
                    type="button"
                    className="kwwb-cond-del"
                    aria-label={t('cases.remove', { n: i + 1 })}
                    disabled={off}
                    onClick={() => {
                      const next = cases.filter((_, k) => k !== i);
                      focusCase.current = Math.max(0, Math.min(i, next.length - 1));
                      set(next.length ? next : [fresh()]);
                    }}
                  >
                    <Icon name="x" className="kw-i-sm" />
                  </button>
                </div>
                <ConditionRows
                  rows={Array.isArray(c.conditions) && c.conditions.length ? c.conditions : [blank()]}
                  set={(conditions) => patch(i, { conditions })}
                  onBlur={onBlur}
                  join={c.logic === 'any' ? t('cond.or') : t('cond.and')}
                  off={off}
                  prefix={name}
                />
              </div>
            );
          })}
          {off ? null : (
            <button
              type="button"
              className="kwwb-cond-add"
              onClick={() => {
                focusCase.current = cases.length;
                set([...cases, fresh()]);
              }}
            >
              <Icon name="plus" className="kw-i-sm" />
              {t('cases.add')}
            </button>
          )}
        </div>
      )}
    </FieldWrapper>
  );
}
