import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useIsoLayoutEffect } from './layout';
import { isRtl } from './dir';
import { Icon } from './Icon';

export type MenuItem =
  | { sep: true }
  | { id: string; label: string; sub?: string; icon?: string; sc?: string; disabled?: boolean; radio?: boolean; on?: boolean; sep?: false };

/**
 * A menu button: arrow keys move, Enter picks, Escape closes and returns
 * focus to the button. The menu renders inside the editor root, so the
 * scoped styles apply.
 */
export function MenuButton({
  items,
  onPick,
  label,
  className,
  children,
}: {
  items: MenuItem[] | (() => MenuItem[]);
  onPick: (id: string) => void;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; right?: number; left?: number } | null>(null);
  const list = open ? (typeof items === 'function' ? items() : items) : [];

  useIsoLayoutEffect(() => {
    if (!open || !btn.current) return;
    const host = btn.current.closest('.kwwb') as HTMLElement | null;
    const b = btn.current.getBoundingClientRect();
    const h = host?.getBoundingClientRect() ?? { top: 0, left: 0, right: window.innerWidth };
    // Right to left, the menu lines up with the button's left edge instead (EMB-24).
    setPos(isRtl(btn.current) ? { top: b.bottom - h.top + 4, left: b.left - h.left } : { top: b.bottom - h.top + 4, right: h.right - b.right });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const first = menu.current?.querySelector<HTMLButtonElement>('button:not([disabled])');
    first?.focus();
    const away = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const onKey = (e: React.KeyboardEvent) => {
    const btns = [...(menu.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? [])];
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      btns[(i + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length]?.focus();
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      setOpen(false);
      btn.current?.focus();
    }
  };

  return (
    <>
      <button ref={btn} type="button" className={className} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {children}
      </button>
      {open ? (
        <div ref={menu} className="kwwb-menu kwwb-pop" role="menu" aria-label={label} onKeyDown={onKey} style={pos ? { position: 'absolute', top: pos.top, right: pos.right ?? 'auto', left: pos.left ?? 'auto' } : undefined}>
          {list.map((x, i) =>
            x.sep ? (
              <div key={`s${i}`} className="kwwb-menu-sep" role="separator" />
            ) : (
              <button
                key={x.id}
                type="button"
                className={`kwwb-menu-item${x.on ? ' is-on' : ''}`}
                role={x.radio ? 'menuitemradio' : 'menuitem'}
                aria-checked={x.radio ? !!x.on : undefined}
                disabled={x.disabled}
                onClick={() => {
                  setOpen(false);
                  btn.current?.focus();
                  onPick(x.id);
                }}
              >
                <Icon name={x.icon ?? 'check'} className="kw-i-sm" />
                <span>
                  <b>{x.label}</b>
                  {x.sub ? <small>{x.sub}</small> : null}
                </span>
                {x.sc ? <span className="kw-sc">{x.sc}</span> : null}
              </button>
            )
          )}
        </div>
      ) : null}
    </>
  );
}
