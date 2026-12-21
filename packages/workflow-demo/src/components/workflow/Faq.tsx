'use client';

import { useState } from 'react';
import { Icon, PRODUCT_LINKS } from '@kraftwizard/site-kit';
import { FAQ } from '../../data/home';

/** The FAQ, as the kit draws it: the first answer open, each question a toggle. */
export function Faq() {
  const [open, setOpen] = useState<Set<number>>(() => new Set([0]));
  const toggle = (i: number) =>
    setOpen((was) => {
      const next = new Set(was);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  return (
    <div className="site-faq site-reveal">
      {FAQ.map(([q, a], i) => (
        <div key={q} className={`site-faq-item${open.has(i) ? ' is-open' : ''}`}>
          <h3 className="site-faq-q">
            <button type="button" aria-expanded={open.has(i)} aria-controls={`faq-a-${i}`} id={`faq-q-${i}`} onClick={() => toggle(i)}>
              {q}
              <Icon name="plus" />
            </button>
          </h3>
          <div className="site-faq-a" id={`faq-a-${i}`} role="region" aria-labelledby={`faq-q-${i}`}>
            <div>
              <p>
                {a}
                {i === FAQ.length - 1 ? (
                  <>
                    {' '}
                    <a href={PRODUCT_LINKS.app} style={{ color: 'var(--kw-accent)', fontWeight: 600 }}>
                      Open KraftWizard →
                    </a>
                  </>
                ) : null}
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
