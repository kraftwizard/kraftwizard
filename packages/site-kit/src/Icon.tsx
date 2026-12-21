import { ICON_NAMES, ICON_SPRITE, type IconName } from './iconSprite';

/**
 * The icon sprite, rendered once at the top of the page. Every icon is then a
 * `<use href="#kwi-name">`, as in the design kit, so a page's markup stays
 * small however many icons it has.
 */
export function IconSprite() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="0"
      height="0"
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: ICON_SPRITE }}
    />
  );
}

const KNOWN = new Set<string>(ICON_NAMES);

/** One icon from the sprite. Decorative: give its button or link the label. */
export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return (
    <svg className={`kw-i ${className}`.trim()} aria-hidden="true" focusable="false">
      <use href={`#kwi-${KNOWN.has(name) ? name : 'help'}`} />
    </svg>
  );
}

export type { IconName };
