'use client';

import { useId, useRef, useState } from 'react';

export interface TabItem {
  id: string;
  label: React.ReactNode;
  panel: React.ReactNode;
}

/**
 * The kit's tabs (KWSite.tabs): a tablist with roving focus — the arrows,
 * Home and End move between tabs — over panels that hide when not selected.
 * Panels stay mounted, so a half-filled form survives a look at its schema.
 */
export function Tabs({
  items,
  label,
  barClassName,
  panelClassName,
  onSelect,
}: {
  items: TabItem[];
  label: string;
  barClassName?: string;
  panelClassName?: string;
  onSelect?: (id: string) => void;
}) {
  const base = useId();
  const [selected, setSelected] = useState(items[0]?.id);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const select = (i: number, focus?: boolean) => {
    const item = items[(i + items.length) % items.length];
    setSelected(item.id);
    onSelect?.(item.id);
    if (focus) tabs.current[(i + items.length) % items.length]?.focus();
  };
  const tabId = (id: string) => `${base}-${id}-tab`;
  const panelId = (id: string) => `${base}-${id}`;
  return (
    <>
      <div className={barClassName}>
        <div
          className="kw-tabs"
          role="tablist"
          aria-label={label}
          onKeyDown={(e) => {
            const i = items.findIndex((t) => t.id === selected);
            const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: items.length - 1 }[e.key];
            if (next === undefined) return;
            e.preventDefault();
            select(next, true);
          }}
        >
          {items.map((item, i) => (
            <button
              key={item.id}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              className="kw-tab"
              role="tab"
              id={tabId(item.id)}
              aria-selected={item.id === selected}
              aria-controls={panelId(item.id)}
              tabIndex={item.id === selected ? 0 : -1}
              onClick={() => select(i)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {items.map((item) => (
        <div
          key={item.id}
          className={panelClassName}
          id={panelId(item.id)}
          role="tabpanel"
          aria-labelledby={tabId(item.id)}
          hidden={item.id !== selected}
        >
          {item.panel}
        </div>
      ))}
    </>
  );
}
