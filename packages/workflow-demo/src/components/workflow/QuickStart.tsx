'use client';

import { useRef, useState } from 'react';
import { CodeBlock, Icon } from '@kraftwizard/site-kit';
import { QUICK_START } from '../../data/home';

/** "From npm install to a running workflow": a vertical tablist, as the kit draws it. */
export function QuickStart() {
  const [selected, setSelected] = useState(QUICK_START[0].id);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const select = (i: number, focus: boolean) => {
    const next = (i + QUICK_START.length) % QUICK_START.length;
    setSelected(QUICK_START[next].id);
    if (focus) tabs.current[next]?.focus();
  };
  return (
    <div className="site-docs site-reveal">
      <div
        className="site-docs-nav"
        role="tablist"
        aria-label="Quickstart"
        aria-orientation="vertical"
        onKeyDown={(e) => {
          const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
          if (!step) return;
          e.preventDefault();
          select(QUICK_START.findIndex((d) => d.id === selected) + step, true);
        }}
      >
        {QUICK_START.map((d, i) => (
          <button
            key={d.id}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            className="site-docs-tab"
            role="tab"
            id={`doc-tab-${d.id}`}
            aria-controls={`doc-${d.id}`}
            aria-selected={d.id === selected}
            tabIndex={d.id === selected ? 0 : -1}
            onClick={() => select(i, false)}
          >
            <span className="site-n">{i + 1}</span>
            {d.title}
          </button>
        ))}
      </div>
      <div>
        {QUICK_START.map((d) => (
          <div key={d.id} className="site-docs-panel" role="tabpanel" id={`doc-${d.id}`} aria-labelledby={`doc-tab-${d.id}`} hidden={d.id !== selected}>
            <h3>{d.title}</h3>
            <p>{d.lede}</p>
            {d.blocks.map((b) => (
              <CodeBlock key={b.label} code={b.code} lang={b.lang} label={b.label} />
            ))}
            <div className="site-callout">
              <Icon name="info" />
              <span>{d.note}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
