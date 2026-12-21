import React, { forwardRef } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import type { FieldComponentProps, FieldDefinition } from '@kraftwizard/forms-core';
import { useChildConditions, useRenderMode, useRevealOnFailedSubmit, useT, useTextDirection } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { Heading, levelOf } from '../internal/heading';

/** A child as the renderer passes it in: one element per child field. */
type ChildElement = React.ReactElement<{ field: FieldDefinition }>;

/**
 * TabsField Component
 * Tabbed container for form sections
 */
export const TabsField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<string>>(
  function TabsField({ field, value, onChange, children }, ref) {
    const { label, defaultTab } = field.props || {};

    // Extract tabs from children
    const allTabs = React.Children.toArray(children).filter(
      (child): child is ChildElement =>
        React.isValidElement<{ field?: FieldDefinition }>(child) && child.props.field?.type === 'tab'
    );

    // Authors switch tabs on the canvas to edit each one's fields.
    const isDesign = useRenderMode().mode === 'design';
    const dir = useTextDirection();
    const t = useT();

    // A tab its conditions hide is neither listed nor selectable (the
    // designer shows every tab). Each tab's renderer returns nothing when
    // hidden, but the strip listed tabs by type alone, so a hidden tab
    // stayed in the strip and opened onto an empty panel.
    const tabConditions = useChildConditions(allTabs.map((tab) => tab.props.field));
    const tabs = allTabs.filter((_, index) => isDesign || tabConditions[index]?.visible !== false);
    const labelOf = (tab: ChildElement) => {
      const index = allTabs.indexOf(tab);
      return tabConditions[index]?.propsOverride?.label ?? tab.props.field.props?.label;
    };

    const tabIds = tabs.map((tab) => tab.props.field.id);
    const allTabIds = allTabs.map((tab) => tab.props.field.id);
    // `defaultTab` is a position — ids are regenerated when a field is
    // duplicated, so the designer stores an index. It was compared against
    // tab ids as-is, so a numeric default never matched anything. A tab id
    // is still accepted for hand-written schemas.
    const defaultId =
      typeof defaultTab === 'number' ? allTabIds[defaultTab] : typeof defaultTab === 'string' ? defaultTab : undefined;
    // A stored value can outlive the tab it named (the tab was deleted,
    // renamed or hidden), which would leave no panel showing at all.
    const requested = value || defaultId;
    const activeTab = requested && tabIds.includes(requested) ? requested : tabIds[0];

    // After a failed submit, show the first tab holding an error, and mark
    // every tab that has one. An error on an inactive tab was invisible.
    const { childHasError } = useRevealOnFailedSubmit(field, (index) => {
      const target = field.children?.[index];
      if (target && target.id !== activeTab) onChange(target.id);
    });
    const errorTabIds = new Set(
      (field.children ?? []).filter((_, i) => childHasError[i]).map((child) => child.id)
    );

    return (
      <div
        ref={ref}
        className={cn('kwf-tabs', typeof field.props?.className === 'string' && field.props.className, field.className)}
        style={field.style}
      >
        {label && (
          <Heading level={levelOf(field.props?.headingLevel, 3)} className="text-lg font-semibold text-kwf-text mb-3">
            {label}
          </Heading>
        )}
        <Tabs.Root value={activeTab} onValueChange={onChange} dir={dir}>
          {/* Named by the title, which was announced only as a heading. */}
          <Tabs.List className="flex border-b border-kwf-border" aria-label={typeof label === 'string' && label ? label : undefined}>
            {tabs.map((tab) => {
              const tabField = tab.props.field;
              return (
                <Tabs.Trigger
                  key={tabField.id}
                  value={tabField.id}
                  className={cn(
                    'px-4 py-2 text-sm font-medium text-kwf-text-secondary transition-colors',
                    'border-b-2 border-transparent -mb-px',
                    'hover:text-kwf-text hover:border-kwf-border',
                    'data-[state=active]:text-kwf-primary data-[state=active]:border-kwf-primary',
                    'focus:outline-none focus-visible:ring-2 focus-visible:ring-kwf-primary',
                    isDesign && 'kwf-design-interactive'
                  )}
                >
                  {labelOf(tab) || tabField.id}
                  {errorTabIds.has(tabField.id) ? (
                    <span className="kwf-error-dot ms-2 align-middle" role="img" aria-label={t('ui.containsErrors', 'Contains errors')} />
                  ) : null}
                </Tabs.Trigger>
              );
            })}
          </Tabs.List>
          {tabs.map((tab) => {
            const tabField = tab.props.field;
            return (
              // Render the tab element itself. Each child here is a
              // renderer element that resolves the tab's fields internally —
              // it has no `children` prop — so rendering `tab.props.children`
              // left every panel empty, in the designer and in published
              // forms alike.
              //
              // `forceMount` keeps inactive panels mounted (hidden), so their
              // fields keep lifecycle and local state while another tab is
              // open.
              <Tabs.Content
                key={tabField.id}
                value={tabField.id}
                forceMount
                className="pt-4 data-[state=inactive]:hidden"
              >
                {tab}
              </Tabs.Content>
            );
          })}
        </Tabs.Root>
      </div>
    );
  }
);

/**
 * TabField Component
 * Individual tab within TabsField
 */
export const TabField = /* @__PURE__ */ forwardRef<HTMLDivElement, FieldComponentProps<void>>(
  function TabField({ field, children }, ref) {
    return (
      <div ref={ref} className={cn('kwf-tab', field.className)} style={field.style}>
        {children}
      </div>
    );
  }
);

export default TabsField;

