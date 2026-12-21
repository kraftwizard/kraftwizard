/**
 * Whether the user may change a field, and the ARIA that says so.
 *
 * `readOnly` was only ever an HTML attribute on text inputs. Browsers ignore
 * `readonly` on checkboxes and radios, and every custom widget (switch,
 * slider, chips, table rows, signature pad) ignored the prop outright — so a
 * "read only" consent box could be unticked. Components gate every change
 * through `canEdit`, and spread `editableProps` on their interactive root.
 */
export function useEditable({ disabled, readOnly }: { disabled?: boolean; readOnly?: boolean }) {
  const canEdit = !disabled && !readOnly;
  return {
    canEdit,
    /** Wrap a change handler so it is a no-op when the field is not editable. */
    guard:
      <Args extends unknown[]>(handler: (...args: Args) => void) =>
      (...args: Args) => {
        if (canEdit) handler(...args);
      },
    editableProps: {
      'aria-readonly': readOnly ? true : undefined,
      'aria-disabled': disabled ? true : undefined,
    } as const,
  };
}
