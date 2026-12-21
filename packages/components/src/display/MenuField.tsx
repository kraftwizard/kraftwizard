import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { safeUrl, usePortalContainer, type FieldComponentProps, type MenuItemSpec, useTextDirection } from '@kraftwizard/forms-core';
import { cn } from '../utils';
import { asContent } from '../internal/schemaNode';
import { ChevronDownIcon, ChevronRightIcon } from '../internal/icons';
import { useRadixNonce } from '../internal/styleNonce';

/**
 * MenuField - Dropdown menu.
 *
 * Built on `@radix-ui/react-dropdown-menu`, which supplies roving focus,
 * `role="menu"`/`menuitem` semantics, arrow-key navigation, typeahead, and a
 * portal — none of which the previous hand-rolled version had.
 *
 * Item URLs are passed through `safeUrl`, so a schema cannot smuggle a
 * `javascript:` URL into navigation. Items previously also accepted an
 * `onClick` callback, which a JSON schema cannot supply.
 */
function renderItems(
  items: MenuItemSpec[],
  keyPrefix = '',
  portalContainer?: HTMLElement
): React.ReactNode {
  return items.map((item, idx) => {
    const key = `${keyPrefix}${item.label}-${idx}`;

    if (item.divider) {
      return <DropdownMenu.Separator key={key} className="kwf-menu-divider" />;
    }

    const icon = asContent(item.icon) !== null && (
      <span className="kwf-menu-item-icon" aria-hidden="true">
        {asContent(item.icon)}
      </span>
    );

    if (item.children?.length) {
      return (
        <DropdownMenu.Sub key={key}>
          <DropdownMenu.SubTrigger
            className={cn('kwf-menu-item', 'kwf-has-submenu', item.disabled && 'kwf-disabled')}
            disabled={item.disabled}
          >
            {icon}
            <span className="kwf-menu-item-label">{item.label}</span>
            <ChevronRightIcon className="kwf-menu-item-arrow w-3.5 h-3.5 rtl:rotate-180" />
          </DropdownMenu.SubTrigger>
          <DropdownMenu.Portal container={portalContainer}>
            <DropdownMenu.SubContent className="kwf-menu-dropdown kwf-menu-submenu" collisionPadding={8}>
              {renderItems(item.children, `${key}-`, portalContainer)}
            </DropdownMenu.SubContent>
          </DropdownMenu.Portal>
        </DropdownMenu.Sub>
      );
    }

    const href = safeUrl(item.href);

    return (
      <DropdownMenu.Item
        key={key}
        className={cn('kwf-menu-item', item.disabled && 'kwf-disabled')}
        disabled={item.disabled}
        // A link item is a real link: the browser follows it (Enter on the
        // item clicks it), so a Ctrl- or Cmd-click opens a new tab and a
        // router can intercept it. Setting the location here as well
        // navigated twice, and took the current tab away from a half-filled
        // form on a click meant for a new tab.
        asChild={Boolean(href)}
      >
        {href ? (
          <a href={href} className="kwf-menu-item-link">
            {icon}
            <span className="kwf-menu-item-label">{item.label}</span>
          </a>
        ) : (
          <div>
            {icon}
            <span className="kwf-menu-item-label">{item.label}</span>
          </div>
        )}
      </DropdownMenu.Item>
    );
  });
}

export function MenuField({ field, disabled }: FieldComponentProps<void, 'menu'>) {
  const portalContainer = usePortalContainer();
  useRadixNonce();
  const dir = useTextDirection();
  const {
    label = 'Menu',
    triggerLabel,
    items = [],
    icon,
    placement = 'bottom',
  } = field.props ?? {};

  return (
    <div
      className={cn('kwf-field kwf-menu-field', field.props?.className, field.className)}
      style={field.style}
    >
      <DropdownMenu.Root dir={dir}>
        <DropdownMenu.Trigger
          className="kwf-menu-trigger"
          disabled={disabled}
          aria-label={triggerLabel ?? label}
        >
          {asContent(icon) !== null && (
            <span className="kwf-menu-trigger-icon" aria-hidden="true">
              {asContent(icon)}
            </span>
          )}
          <span>{triggerLabel ?? label}</span>
          <ChevronDownIcon className="kwf-menu-trigger-arrow w-4 h-4" />
        </DropdownMenu.Trigger>

        {items.length > 0 && (
          <DropdownMenu.Portal container={portalContainer}>
            <DropdownMenu.Content
              className="kwf-menu-dropdown"
              side={placement}
              sideOffset={4}
              collisionPadding={8}
            >
              {renderItems(items, undefined, portalContainer)}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        )}
      </DropdownMenu.Root>
    </div>
  );
}

export default MenuField;
