import { Fragment } from 'react';
import type { FieldComponentProps } from '@kraftwizard/forms-core';
import { safeUrl, useT } from '@kraftwizard/forms-core';
import { cn } from '../utils';

/**
 * BreadcrumbField - Navigation breadcrumb trail.
 *
 * Items come from `field.props.items`. Navigation is expressed with `href`;
 * per-item `onClick` callbacks were previously expected but a JSON schema
 * cannot supply a function.
 */
export function BreadcrumbField({ field }: FieldComponentProps<void, 'breadcrumb'>) {
  const {
    items = [],
    separator = '/',
    maxItems,
    showHome = false,
    homeIcon = '\u{1F3E0}',
    homeHref = '/',
  } = field.props ?? {};
  const t = useT();

  // Collapse the middle of a long trail to `maxItems` crumbs: the first and
  // the last `maxItems - 1`. Keeping `maxItems / 2` at the end showed one
  // or more fewer than asked for (three of four, two of five).
  // A trail from JSON that is not a list shows nothing rather than failing.
  const trail = Array.isArray(items) ? items : [];
  let displayItems = [...trail];
  const max = Math.floor(Number(maxItems));
  if (max >= 1 && trail.length > max) {
    displayItems = max === 1 ? [{ label: '…' }, trail[trail.length - 1]] : [trail[0], { label: '…' }, ...trail.slice(-(max - 1))];
  }

  const lastIndex = displayItems.length - 1;

  return (
    <nav
      className={cn('kwf-field kwf-breadcrumb-field', field.props?.className, field.className)}
      style={field.style}
      aria-label={t('ui.breadcrumb', 'Breadcrumb')}
    >
      <ol className="kwf-breadcrumb-list">
        {showHome && (
          <>
            <li className="kwf-breadcrumb-item">
              <a href={safeUrl(homeHref as string | undefined) ?? '/'} className="kwf-breadcrumb-link kwf-breadcrumb-home">
                <span aria-hidden="true">{homeIcon}</span>
                <span className="kwf-sr-only">{t('ui.home', 'Home')}</span>
              </a>
            </li>
            {displayItems.length > 0 && (
              <li className="kwf-breadcrumb-separator" aria-hidden="true">
                {separator}
              </li>
            )}
          </>
        )}

        {displayItems.map((item, idx) => {
          const isLast = idx === lastIndex;

          return (
            <Fragment key={`${item.label}-${idx}`}>
              <li className="kwf-breadcrumb-item">
                {/* Schema URLs pass through `safeUrl`: `javascript:` never
                    reaches an href. */}
                {safeUrl(item.href) && !isLast ? (
                  <a href={safeUrl(item.href)} className="kwf-breadcrumb-link">
                    {item.icon && (
                      <span className="kwf-breadcrumb-icon" aria-hidden="true">
                        {item.icon}
                      </span>
                    )}
                    {item.label}
                  </a>
                ) : (
                  <span
                    className={isLast ? 'kwf-breadcrumb-current' : 'kwf-breadcrumb-text'}
                    aria-current={isLast ? 'page' : undefined}
                  >
                    {item.icon && (
                      <span className="kwf-breadcrumb-icon" aria-hidden="true">
                        {item.icon}
                      </span>
                    )}
                    {item.label}
                  </span>
                )}
              </li>
              {!isLast && (
                <li className="kwf-breadcrumb-separator" aria-hidden="true">
                  {separator}
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}

export default BreadcrumbField;
