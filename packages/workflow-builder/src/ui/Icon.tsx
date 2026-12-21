import { ICONS } from './iconData';

/** Icons that point along the line of text, so they mirror right to left. */
const DIRECTIONAL = new Set(['chev-left', 'chev-right', 'arrow-left', 'arrow-right', 'undo', 'redo', 'panel', 'panel-right']);

/** A 24px stroke icon from the KraftWizard set; unknown names draw `help`. */
export function Icon({ name, className = '' }: { name: string; className?: string }) {
  return (
    <svg
      className={`kw-i${DIRECTIONAL.has(name) ? ' kw-i-dir' : ''} ${className}`.trim()}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      // Static markup only: a name that isn't one of the icons (or is inherited, like `constructor`) draws `help`.
      dangerouslySetInnerHTML={{ __html: Object.prototype.hasOwnProperty.call(ICONS, name) ? ICONS[name] : (ICONS.help ?? '') }}
    />
  );
}
