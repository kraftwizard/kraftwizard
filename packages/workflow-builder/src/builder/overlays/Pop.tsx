import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from '../../ui/Icon';
import { useBuilder } from '../context';

/**
 * A dialog inside the editor (problems, shortcuts, quick add…). Focuses its
 * first control on open, keeps Tab inside it while open, and gives
 * focus back on close; Escape is handled by the editor's key handler, which
 * clears the overlay.
 */
export function Pop({ title, icon, width = 360, place = 'top', children, label }: { title: string; icon: string; width?: number; place?: 'top' | 'center'; children: ReactNode; label?: string }) {
  const { t, ui } = useBuilder();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('input, [data-autofocus], button:not([data-pop-close])') ?? ref.current?.querySelector<HTMLElement>('button');
    first?.focus();
    return () => {
      if (before && document.contains(before)) before.focus();
    };
  }, []);
  // Tab and Shift+Tab go round the dialog's own controls (EMB-28).
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !ref.current) return;
    const all = [...ref.current.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]')].filter((el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && !el.closest('[hidden]'));
    if (!all.length) return;
    const [first, last] = [all[0], all[all.length - 1]];
    const active = document.activeElement;
    if (e.shiftKey ? active === first || !ref.current.contains(active) : active === last) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
      return;
    }
    // Between them the browser moves focus, and one whose Tab skips some controls (Safari skips
    // buttons by default) can take it out of the dialog: it comes back, round to the other end.
    const back = e.shiftKey ? last : first;
    setTimeout(() => {
      if (ref.current && !ref.current.contains(document.activeElement)) back.focus();
    }, 0);
  };
  const style: React.CSSProperties =
    place === 'top' ? { width, insetInlineEnd: 12, top: 54 } : { width, left: '50%', top: '18%', transform: 'translateX(-50%)' };
  return (
    <div ref={ref} className="kwwb-pop" role="dialog" aria-modal="true" aria-label={label ?? title} style={style} onKeyDown={trap}>
      <div className="kwwb-pop-head">
        <Icon name={icon} className="kw-i-sm" />
        <b>{title}</b>
        <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" data-pop-close onClick={() => ui.set({ overlay: null })} aria-label={t('shared.close')}>
          <Icon name="x" className="kw-i-sm" />
        </button>
      </div>
      {children}
    </div>
  );
}
