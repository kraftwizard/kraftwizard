import type { FieldComponentProps } from '@kraftwizard/forms-core';
import {
  sameOptionValue,
  useEditable,
  useRemoteOptions,
  useT,
  type RemoteOptionsMapping,
} from '@kraftwizard/forms-core';
import { FieldWrapper } from '../internal/FieldWrapper';
import { cn } from '../utils';

/**
 * CheckboxGroupField — several choices from visible options.
 *
 * The value is an array of the chosen options' own values, typed as the
 * options declare them (they were stringified). Read-only is enforced here:
 * browsers ignore `readonly` on checkboxes.
 */
export function CheckboxGroupField({
  field,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  readOnly,
}: FieldComponentProps<unknown[], 'checkboxGroup'>) {
  const { options, optionsUrl, optionsMapping, layout = 'vertical', columns = 2, showSelectAll = false } =
    field.props ?? {};
  const { options: resolved } = useRemoteOptions(options, optionsUrl, optionsMapping as RemoteOptionsMapping);
  const { canEdit, editableProps } = useEditable({ disabled, readOnly });
  const t = useT();

  const selected = Array.isArray(value) ? value : [];
  const isSelected = (optValue: unknown) => selected.some((v) => sameOptionValue(v, optValue));

  const toggleOption = (optValue: unknown) => {
    if (!canEdit) return;
    onChange(isSelected(optValue) ? selected.filter((v) => !sameOptionValue(v, optValue)) : [...selected, optValue]);
  };

  const enabledOptions = resolved.filter((o) => !o.disabled);
  const allSelected = enabledOptions.length > 0 && enabledOptions.every((o) => isSelected(o.value));
  const someSelected = selected.length > 0 && !allSelected;
  // A disabled option is locked: "Select all" and its undo leave it as it
  // is, and add to what was picked rather than replace it. Both used to
  // drop a locked, pre-selected option.
  const locked = selected.filter((v) => resolved.some((o) => o.disabled && sameOptionValue(o.value, v)));
  const toggleAll = () => {
    if (!canEdit) return;
    onChange(
      allSelected
        ? locked
        : [...selected, ...enabledOptions.map((o) => o.value).filter((v) => !isSelected(v))]
    );
  };

  return (
    <FieldWrapper field={field} error={error} disabled={disabled} readOnly={readOnly} className="kwf-checkbox-group-field" asGroup>
      {(a11y) => (
        <div
          role="group"
          aria-labelledby={a11y.labelId}
          aria-invalid={a11y.inputProps['aria-invalid']}
          aria-errormessage={a11y.inputProps['aria-errormessage']}
          aria-describedby={a11y.inputProps['aria-describedby']}
          // A group takes no aria-readonly: each checkbox says it instead.
          aria-disabled={editableProps['aria-disabled']}
        >
          {showSelectAll && resolved.length > 0 && (
            <div className="kwf-checkbox-group-select-all">
              <label className="kwf-checkbox-wrapper">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = someSelected;
                  }}
                  onChange={toggleAll}
                  disabled={disabled}
                  className="kwf-checkbox-input"
                />
                <span className="kwf-checkbox-mark" />
                <span className="kwf-checkbox-label-text">{t('ui.selectAll', 'Select all')}</span>
              </label>
            </div>
          )}
          <div
            className={cn(
              'kwf-checkbox-group-options',
              `kwf-layout-${layout}`,
              layout === 'grid' && `kwf-grid-cols-${columns}`,
              error && 'kwf-error'
            )}
          >
            {resolved.map((opt, index) => {
              const checked = isSelected(opt.value);
              return (
                <label
                  key={index}
                  className={cn('kwf-checkbox-wrapper', opt.disabled && 'kwf-disabled', checked && 'kwf-checked')}
                >
                  <input
                    type="checkbox"
                    name={a11y.inputProps.name}
                    value={String(opt.value)}
                    checked={checked}
                    onChange={() => toggleOption(opt.value)}
                    onBlur={onBlur}
                    disabled={disabled || opt.disabled}
                    aria-readonly={readOnly || undefined}
                    className="kwf-checkbox-input"
                  />
                  <span className="kwf-checkbox-mark" />
                  <div className="kwf-checkbox-content">
                    <span className="kwf-checkbox-label-text">{opt.label}</span>
                    {opt.description && <span className="kwf-checkbox-description">{opt.description}</span>}
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </FieldWrapper>
  );
}

export default CheckboxGroupField;
